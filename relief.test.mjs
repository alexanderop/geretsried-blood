// Checks the ground against the survey, and that nothing floats above it or sinks into it.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const read=name=>readFileSync(new URL('./'+name,import.meta.url))
const {instance:{exports:e}}=await WebAssembly.instantiate(read('city.wasm'))
e.__wasm_call_ctors?.()
const allocate=length=>[e.blood_alloc(length*4,16),length]
const view=([ptr,length],count=length)=>new Float32Array(e.memory.buffer,ptr,count)
const fill=(block,bytes)=>{new Uint8Array(e.memory.buffer,block[0],bytes.length).set(bytes);return [block[0],bytes.length/4]}
const names=JSON.parse(read('names.json')), {tile:size,materials:M}=names, tiles=JSON.parse(read('tiles.json'))
const file=read('heights.bin'), relief=fill(allocate(file.length/4),file)
const ground=(x,z)=>e.altitude(...relief,x,z)

// ---- The slopes match the survey ----
// The town snapshot holds a height every 20 m in tenths of a metre, each as the step from its western neighbour.
const raw=gunzipSync(read('src/data/towns/geretsried.bin')), start=4+raw.readUInt32LE(0), meta=JSON.parse(raw.subarray(4,start))
const [offset]=meta.sections.heights, {columns:wide,rows:deep,step}=meta, steps=[]
for(let k=0;k<wide*deep;k++) steps.push(raw.readInt16LE(start+offset+k*2)+(k%wide?steps[k-1]:0))
// tools/rim.py adds a strip from the same terrain model on every side.
const rim=JSON.parse(read('src/data/towns/geretsried-rim.json')), columns=wide+rim.west+rim.east, rows=deep+rim.south+rim.north
const survey=rim.rows.flatMap((row,j)=>row.length===columns?row:[...row.slice(0,rim.west),...steps.slice((j-rim.south)*wide,(j-rim.south+1)*wide),...row.slice(rim.west)])
assert.equal(survey.length,columns*rows)
const node=(i,j)=>({x:(i-rim.west-(wide-1)/2)*step-54,z:253-(j-rim.south-(deep-1)/2)*step,h:survey[j*columns+i]/10})
const edge=(side,k)=>Math[side](...tiles.map(t=>t.at[k]))*size+(side==='min'?-size/2:size/2)
const west=edge('min',0), north=edge('min',1), east=edge('max',0), south=edge('max',1)
const made=({x,z})=>names.levelled.some(([a,b,c,d])=>x>=a && x<=c && z>=b && z<=d)
const nodes=[]
for(let j=0;j<rows;j++) for(let i=0;i<columns;i++){
  const a=node(i,j)
  if(a.x>west-step && a.x<east+step && a.z>north-step && a.z<south+step) nodes.push([a,node(i+1,j),node(i,j+1),node(i+1,j+1)])
}
const zero=nodes.filter(([a])=>!made(a)).reduce((sum,[a])=>sum+a.h-ground(a.x,a.z),0)/nodes.filter(([a])=>!made(a)).length
let steepest=0, compared=0
for(const [a,b,c,d] of nodes){
  if([a,b,c,d].some(made)) continue
  assert.ok(Math.abs(a.h-zero-ground(a.x,a.z))<.001,`The ground at ${a.x}, ${a.z} is not the surveyed one`)
  // Between the heights: along the edges of the cell and along the diagonal that both triangles share.
  for(const [p,q] of [[a,b],[a,c],[b,c]]){
    const far=Math.hypot(q.x-p.x,q.z-p.z), slope=(ground(q.x,q.z)-ground(p.x,p.z))/far
    assert.ok(Math.abs(slope-(q.h-p.h)/far)<.0005,`The slope at ${p.x}, ${p.z} differs from the survey`)
    assert.ok(Math.abs(ground((p.x+q.x)/2,(p.z+q.z)/2)-(ground(p.x,p.z)+ground(q.x,q.z))/2)<.001)
    steepest=Math.max(steepest,Math.abs(slope));compared++
  }
}
console.log('Ground:',nodes.length,'surveyed heights,',nodes.filter(([a])=>made(a)).length,'levelled,',compared,'slopes, up to',Math.round(steepest*100)+' %')
assert.ok(compared>10000)

// ---- Rows: cars, people, plants ----
const list=allocate(65536), input=allocate(512*1024), worst={}
const stands=(what,x,y,z,low,high)=>{
  const h=y-ground(x,z)
  worst[what]=[Math.min(worst[what]?.[0]??9,h),Math.max(worst[what]?.[1]??-9,h)]
  assert.ok(h>=low-.005 && h<=high+.005,`${what} at ${x.toFixed(1)}, ${z.toFixed(1)} is ${h.toFixed(2)} m above the ground`)
}
const each=(name,use,...rest)=>{const n=e[name](...rest);for(const f=view(list,n*8),i={at:0};i.at<n*8;i.at+=8) use(f.subarray(i.at,i.at+8))}
// Everyone who moves on any tile, with room for cars that leave the map (see host/world.js).
const plans=tiles.map(({traffic})=>{const raw=read(traffic);return fill(allocate(raw.length/4),raw)})
const moving=(name,use,t)=>{for(const plan of plans) each(name,use,...plan,...list,...relief,t,15)}
// The garage ramp under the square. Cars go down there, and those who have just begun are already a little lower than on a street.
const ramp=(x,z)=>Math.abs((x-38.6)*.891+(z-18.8)*.454)<4.5 && Math.abs((x-38.6)*.454-(z-18.8)*.891)<26
const {bag,parcel}=JSON.parse(read('names.json')).forms, PURCHASES=[bag,parcel]
let below=0
for(let t=0;t<600;t+=3.7){
  moving('cars',([x,y,z])=>{if(ramp(x,z) && y-ground(x,z)<.095) below++;else stands('car',x,y,z,.1,.1)},t)
  moving('buses',([x,y,z])=>stands('bus',x,y,z,.1,.1),t)
  moving('bikes',([x,y,z])=>stands('bicycle',x,y,z,.085,.09),t)
  // The water carriers of the fountain stand in the channel.
  // Purchases are carried in the hand or lie in a trolley.
  moving('people',([x,y,z,,,,,code])=>PURCHASES.includes(-code)?stands('purchase',x,y,z,.6,.9):stands('person',x,y,z,.085,.2),t)
}
// A district without the centre has none, see tools/district.mjs.
if(tiles.some(({at})=>!at[0] && !at[1])) assert.ok(below>10,'Cars should use the garage')

// ---- Triangles ----
const city=allocate(10*1024*1024), ends=allocate(4), borders=new Map
const lying=new Set([M.ground,M.road,M.drive,M.asphalt,M.marking,M.concrete,M.path_asphalt,M.path_slabs,M.path_gravel,M.granite,M.bicycle_mark,M.river])
let pieces=0, walls=0, dug=0, bare=0
for(const {at:[column,row],data} of tiles){
  const records=fill(input,read(data)), home=column===0 && row===0?1:0
  each('plants',([x,y,z])=>stands('tree',x,y,z,0,0),...records,...list,...relief)
  each('hedges',([x,y,z])=>stands('hedge',x,y,z,-.04,0),...records,...list,...relief,home)
  each('parked',([x,y,z])=>stands('parked car',x,y,z,.1,.1),...records,...list,...relief,home)
  const count=e.mesh(...records,...city,...relief,column,row)*5, out=[city[0]+count*4,city[1]-count]
  e.sorted(city[0],count,...out,...ends,...relief)
  const f=view(out,view(ends)[2]*5), rim=[]
  for(let i=0;i<f.length;i+=15){
    const kind=Math.floor(f[i+3]), corners=[0,5,10].map(k=>f.subarray(i+k,i+k+5))
    if(kind>=1000 && kind<4000){
      // The foot of a wall is below the ground all along, and its floor is not.
      const lowest=Math.min(...corners.map(c=>c[1])), foot=corners.filter(c=>c[1]<lowest+.01), floor=corners[0][4]
      if(lowest>-1.9 || foot.length<2 || foot.some(c=>c[0]<west+.1 || c[0]>east-.1 || c[2]<north+.1 || c[2]>south-.1)) continue
      walls++
      for(const part of [0,.25,.5,.75,1]){
        const [x,z]=[0,2].map(k=>foot[0][k]+(foot[1][k]-foot[0][k])*part), h=ground(x,z)
        assert.ok(floor+lowest<h,`A wall at ${x.toFixed(1)}, ${z.toFixed(1)} ends ${(floor+lowest-h).toFixed(2)} m above the ground`)
        dug=Math.max(dug,h-floor);bare=Math.max(bare,floor-h)
      }
    }
    if(!lying.has(kind) && kind!==M.stone && kind!==M.fence && kind!==M.steel) continue
    // Paving that belongs to something level: the frame of the basin and door steps.
    const loose=corners.some(c=>Math.abs(c[4]-ground(c[0],c[2]))>.001)
    if(loose && kind!==M.stone && kind!==M.steel) assert.fail(`Material ${kind} at ${corners[0][0]}, ${corners[0][2]} does not follow the ground`)
    if(loose) continue
    pieces++
    // Corners, middles of the sides and the centre all follow the ground.
    for(const [a,b,c] of [[0,1,1],[1,2,2],[2,0,0],[0,1,2]]){
      const mean=k=>(corners[a][k]+corners[b][k]+(c===b?0:corners[c][k]))/(c===b?2:3), off=mean(4)-ground(mean(0),mean(2))
      worst.surface=[Math.min(worst.surface?.[0]??9,off),Math.max(worst.surface?.[1]??-9,off)]
      assert.ok(Math.abs(off)<.012,`A surface at ${mean(0).toFixed(1)}, ${mean(2).toFixed(1)} is ${off.toFixed(3)} m off the ground`)
    }
    if(kind===M.ground) for(const c of corners) if(Math.max(Math.abs(c[0]-column*size),Math.abs(c[2]-row*size))===size/2) rim.push([c[0],c[2],c[4]].join())
  }
  borders.set([column,row].join(),new Set(rim))
}
// Both tiles have exactly the same points along the border they share.
let shared=0
for(const {at:[column,row]} of tiles) for(const [a,b] of [[1,0],[0,1]]){
  const other=borders.get([column+a,row+b].join())
  if(!other) continue
  const on=p=>{const [x,z]=p.split(',').map(Number);return a?x===(column+.5)*size:z===(row+.5)*size}
  const mine=[...borders.get([column,row].join())].filter(on).sort(), theirs=[...other].filter(on).sort()
  assert.deepEqual(mine,theirs,`The ground breaks between tile ${column},${row} and its neighbour`)
  assert.ok(mine.length>20)
  shared+=mine.length
}
console.log('Standing:',Object.entries(worst).map(([k,v])=>`${k} ${v.map(h=>h.toFixed(3)).join(' to ')}`).join(', '))
console.log('Surfaces:',pieces,'pieces, borders:',shared,'shared points')
console.log('Houses:',walls,'walls, dug in by up to',dug.toFixed(2),'m, foundation up to',bare.toFixed(2),'m')
assert.ok(dug<.6,'A house is buried')
