// Follows every car through the compiled engine. Cars may only enter or leave at the
// edge of the model or below ground on the garage ramp, and must never overlap.
// Riders and walkers may only enter or leave at the edge.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {TILE} from './host/names.js'
const {instance:{exports:e}}=await WebAssembly.instantiate(readFileSync(new URL('./city.wasm',import.meta.url)))
e.__wasm_call_ctors?.()
const heights=readFileSync(new URL('./heights.bin',import.meta.url)), relief=[e.blood_alloc(heights.length,16),heights.length/4]
new Uint8Array(e.memory.buffer,relief[0],heights.length).set(heights)
const size=8192, out=e.blood_alloc(size*4,16)
// Rows of eight: x, y (kept here as the height above the road), z, heading x, heading z, distance driven, seed, state.
const span=seconds=>{
  const n=e.cars(out,size,...relief,seconds), f=new Float32Array(e.memory.buffer,out,n*8), cars=[]
  for(let i=0;i<n*8;i+=8) cars.push({x:f[i],y:f[i+1]-e.altitude(...relief,f[i],f[i+2])-.1,z:f[i+2],u:f[i+3],v:f[i+4],seed:f[i+6]})
  return {cars,used:n*8}
}
// All tiles of the model.
const tiles=JSON.parse(readFileSync(new URL('./tiles.json',import.meta.url)))
const on=(x,z)=>tiles.some(({at})=>Math.max(Math.abs(x-at[0]*TILE),Math.abs(z-at[1]*TILE))<=TILE/2)
const inside=c=>[[-1,-1],[-1,1],[1,-1],[1,1]].every(([a,b])=>on(c.x+a,c.z+b))
const gone=c=>!inside(c) || c.y<-1.4
const apart=(a,b)=>[a,b].some(({u,v})=>[[u,v],[-v,u]].some(([s,t])=>
  Math.abs((b.x-a.x)*s+(b.z-a.z)*t)>[a,b].reduce((r,c)=>r+2.08*Math.abs(c.u*s+c.v*t)+.88*Math.abs(-c.v*s+c.u*t),0)))
const jumps=new Map, crashes=new Map
const note=(map,c,t)=>{const k=[c.x,c.z].map(v=>Math.round(v/8)*8).join();map.set(k,[...(map.get(k)??[]),t])}
let before=null, peak=0, most=0
for(let i=0;i<6000;i++){
  const t=i*.1, {cars,used}=span(t)
  peak=Math.max(peak,used); most=Math.max(most,cars.length)
  if(before) for(const [from,to] of [[before,cars],[cars,before]]) for(const c of from)
    if(!gone(c) && !to.some(d=>d.seed===c.seed && Math.hypot(d.x-c.x,d.z-c.z)<1.7)) note(jumps,c,t)
  for(let a=0;a<cars.length;a++) for(let b=a+1;b<cars.length;b++)
    if(Math.abs(cars[a].x-cars[b].x)<4.5 && Math.abs(cars[a].z-cars[b].z)<4.5 && !gone(cars[a]) && !apart(cars[a],cars[b])) note(crashes,cars[a],t)
  before=cars
}
// Riders and walkers on the mapped paths keep clear of the cars where they cross.
const close=new Map, riders=e.blood_alloc(size*4,16), walkers=e.blood_alloc(size*4,16)
const people=(call,at,from,to,t)=>{
  const n=call(at,size,...relief,t), f=new Float32Array(e.memory.buffer,at,n*8), list=[]
  for(let i=0;i<n*8;i+=8) if(f[i+6]>=from && f[i+6]<to) list.push({x:f[i],z:f[i+2],seed:f[i+6]})
  return list
}
const lost=new Map
let passing=0, earlier=null
for(let i=0;i<3600;i++){
  const t=i*.1, {cars}=span(t), all=[...people(e.bikes,riders,300,400,t),...people(e.people,walkers,60,99,t),...people(e.people,walkers,0,58,t)]
  passing=Math.max(passing,all.length)
  // They too enter and leave only at the edge of the model.
  if(earlier) for(const [from,to] of [[earlier,all],[all,earlier]]) for(const q of from)
    if(inside(q) && !to.some(d=>d.seed===q.seed && Math.hypot(d.x-q.x,d.z-q.z)<.9)) note(lost,q,t)
  earlier=all
  for(const q of all) for(const c of cars){
    const dx=q.x-c.x, dz=q.z-c.z
    if(c.y>-.5 && Math.abs(dx*c.u+dz*c.v)<2.5 && Math.abs(-dx*c.v+dz*c.u)<1.25) note(close,q,t)
  }
}
// Parked cars stand clear of the lanes.
const standing=e.blood_alloc(size*4,16), scraped=new Map, still=[]
for(const {at,data} of tiles){
  const survey=readFileSync(new URL('./'+data,import.meta.url)), input=e.blood_alloc(survey.length,16)
  new Uint8Array(e.memory.buffer,input,survey.length).set(survey)
  const count=e.parked(input,survey.length/4,standing,size,...relief,at.join()==='0,0'?1:0)
  const rows=new Float32Array(e.memory.buffer,standing,count*8)
  for(let i=0;i<rows.length;i+=8) still.push({x:rows[i],z:rows[i+2],u:rows[i+3],v:rows[i+4]})
}
for(let i=0;i<1200;i++){
  const t=i*.1
  for(const c of span(t).cars) for(const p of still) if(!gone(c) && Math.hypot(c.x-p.x,c.z-p.z)<4.8 && !apart(c,p)) note(scraped,p,t)
}
const list=map=>[...map].map(([k,v])=>`${k} at ${v.slice(0,3).map(t=>t.toFixed(1))} (${v.length}x)`)
console.log('Traffic: up to',most,'cars,',peak,'of',size,'floats')
assert.deepEqual(list(jumps),[],'cars appear or vanish in view')
assert.deepEqual(list(crashes),[],'cars overlap')
console.log('Paths: up to',passing,'riders and walkers')
assert.deepEqual(list(lost),[],'someone on a path appears or vanishes in view')
assert.deepEqual(list(close),[],'someone on a path is run over')
console.log('Parked:',still.length,'cars')
assert.deepEqual(list(scraped),[],'a car drives through a parked one')
