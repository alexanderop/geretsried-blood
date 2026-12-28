// Runs the weather of light.glsl on the graphics card and reads it back: over the whole map, across the borders of the
// tiles and around the end of its loop. Then the birds and the smoke, which engine/weather.blood works out.
import {chromium} from '@playwright/test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {extent} from './host/extent.js'

const read=name=>readFileSync(new URL('./'+name,import.meta.url)), names=JSON.parse(read('names.json')), tiles=JSON.parse(read('tiles.json'))
const {loop,flock:reach}=names.weather, HALF=names.tile/2, [west,north,east,south]=extent(tiles), SIDE=512

// ---- Wind and clouds ----
// Draws one value per pixel: strength of the wind, cover of clouds, the share of the sun that is left, and how far things bend.
function prepare([light,numbers,side]){
  const gl=document.createElement('canvas').getContext('webgl2'), program=gl.createProgram()
  gl.getExtension('EXT_color_buffer_float')
  const fragment=`out vec4 color;
uniform vec4 patch_; // west, north, metres per pixel
void main(){
  vec2 at=patch_.xy+(gl_FragCoord.xy-.5)*patch_.z;
  float blow=wind(at,air);
  overcast=clouds(at,air);
  color=vec4(blow,overcast,sunlight().r/sunshine().r,length(sway(at,blow,air)));
}`
  const corners='#version 300 es\nout float lift;\nvoid main(){lift=0.;gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}'
  for(const [type,text] of [[gl.VERTEX_SHADER,corners],[gl.FRAGMENT_SHADER,(light+fragment).replace('\n','\n'+numbers)]]){
    const shader=gl.createShader(type)
    gl.shaderSource(shader,text)
    gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program,shader)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  // Every sampler needs a unit of its own, even if nothing is read from it.
  ;['sky','materials','field','glow','depth','terrain'].forEach((name,k)=>gl.uniform1i(gl.getUniformLocation(program,name),k+1))
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,side,side)
  gl.bindFramebuffer(gl.FRAMEBUFFER,gl.createFramebuffer())
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,gl.getParameter(gl.TEXTURE_BINDING_2D),0)
  gl.viewport(0,0,side,side)
  const at=name=>gl.getUniformLocation(program,name), pixels=new Float32Array(side*side*4)
  window.weather=(x,z,step,air,mode)=>{
    gl.uniform4f(at('patch_'),x,z,step,0)
    gl.uniform1f(at('air'),air)
    gl.uniform1i(at('mode'),mode)
    gl.drawArrays(gl.TRIANGLES,0,3)
    gl.readPixels(0,0,side,side,gl.RGBA,gl.FLOAT,pixels)
    const error=gl.getError()
    if(error) throw Error('WebGL error '+error)
    return btoa(new Uint8Array(pixels.buffer).reduce((text,byte)=>text+String.fromCharCode(byte),''))
  }
}
const browser=await chromium.launch({args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']})
try{
  const page=await browser.newPage()
  await page.evaluate(prepare,[String(read('light.glsl')),String(read('names.glsl')),SIDE])
  const map=async(x,z,step,air,mode=0)=>new Float32Array(new Uint8Array(Buffer.from(await page.evaluate(all=>window.weather(...all),[x,z,step,air,mode]),'base64')).buffer)
  const range=(list,k)=>{let low=Infinity,high=-Infinity,sum=0;for(let i=k;i<list.length;i+=4){low=Math.min(low,list[i]);high=Math.max(high,list[i]);sum+=list[i]}return [low,high,sum*4/list.length]}
  const apart=(a,b,k)=>{let most=0;for(let i=k;i<a.length;i+=4) most=Math.max(most,Math.abs(a[i]-b[i]));return most}
  // The largest step from one pixel to the next, to the east and to the south.
  const step=(list,k)=>{let most=0;for(let j=1;j<SIDE;j++) for(let i=1;i<SIDE;i++){const n=(j*SIDE+i)*4+k;most=Math.max(most,Math.abs(list[n]-list[n-4]),Math.abs(list[n]-list[n-SIDE*4]))}return most}

  const wide=Math.max(east-west,south-north)/SIDE
  for(const air of [0,100,1799.5,3571]){
    const [day,dusk,night]=await Promise.all([0,1,2].map(mode=>map(west,north,wide,air,mode)))
    const wind=range(day,0), cloud=range(day,1), sun=range(day,2)
    assert.ok(wind[0]>=0 && wind[1]<=1 && wind[1]>.8 && wind[2]>.2 && wind[2]<.6,'wind '+wind)
    assert.ok(cloud[0]===0 && cloud[1]>.95 && cloud[2]>.2 && cloud[2]<.6,'clouds '+cloud)
    assert.ok(sun[0]>=.6499 && sun[0]<.67 && sun[1]===1,'A cloud takes at most 35 % of the sun, not '+sun)
    assert.ok(range(dusk,2)[0]>.8 && range(dusk,2)[0]<.9,'Shadows of clouds are weaker at dusk')
    assert.equal(range(night,2)[0],1,'There are none at night')
    if(!air) console.log('Weather: wind',wind.map(v=>v.toFixed(2)).join(' to '),'clouds',cloud.map(v=>v.toFixed(2)).join(' to '),'(lowest, highest, mean)')
  }
  // One value per metre over the corners where four tiles meet: no line anywhere, so none on a border.
  for(const [column,row] of [[0,0],[-10,-7],[8,7],[2,-3]]) for(const air of [12,3599.9]){
    const list=await map((column+.5)*names.tile-SIDE/2,(row+.5)*names.tile-SIDE/2,1,air)
    assert.ok(step(list,0)<.09 && step(list,1)<.04,`The weather has an edge near tile ${column},${row}: ${step(list,0)}, ${step(list,1)}`)
  }
  // The loop ends as it began, and in one sixtieth of a second nothing jumps, also at the end.
  const [first,last]=await Promise.all([map(west,north,wide,0),map(west,north,wide,loop)])
  for(const k of [0,1,3]) assert.ok(apart(first,last,k)<.004,'The weather jumps when its clock starts again')
  for(const t of [0,1234.5,loop-1/60]){
    const [a,b]=await Promise.all([map(west,north,wide,t),map(west,north,wide,(t+1/60)%loop)])
    for(const k of [0,1,3]) assert.ok(apart(a,b,k)<.04,'The weather jumps at '+t)
  }
  // It moves downwind: ten seconds later the clouds are 65 m further, and nowhere better explained by standing still.
  const [now,later,moved]=await Promise.all([map(west,north,wide,500),map(west,north,wide,510),map(west+.9397*65,north-.342*65,wide,510)])
  assert.ok(apart(now,moved,1)<.12 && apart(now,later,1)>.25,'Clouds should drift with the wind')
}finally{await browser.close()}

// ---- Birds and smoke ----
const {instance:{exports:e}}=await WebAssembly.instantiate(read('city.wasm'))
e.__wasm_call_ctors?.()
// All memory first: growing it later would detach the views.
const size=65536, heights=read('heights.bin'), [out,input,relief]=[size*4,4*512*1024,heights.length].map(bytes=>e.blood_alloc(bytes,16)), rows=new Float32Array(e.memory.buffer,out,size)
new Uint8Array(e.memory.buffer,relief,heights.length).set(heights)
const take=count=>Array.from({length:count},(_,i)=>Array.from(rows.subarray(i*8,i*8+8)))
const birds=(flock,air)=>take(e.birds(out,size,air,...flock))
const flocks=tiles.filter(t=>t.flock), records=tile=>{const raw=read(tile.data);return new Float32Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length))}
assert.ok(tiles[0].flock,'The centre has its own birds, also in the single file')
assert.ok(flocks.some(t=>t.flock[4]===0) && flocks.some(t=>t.flock[4]===1),'There should be birds above the town and above the rivers')
const seeds=new Set
for(const tile of flocks){
  const {at:[column,row],flock}=tile, [x,z,,count]=flock, list=records(tile), things=[]
  assert.ok(Math.max(Math.abs(x-column*names.tile),Math.abs(z-row*names.tile))+reach<HALF,'A flock leaves its tile')
  // Everything that stands below the circle, straight from the survey.
  let floor=0
  for(let i=0;i<list.length;i+=10){
    if(list[i]===names.records.floor) floor=list[i+1]
    if(list[i]===names.records.tree) things.push([list[i+1],list[i+2],e.altitude(relief,heights.length/4,list[i+1],list[i+2])+list[i+3]])
    if(list[i]>=1 && list[i]<2) for(const k of [1,4,7]) things.push([list[i+k],list[i+k+2],floor+list[i+k+1]])
  }
  const top=Math.max(...things.filter(([a,b])=>Math.hypot(a-x,b-z)<reach).map(([,,h])=>h),-99)
  for(let air=0;air<loop;air+=61.3){
    const some=birds(flock,air)
    assert.equal(some.length,count)
    for(const [a,y,b,u,v,effort] of some) assert.ok(y>top+6 && Math.hypot(a-x,b-z)<reach && Math.abs(Math.hypot(u,v)-1)<1e-3 && effort>=0 && effort<=1,`A bird over ${column},${row} flies too low or too far`)
  }
  assert.deepEqual(birds(flock,77),birds(flock,77))
  for(const bird of birds(flock,0)) seeds.add(bird[6])
}
assert.equal(seeds.size,flocks.reduce((sum,t)=>sum+t.flock[3],0),'Every bird has its own number')
// However the camera stands, no more than 60 are close enough to be drawn (FLIGHT in host/levels.js).
const flight=Number(/FLIGHT=(\d+)/.exec(read('host/levels.js'))[1]), aloft=flocks.flatMap(t=>birds(t.flock,300))
let most=0
for(let x=west;x<=east;x+=40) for(let z=north;z<=south;z+=40) most=Math.max(most,aloft.filter(([a,,b])=>Math.hypot(a-x,b-z)<flight).length)
assert.ok(most<=60,most+' birds could be in view')

let houses=0, smoking=0
for(const tile of tiles){
  const list=records(tile), [column,row]=tile.at, tops=new Set
  new Float32Array(e.memory.buffer,input,list.length).set(list)
  let floor=0
  // Houses are higher than 4.5 m; anything lower is a garage or a shed.
  let high=0
  const close=()=>{if(high>4.5) houses++;high=0}
  for(let i=0;i<list.length;i+=10){
    if(list[i]===names.records.floor){close();floor=list[i+1]}
    if(list[i]>=1 && list[i]<2) high=Math.max(high,list[i+2],list[i+5],list[i+8])
    if(list[i]===names.records.chimney) tops.add([list[i+1],floor+list[i+2]+.78,list[i+3]].map(v=>v.toFixed(2)).join())
  }
  close()
  for(const [x,y,z] of take(e.smoke(input,list.length,out,size,column,row))){
    smoking++
    assert.ok(tops.has([x,y,z].map(v=>v.toFixed(2)).join()),'Smoke without a chimney')
    assert.ok(Math.max(Math.abs(x-column*names.tile),Math.abs(z-row*names.tile))<=HALF)
  }
}
console.log('Birds:',seeds.size,'in',flocks.length,'flocks, at most',most,'within',flight,'m. Smoke:',smoking,'of',houses,'houses, one in',(houses/smoking).toFixed(1))
assert.ok(houses/smoking>6 && houses/smoking<10,'About one house in eight should have smoke')
