// Follows everyone through the compiled engine, on all tiles and for a whole timetable. Cars may only
// enter or leave at the edge of the model or below ground on the garage ramp, and must never overlap.
// They keep clear of parked cars, walls, trees and everything built by hand. Riders and walkers may only enter or leave at the edge.
// Buses are followed in the same way. They call at every stop of their lines, and people get on and off only while they stand.
// The centre is followed once more on its own, as in Geretsried.html.
// node traffic.test.mjs buses roads follow customers runs only the parts that are named. On a district alone (see tools/district.mjs) the
// numbers that only the whole town reaches are not asked for: how many people take a bus and how many cars wait behind one.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {TILE} from './host/names.js'
import {BUS,BUS_LINES} from './traffic/tuning.mjs'
import {local} from './traffic/survey.mjs'
import {LIMITS} from './tools/rules.mjs'
const read=name=>readFileSync(new URL('./'+name,import.meta.url))
const {instance:{exports:e}}=await WebAssembly.instantiate(read('city.wasm'))
e.__wasm_call_ctors?.()
const store=raw=>{const at=e.blood_alloc(raw.length,16);new Uint8Array(e.memory.buffer,at,raw.length).set(raw);return [at,raw.length/4]}
const relief=store(read('heights.bin')), {records:R,materials:M}=JSON.parse(read('names.json'))
const tiles=JSON.parse(read('tiles.json')).map(tile=>({...tile,records:read(tile.data),timetable:store(read(tile.traffic))}))
const whole=tiles.length===JSON.parse(read('names.json')).tiles.length, parts=process.argv.slice(2), asked=part=>!parts.length || parts.includes(part), has=(c,r)=>tiles.some(({at})=>at[0]===c && at[1]===r)
const PERIOD=new Float32Array(e.memory.buffer,tiles[0].timetable[0],1)[0]
const size=65536, out=e.blood_alloc(size*4,16)
// Which sides of a tile have no neighbour, as in host/world.js.
const open=(tile,map)=>[[-1,0],[0,-1],[1,0],[0,1]].reduce((sum,[x,z],k)=>sum+(map.some(({at})=>at[0]===tile.at[0]+x && at[1]===tile.at[1]+z)?0:1<<k),0)
let used=0
// Rows of eight: x, y (kept here as the height above the road), z, heading x, heading z, distance driven, seed, state.
const span=(call,map,seconds)=>{
  const list=[]
  for(const tile of map){
    const n=call(...tile.timetable,out,size,...relief,seconds,tile.sides)*8, f=new Float32Array(e.memory.buffer,out,n)
    used=Math.max(used,n)
    for(let i=0;i<n;i+=8) list.push({x:f[i],y:f[i+1]-e.altitude(...relief,f[i],f[i+2])-.1,z:f[i+2],u:f[i+3],v:f[i+4],seed:f[i+6],state:f[i+7]})
  }
  return list
}
const boxed=(a,b)=>[a,b].some(({u,v})=>[[u,v],[-v,u]].some(([s,t])=>
  Math.abs((b.x-a.x)*s+(b.z-a.z)*t)>[a,b].reduce((r,c)=>r+(c.long??2.08)*Math.abs(c.u*s+c.v*t)+(c.wide??.88)*Math.abs(-c.v*s+c.u*t),0)))
const note=(map,c,t)=>{const k=[c.x,c.z].map(v=>Math.round(v/8)*8).join();map.set(k,[...(map.get(k)??[]),t])}
const list=map=>[...map].map(([k,v])=>`${k} at ${v.slice(0,3).map(t=>t.toFixed(1))} (${v.length}x)`)

// Walls, trunks and parked cars, by squares of 10 m.
const solid=new Map, square=(x,z)=>Math.floor(x/10)+','+Math.floor(z/10)
const place=one=>{
  const reach=one.long+1, seen=new Set
  for(let s=-reach;s<=reach;s+=2) for(const [a,b] of [[0,0],[5,0],[-5,0],[0,5],[0,-5],[5,5],[5,-5],[-5,5],[-5,-5]]){
    const k=square(one.x+one.u*s+a,one.z+one.v*s+b)
    if(!seen.has(k)){seen.add(k);solid.set(k,[...solid.get(k)??[],one])}
  }
}
// Lamp posts, signs, bollards, benches and the like between knee and head, as squares of 15 cm.
const CELL=.15, furniture=new Set, cell=(x,z)=>Math.floor(x/CELL)*1e6+Math.floor(z/CELL), mesh=e.blood_alloc(8*4*1024*1024,16)
const build=tile=>{
  const n=e.mesh(...store(tile.records),mesh,8*1024*1024,...relief,...tile.at)*5, f=new Float32Array(e.memory.buffer,mesh,n)
  for(let i=0;i<n;i+=15){
    if(f[i+3]>=R.wall || Math.floor(f[i+3])===M.edge) continue
    const [a,b,c]=[0,5,10].map(k=>f.subarray(i+k,i+k+3)), y=[a[1],b[1],c[1]]
    if(Math.min(...y)>1.5 || Math.max(...y)<.4) continue
    const long=Math.max(...[[a,b],[b,c],[c,a]].map(([p,q])=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]))), parts=Math.min(300,Math.ceil(long/.12))
    for(let j=0;j<=parts;j++) for(let k=0;k<=parts-j;k++){
      const [x,h,z]=[0,1,2].map(q=>a[q]+((b[q]-a[q])*j+(c[q]-a[q])*k)/parts)
      if(h>.4 && h<1.5) furniture.add(cell(x,z))
    }
  }
}
tiles.forEach(build)
// Does a body of this half length and width stand in one of them?
const inside=(c,long,wide)=>{
  for(let a=-long;a<=long+.001;a+=long/Math.ceil(long/CELL)) for(let b=-wide;b<=wide+.001;b+=wide/Math.ceil(wide/CELL)) if(furniture.has(cell(c.x+c.u*a-c.v*b,c.z+c.v*a+c.u*b))) return true
  return false
}
const counts={parked:0,wall:0,tree:0}, standing=e.blood_alloc(size*4,16)
for(const {at,records} of tiles){
  const f=new Float32Array(records.buffer,records.byteOffset,records.length/4)
  const add=one=>{counts[one.what]++;place(one)}
  for(let i=0;i<f.length;i+=10){
    if(f[i]===R.tree) add({what:'tree',x:f[i+1],z:f[i+2],u:1,v:0,long:.2,wide:.2})
    if(f[i]<R.wall || f[i]>=R.far_wall) continue
    for(let k=0;k<3;k++){
      const a=i+1+k*3, b=i+1+(k+1)%3*3, d=Math.hypot(f[b]-f[a],f[b+2]-f[a+2])
      if(f[a+1]<.3 && f[b+1]<.3 && d>.1) add({what:'wall',x:(f[a]+f[b])/2,z:(f[a+2]+f[b+2])/2,u:(f[b]-f[a])/d,v:(f[b+2]-f[a+2])/d,long:d/2,wide:0})
    }
  }
  const count=e.parked(...store(records),standing,size,...relief,at.join()==='0,0'?1:0), rows=new Float32Array(e.memory.buffer,standing,count*8)
  for(let i=0;i<rows.length;i+=8) add({what:'parked',x:rows[i],z:rows[i+2],u:rows[i+3],v:rows[i+4],long:2.08,wide:.88})
}

// Stop lines with signals: the hand-made ones and those of the timetables. u, v points the way traffic goes.
const {cycle,green}=JSON.parse(read('names.json')).signals, lines=[]
for(const {signal,line,points} of JSON.parse(read('src/data/towns/geretsried-lanes.json')).lanes) if(signal!==undefined){
  const k=points.findIndex(([x,z])=>x===line[0] && z===line[1]), [[a,b],[c,d]]=[points[k-1],points[k]], l=Math.hypot(c-a,d-b)
  if(!lines.some(o=>o.x===c && o.z===d)) lines.push({x:c,z:d,u:(c-a)/l,v:(d-b)/l,group:signal,left:1.2,right:1.2})
}
for(const {timetable:[at]} of tiles){
  const f=new Float32Array(e.memory.buffer,at), first=8+f[3]*14
  for(let k=0;k<f[4];k++){const [x,z,u,v,group]=f.subarray(first+k*5);lines.push({x,z,u:-u,v:-v,group:Math.floor(group),later:(group%1)*100,left:4,right:0})}
}
const stopLines=lines, front=(c,l)=>(c.x-l.x)*l.u+(c.z-l.z)*l.v+2.08, beside=(c,l)=>(c.z-l.z)*l.u-(c.x-l.x)*l.v
const shows=({group,later=0},t)=>{const s=(((t-later)%cycle+cycle)%cycle+cycle-green[group][0])%cycle;return s<green[group][1]-green[group][0]+LIMITS.amber}

// Customers at Am Stern have numbers from 600. They may only appear beside a standing car or in the door of a shop,
// and nobody drives into them or their trolleys. A car that stands may be touched, for they get out of it.
const shops=JSON.parse(read('src/data/towns/geretsried-stern.json')), frames=JSON.parse(read('names.json'))
const doors=['stern','heininger'].flatMap(name=>{
  const {x,z,angle}=frames[name], u=Math.cos(angle), v=Math.sin(angle)
  return shops[name].doors.map(({d,s})=>[x+u*d-v*s,z+v*d+u*s])
})
function customers(map){
  let before=null, last=null, most=0
  const wrong=new Map, met=new Map
  for(let t=0;t<=PERIOD;t+=.1){
    const cars=span(e.cars,map,t).filter(c=>c.x>1600 && c.x<1960 && c.z>1780 && c.z<2000), all=span(e.people,map,t).filter(q=>q.seed>=600 && q.seed<900)
    most=Math.max(most,all.length)
    if(before) for(const [from,to] of [[before,all],[all,before]]) for(const q of from){
      if(to.some(d=>d.seed===q.seed && Math.hypot(d.x-q.x,d.z-q.z)<.9)) continue
      if(!doors.some(([x,z])=>Math.hypot(x-q.x,z-q.z)<2.2) && !cars.some(c=>Math.hypot(c.x-q.x,c.z-q.z)<1.9)) note(wrong,q,t)
    }
    for(const q of all){
      if(inside(q,.08,.08)) note(met,{x:q.x,z:q.z},t)
      for(const c of cars){
        const o=last?.find(o=>o.seed===c.seed && Math.hypot(o.x-c.x,o.z-c.z)<2), dx=q.x-c.x, dz=q.z-c.z
        if(o && Math.hypot(o.x-c.x,o.z-c.z)>.02 && Math.abs(dx*c.u+dz*c.v)<2.25 && Math.abs(-dx*c.v+dz*c.u)<1.05) note(met,q,t)
      }
    }
    before=all;last=cars
  }
  console.log('Customers at Am Stern: up to',most,'on foot at once')
  assert.ok(most>5)
  assert.deepEqual(list(wrong),[],'a customer appears or vanishes in the open')
  assert.deepEqual(list(met),[],'a customer walks through something or is run over')
}

// ---- Buses ----
const atBus=(b,q)=>{const dx=q.x-b.x, dz=q.z-b.z;return [dx*b.u+dz*b.v,-dx*b.v+dz*b.u]}
// Is someone inside a bus that stands at a stop? There the body hides who comes or goes.
const aboard=(buses,q)=>buses.some(b=>{const [along,side]=atBus(b,q);return b.state>=4 && Math.abs(along)<BUS.half-.5 && Math.abs(side)<BUS.wide-.4})
// Is the same person still, or already, within a step of here? With a map and a time, or in a bus that stands there?
const stays=(people,q,map,t)=>people.some(p=>p.seed===q.seed && Math.hypot(p.x-q.x,p.z-q.z)<.9) || map!==undefined && aboard(span(e.buses,map,t),q)
function calls(stands){
  // What the timetable owes: every stop on the map of every line that runs.
  const {stops,lines}=JSON.parse(read('src/data/towns/geretsried-buses.json')), where=new Map(stops.map(s=>[s.osm,{...s,at:local(s.at)}])), missed=[]
  let made=0
  for(const line of lines.filter(l=>BUS_LINES.includes(l.ref))) for(const osm of line.stops){
    const {name,at:[x,z]}=where.get(osm)
    if(!tiles.some(({at})=>Math.max(Math.abs(x-at[0]*TILE),Math.abs(z-at[1]*TILE))<=TILE/2)) continue
    // The pole is on the right of the bus, near its front, and it stands there for at least 12 seconds.
    const met=stands.filter(b=>b.ref===line.ref).filter(b=>{const [along,side]=atBus(b,{x,z});return along>-6 && along<20 && side>.4 && side<11})
    if(met.some(b=>b.until-b.from>=BUS.hold[0]-.3)) made++;else missed.push(line.ref+' '+line.to+': '+name+' '+Math.round(x)+','+Math.round(z)+' ('+met.length+')')
  }
  return {made,missed}
}
function buses(map,title,every){
  const on=(x,z)=>map.some(({at})=>Math.max(Math.abs(x-at[0]*TILE),Math.abs(z-at[1]*TILE))<=TILE/2)
  // Over the edge of the model nobody sees it any more. Every part of it must be out there.
  const seen=b=>[-1,-.5,0,.5,1].some(a=>[-1,1].some(s=>on(b.x+b.u*a*BUS.half-b.v*s*BUS.wide,b.z+b.v*a*BUS.half+b.u*s*BUS.wide)))
  const {lines}=JSON.parse(read('src/data/towns/geretsried-buses.json')), wrong=Object.fromEntries(['jumps','hits','scrapes','lights','moving','doors'].map(k=>[k,new Map])), stands=[], waits=new Map
  let before=null, most=0, people=null, entered=0, left=0
  const step=.1
  for(let i=0;i<=PERIOD/step+1;i++){
    const t=i*step, list=span(e.buses,map,t).map(b=>({...b,long:BUS.half,wide:BUS.wide})), cars=span(e.cars,map,t), all=span(e.people,map,t).filter(q=>q.seed>58 && q.seed<99)
    most=Math.max(most,list.length)
    if(before) for(const [from,to] of [[before,list],[list,before]]) for(const b of from) if(seen(b) && !to.some(c=>c.seed===b.seed && Math.hypot(c.x-b.x,c.z-b.z)<LIMITS.bus)) note(wrong.jumps,b,t)
    list.forEach((b,k)=>{
      for(const c of [...cars,...list.slice(k+1)]) if(Math.abs(c.x-b.x)<12.5 && Math.abs(c.z-b.z)<12.5 && c.y>-1.4 && !boxed(b,c)) note(wrong.hits,b,t)
      for(const a of [-5,0,5]) for(const p of solid.get(square(b.x+b.u*a,b.z+b.v*a))??[]) if(Math.hypot(p.x-b.x,p.z-b.z)<7+p.long && !boxed(b,p)) note(wrong.scrapes,b,t)
      if(i%5===0 && inside(b,BUS.half-.1,BUS.wide-.12)) note(wrong.scrapes,b,t)
      const o=before?.find(c=>c.seed===b.seed && Math.hypot(c.x-b.x,c.z-b.z)<LIMITS.bus), moved=o?Math.hypot(o.x-b.x,o.z-b.z):0
      for(const l of o?stopLines:[]) if(Math.abs(b.x-l.x)<14 && Math.abs(b.z-l.z)<14 && o.u*l.u+o.v*l.v>.8 && beside(o,l)<l.right && beside(o,l)>-l.left){
        const nose=c=>front(c,l)-2.08+BUS.half
        if(nose(o)<0 && nose(b)>=0 && !shows(l,t-step)) note(wrong.lights,b,t)
      }
      // At 4 it has come to its stop, above that the doors are open.
      if(b.state>4 && moved>LIMITS.doors) note(wrong.doors,b,t)
      for(const q of all){
        const [along,side]=atBus(b,q)
        if(Math.abs(along)<BUS.half+.05 && Math.abs(side)<BUS.wide+.05 && (moved>.001 || b.state<4)) note(wrong.moving,q,t)
      }
      // One entry per stand.
      const key=b.seed+':'+Math.round(b.x)+':'+Math.round(b.z)
      if(b.state>=4){
        if(!waits.has(key)){waits.set(key,{...b,ref:lines[Math.floor((b.seed-1000)/10)].ref,from:t});stands.push(waits.get(key))}
        waits.get(key).until=t
      }
    })
    if(people) for(const q of all) if(!stays(people,q) && aboard(list,q)) left++
    if(people) for(const q of people) if(!stays(all,q) && aboard(before,q)) entered++
    before=list;people=all
  }
  const {made,missed}=calls(stands)
  console.log(`${title}: up to ${most} buses, ${made} calls at stops, ${entered} people get on and ${left} off`)
  assert.deepEqual(list(wrong.jumps),[],'a bus appears or vanishes in view')
  assert.deepEqual(list(wrong.hits),[],'a bus touches a car or another bus')
  assert.deepEqual(list(wrong.scrapes),[],'a bus drives through a parked car, a wall, a tree or furniture')
  assert.deepEqual(list(wrong.lights),[],'a bus passes a red light')
  assert.deepEqual(list(wrong.doors),[],'a bus drives with open doors')
  assert.deepEqual(list(wrong.moving),[],'someone boards a moving bus or is touched by one')
  if(!every) return
  assert.deepEqual(missed,[],'a bus leaves out a stop')
  if(!whole) return
  assert.ok(entered>100 && left>100)
  // The two lines that stay on the B11 stop there as well.
  const {stops}=JSON.parse(read('src/data/towns/geretsried-buses.json')), at=name=>stops.filter(s=>s.name===name).map(s=>local(s.at))
  for(const [name,refs] of [['Rathaus B11',['374','X970']],['Sankt Nikolaus',['374']],['Stein B11',['374']]]) for(const ref of refs)
    assert.equal(new Set(stands.filter(b=>b.ref===ref && at(name).some(([x,z])=>Math.hypot(b.x-x,b.z-z)<24)).map(b=>Math.round(b.u+b.v))).size,2,`Line ${ref} does not stop at ${name} in both directions`)
}

// ---- Main roads ----
// Cars get past a bus in a bay at their own pace, and queue behind one that stands in the lane. Nobody brakes hard, also not when the
// timetable starts again, and enough cars drive straight on through the junction in the centre.
const primary=JSON.parse(read('src/data/towns/geretsried-roads.json')).ways.filter(w=>w.highway==='primary').flatMap(({points})=>points.slice(1).map((p,k)=>[local(points[k]),local(p)]))
// How far a point lies from the middle of the B11 or the other main road in the west.
const fromMain=({x,z})=>Math.min(...primary.map(([a,b])=>{
  const u=b[0]-a[0], v=b[1]-a[1], t=Math.min(1,Math.max(0,((x-a[0])*u+(z-a[1])*v)/(u*u+v*v||1)))
  return Math.hypot(a[0]+u*t-x,a[1]+v*t-z)
}))
function mainRoads(map){
  const step=.2, straight=lines.filter(l=>l.group===0), passed=[], queued=new Set, resumed=new Set, hard=new Map
  let before=new Map, through=0, hardest=0
  for(let i=0;i<=(PERIOD+20)/step;i++){
    const t=i*step, cars=span(e.cars,map,t), standing=span(e.buses,map,t).filter(b=>b.state>=4), now=new Map
    for(const c of cars){
      const o=before.get(c.seed)
      now.set(c.seed,c)
      if(!o || Math.hypot(o.x-c.x,o.z-c.z)>6) continue
      c.speed=Math.hypot(o.x-c.x,o.z-c.z)/step
      const braking=o.speed===undefined?0:(o.speed-c.speed)/step
      if(braking>1.9 && fromMain(c)<5){hardest=Math.max(hardest,braking);if(braking>LIMITS.drawn) note(hard,c,t)}
      if(i<PERIOD/step) for(const l of straight) if(Math.abs(c.x-l.x)<8 && Math.abs(c.z-l.z)<8 && o.u*l.u+o.v*l.v>.8 && Math.abs(beside(o,l))<l.right && front(o,l)<0 && front(c,l)>=0) through++
      for(const b of standing) if(Math.abs(c.x-b.x)<50 && Math.abs(c.z-b.z)<50 && c.u*b.u+c.v*b.v>.9){
        const [was,off]=atBus(b,o), [is]=atBus(b,c)
        // The bus is on the right of those who pass.
        if(was<0 && is>=0 && off<0 && off>-6) passed.push(c.speed)
        if(is<-8 && is>-40 && Math.abs(off)<1.3 && c.speed<.1) queued.add(c.seed)
      }
      if(queued.has(c.seed) && c.speed>5) resumed.add(c.seed)
    }
    before=now
  }
  const quick=passed.filter(v=>v>10).length
  console.log(`Main roads: ${through} cars straight on through the junction, ${passed.length} pass a bus in a bay, ${quick} of them faster than 36 km/h, ${queued.size} queue behind a bus, hardest braking ${hardest.toFixed(1)} m/s²`)
  if(has(0,0)) assert.ok(through>=150,'too few cars get through the junction')
  if(whole) assert.ok(passed.length>=20 && quick>=passed.length/2,'a bus in a bay holds up the cars')
  if(whole) assert.ok(queued.size>=5,'nobody queues behind a bus in its lane')
  assert.deepEqual([...queued].filter(seed=>!resumed.has(seed)),[],'a queue behind a bus does not dissolve')
  assert.deepEqual(list(hard),[],'someone brakes hard')
}

function follow(map,title){
  for(const tile of map) tile.sides=open(tile,map)
  const on=(x,z)=>map.some(({at})=>Math.max(Math.abs(x-at[0]*TILE),Math.abs(z-at[1]*TILE))<=TILE/2)
  const within=c=>[[-1,-1],[-1,1],[1,-1],[1,1]].every(([a,b])=>on(c.x+a,c.z+b)), gone=c=>!within(c) || c.y<-1.4
  const jumps=new Map, crashes=new Map, scraped=new Map, lost=new Map, close=new Map, bumped=new Map, ran=new Map
  let before=null, earlier=null, most=0, passing=0, crossed=0
  // The fastest cars drive 1.3 m in this time. The last step is the first of the next timetable.
  const step=.05
  let aside=[]
  for(let i=0;i<=PERIOD/step+1;i++){
    const t=i*step, cars=span(e.cars,map,t), shown=cars.filter(c=>!gone(c))
    most=Math.max(most,cars.length)
    if(before) for(const [from,to] of [[before,cars],[cars,before]]) for(const c of from)
      if(!gone(c) && !to.some(d=>d.seed===c.seed && Math.hypot(d.x-c.x,d.z-c.z)<LIMITS.car)) note(jumps,c,t)
    // Nobody passes a stop line while the light is red.
    if(before && i%5===0){
      const then=new Map(aside.map(c=>[c.seed,c]))
      for(const c of cars) for(const l of lines){
        const o=then.get(c.seed)
        if(!o || Math.abs(c.x-l.x)>8 || Math.abs(c.z-l.z)>8 || o.u*l.u+o.v*l.v<.8 || beside(o,l)>l.right || beside(o,l)<-l.left || front(o,l)>=0 || front(c,l)<0) continue
        crossed++
        if(!shows(l,t-step*3)) note(ran,c,t)
      }
    }
    if(i%5===0) aside=cars
    before=cars
    if(i%2) continue
    for(let a=0;a<cars.length;a++) for(let b=a+1;b<cars.length;b++)
      if(Math.abs(cars[a].x-cars[b].x)<4.5 && Math.abs(cars[a].z-cars[b].z)<4.5 && !gone(cars[a]) && !boxed(cars[a],cars[b])) note(crashes,cars[a],t)
    for(const c of shown) if(c.y>-.05) for(const p of solid.get(square(c.x,c.z))??[]) if(Math.hypot(c.x-p.x,c.z-p.z)<2.3+p.long && !boxed(c,p)) note(scraped,{x:p.x,z:p.z},t)
    // Riders and walkers from the timetable and the visitors of the market, but not those behind the counters.
    const all=[...span(e.bikes,map,t).filter(q=>q.seed>=300 && q.seed<400),...span(e.people,map,t).filter(q=>q.seed<99 && q.seed!==58)]
    passing=Math.max(passing,all.length)
    // Every half second is enough here. The market has its own furniture between its visitors.
    if(i%10===0){
      for(const c of shown) if(c.y>-.05 && inside(c,1.95,.75)) note(bumped,c,t)
      for(const q of all) if(q.seed>58 && inside(q,.08,.08)) note(bumped,q,t)
    }
    if(earlier) for(const [from,to] of [[earlier,all],[all,earlier]]) for(const q of from)
      if(within(q) && !stays(to,q,map,t)) note(lost,q,t)
    earlier=all
    for(const q of all) for(const c of cars){
      const dx=q.x-c.x, dz=q.z-c.z
      if(c.y>-.5 && Math.abs(dx*c.u+dz*c.v)<2.5 && Math.abs(-dx*c.v+dz*c.u)<1.25) note(close,q,t)
    }
  }
  console.log(`${title}: up to ${most} cars, ${passing} riders and walkers, ${crossed} times over a stop line at a signal, in ${PERIOD} s`)
  assert.deepEqual(list(ran),[],'a car passes a red light')
  assert.deepEqual(list(jumps),[],'cars appear or vanish in view')
  assert.deepEqual(list(crashes),[],'cars overlap')
  assert.deepEqual(list(scraped),[],'a car drives through a parked one, a wall or a tree')
  assert.deepEqual(list(bumped),[],'someone goes through a lamp post or other furniture')
  assert.deepEqual(list(lost),[],'someone on a path appears or vanishes in view')
  assert.deepEqual(list(close),[],'someone on a path is run over')
  return most
}
if(asked('customers') && has(4,4)) customers(tiles.filter(({at})=>at[0]>=3 && at[0]<=5 && at[1]>=3 && at[1]<=5))
for(const tile of tiles) tile.sides=open(tile,tiles)
const title=whole?`All ${tiles.length} tiles`:`${tiles.length} tiles`
if(asked('buses')) buses(tiles,title,true)
if(asked('roads')) mainRoads(tiles)
if(asked('follow')) follow(tiles,title)
if(whole && tiles.length>1){
  if(asked('follow')) follow([tiles[0]],'The centre alone')
  if(asked('buses')) buses([tiles[0]],'The centre alone',false)
}
console.log('Standing:',Object.entries(counts).map(([k,n])=>n+' '+k).join(', ')+', furniture on',Math.round(furniture.size*CELL**2),'m².','Rows: up to',used,'of',size,'floats')
