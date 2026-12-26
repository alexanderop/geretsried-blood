// Draws the world: shadow map, scene in linear light, contact shade, then the final picture.
import {TILE} from './names.js'
import {canvas,gl,coarse,show} from './gpu.js'
import {FOCAL,FADES,NEVER,metres,distanceTo} from './levels.js'

const EXPOSURES=[.54,.72,1.75]

// Is any part of a tile, trees included, in front of this projection?
function visible(m,{x,z,low,high}){
  const beyond=[0,0,0,0], reach=TILE/2+6
  for(let k=0;k<8;k++){
    const p=[x+(k&1?reach:-reach),k&2?high+36:low-18,z+(k&4?reach:-reach),1], [a,b,,w]=[0,1,2,3].map(r=>p.reduce((sum,v,c)=>sum+v*m[c*4+r],0))
    ;[a>w,a<-w,b>w,b<-w].forEach((out,side)=>beyond[side]+=out)
  }
  return beyond.every(n=>n<8)
}

export function createRenderer(programs,world,camera){
  const aspect=()=>canvas.width/canvas.height
  let triangles=0
  gl.enable(gl.DEPTH_TEST)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)

  // Draws the versions of one mesh, each between its own distances.
  const copies=(batches,at)=>{
    for(const b of batches){
      if(!b.copies) continue
      gl.uniform4f(at('span'),...b.span)
      gl.bindVertexArray(b.vao)
      if(b.indices) gl.drawElementsInstanced(gl.TRIANGLES,b.indices,gl.UNSIGNED_SHORT,0,b.copies)
      else gl.drawArraysInstanced(gl.TRIANGLES,0,b.vertices,b.copies)
      triangles+=(b.indices??b.vertices)/3*b.copies
    }
  }
  // One pass over the scene from the given projection.
  function scene(matrix,shadow){
    const seen=world.tiles.filter(tile=>visible(matrix,tile)), {lenses}=world
    triangles=lenses.count/3
    programs.each(at=>{gl.uniformMatrix4fv(at('camera'),false,matrix);gl.uniform1i(at('shadowPass'),shadow?1:0)})
    const {city,model,figure:body}=programs
    // The mesh of a tile runs from coarse to fine. The finer parts are drawn until they have faded out.
    const grades=[NEVER,metres(FADES.PARTS),metres(FADES.TRIM)]
    gl.useProgram(city.program)
    const blocks=count=>{
      for(const tile of seen){
        const away=distanceTo(camera,tile,TILE/2)
        gl.uniform2f(city.at('tile'),tile.x,tile.z)
        if(!shadow){show('ortho',tile.photo);show('cover',tile.ground);gl.uniform1f(city.at('shrunk'),tile.shrunk)}
        gl.bindVertexArray(tile.vao)
        grades.forEach((fade,k)=>{
          const start=k?tile.ends[k-1]:0, vertices=tile.ends[k]-start
          if(away>=fade[1] || !vertices) return
          gl.uniform4f(city.at('span'),0,0,...fade)
          gl.drawArrays(gl.TRIANGLES,start,vertices)
          if(count) triangles+=vertices/3
        })
      }
    }
    if(!shadow){
      // Depth first: the costly shader then runs once per pixel, not for walls behind walls.
      gl.uniform1i(city.at('prepass'),1)
      gl.uniform1i(city.at('shadowPass'),1)
      gl.colorMask(false,false,false,false)
      blocks(false)
      gl.colorMask(true,true,true,true)
      gl.uniform1i(city.at('prepass'),0)
      gl.uniform1i(city.at('shadowPass'),0)
      gl.depthFunc(gl.LEQUAL)
    }
    blocks(true)
    gl.depthFunc(gl.LESS)
    if(!shadow){
      gl.uniform2f(city.at('tile'),0,0)
      gl.uniform4f(city.at('span'),0,0,...NEVER)
      gl.bindVertexArray(lenses.vao)
      gl.drawArrays(gl.TRIANGLES,0,lenses.count)
    }
    gl.useProgram(model.program)
    gl.uniform1i(model.at('vehicle'),0)
    for(const tile of seen){
      for(const {levels} of tile.trees) copies(levels,model.at)
      copies(tile.greens,model.at)
      copies(tile.bushes,model.at)
    }
    copies(world.crates,model.at)
    copies(world.beds,model.at)
    gl.uniform1i(model.at('vehicle'),1)
    copies(world.wheels,model.at)
    world.cars.forEach((levels,style)=>{gl.uniform1i(model.at('shape'),style);copies(levels,model.at)})
    gl.useProgram(body.program)
    for(const levels of world.people){gl.uniform1i(body.at('first'),levels[0].first);copies(levels,body.at)}
  }

  // Blades of grass around the target of the camera. Fewer on phones, none in the overview.
  const across=coarse?110:240, spacing=coarse?.36:.22
  function meadow(){
    if(camera.distance>130) return
    const {grass}=programs, {tuft}=world, x=camera.targetX, z=camera.targetZ, reach=across*spacing/2+TILE/2
    gl.useProgram(grass.program)
    gl.uniform2f(grass.at('middle'),x,z)
    gl.uniform1i(grass.at('across'),across)
    gl.uniform1f(grass.at('spacing'),spacing)
    gl.bindVertexArray(tuft.vao)
    // Blades leave no depth: contact.frag would take every one for a crease and darken it.
    gl.depthMask(false)
    for(const tile of world.tiles){
      if(Math.max(Math.abs(x-tile.x),Math.abs(z-tile.z))>reach) continue
      show('ortho',tile.photo)
      show('cover',tile.ground)
      gl.uniform1f(grass.at('shrunk'),tile.shrunk)
      gl.uniform2f(grass.at('tile'),tile.x,tile.z)
      gl.drawArraysInstanced(gl.TRIANGLES,0,tuft.vertices,across**2)
      triangles+=tuft.vertices/3*across**2
    }
    gl.depthMask(true)
  }

  const size=coarse?2048:3072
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
  const drawing=gl.createFramebuffer(), colours=gl.createRenderbuffer(), depths=gl.createRenderbuffer()
  // shots[0] holds the current lighting, shots[1] the one that fades out.
  let shots=[], distance=null, wide=0, high=0
  const surface=(internal,filter,levels)=>{
    const texture=gl.createTexture()
    show('scene',texture)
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
  // Sharpness scales the pixel count, 1 for full resolution.
  function resize(sharpness){
    const ratio=Math.min(coarse?1.5:2,devicePixelRatio)*sharpness
    canvas.width=Math.max(1,Math.round(canvas.clientWidth*ratio))
    canvas.height=Math.max(1,Math.round(canvas.clientHeight*ratio))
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
  // Any vertex array will do: the corners come from the vertex number.
  const cover=()=>{gl.bindVertexArray(world.tiles[0].vao);gl.drawArrays(gl.TRIANGLES,0,3)}

  let shaded='', skipped=false
  // Draws the world in one lighting into one of the two shots.
  function photograph(lighting,shot,{time,running}){
    const {sun}=camera, {raw,done,resolve,shade}=shots[shot], {sky,contact}=programs
    programs.each(at=>{
      gl.uniformMatrix4fv(at('sun'),false,sun)
      gl.uniform1i(at('mode'),lighting)
      gl.uniform1f(at('clock'),time)
      gl.uniform1f(at('reach'),camera.span)
      gl.uniform3f(at('eye'),camera.eyeX,camera.eyeY,camera.eyeZ)
    })
    // With a resting camera, moving shadows at half the frame rate look the same.
    const key=lighting+':'+sun.join()
    if(!running || key!==shaded || (skipped=!skipped)===false){
      shaded=key
      skipped=false
      show('depth',null)
      gl.bindFramebuffer(gl.FRAMEBUFFER,target)
      gl.viewport(0,0,size,size)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      scene(sun,true)
    }
    show('depth',depth)
    gl.bindFramebuffer(gl.FRAMEBUFFER,drawing)
    gl.viewport(0,0,wide,high)
    gl.clearColor(0,0,0,1)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    gl.useProgram(sky.program)
    gl.uniform4f(sky.at('lens'),camera.heading,-(camera.pitch+camera.lift),FOCAL,aspect())
    gl.disable(gl.DEPTH_TEST)
    cover()
    gl.enable(gl.DEPTH_TEST)
    scene(camera.view,false)
    meadow()
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,drawing)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,resolve)
    gl.blitFramebuffer(0,0,wide,high,0,0,wide,high,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    gl.bindFramebuffer(gl.FRAMEBUFFER,shade)
    show('scene',raw)
    show('distance',distance)
    gl.useProgram(contact.program)
    gl.uniform4f(contact.at('lens'),camera.near,camera.far,FOCAL,aspect())
    cover()
    show('scene',done)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.enable(gl.DEPTH_TEST)
    gl.enable(gl.BLEND)
  }
  // Puts the shots on screen. fade runs from 1, all former lighting, to 0.
  function develop({mode,former,fade}){
    const {post}=programs
    gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    show('scene',shots[0].done)
    show('former',shots[1].done)
    show('distance',distance)
    gl.useProgram(post.program)
    gl.uniform4f(post.at('lens'),camera.near,camera.far,FOCAL,aspect())
    gl.uniform1f(post.at('focus'),camera.distance)
    // A hint of miniature blur in the overview only. Everything is sharp once you zoom in.
    gl.uniform1f(post.at('aperture'),.007*Math.max(0,Math.min(1,(camera.distance-250)/400)))
    gl.uniform1f(post.at('change'),fade*fade*(3-2*fade))
    gl.uniform2f(post.at('exposure'),EXPOSURES[mode],EXPOSURES[former])
    gl.uniform1i(post.at('taps'),coarse?16:30)
    cover()
    gl.enable(gl.DEPTH_TEST)
    gl.enable(gl.BLEND)
  }
  return {resize,photograph,develop,aspect,triangles:()=>Math.round(triangles)}
}
