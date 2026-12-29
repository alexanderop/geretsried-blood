// Writes the distant version of every tile: node tools/far.mjs (sh build.sh runs it).
// It holds only what can be seen from far away: walls and roofs, trees and street lamps. Roads are part of its
// photo, see tools/far.py. host/far.js reads the file.
import {readFileSync,writeFileSync} from 'node:fs'
const root=new URL('../',import.meta.url), read=name=>readFileSync(new URL(name,root))
const {tile:TILE,records:R,materials:M}=JSON.parse(read('names.json')), HALF=TILE/2
const {instance:{exports:e}}=await WebAssembly.instantiate(read('city.wasm'))
e.__wasm_call_ctors?.()
// The height of whatever lies on the ground, as in engine/engine.blood.
const FOLLOW=-10000
const input=e.blood_alloc(2*1024*1024,16), lamps=e.blood_alloc(24000,16)
let total=0, most=0
for(const {at:[column,row],data,far} of JSON.parse(read('tiles.json'))){
  const raw=read(data), f=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4), ox=column*TILE, oz=row*TILE
  const runs=[], points=[], order=[], trees=[], lights=[]
  // Corners are rounded to 2 cm. Those of one house are shared by its triangles.
  let floor=0, known=new Map, house=0
  const near=(v,limit)=>{const q=Math.round(v*50);if(q<-limit || q>limit) throw Error(data+': a corner lies outside the tile');return q}
  const triangle=(material,...c)=>{
    const corners=[0,3,6].map(k=>[near(c[k]-ox,11500),near(c[k+1],32000),near(c[k+2]-oz,11500)]), keys=corners.map(String)
    if(new Set(keys).size<3) return
    const [a,b,d]=keys.map((key,k)=>{
      if(!known.has(key)){known.set(key,points.length);points.push(corners[k])}
      return known.get(key)
    })
    const last=runs.at(-1)
    if(last?.material===material && last.floor===floor && last.house===house && last.count<65535) last.count++
    else runs.push({material,floor,house,count:1})
    order.push(a,b,d)
  }
  for(let k=0;k<f.length/10;k++){
    const r=f.subarray(k*10,k*10+10), m=r[0]
    if(m===R.floor){floor=r[1];known=new Map;house++}
    // Where a front is built by hand the plain wall stands here instead, and not the part of it that is left close up.
    else if(m>=R.far_wall) triangle(m-R.far_wall+R.wall,...r.subarray(1))
    else if(m>=R.far_roof && m<R.far_roof+1) triangle(m-R.far_roof+R.roof,...r.subarray(1))
    else if(m>=R.wall || m>=R.roof && m<R.roof+1) triangle(m,...r.subarray(1))
    else if(m===R.section){triangle(M.section,r[1],r[2],r[3],r[4],r[5],r[6],r[4],-2,r[6]);triangle(M.section,r[4],-2,r[6],r[1],-2,r[3],r[1],r[2],r[3])}
    // Water follows the ground, whose height host/far.js looks up. A little higher than close up, where a few millimetres are enough.
    else if(m===R.water){const last=floor;floor=FOLLOW;triangle(r[7]?M.canal:M.river,r[1],.12,r[2],r[3],.12,r[4],r[5],.12,r[6]);floor=last}
    // The number of the record decides how a tree is turned and tinted, see plants() in engine/models.blood.
    else if(m===R.tree) trees.push([near(r[1]-ox,11500),near(r[2]-oz,11500),k,Math.round(r[3]*2),r[4]])
  }
  new Uint8Array(e.memory.buffer,input,raw.length).set(raw)
  const count=e.lanterns(input,f.length,lamps,6000), l=new Float32Array(e.memory.buffer,lamps,count*3)
  for(let i=0;i<count*3;i+=3) if(Math.max(Math.abs(l[i]-ox),Math.abs(l[i+1]-oz))<HALF+14) lights.push([Math.round((l[i]-ox)*50),Math.round((l[i+1]-oz)*50),l[i+2]])
  if(points.length>65535) throw Error(data+' has too many corners')
  // A corner is given as its distance from the newest one, which packs well.
  // Almost all references fit in one byte. A 255 introduces a two-byte distance.
  let next=0
  const steps=[]
  for(const i of order){
    const step=next-i
    if(step<255) steps.push(step)
    else steps.push(255,step&255,step>>8)
    next=Math.max(next,i+1)
  }
  const parts=[new Uint32Array([runs.length,points.length,order.length/3,trees.length,lights.length]),
    new Float32Array(runs.map(r=>r.material)),new Float32Array(runs.map(r=>r.floor)),
    ...[0,1,2].map(k=>new Int16Array(points.map(p=>p[k]))),new Uint16Array(runs.map(r=>r.count)),
    ...[0,1,2].map(k=>new Int16Array(trees.map(t=>t[k]))),...[0,1].map(k=>new Int16Array(lights.map(l=>l[k]))),
    ...[3,4].map(k=>new Uint8Array(trees.map(t=>t[k]))),new Uint8Array(lights.map(l=>l[2])),new Uint8Array(steps)]
  const file=Buffer.concat(parts.map(p=>Buffer.from(p.buffer)))
  writeFileSync(new URL(far,root),file)
  total+=file.length;most=Math.max(most,file.length)
}
console.log('Distant versions:',Math.round(total/1024),'KB, the largest',Math.round(most/1024),'KB')
