// WebGL 2 helpers: programs, textures and vertex layouts.
import {load} from './load.js'

export const canvas=document.querySelector('canvas')
export const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance'})
export const coarse=matchMedia('(pointer: coarse)').matches
// Texture unit of every sampler.
const UNITS={depth:0,field:1,ortho:2,tower:3,signs:4,verkehr:5,laeden:6,sky:7,materials:8,leaves:9,poses:10,scene:11,former:12,distance:13,cover:14,terrain:15,glow:16,boards:17}

export const show=(unit,texture)=>{gl.activeTexture(gl.TEXTURE0+UNITS[unit]);gl.bindTexture(gl.TEXTURE_2D,texture)}

export function createPrograms(glsl){
  function build(vert,frag){
    const program=gl.createProgram()
    for(const [type,src] of [[gl.VERTEX_SHADER,glsl[vert]],[gl.FRAGMENT_SHADER,glsl[frag]]]){
      const shader=gl.createShader(type)
      // Shaders without their own #version line build on light.glsl. The shared numbers go below that line.
      const whole=src.startsWith('#version')?src:glsl['light.glsl']+src
      gl.shaderSource(shader,whole.replace('\n','\n'+(type===gl.VERTEX_SHADER?'#define VERTEX\n':'')+glsl['names.glsl']))
      gl.compileShader(shader)
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(vert+'/'+frag+' '+gl.getShaderInfoLog(shader))
      gl.attachShader(program,shader)
    }
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
    const at={}
    return {program,at:name=>name in at?at[name]:at[name]=gl.getUniformLocation(program,name)}
  }
  const world={city:build('city.vert','city.frag'),model:build('model.vert','model.frag'),
    figure:build('figure.vert','model.frag'),sky:build('sky.vert','sky.frag'),
    grass:build('grass.vert','grass.frag'),smoke:build('smoke.vert','smoke.frag')}
  const contact=build('post.vert','contact.frag'), post=build('post.vert','post.frag')
  // Sets uniforms on all programs that draw the world.
  const each=set=>{for(const p of Object.values(world)){gl.useProgram(p.program);set(p.at)}}
  each(at=>{for(const name in UNITS) gl.uniform1i(at(name),UNITS[name])})
  for(const p of [contact,post]){gl.useProgram(p.program);for(const name of ['scene','former','distance']) gl.uniform1i(p.at(name),UNITS[name])}
  return {...world,contact,post,each}
}

export async function decoded(file,type){
  const image=new Image()
  image.src=URL.createObjectURL(new Blob([file],{type}))
  await image.decode()
  URL.revokeObjectURL(image.src)
  return image
}
export const picture=async(name,file,type)=>upload(name,await decoded(await load(file,true),type))
// Ground heights for the shaders, see light.glsl.
export function survey(file){
  const [west,north,step,wide,lowest]=new Float32Array(file,0,6), heights=new Float32Array(file,24), deep=heights.length/wide
  show('terrain',gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R32F,wide,deep,0,gl.RED,gl.FLOAT,heights)
  for(const side of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,side,gl.NEAREST)
  // Highest ground of a square, for deciding what is in view.
  const top=(x,z,reach)=>{
    const from=(v,start)=>Math.max(0,Math.floor((v-reach-start)/step)), to=(v,start,most)=>Math.min(most-1,Math.ceil((v+reach-start)/step))
    let most=lowest
    for(let j=from(z,north);j<=to(z,north,deep);j++) for(let i=from(x,west);i<=to(x,west,wide);i++) most=Math.max(most,heights[j*wide+i])
    return most
  }
  return {grid:[west,north,step,lowest],top,lowest}
}
export function upload(name,image){
  const stacked=name==='materials', target=stacked?gl.TEXTURE_2D_ARRAY:gl.TEXTURE_2D
  const sharp=gl.getExtension('EXT_texture_filter_anisotropic'), texture=gl.createTexture()
  gl.activeTexture(gl.TEXTURE0+UNITS[name])
  gl.bindTexture(target,texture)
  if(stacked) gl.texImage3D(target,0,gl.RGBA,512,512,image.height/512,0,gl.RGBA,gl.UNSIGNED_BYTE,image)
  else gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image)
  gl.generateMipmap(target)
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  if(name==='sky') gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  if(sharp && name!=='leaves') gl.texParameterf(target,sharp.TEXTURE_MAX_ANISOTROPY_EXT,8)
  gl.activeTexture(gl.TEXTURE0)
  return texture
}

// An empty texture for the photo or the ground map of a tile, to be filled in pieces.
export function paper(name,wide,deep){
  const sharp=gl.getExtension('EXT_texture_filter_anisotropic'), texture=gl.createTexture()
  show(name,texture)
  gl.texStorage2D(gl.TEXTURE_2D,Math.floor(Math.log2(Math.max(wide,deep)))+1,gl.RGBA8,wide,deep)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  for(const side of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,side,gl.CLAMP_TO_EDGE)
  if(sharp) gl.texParameterf(gl.TEXTURE_2D,sharp.TEXTURE_MAX_ANISOTROPY_EXT,8)
  gl.activeTexture(gl.TEXTURE0)
  return texture
}

// A small texture without mipmaps, from raw bytes.
export const raster=(unit,format,type,wide,deep,data)=>{
  const made=gl.createTexture()
  show(unit,made)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1)
  gl.texImage2D(gl.TEXTURE_2D,0,format,wide,deep,0,type,gl.UNSIGNED_BYTE,data)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,4)
  for(const side of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,side,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.activeTexture(gl.TEXTURE0)
  return made
}

export function store(data,usage=gl.STATIC_DRAW){
  const buffer=gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  gl.bufferData(gl.ARRAY_BUFFER,data,usage)
  return buffer
}
// parts: location, size, type, stride, offset, divisor
export function layout(buffer,parts){
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  for(const [at,size,type,stride,offset,divisor=0] of parts){
    gl.enableVertexAttribArray(at)
    gl.vertexAttribPointer(at,size,type,false,stride,offset)
    gl.vertexAttribDivisor(at,divisor)
  }
}
// Packed vertices: position above the ground, material and height of the ground.
export function plain(buffer){
  const vao=gl.createVertexArray()
  gl.bindVertexArray(vao)
  layout(buffer,[[0,4,gl.FLOAT,20,0],[1,1,gl.FLOAT,20,16]])
  return vao
}
// Copies of one mesh, one row of eight floats each. caster is a simpler mesh that throws its shadow, if there is one.
export function batch(mesh,vertices,caster){
  const rowBuffer=gl.createBuffer(), dressed=mesh=>{
    const vao=gl.createVertexArray()
    gl.bindVertexArray(vao)
    mesh()
    layout(rowBuffer,[[3,4,gl.FLOAT,32,0,1],[4,4,gl.FLOAT,32,16,1]])
    return vao
  }
  const vao=dressed(mesh), shade=caster && {vao:dressed(caster.mesh),vertices:caster.vertices}
  return {vao,vertices,shade,copies:0,set(list){
    if(!list.length && !this.copies) return
    this.copies=list.length/8
    gl.bindBuffer(gl.ARRAY_BUFFER,rowBuffer)
    gl.bufferData(gl.ARRAY_BUFFER,list,gl.DYNAMIC_DRAW)
  },free(){gl.deleteVertexArray(vao);if(shade) gl.deleteVertexArray(shade.vao);gl.deleteBuffer(rowBuffer)}}
}
