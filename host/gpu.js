// WebGL 2 helpers: programs, textures and vertex layouts.
import {load} from './load.js'

export const canvas=document.querySelector('canvas')
export const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance'})
export const coarse=matchMedia('(pointer: coarse)').matches
// Texture unit of every sampler.
const UNITS={depth:0,field:1,ortho:2,tower:3,signs:4,verkehr:5,laeden:6,sky:7,materials:8,leaves:9,poses:10,scene:11,former:12,distance:13,cover:14,terrain:15}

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
    grass:build('grass.vert','grass.frag')}
  const contact=build('post.vert','contact.frag'), post=build('post.vert','post.frag')
  // Sets uniforms on all programs that draw the world.
  const each=set=>{for(const p of Object.values(world)){gl.useProgram(p.program);set(p.at)}}
  each(at=>{for(const name in UNITS) gl.uniform1i(at(name),UNITS[name])})
  for(const p of [contact,post]){gl.useProgram(p.program);for(const name of ['scene','former','distance']) gl.uniform1i(p.at(name),UNITS[name])}
  return {...world,contact,post,each}
}

export async function picture(name,file,type){
  const image=new Image()
  image.src=URL.createObjectURL(new Blob([await load(file,true)],{type}))
  await image.decode()
  URL.revokeObjectURL(image.src)
  return upload(name,image)
}
// Ground heights for the shaders, see light.glsl.
export function survey(file){
  const [west,north,step,wide,lowest,,...heights]=new Float32Array(file)
  show('terrain',gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R32F,wide,heights.length/wide,0,gl.RED,gl.FLOAT,new Float32Array(heights))
  for(const side of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,side,gl.NEAREST)
  // Highest ground of a square, for deciding what is in view.
  const top=(x,z,reach)=>Math.max(...heights.filter((_,i)=>Math.max(Math.abs(west+i%wide*step-x),Math.abs(north+Math.floor(i/wide)*step-z))<reach+step))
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
  const map=name==='ortho' || name==='cover'
  if(name==='sky' || map) gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  if(map) gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
  if(sharp && name!=='leaves') gl.texParameterf(target,sharp.TEXTURE_MAX_ANISOTROPY_EXT,8)
  gl.activeTexture(gl.TEXTURE0)
  return texture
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
// Copies of one mesh, one row of eight floats each.
export function batch(mesh,vertices){
  const vao=gl.createVertexArray(), rowBuffer=gl.createBuffer()
  gl.bindVertexArray(vao)
  mesh()
  layout(rowBuffer,[[3,4,gl.FLOAT,32,0,1],[4,4,gl.FLOAT,32,16,1]])
  return {vao,vertices,copies:0,set(list){
    this.copies=list.length/8
    gl.bindBuffer(gl.ARRAY_BUFFER,rowBuffer)
    gl.bufferData(gl.ARRAY_BUFFER,list,gl.DYNAMIC_DRAW)
  }}
}
