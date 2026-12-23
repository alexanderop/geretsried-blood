// Browser boundary. Wasm writes packed vertices and camera matrices directly into upload buffers.
const $ = selector => document.querySelector(selector)
const canvas = $('canvas')
const gl = canvas.getContext('webgl2', {antialias:true, alpha:true})
async function load(path, binary=false) {
  const response = await fetch(path)
  if (!response.ok) throw Error(path+' '+response.status)
  return binary ? response.arrayBuffer() : response.text()
}
async function start(){
  if(!gl) throw Error('This model requires WebGL 2.')
  const [wasm,raw,vert,frag] = await Promise.all([
    load('city.wasm',true),load('district.bin',true),load('city.vert'),load('city.frag')
  ])
  const {instance} = await WebAssembly.instantiate(wasm)
  const e = instance.exports
  e.__wasm_call_ctors?.()
  const allocate = length => {
    const ptr=e.blood_alloc(length*4,16)
    if(!ptr) throw Error('Wasm allocation failed')
    return [ptr,length]
  }
  const input=allocate(raw.byteLength/4), city=allocate(2048*1024)
  const traffic=allocate(524288), state=allocate(51)
  const floats = ([ptr,len],count=len) => new Float32Array(e.memory.buffer,ptr,count)
  floats(input).set(new Float32Array(raw))
  const count=e.mesh(...input,...city)
  const field=allocate(512*512/2)
  e.lighting(...input,field[0],field[1]*4)
  const matrices=floats(state)
  const program=gl.createProgram()
  for(const [type,src] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
    const shader=gl.createShader(type)
    gl.shaderSource(shader,src)
    gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program,shader)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const uniform=name=>gl.getUniformLocation(program,name)
  const street=uniform('street')
  const camera=uniform('camera'), sun=uniform('sun'), modeId=uniform('mode')
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,512,512,0,gl.RG,gl.UNSIGNED_BYTE,
    new Uint8Array(e.memory.buffer,field[0],field[1]*4))
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.uniform1i(uniform('field'),1)
  for(const [unit,name,file,type] of [[2,'ortho','aerial.jpg','image/jpeg'],[3,'tower','tower.svg','image/svg+xml'],[4,'signs','signs.svg','image/svg+xml']]){
    const image=new Image()
    image.src=URL.createObjectURL(new Blob([await load(file,true)],{type}))
    await image.decode()
    gl.activeTexture(gl.TEXTURE0+unit)
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.uniform1i(uniform(name),unit)
    URL.revokeObjectURL(image.src)
  }
  const clock=uniform('clock')
  const shadowPass=uniform('shadowPass')
  gl.activeTexture(gl.TEXTURE0)
  const fixed=gl.createBuffer(), moving=gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER,fixed)
  gl.bufferData(gl.ARRAY_BUFFER,floats(city,count*4),gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.enable(gl.DEPTH_TEST)
  const draw=(buffer,n)=>{
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0)
    gl.drawArrays(gl.TRIANGLES,0,n)
  }
  const size=2048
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
  let mode=1, dirty=true, running=!matchMedia('(prefers-reduced-motion: reduce)').matches
  let last=0, time=0, frames=0, sample=0, pending=0
  function request(){pending ||= requestAnimationFrame(render)}
  function inputEvent(action,x=0,y=0,dt=0){
    e.view(...state,canvas.width/canvas.height,dt,action,x,y,mode)
    request()
  }
  function render(now){
    pending=0
    const dt=running && last ? Math.min(.05,(now-last)/1000):0
    last=now
    time+=dt
    e.view(...state,canvas.width/canvas.height,dt,4,0,0,mode)
    const light=matrices.subarray(16,32)
    gl.uniformMatrix4fv(sun,false,light)
    gl.uniform1i(street,matrices[49]>0?1:0)
    if(matrices[49]===2) walk.value=matrices[50]
    gl.uniform1i(modeId,mode)
    gl.uniform1f(clock,time)
    const dynamic=e.cars(...input,...traffic,time)
    gl.bindBuffer(gl.ARRAY_BUFFER,moving)
    gl.bufferData(gl.ARRAY_BUFFER,floats(traffic,dynamic*4),gl.STREAM_DRAW)
    const marketWalk=matrices[49]===2
    if(dirty || marketWalk){
      gl.uniform1i(shadowPass,1)
      gl.bindTexture(gl.TEXTURE_2D,null)
      gl.bindFramebuffer(gl.FRAMEBUFFER,target)
      gl.viewport(0,0,size,size)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.uniformMatrix4fv(camera,false,light)
      draw(fixed,count)
      if(marketWalk) draw(moving,dynamic)
      gl.uniform1i(shadowPass,0)
      gl.bindFramebuffer(gl.FRAMEBUFFER,null)
      gl.bindTexture(gl.TEXTURE_2D,depth)
      dirty=false
    }
    gl.viewport(0,0,canvas.width,canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    gl.uniformMatrix4fv(camera,false,matrices.subarray(0,16))
    draw(fixed,count)
    draw(moving,dynamic)
    if(!frames) $('#stats').textContent=((count+dynamic)/3).toLocaleString('en-US')+' triangles'
    frames++
    if(now-sample>=1000){
      $('#fps').textContent=running?Math.round(frames*1000/(now-sample)):'–'
      sample=now
      frames=0
    }
    if(running) request()
  }
  function resize(){
    const ratio=Math.min(2,devicePixelRatio)
    canvas.width=canvas.clientWidth*ratio
    canvas.height=canvas.clientHeight*ratio
    request()
  }
  window.onresize=resize
  resize()
  inputEvent(0)
  const pointers=new Map()
  canvas.onpointerdown=ev=>{
    canvas.setPointerCapture(ev.pointerId)
    pointers.set(ev.pointerId,ev)
  }
  canvas.onlostpointercapture=ev=>pointers.delete(ev.pointerId)
  canvas.onpointermove=ev=>{
    const old=pointers.get(ev.pointerId)
    if(!old) return
    pointers.set(ev.pointerId,ev)
    const other=[...pointers.values()].find(p=>p!==ev)
    const h=canvas.clientHeight
    if(other){
      const distance=p=>Math.max(1,Math.hypot(p.clientX-other.clientX,p.clientY-other.clientY))
      inputEvent(3,0,distance(old)/distance(ev)-1)
    }
    inputEvent(other||ev.shiftKey?2:1,(ev.clientX-old.clientX)/h,(ev.clientY-old.clientY)/h)
  }
  canvas.onwheel=ev=>{ev.preventDefault();inputEvent(3,0,Math.sign(ev.deltaY)*.085)}
  canvas.onkeydown=ev=>{
    const key={ArrowLeft:[1,.04],ArrowRight:[1,-.04],ArrowUp:[1,0,.03],ArrowDown:[1,0,-.03],'+':[3,0,-.1],'-':[3,0,.1]}[ev.key]
    if(key){ev.preventDefault();inputEvent(...key)}
  }
  const modes=document.querySelectorAll('[data-mode]')
  for(const b of modes) b.onclick=()=>{
    document.body.dataset.mode=b.dataset.mode
    mode=Number(b.dataset.mode)
    for(const el of modes) el.setAttribute('aria-pressed',String(el===b))
    dirty=true
    request()
  }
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
  const walk=$('#walk')
  walk.oninput=()=>{
    if(running){running=false;playback()}
    inputEvent(10,Number(walk.value))
  }
  const views=document.querySelectorAll('[data-view]')
  function selectView(id){
    for(const button of views) button.setAttribute('aria-pressed',String(Number(button.dataset.view)===id))
    dirty=true
    document.body.classList.toggle('street',id>=8)
    $('#route').hidden=id!==9
    $('.hint').textContent=id>=8?'Drag to look around · Scroll to zoom':'Drag to orbit · Scroll to zoom · Shift + drag to pan'
    $('header p').textContent=id===9?'Grüner Markt · Simulated walk':id===8?'Karl-Lederer-Platz · Street level':id===5?'Karl-Lederer-Platz · Rathaus':id===6?'Tuesday market · Simulation':'Rathaus district · 440 × 440 m'
    inputEvent(id===7?0:id,running?0:1)
  }
  for(const button of views) button.onclick=()=>selectView(Number(button.dataset.view))
  $('#reset').onclick=()=>selectView(7)
  if(location.hash==='#market'){
    modes[0].click()
    selectView(9)
  }
  if(location.hash==='#street'){
    modes[0].click()
    selectView(8)
  }
  playback()
}
start().catch(err=>{$('#error').textContent=err.message;console.error(err)})
