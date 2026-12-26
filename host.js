// Browser boundary. Wasm writes packed vertices and camera matrices directly into upload buffers.
const $ = selector => document.querySelector(selector)
const canvas = $('canvas')
const gl = canvas.getContext('webgl2', {antialias:false, alpha:false, powerPreference:'high-performance'})
async function load(path, binary=false) {
  const response = await fetch(path)
  if (!response.ok) throw Error(path+' '+response.status)
  return binary ? response.arrayBuffer() : response.text()
}
async function start(){
  if(!gl) throw Error('This model requires WebGL 2.')
  const names=['names.glsl','light.glsl','city.vert','city.frag','model.vert','model.frag','figure.vert','sky.vert','sky.frag','post.vert','contact.frag','post.frag']
  const [wasm,atlas,raw,figures,...sources] = await Promise.all([
    load('city.wasm',true),load('tiles.json'),load('district.bin',true),load('people.bin',true),...names.map(name=>load(name))
  ])
  const glsl=Object.fromEntries(names.map((name,i)=>[name,sources[i]]))
  const {instance} = await WebAssembly.instantiate(wasm)
  const e = instance.exports
  e.__wasm_call_ctors?.()
  const allocate = length => {
    const ptr=e.blood_alloc(length*4,16)
    if(!ptr) throw Error('Wasm allocation failed')
    return [ptr,length]
  }
  // Map tiles, 440 m wide. The first is the centre, the others follow once it is on screen.
  const tiles=JSON.parse(atlas), standing=[]
  const extent=list=>{
    const x=list.map(t=>t.at[0]*440), z=list.map(t=>t.at[1]*440)
    return [Math.min(...x)-220,Math.min(...z)-220,Math.max(...x)+220,Math.max(...z)+220]
  }
  const [west,north,east,south]=extent(tiles), most=(east-west)*(south-north)/440**2
  // Everything is allocated up front: growing the Wasm memory later would detach the views.
  const input=allocate(512*1024), city=allocate(8*1024*1024)
  const lenses=allocate(65536), state=allocate(60)
  const rows=allocate(65536), mould=allocate(9*24000)
  const floats = ([ptr,len],count=len) => new Float32Array(e.memory.buffer,ptr,count)
  const field=allocate(512*512/2*most), grid=allocate(880*880/4*most)
  const walls=[grid[0],grid[1]*4]
  const matrices=floats(state)
  const survey=raw=>{
    if(raw.byteLength>input[1]*4) throw Error('Survey buffer is too small')
    floats(input).set(new Float32Array(raw))
    return [input[0],raw.byteLength/4]
  }
  function build(vert,frag){
    const program=gl.createProgram()
    for(const [type,src] of [[gl.VERTEX_SHADER,glsl[vert]],[gl.FRAGMENT_SHADER,glsl[frag].startsWith('#version')?glsl[frag]:glsl['light.glsl']+glsl[frag]]]){
      const shader=gl.createShader(type)
      gl.shaderSource(shader,src.replace('\n','\n'+glsl['names.glsl']))
      gl.compileShader(shader)
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(vert+'/'+frag+' '+gl.getShaderInfoLog(shader))
      gl.attachShader(program,shader)
    }
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
    const at={}
    return {program,at:name=>name in at?at[name]:at[name]=gl.getUniformLocation(program,name)}
  }
  const programs={city:build('city.vert','city.frag'),model:build('model.vert','model.frag'),
    figure:build('figure.vert','model.frag'),sky:build('sky.vert','sky.frag')}
  const everywhere=Object.values(programs)
  const contact=build('post.vert','contact.frag'), post=build('post.vert','post.frag')
  const each=set=>{for(const p of everywhere){gl.useProgram(p.program);set(p.at)}}
  const units={depth:0,field:1,ortho:2,tower:3,signs:4,verkehr:5,laeden:6,sky:7,materials:8,leaves:9,poses:10,scene:11,former:12,distance:13}
  each(at=>{for(const name in units) gl.uniform1i(at(name),units[name])})
  for(const p of [contact,post]){gl.useProgram(p.program);for(const name of ['scene','former','distance']) gl.uniform1i(p.at(name),units[name])}
  const baked=gl.createTexture()
  // Lamp light, contact shade, roof heights and the limits of the camera for all loaded tiles.
  function measure(){
    const [west,north,east,south]=extent(standing), wide=(east-west)*512/440, deep=(south-north)*512/440
    matrices[46]=west;matrices[47]=north;matrices[49]=east;matrices[50]=south
    floats(field).fill(0)
    floats(grid).fill(0)
    for(const tile of standing){
      const records=survey(tile.raw)
      e.lighting(...records,field[0],field[1]*4,...state)
      e.roofs(...records,...walls,...state)
    }
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D,baked)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,wide,deep,0,gl.RG,gl.UNSIGNED_BYTE,new Uint8Array(e.memory.buffer,field[0],wide*deep*2))
    for(const side of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,side,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    gl.activeTexture(gl.TEXTURE0)
    each(at=>gl.uniform4f(at('area'),west,north,east-west,south-north))
  }
  const sharp=gl.getExtension('EXT_texture_filter_anisotropic')
  const picture=async (name,file,type)=>{
    const image=new Image()
    image.src=URL.createObjectURL(new Blob([await load(file,true)],{type}))
    await image.decode()
    URL.revokeObjectURL(image.src)
    const stacked=name==='materials', target=stacked?gl.TEXTURE_2D_ARRAY:gl.TEXTURE_2D
    gl.activeTexture(gl.TEXTURE0+units[name])
    const texture=gl.createTexture()
    gl.bindTexture(target,texture)
    if(stacked) gl.texImage3D(target,0,gl.RGBA,512,512,image.height/512,0,gl.RGBA,gl.UNSIGNED_BYTE,image)
    else gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image)
    gl.generateMipmap(target)
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
    if(name==='sky' || name==='ortho') gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    if(name==='ortho') gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    if(sharp && name!=='leaves') gl.texParameterf(target,sharp.TEXTURE_MAX_ANISOTROPY_EXT,8)
    gl.activeTexture(gl.TEXTURE0)
    return texture
  }
  for(const entry of [['tower','tower.svg','image/svg+xml'],['signs','signs.svg','image/svg+xml'],
    ['verkehr','verkehr.svg','image/svg+xml'],['laeden','laeden.svg','image/svg+xml'],['sky','sky.jpg','image/jpeg'],
    ['materials','materials.jpg','image/jpeg'],['leaves','leaves.webp','image/webp']]) await picture(...entry)
  gl.activeTexture(gl.TEXTURE0)
  const layout=(buffer,parts)=>{
    // parts: location, size, type, stride, offset, divisor
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    for(const [at,size,type,stride,offset,divisor=0] of parts){
      gl.enableVertexAttribArray(at)
      gl.vertexAttribPointer(at,size,type,false,stride,offset)
      gl.vertexAttribDivisor(at,divisor)
    }
  }
  const store=(data,usage=gl.STATIC_DRAW)=>{
    const buffer=gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    gl.bufferData(gl.ARRAY_BUFFER,data,usage)
    return buffer
  }
  const plain=buffer=>{
    const vao=gl.createVertexArray()
    gl.bindVertexArray(vao)
    layout(buffer,[[0,4,gl.FLOAT,0,0]])
    return vao
  }
  const lensBuffer=gl.createBuffer(), lit=plain(lensBuffer)
  // Copies of one mesh. rows is refilled per frame for cars and people.
  const batch=(mesh,vertices)=>{
    const vao=gl.createVertexArray(), rowBuffer=gl.createBuffer()
    gl.bindVertexArray(vao)
    mesh()
    layout(rowBuffer,[[3,4,gl.FLOAT,32,0,1],[4,4,gl.FLOAT,32,16,1]])
    return {vao,rowBuffer,vertices,copies:0,set(list){
      this.copies=list.length/8
      gl.bindBuffer(gl.ARRAY_BUFFER,rowBuffer)
      gl.bufferData(gl.ARRAY_BUFFER,list,gl.DYNAMIC_DRAW)
    }}
  }
  // Returns a maker, so that every tile can have its own copies of one shared mesh.
  const shape=kind=>{
    const vertices=e.form(kind,...mould)
    const buffer=store(floats(mould,vertices*9).slice())
    return ()=>batch(()=>layout(buffer,[[0,3,gl.FLOAT,36,0],[1,3,gl.FLOAT,36,12],[2,3,gl.FLOAT,36,24]]),vertices)
  }
  const prototype=kind=>shape(kind)()
  const pick=(n,test)=>{
    const all=floats(rows,n*8), list=[]
    for(let i=0;i<n;i++) if(test(all[i*8+6],all[i*8+7])) list.push(...all.subarray(i*8,i*8+8))
    return new Float32Array(list)
  }
  const species=[0,1,2,10].map(shape), distant=[20,21].map(shape), clipped=shape(8)
  const crates=prototype(7)
  crates.set(floats(rows,e.produce(...rows)*8).slice())
  const beds=prototype(7)
  beds.set(floats(rows,e.blooms(...rows)*8).slice())
  const wheels=prototype(9)
  // Body style by seed: mostly hatchbacks and estates, some SUVs and vans.
  const styles=[0,1,0,2,1,0,2,3,1,0,2]
  const style=seed=>styles[Math.floor(seed)%11]
  // Four body styles near the lens and four simpler ones further away.
  const cars=[3,4,5,6,13,14,15,16].map(prototype)
  // Builds one tile and adds it to the model.
  async function raise(tile,raw){
    raw??=await load(tile.data,true)
    const photo=await picture('ortho',tile.photo,'image/jpeg')
    const records=survey(raw), home=tile.at[0]===0 && tile.at[1]===0?1:0
    const count=e.mesh(...records,...city,...tile.at)
    if(count*4>city[1]) throw Error('City buffer is too small')
    const vao=plain(store(floats(city,count*4)))
    const planted=e.plants(...records,...rows)
    const trees=species.map((make,kind)=>[make,distant[kind]].filter(Boolean).map(make=>{
      const tree=make()
      tree.set(pick(planted,(seed,k)=>k===kind))
      return tree
    }))
    const greens=clipped()
    greens.set(floats(rows,e.hedges(...records,...rows,home)*8).slice())
    const parked=floats(rows,e.parked(...records,...rows,home)*8).slice()
    standing.push({...tile,raw,photo,count,vao,parked,plants:[...trees,[greens]],x:tile.at[0]*440,z:tile.at[1]*440})
    measure()
  }
  await raise(tiles[0],raw)
  function park(moving){
    const lists=cars.map(()=>[]), eye=[matrices[51],matrices[52],matrices[53]]
    for(const all of [...standing.map(t=>t.parked),moving]) for(let i=0;i<all.length;i+=8){
      const far=Math.hypot(all[i]-eye[0],all[i+1]-eye[1],all[i+2]-eye[2])>75
      lists[style(all[i+6])+(far?4:0)].push(...all.subarray(i,i+8))
    }
    cars.forEach((car,k)=>car.set(new Float32Array(lists[k])))
  }
  // Baked figures: static rest pose plus a texture of poses.
  const header=new DataView(figures), people=[]
  const widest=4096, poseRows=[]
  for(let i=0,at=4,first=0;i<header.getUint32(0,true);i++){
    const vertices=header.getUint32(at,true), indices=header.getUint32(at+4,true)
    at+=8
    const rest=store(new Int16Array(figures,at,vertices*4)); at+=vertices*8
    const order=new Uint16Array(figures,at,indices); at+=indices*2+(indices%2)*2
    const figure=batch(()=>{
      layout(rest,[[0,4,gl.SHORT,0,0]])
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,order,gl.STATIC_DRAW)
    },vertices)
    people.push(Object.assign(figure,{indices,first}))
    poseRows.push([first,vertices,new Int16Array(figures,at,vertices*4*36)])
    at+=vertices*8*36
    first+=36
  }
  gl.activeTexture(gl.TEXTURE0+units.poses)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16I,widest,poseRows.length*36)
  for(const [first,vertices,poses] of poseRows) gl.texSubImage2D(gl.TEXTURE_2D,0,0,first,vertices,36,gl.RGBA_INTEGER,gl.SHORT,poses)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
  gl.activeTexture(gl.TEXTURE0)
  gl.enable(gl.DEPTH_TEST)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  let drawn=0
  const copies=(b)=>{
    if(!b.copies) return
    gl.bindVertexArray(b.vao)
    if(b.indices) gl.drawElementsInstanced(gl.TRIANGLES,b.indices,gl.UNSIGNED_SHORT,0,b.copies)
    else gl.drawArraysInstanced(gl.TRIANGLES,0,b.vertices,b.copies)
    drawn+=(b.indices??b.vertices)/3*b.copies
  }
  let glowing=0
  // Is any part of a tile, trees included, in front of this projection?
  const visible=(m,{x,z})=>{
    const beyond=[0,0,0,0]
    for(let k=0;k<8;k++){
      const p=[x+(k&1?226:-226),k&2?36:-18,z+(k&4?226:-226),1], [a,b,,w]=[0,1,2,3].map(r=>p.reduce((sum,v,c)=>sum+v*m[c*4+r],0))
      ;[a>w,a<-w,b>w,b<-w].forEach((out,side)=>beyond[side]+=out)
    }
    return beyond.every(n=>n<8)
  }
  // One pass over the scene from the given projection.
  function scene(matrix,shadow){
    const seen=standing.filter(tile=>visible(matrix,tile))
    drawn=glowing/3
    each(at=>{gl.uniformMatrix4fv(at('camera'),false,matrix);gl.uniform1i(at('shadowPass'),shadow?1:0)})
    gl.useProgram(programs.city.program)
    const blocks=()=>{
      for(const tile of seen){
        gl.uniform2f(programs.city.at('tile'),tile.x,tile.z)
        if(!shadow) show('ortho',tile.photo)
        gl.bindVertexArray(tile.vao)
        gl.drawArrays(gl.TRIANGLES,0,tile.count)
      }
    }
    if(!shadow){
      // Depth first: the costly shader then runs once per pixel, not for walls behind walls.
      const {at}=programs.city
      gl.uniform1i(at('prepass'),1)
      gl.uniform1i(at('shadowPass'),1)
      gl.colorMask(false,false,false,false)
      blocks()
      gl.colorMask(true,true,true,true)
      gl.uniform1i(at('prepass'),0)
      gl.uniform1i(at('shadowPass'),0)
      gl.depthFunc(gl.LEQUAL)
    }
    blocks()
    gl.depthFunc(gl.LESS)
    for(const tile of seen) drawn+=tile.count/3
    if(!shadow){
      gl.uniform2f(programs.city.at('tile'),0,0)
      gl.bindVertexArray(lit)
      gl.drawArrays(gl.TRIANGLES,0,glowing)
    }
    const {program,at}=programs.model
    gl.useProgram(program)
    gl.uniform1i(at('vehicle'),0)
    for(const tile of seen){
      // Seen from further away than this, simpler crowns look the same.
      const away=Math.hypot(Math.max(0,Math.abs(matrices[51]-tile.x)-220),matrices[52],Math.max(0,Math.abs(matrices[53]-tile.z)-220))
      for(const [near,far] of tile.plants) copies(far && away>170?far:near)
    }
    if(matrices[34]<420){copies(crates);copies(beds)}
    gl.uniform1i(at('vehicle'),1)
    // Spokes and fruit are smaller than a pixel in the overview.
    if(matrices[34]<420) copies(wheels)
    cars.forEach((car,k)=>{gl.uniform1i(at('shape'),k%4);copies(car)})
    gl.useProgram(programs.figure.program)
    for(const figure of people){gl.uniform1i(programs.figure.at('first'),figure.first);copies(figure)}
  }
  const size=matchMedia('(pointer: coarse)').matches?2048:3072
  const depth=gl.createTexture(), target=gl.createFramebuffer()
  gl.bindTexture(gl.TEXTURE_2D,depth)
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,size,size)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.bindFramebuffer(gl.FRAMEBUFFER,target)
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0)
  gl.drawBuffers([gl.NONE])
  gl.readBuffer(gl.NONE)
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error('No shadow framebuffer')
  // The scene is drawn in linear light with soft edges, then shaded and "photographed".
  if(!gl.getExtension('EXT_color_buffer_float')) gl.getExtension('EXT_color_buffer_half_float')
  gl.getExtension('OES_texture_float_linear')
  const coarse=matchMedia('(pointer: coarse)').matches
  const drawing=gl.createFramebuffer(), colours=gl.createRenderbuffer(), depths=gl.createRenderbuffer()
  let shots=[], distance=null, wide=0, high=0
  const surface=(internal,filter,levels)=>{
    const texture=gl.createTexture()
    gl.activeTexture(gl.TEXTURE0+units.scene)
    gl.bindTexture(gl.TEXTURE_2D,texture)
    gl.texStorage2D(gl.TEXTURE_2D,levels,internal,wide,high)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,levels>1?gl.LINEAR:gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    return texture
  }
  const framed=(texture,depth)=>{
    const buffer=gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER,buffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0)
    if(depth) gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0)
    return buffer
  }
  function darkroom(){
    for(const s of shots){gl.deleteTexture(s.raw);gl.deleteTexture(s.done);gl.deleteFramebuffer(s.resolve);gl.deleteFramebuffer(s.shade)}
    if(distance) gl.deleteTexture(distance)
    wide=canvas.width;high=canvas.height
    gl.bindFramebuffer(gl.FRAMEBUFFER,drawing)
    gl.bindRenderbuffer(gl.RENDERBUFFER,colours)
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER,4,gl.RGBA16F,wide,high)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,colours)
    gl.bindRenderbuffer(gl.RENDERBUFFER,depths)
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER,4,gl.DEPTH_COMPONENT24,wide,high)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depths)
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error('This model requires half-float rendering.')
    distance=surface(gl.DEPTH_COMPONENT24,gl.NEAREST,1)
    const levels=Math.floor(Math.log2(Math.max(wide,high)))+1
    shots=[0,1].map(()=>{
      const raw=surface(gl.RGBA16F,gl.NEAREST,1), done=surface(gl.RGBA16F,gl.LINEAR_MIPMAP_LINEAR,levels)
      return {raw,done,resolve:framed(raw,distance),shade:framed(done)}
    })
  }
  const show=(unit,texture)=>{gl.activeTexture(gl.TEXTURE0+units[unit]);gl.bindTexture(gl.TEXTURE_2D,texture)}
  const cover=()=>{gl.bindVertexArray(standing[0].vao);gl.drawArrays(gl.TRIANGLES,0,3)}

  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches
  const state4=[...state,...walls]
  // former lighting fades out over a few seconds, like the hall lights going down.
  let mode=0, former=0, fade=0, running=!calm, cycling=false, since=0
  let last=0, time=0, frames=0, sample=0, pending=0
  const aspect=()=>canvas.width/canvas.height
  function request(){pending ||= requestAnimationFrame(render)}
  function look(action,x=0,y=0,dt=0){
    e.view(...state4,aspect(),dt,action,x,y,mode)
    request()
  }
  function touch(kind,x,y,u=0,v=0){
    e.touch(...state4,aspect(),kind,x,y,u,v,mode)
    request()
  }
  // Zoom and keys carry on for a moment instead of jumping.
  const zoom={left:0,x:0,y:0}
  const held=new Set()
  const moves={KeyW:[0,1],KeyS:[0,-1],KeyA:[-1,0],KeyD:[1,0]}, turns={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}
  const flying=()=>matrices[38]>0
  let shaded='', skipped=false
  function photograph(lighting,shot){
    const light=matrices.subarray(16,32)
    each(at=>{
      gl.uniformMatrix4fv(at('sun'),false,light)
      gl.uniform1i(at('mode'),lighting)
      gl.uniform1f(at('clock'),time)
      gl.uniform1f(at('reach'),matrices[48])
      gl.uniform3f(at('eye'),matrices[51],matrices[52],matrices[53])
    })
    // With a resting camera, moving shadows at half the frame rate look the same.
    const key=lighting+':'+light.join()
    if(!running || key!==shaded || (skipped=!skipped)===false){
      shaded=key
      skipped=false
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D,null)
      gl.bindFramebuffer(gl.FRAMEBUFFER,target)
      gl.viewport(0,0,size,size)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      scene(light,true)
    }
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D,depth)
    gl.bindFramebuffer(gl.FRAMEBUFFER,drawing)
    gl.viewport(0,0,wide,high)
    gl.clearColor(0,0,0,1)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    gl.useProgram(programs.sky.program)
    gl.uniform4f(programs.sky.at('lens'),matrices[32],-(matrices[33]+matrices[54]),focal,aspect())
    gl.disable(gl.DEPTH_TEST)
    cover()
    gl.enable(gl.DEPTH_TEST)
    scene(matrices.subarray(0,16),false)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,drawing)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,shot.resolve)
    gl.blitFramebuffer(0,0,wide,high,0,0,wide,high,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    gl.bindFramebuffer(gl.FRAMEBUFFER,shot.shade)
    show('scene',shot.raw)
    show('distance',distance)
    gl.useProgram(contact.program)
    gl.uniform4f(contact.at('lens'),matrices[55],matrices[56],focal,aspect())
    cover()
    show('scene',shot.done)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.enable(gl.DEPTH_TEST)
    gl.enable(gl.BLEND)
  }
  const focal=3.7320508, exposures=[.54,.72,1.75]
  function render(now){
    // Camera calls below must not queue a second frame.
    pending=-1
    const step=last ? Math.min(.05,(now-last)/1000):0
    const dt=running ? step:0
    last=now
    time+=dt
    if(cycling && running && (since+=step)>26) setMode((mode+1)%3)
    if(Math.abs(zoom.left)>.0004){
      const part=calm?zoom.left:zoom.left*Math.min(1,step*11)
      zoom.left-=part
      touch(1,zoom.x,zoom.y,Math.exp(part))
    }else zoom.left=0
    for(const code of held){
      const go=moves[code], turn=turns[code]
      if(go) touch(0,0,0,-go[0]*step*.9/aspect(),-go[1]*step*.9)
      if(turn) look(1,-turn[0]*step*.45,turn[1]*step*.35)
    }
    look(4,calm?1:0,0,running||flying()?Math.max(step,flying()?.001:0):0)
    park(floats(rows,e.cars(...rows,time)*8))
    const walking=e.people(...rows,time)
    people.forEach((figure,kind)=>figure.set(pick(walking,(seed,k)=>k===kind)))
    wheels.set(floats(rows,e.bikes(...rows,time)*8).slice())
    glowing=e.signals(...lenses,time)
    gl.bindBuffer(gl.ARRAY_BUFFER,lensBuffer)
    gl.bufferData(gl.ARRAY_BUFFER,floats(lenses,glowing*4),gl.STREAM_DRAW)
    if(fade>0){
      fade=Math.max(0,fade-step/2.8)
      e.view(...state4,aspect(),0,3,0,0,former)
      photograph(former,shots[1])
      e.view(...state4,aspect(),0,3,0,0,mode)
    }
    photograph(mode,shots[0])
    gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    show('scene',shots[0].done)
    show('former',shots[1].done)
    show('distance',distance)
    gl.useProgram(post.program)
    gl.uniform4f(post.at('lens'),matrices[55],matrices[56],focal,aspect())
    gl.uniform1f(post.at('focus'),matrices[34])
    // A hint of miniature blur in the overview only. Everything is sharp once you zoom in.
    gl.uniform1f(post.at('aperture'),.007*Math.max(0,Math.min(1,(matrices[34]-250)/400)))
    gl.uniform1f(post.at('change'),fade*fade*(3-2*fade))
    gl.uniform2f(post.at('exposure'),exposures[mode],exposures[former])
    gl.uniform1i(post.at('taps'),coarse?16:30)
    cover()
    gl.enable(gl.DEPTH_TEST)
    gl.enable(gl.BLEND)
    if(!frames) $('#stats').textContent=Math.round(drawn).toLocaleString('en-US')+' triangles'
    frames++
    if(now-sample>=1000){
      const fps=Math.round(frames*1000/(now-sample))
      $('#fps').textContent=running?fps:'–'
      // Slower devices get a coarser picture instead of a jerky one.
      slow=running && now-sample<2000 && fps<45?slow+1:0
      if(slow>2 && sharpness>.75){sharpness*=.87;slow=0;resize()}
      // Back to full sharpness after a calm stretch, at most twice so it cannot flicker.
      steady=running && fps>57?steady+1:0
      if(steady>8 && sharpness<1 && restored<2){sharpness=1;restored++;steady=0;resize()}
      sample=now
      frames=0
    }
    pending=0
    if(running || fade>0 || zoom.left || held.size || flying()) request()
    else last=0
  }
  let sharpness=1, slow=0, steady=0, restored=0
  function resize(){
    const ratio=Math.min(coarse?1.5:2,devicePixelRatio)*sharpness
    canvas.width=Math.max(1,Math.round(canvas.clientWidth*ratio))
    canvas.height=Math.max(1,Math.round(canvas.clientHeight*ratio))
    darkroom()
    request()
  }
  window.onresize=resize
  resize()
  look(0)
  const pointers=new Map()
  const ndc=(x,y)=>{
    const r=canvas.getBoundingClientRect()
    return [(x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2]
  }
  canvas.oncontextmenu=ev=>ev.preventDefault()
  canvas.onpointerdown=ev=>{
    canvas.setPointerCapture(ev.pointerId)
    pointers.set(ev.pointerId,ev)
    zoom.left=0
  }
  canvas.onlostpointercapture=ev=>pointers.delete(ev.pointerId)
  canvas.onpointermove=ev=>{
    const old=pointers.get(ev.pointerId)
    if(!old) return
    pointers.set(ev.pointerId,ev)
    const other=[...pointers.values()].find(p=>p.pointerId!==ev.pointerId)
    const h=canvas.clientHeight
    if(other){
      // Two fingers: pinch to zoom, twist to turn, slide up or down to tilt.
      const from=[old.clientX-other.clientX,old.clientY-other.clientY], to=[ev.clientX-other.clientX,ev.clientY-other.clientY]
      const middle=ndc((ev.clientX+other.clientX)/2,(ev.clientY+other.clientY)/2)
      const twist=Math.atan2(from[0]*to[1]-from[1]*to[0],from[0]*to[0]+from[1]*to[1])
      look(1,twist/3.4,(ev.clientY-old.clientY)/h*.5)
      touch(1,...middle,Math.max(1,Math.hypot(...from))/Math.max(1,Math.hypot(...to)))
      return
    }
    // Drag holds the ground under the pointer. Right button or Shift turns the model.
    if(ev.shiftKey || ev.buttons&2) look(1,(ev.clientX-old.clientX)/h,(ev.clientY-old.clientY)/h)
    else touch(0,...ndc(old.clientX,old.clientY),...ndc(ev.clientX,ev.clientY))
  }
  canvas.onwheel=ev=>{
    ev.preventDefault()
    const lines=ev.deltaMode===1?16:1
    ;[zoom.x,zoom.y]=ndc(ev.clientX,ev.clientY)
    // A pinch on a trackpad arrives as a wheel with Ctrl and small steps.
    zoom.left+=Math.max(-.5,Math.min(.5,ev.deltaY*lines*(ev.ctrlKey?.012:.0022)))
    request()
  }
  canvas.ondblclick=ev=>touch(2,...ndc(ev.clientX,ev.clientY))
  canvas.onkeydown=ev=>{
    if(ev.metaKey||ev.ctrlKey||ev.altKey) return
    if(moves[ev.code]||turns[ev.code]){ev.preventDefault();held.add(ev.code);request()}
    if('+=-'.includes(ev.key)){ev.preventDefault();zoom.x=zoom.y=0;zoom.left+=ev.key==='-'?.35:-.35;request()}
  }
  onkeyup=ev=>held.delete(ev.code)
  onblur=()=>held.clear()
  const modes=document.querySelectorAll('[data-mode]')
  function setMode(next){
    since=0
    if(next===mode) return
    former=mode
    mode=next
    fade=calm?0:1
    document.body.dataset.mode=mode
    for(const el of modes) el.setAttribute('aria-pressed',String(Number(el.dataset.mode)===mode))
    request()
  }
  for(const b of modes) b.onclick=()=>{cycle(false);setMode(Number(b.dataset.mode))}
  function cycle(on){
    cycling=on
    since=on?99:0
    $('#cycle').setAttribute('aria-pressed',String(on))
    if(on && !running){running=true;playback()}
    request()
  }
  $('#cycle').onclick=()=>cycle(!cycling)
  function playback(){
    const b=$('#play')
    b.title=running?'Pause animation':'Play animation'
    b.setAttribute('aria-label',b.title)
    b.querySelector('path').setAttribute('d',running?'M8 5v14M16 5v14':'M6 4l13 8L6 20Z')
    if(!running) $('#fps').textContent='–'
    frames=0
    sample=performance.now()
    request()
  }
  $('#play').onclick=()=>{running=!running;playback()}
  const fly=id=>{zoom.left=0;look(id,calm?1:0);if(calm) look(4,1)}
  for(const button of document.querySelectorAll('[data-view]')) button.onclick=()=>fly(Number(button.dataset.view))
  $('#reset').onclick=()=>fly(7)
  $('.hint').textContent=coarse?'Drag to move · Pinch to zoom · Twist to turn':'Scroll to zoom · Drag to move · Right-drag to turn · Double-click to fly closer'
  const place={'#rathaus':5,'#market':6,'#junction':11}[location.hash]
  if(place) fly(place)
  playback()
  for(const tile of tiles.slice(1)){
    // Without its data a tile is left out and the model ends where it did before.
    try{await raise(tile)}catch(err){console.warn('Map tile '+tile.at+' is missing.',err);continue}
    // Nobody has touched the camera yet: step back to show the larger model.
    if(!place && matrices[37]>0){fly(7);if(!calm) matrices[37]=1}
    request()
  }
  const [left,top,right,bottom]=extent(standing)
  $('header p').textContent=`Model of the town centre · ${right-left} × ${bottom-top} m`
  document.body.dataset.tiles=standing.length
}
start().catch(err=>{$('#error').textContent=err.message;console.error(err)})
