// The town as traffic.test.mjs looks at it: everyone the engine draws at a moment, and everything that stands in the way.
import {readFileSync} from 'node:fs'
import {taken} from './traffic-table.mjs'
const root=new URL('../',import.meta.url), read=name=>readFileSync(new URL(name,root))
export const {instance:{exports:e}}=await WebAssembly.instantiate(read('city.wasm'))
e.__wasm_call_ctors?.()
const store=raw=>{const at=e.blood_alloc(raw.length,16);new Uint8Array(e.memory.buffer,at,raw.length).set(raw);return [at,raw.length/4]}
const names=JSON.parse(read('names.json')), {records:R,materials:M}=names, relief=store(read('heights.bin'))
export const tiles=JSON.parse(read('tiles.json')).map(tile=>({...tile,records:read(tile.data),timetable:store(read(tile.traffic))}))
const size=65536, out=e.blood_alloc(size*4,16)
// Which sides of a tile have no neighbour, as in host/world.js.
export const open=(tile,map)=>[[-1,0],[0,-1],[1,0],[0,1]].reduce((sum,[x,z],k)=>sum+(map.some(({at})=>at[0]===tile.at[0]+x && at[1]===tile.at[1]+z)?0:1<<k),0)
// The most floats that a call has written.
export const rows={used:0,size}
// Rows of eight: x, y (kept here as the height above the road), z, heading x, heading z, distance driven, seed, state.
export function span(call,map,seconds){
  const list=[]
  for(const tile of map){
    const n=call(...tile.timetable,out,size,...relief,seconds,tile.sides)*8, f=new Float32Array(e.memory.buffer,out,n)
    rows.used=Math.max(rows.used,n)
    for(let i=0;i<n;i+=8) list.push({x:f[i],y:f[i+1]-e.altitude(...relief,f[i],f[i+2])-.1,z:f[i+2],u:f[i+3],v:f[i+4],seed:f[i+6],state:f[i+7]})
  }
  return list
}
export const boxed=(a,b)=>[a,b].some(({u,v})=>[[u,v],[-v,u]].some(([s,t])=>
  Math.abs((b.x-a.x)*s+(b.z-a.z)*t)>[a,b].reduce((r,c)=>r+(c.long??2.08)*Math.abs(c.u*s+c.v*t)+(c.wide??.88)*Math.abs(-c.v*s+c.u*t),0)))

// ---- Walls, trunks and parked cars, by squares of 10 m ----
const solid=new Map, square=(x,z)=>Math.floor(x/10)+','+Math.floor(z/10)
export const around=(x,z)=>solid.get(square(x,z))??[]
const place=one=>{
  const reach=one.long+1, seen=new Set
  for(let s=-reach;s<=reach;s+=2) for(const [a,b] of [[0,0],[5,0],[-5,0],[0,5],[0,-5],[5,5],[5,-5],[-5,5],[-5,-5]]){
    const k=square(one.x+one.u*s+a,one.z+one.v*s+b)
    if(!seen.has(k)){seen.add(k);solid.set(k,[...solid.get(k)??[],one])}
  }
}
export const counts={parked:0,wall:0,tree:0}
const standing=e.blood_alloc(size*4,16), add=one=>{counts[one.what]++;place(one)}
for(const {at,records} of tiles){
  const f=new Float32Array(records.buffer,records.byteOffset,records.length/4)
  for(let i=0;i<f.length;i+=10){
    if(f[i]===R.tree) add({what:'tree',x:f[i+1],z:f[i+2],u:1,v:0,long:.2,wide:.2})
    if(f[i]<R.wall || f[i]>=R.far_wall) continue
    for(let k=0;k<3;k++){
      const a=i+1+k*3, b=i+1+(k+1)%3*3, d=Math.hypot(f[b]-f[a],f[b+2]-f[a+2])
      if(f[a+1]<.3 && f[b+1]<.3 && d>.1) add({what:'wall',x:(f[a]+f[b])/2,z:(f[a+2]+f[b+2])/2,u:(f[b]-f[a])/d,v:(f[b+2]-f[a+2])/d,long:d/2,wide:0})
    }
  }
  const count=e.parked(...store(records),standing,size,...relief,at.join()==='0,0'?1:0), parked=new Float32Array(e.memory.buffer,standing,count*8)
  for(let i=0;i<parked.length;i+=8) add({what:'parked',x:parked[i],z:parked[i+2],u:parked[i+3],v:parked[i+4],long:2.08,wide:.88})
}

// ---- Furniture ----
// Lamp posts, signs, bollards, benches and the like between knee and head, as squares of 15 cm. Finding them takes longest, so each worker
// does some tiles. Then all of them read the same table (see traffic-table.mjs).
const CELL=.15
const cell=(x,z)=>Math.floor(x/CELL)*1e6+Math.floor(z/CELL), mesh=e.blood_alloc(8*4*1024*1024,16)
export function furnish(tile){
  const found=new Set, n=e.mesh(...store(tile.records),mesh,8*1024*1024,...relief,...tile.at)*5, f=new Float32Array(e.memory.buffer,mesh,n)
  for(let i=0;i<n;i+=15){
    if(f[i+3]>=R.wall || Math.floor(f[i+3])===M.edge) continue
    const [a,b,c]=[0,5,10].map(k=>f.subarray(i+k,i+k+3)), y=[a[1],b[1],c[1]]
    if(Math.min(...y)>1.5 || Math.max(...y)<.4) continue
    const long=Math.max(...[[a,b],[b,c],[c,a]].map(([p,q])=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]))), parts=Math.min(300,Math.ceil(long/.12))
    for(let j=0;j<=parts;j++) for(let k=0;k<=parts-j;k++){
      const [x,h,z]=[0,1,2].map(q=>a[q]+((b[q]-a[q])*j+(c[q]-a[q])*k)/parts)
      if(h>.4 && h<1.5) found.add(cell(x,z))
    }
  }
  return Float64Array.from(found)
}
let furniture=null
export const share=table=>{furniture=table}
// Does a body of this half length and width stand in one of them?
export function inside(c,long,wide){
  for(let a=-long;a<=long+.001;a+=long/Math.ceil(long/CELL)) for(let b=-wide;b<=wide+.001;b+=wide/Math.ceil(wide/CELL)) if(taken(furniture,cell(c.x+c.u*a-c.v*b,c.z+c.v*a+c.u*b))) return true
  return false
}

// ---- Stop lines with signals ----
// The hand-made ones and those of the timetables. u, v points the way traffic goes.
const {cycle,green}=names.signals
export const lines=[]
for(const {signal,line,points} of JSON.parse(read('src/data/towns/geretsried-lanes.json')).lanes) if(signal!==undefined){
  const k=points.findIndex(([x,z])=>x===line[0] && z===line[1]), [[a,b],[c,d]]=[points[k-1],points[k]], l=Math.hypot(c-a,d-b)
  if(!lines.some(o=>o.x===c && o.z===d)) lines.push({x:c,z:d,u:(c-a)/l,v:(d-b)/l,group:signal,left:1.2,right:1.2})
}
for(const {timetable:[at]} of tiles){
  const f=new Float32Array(e.memory.buffer,at), first=8+f[3]*14
  for(let k=0;k<f[4];k++){const [x,z,u,v,group]=f.subarray(first+k*5);lines.push({x,z,u:-u,v:-v,group:Math.floor(group),later:(group%1)*100,left:4,right:0})}
}
export const front=(c,l)=>(c.x-l.x)*l.u+(c.z-l.z)*l.v+2.08, beside=(c,l)=>(c.z-l.z)*l.u-(c.x-l.x)*l.v
// amber: how long one may still pass a light that has changed.
export const shows=({group,later=0},t,amber)=>{const s=(((t-later)%cycle+cycle)%cycle+cycle-green[group][0])%cycle;return s<green[group][1]-green[group][0]+amber}
