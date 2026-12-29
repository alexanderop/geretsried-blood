// Worker of traffic.test.mjs: follows everyone through a part of the timetable and notes what is wrong. The limits and the verdict are there.
// A part begins with some steps before its first one. They are looked at like all others but not counted, so that everything carried from step to
// step (where someone was, how fast, which side of a stop line) is the same as without parts. tools/quick.mjs and pnpm check use it.
import {parentPort} from 'node:worker_threads'
import {TILE} from '../host/names.js'
import {e,tiles,open,rows,span,boxed,around,counts,furnish,share,inside,lines,front,beside,shows} from './traffic-world.mjs'

// The numbers of the planner and of tools/rules.mjs. They come with a message, because their modules take seconds to load.
let LIMITS, BUS, primary, doors
const note=(map,c,t)=>{const k=[c.x,c.z].map(v=>Math.round(v/8)*8).join();map.set(k,[...(map.get(k)??[]),t])}
const lists=(...kinds)=>Object.fromEntries(kinds.map(k=>[k,new Map]))
const inMap=map=>(x,z)=>map.some(({at})=>Math.max(Math.abs(x-at[0]*TILE),Math.abs(z-at[1]*TILE))<=TILE/2)
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

// ---- Customers ----
const strays=(from,to,cars)=>from.filter(q=>!to.some(d=>d.seed===q.seed && gap(d,q)<.9) && !doors.some(([x,z])=>Math.hypot(x-q.x,z-q.z)<2.2) && !cars.some(c=>gap(c,q)<1.9))
const customers={
  fresh:()=>({most:0,...lists('wrong','met')}),
  // The moments are sums of tenths, as they always were.
  begin:({count})=>{const times=[0];while(times.length<count) times.push(times.at(-1)+.1);return {times,before:null,last:null}},
  step(i,was,seen,{map}){
    const t=was.times[i], cars=span(e.cars,map,t).filter(c=>c.x>1600 && c.x<1960 && c.z>1780 && c.z<2000), all=span(e.people,map,t).filter(q=>q.seed>=600 && q.seed<900)
    seen.most=Math.max(seen.most,all.length)
    if(was.before) for(const [from,to] of [[was.before,all],[all,was.before]]) for(const q of strays(from,to,cars)) note(seen.wrong,q,t)
    for(const q of all){
      if(inside(q,.08,.08)) note(seen.met,{x:q.x,z:q.z},t)
      for(const c of cars){
        const o=was.last?.find(o=>o.seed===c.seed && gap(o,c)<2), dx=q.x-c.x, dz=q.z-c.z
        if(o && gap(o,c)>.02 && Math.abs(dx*c.u+dz*c.v)<2.25 && Math.abs(-dx*c.v+dz*c.u)<1.05) note(seen.met,q,t)
      }
    }
    was.before=all;was.last=cars
  }
}

// ---- Buses ----
const atBus=(b,q)=>{const dx=q.x-b.x, dz=q.z-b.z;return [dx*b.u+dz*b.v,-dx*b.v+dz*b.u]}
// Is someone inside a bus that stands at a stop? There the body hides who comes or goes.
const aboard=(buses,q)=>buses.some(b=>{const [along,side]=atBus(b,q);return b.state>=4 && Math.abs(along)<BUS.half-.5 && Math.abs(side)<BUS.wide-.4})
// Is the same person still, or already, within a step of here? With a map and a time, or in a bus that stands there?
const stays=(people,q,map,t)=>people.some(p=>p.seed===q.seed && gap(p,q)<.9) || map!==undefined && aboard(span(e.buses,map,t),q)
function touching(b,others,i,t,wrong){
  for(const c of others) if(Math.abs(c.x-b.x)<12.5 && Math.abs(c.z-b.z)<12.5 && c.y>-1.4 && !boxed(b,c)) note(wrong.hits,b,t)
  for(const a of [-5,0,5]) for(const p of around(b.x+b.u*a,b.z+b.v*a)) if(gap(p,b)<7+p.long && !boxed(b,p)) note(wrong.scrapes,b,t)
  if(i%5===0 && inside(b,BUS.half-.1,BUS.wide-.12)) note(wrong.scrapes,b,t)
}
function redLight(b,o,t,wrong){
  for(const l of lines) if(Math.abs(b.x-l.x)<14 && Math.abs(b.z-l.z)<14 && o.u*l.u+o.v*l.v>.8 && beside(o,l)<l.right && beside(o,l)>-l.left){
    const nose=c=>front(c,l)-2.08+BUS.half
    if(nose(o)<0 && nose(b)>=0 && !shows(l,t-.1,LIMITS.amber)) note(wrong.lights,b,t)
  }
}
const buses={
  fresh:()=>({most:0,entered:0,left:0,waits:new Map,...lists('jumps','hits','scrapes','lights','moving','doors')}),
  begin:({map})=>{
    const on=inMap(map)
    // Over the edge of the model nobody sees it any more. Every part of it must be out there.
    return {before:null,people:null,shown:b=>[-1,-.5,0,.5,1].some(a=>[-1,1].some(s=>on(b.x+b.u*a*BUS.half-b.v*s*BUS.wide,b.z+b.v*a*BUS.half+b.u*s*BUS.wide)))}
  },
  step(i,was,seen,{map}){
    const {before,people,shown}=was, t=i*.1, list=span(e.buses,map,t).map(b=>({...b,long:BUS.half,wide:BUS.wide})), cars=span(e.cars,map,t), all=span(e.people,map,t).filter(q=>q.seed>58 && q.seed<99)
    seen.most=Math.max(seen.most,list.length)
    if(before) for(const [from,to] of [[before,list],[list,before]]) for(const b of from) if(shown(b) && !to.some(c=>c.seed===b.seed && gap(c,b)<LIMITS.bus)) note(seen.jumps,b,t)
    list.forEach((b,k)=>{
      touching(b,[...cars,...list.slice(k+1)],i,t,seen)
      const o=before?.find(c=>c.seed===b.seed && gap(c,b)<LIMITS.bus), moved=o?gap(o,b):0
      if(o) redLight(b,o,t,seen)
      // At 4 it has come to its stop, above that the doors are open.
      if(b.state>4 && moved>LIMITS.doors) note(seen.doors,b,t)
      for(const q of all){
        const [along,side]=atBus(b,q)
        if(Math.abs(along)<BUS.half+.05 && Math.abs(side)<BUS.wide+.05 && (moved>.001 || b.state<4)) note(seen.moving,q,t)
      }
      // One entry per stand.
      const key=b.seed+':'+Math.round(b.x)+':'+Math.round(b.z)
      if(b.state>=4) seen.waits.set(key,{...seen.waits.get(key)??{...b,from:t},until:t})
    })
    if(people) for(const q of all) if(!stays(people,q) && aboard(list,q)) seen.left++
    if(people) for(const q of people) if(!stays(all,q) && aboard(before,q)) seen.entered++
    was.before=list;was.people=all
  }
}

// ---- Main roads ----
// How far a point lies from the middle of the B11 or the other main road in the west.
const fromMain=({x,z})=>Math.min(...primary.map(([a,b])=>{
  const u=b[0]-a[0], v=b[1]-a[1], t=Math.min(1,Math.max(0,((x-a[0])*u+(z-a[1])*v)/(u*u+v*v||1)))
  return Math.hypot(a[0]+u*t-x,a[1]+v*t-z)
}))
const over=(c,o,l)=>Math.abs(c.x-l.x)<8 && Math.abs(c.z-l.z)<8 && o.u*l.u+o.v*l.v>.8 && Math.abs(beside(o,l))<l.right && front(o,l)<0 && front(c,l)>=0
function behind(b,c,o,i,seen){
  const [before,off]=atBus(b,o), [is]=atBus(b,c)
  // The bus is on the right of those who pass.
  if(before<0 && is>=0 && off<0 && off>-6) seen.passed.push(c.speed)
  if(is<-8 && is>-40 && Math.abs(off)<1.3 && c.speed<.1 && !seen.queued.has(c.seed)) seen.queued.set(c.seed,i)
}
const roads={
  // queued has the first moment at which someone stands behind a bus, driving the last at which he is on his way.
  fresh:()=>({passed:[],queued:new Map,driving:new Map,hard:new Map,through:0,hardest:0}),
  begin:()=>({before:new Map,straight:lines.filter(l=>l.group===0)}),
  step(i,was,seen,{map,round}){
    const step=.2, t=i*step, cars=span(e.cars,map,t), standing=span(e.buses,map,t).filter(b=>b.state>=4), now=new Map
    for(const c of cars){
      const o=was.before.get(c.seed)
      now.set(c.seed,c)
      if(!o || gap(o,c)>6) continue
      c.speed=gap(o,c)/step
      const braking=o.speed===undefined?0:(o.speed-c.speed)/step
      if(braking>1.9 && fromMain(c)<5){seen.hardest=Math.max(seen.hardest,braking);if(braking>LIMITS.drawn) note(seen.hard,c,t)}
      if(i<round) seen.through+=was.straight.filter(l=>over(c,o,l)).length
      for(const b of standing) if(Math.abs(c.x-b.x)<50 && Math.abs(c.z-b.z)<50 && c.u*b.u+c.v*b.v>.9) behind(b,c,o,i,seen)
      // Moving up one place in a queue takes no more than 3.4 m/s. Turning into a drive 12 m further on takes 4.7.
      if(c.speed>4) seen.driving.set(c.seed,i)
    }
    was.before=now
  }
}

// ---- Everyone ----
// Nobody passes a stop line while the light is red.
function signals(cars,aside,t,seen){
  const then=new Map(aside.map(c=>[c.seed,c]))
  for(const c of cars) for(const l of lines){
    const o=then.get(c.seed)
    if(!o || Math.abs(c.x-l.x)>8 || Math.abs(c.z-l.z)>8 || o.u*l.u+o.v*l.v<.8 || beside(o,l)>l.right || beside(o,l)<-l.left || front(o,l)>=0 || front(c,l)<0) continue
    seen.crossed++
    if(!shows(l,t-.05*3,LIMITS.amber)) note(seen.ran,c,t)
  }
}
function crowded(cars,shown,gone,t,seen){
  for(let a=0;a<cars.length;a++) for(let b=a+1;b<cars.length;b++)
    if(Math.abs(cars[a].x-cars[b].x)<4.5 && Math.abs(cars[a].z-cars[b].z)<4.5 && !gone(cars[a]) && !boxed(cars[a],cars[b])) note(seen.crashes,cars[a],t)
  for(const c of shown) if(c.y>-.05) for(const p of around(c.x,c.z)) if(gap(c,p)<2.3+p.long && !boxed(c,p)) note(seen.scraped,{x:p.x,z:p.z},t)
}
function walkers(i,t,cars,shown,was,seen,map){
  // Riders and walkers from the timetable and the visitors of the market, but not those behind the counters.
  const all=[...span(e.bikes,map,t).filter(q=>q.seed>=300 && q.seed<400),...span(e.people,map,t).filter(q=>q.seed<99 && q.seed!==58)]
  seen.passing=Math.max(seen.passing,all.length)
  // Every half second is enough here. The market has its own furniture between its visitors.
  if(i%10===0){
    for(const c of shown) if(c.y>-.05 && inside(c,1.95,.75)) note(seen.bumped,c,t)
    for(const q of all) if(q.seed>58 && inside(q,.08,.08)) note(seen.bumped,q,t)
  }
  if(was.earlier) for(const [from,to] of [[was.earlier,all],[all,was.earlier]]) for(const q of from)
    if(was.within(q) && !stays(to,q,map,t)) note(seen.lost,q,t)
  was.earlier=all
  for(const q of all) for(const c of cars){
    const dx=q.x-c.x, dz=q.z-c.z
    if(c.y>-.5 && Math.abs(dx*c.u+dz*c.v)<2.5 && Math.abs(-dx*c.v+dz*c.u)<1.25) note(seen.close,q,t)
  }
}
const follow={
  fresh:()=>({most:0,passing:0,crossed:0,...lists('jumps','crashes','scraped','lost','close','bumped','ran')}),
  begin({map}){
    const on=inMap(map), within=c=>[[-1,-1],[-1,1],[1,-1],[1,1]].every(([a,b])=>on(c.x+a,c.z+b))
    return {before:null,earlier:null,aside:[],within,gone:c=>!within(c) || c.y<-1.4}
  },
  step(i,was,seen,{map}){
    const {before,gone}=was, t=i*.05, cars=span(e.cars,map,t), shown=cars.filter(c=>!gone(c))
    seen.most=Math.max(seen.most,cars.length)
    if(before) for(const [from,to] of [[before,cars],[cars,before]]) for(const c of from)
      if(!gone(c) && !to.some(d=>d.seed===c.seed && gap(d,c)<LIMITS.car)) note(seen.jumps,c,t)
    if(before && i%5===0) signals(cars,was.aside,t,seen)
    if(i%5===0) was.aside=cars
    was.before=cars
    if(i%2) return
    crowded(cars,shown,gone,t,seen)
    walkers(i,t,cars,shown,was,seen,map)
  }
}

const WATCH={customers,buses,roads,follow}
// Steps before a part. follow() needs five at most, for the side of a stop line, and roads() two, for the speed of the step before.
const LEAD=10
function watch({part,from,to,only,...job}){
  const map=tiles.filter(({at})=>!only || only.includes(at.join())), {fresh,begin,step}=WATCH[part]
  // The customers do not mind the edge of their tiles.
  for(const tile of map) tile.sides=part==='customers'?0:open(tile,map)
  const own={...job,map}, was=begin(own)
  let seen=fresh()
  for(let i=Math.max(0,from-LEAD);i<to;i++){
    if(i===from) seen=fresh()
    step(i,was,seen,own)
  }
  return {seen,used:rows.used}
}
const ACT={
  furniture:({tile})=>furnish(tiles[tile]),
  numbers(given){({LIMITS,BUS,primary,doors}=given);share(given.table)},
  watch
}
parentPort.on('message',({act,id,...job})=>parentPort.postMessage({id,answer:ACT[act](job)}))
parentPort.postMessage({counts})
