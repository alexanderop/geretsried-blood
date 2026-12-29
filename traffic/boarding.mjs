// Passengers. Everyone gets off at the rear door, goes for a walk near the stop, comes back, waits there and gets on the next
// bus at the front door. So nobody appears or vanishes in view, and as many get on as get off.
import {Line,far,rounded} from './geometry.mjs'
import {dodged,names,outside,solid} from './survey.mjs'
import {PERSON} from './paths.mjs'
import {PERIOD,numberOf,pace} from './timetable.mjs'
import {planPassenger} from './people.mjs'
import {PASSENGER} from './tuning.mjs'

// ---- When and where the buses stand ----
// The doors begin to open when the bus has stood for OPENS seconds, and are closed again before it leaves. A passenger inside is
// hidden by the body, also by its walls beside the open door.
const OPENS=1.7, APART=1.6, PACE=1.25, [FRONT,REAR]=names.busDoors
function calls(buses){
  const list=new Map
  for(const {id,track,drive} of buses){
    const add=(stop,[x,z,u,v],arrive,leave)=>list.set(stop.osm,[...list.get(stop.osm)??[],{stop,bus:numberOf(id),arrive,leave,at:([a,b])=>[x+u*a-v*b,z+v*a+u*b]}])
    for(const {stop,at,arrive,leave} of drive.halts) add(stop,track.pace.poses[at],arrive,leave)
  }
  // By the time within the timetable. The next bus of the last one comes in the next.
  const turn=call=>{const shift=Math.floor(call.arrive/PERIOD)*PERIOD;return {...call,arrive:call.arrive-shift,leave:call.leave-shift}}
  return [...list.values()].map(of=>of.map(turn).sort((a,b)=>a.arrive-b.arrive))
}
// The bus after this one for which there is enough time.
function next(list,k){
  for(let i=1;i<=list.length;i++){
    const call=list[(k+i)%list.length], shift=k+i>=list.length?PERIOD:0
    if(call.arrive+shift-list[k].arrive>110) return {...call,arrive:call.arrive+shift,leave:call.leave+shift}
  }
  return null
}

// ---- Ways ----
// Free of everything that stands there, also of the cars of residents: stands holds their places in the drives. Such a car is away for a part of the time only.
export const free=(points,stands)=>{const line=new Line(points);return line.marks(.3).every(s=>{const body=[...line.pose(s,.3),...PERSON];return !solid.hit(body,0,.03) && !stands.hit(body,.3,.3)})}
// A way along the pavement or path at the stop, out and back on its other side.
function outing(walks,near,random,most){
  const {e,at}=near, forward=random()<.5, node=forward?e.b:e.a, line=forward?e.line:new Line([...e.line.points].reverse()), from=forward?at:e.line.length-at
  if(line.length-from<8) return null
  const long=Math.min(line.length-1,from+18+random()*most), steps=[[{line:new Line(line.part(from,long)),half:e.half,bikes:e.bikes},true]]
  if(node && long>line.length-1.5 && random()<.4){
    const best=walks.spread(node,false,random,new Set([e]),20+random()*most*.6), ends=[...best.keys()].filter(n=>!n.startsWith('out') && n!==node)
    if(ends.length) steps.push(...walks.chain(best,ends[Math.floor(random()*ends.length)]).reverse().map(([f,a])=>[f,f.a===a]))
  }
  const way=walks.track({steps,returns:true},false,PACE,(random()-.5)*.16)
  // Someone who waits at a kerb would be in the way of the next. So most stay on this side of the street.
  return way && !way.blocked && (!way.spots.length || random()<.05)?way:null
}
// Where no pavement is mapped, or it is full: up and down beside the street, behind the bus.
function verge(call,random,stands){
  const far=REAR-6-random()*26, near=2.4+random()*1.6, points=[[REAR,near],[far,near],[far-.4,near+.55],[far,near+1.1],[REAR+1,near+1.1]].map(call.at), line=dodged(new Line(points),[.3,.3],.3,.05,1.4,1.4)
  return line.marks(1).every(s=>outside(...line.at(s))>.15) && free(line.points,stands)?{line,spots:[],limits:[[0,()=>PACE]]}:null
}
function byStop(walks,call){
  const door=call.at([REAR,3])
  return walks.edges.filter(e=>!e.riders && !e.crossing && !e.street && e.line.length>12).map(e=>{const [gap,at]=e.line.nearest(door);return {e,gap,at}}).filter(n=>n.gap<9).sort((a,b)=>a.gap-b.gap).slice(0,4)
}
// Places to wait, the ones near the front door first. They are on the pavement, clear of the sign and of those who come out at the rear.
function waiting(call,taken){
  const list=[]
  for(const b of [2.45,3.15,3.85]) for(let a=5.4;a>.3;a-=.8){
    const spot=[a+(b===3.15?.4:0),b], p=call.at(spot)
    if(outside(...p)>.3 && !solid.hit([...p,1,0,.34,.34]) && taken.every(q=>far(p,q)>.78)) list.push(spot)
  }
  // The front of the queue is at the front door. Whoever comes later stands behind the others and need not pass them.
  return list.sort((p,q)=>q[0]-p[0])
}
function made(points,kind,speed,more){
  const track={line:new Line(points),spots:[],limits:[[0,()=>speed]],ramps:[],kind,...more}
  track.pace=pace(track,kind)
  return track
}
function passenger(call,then,order,attempt,{walks,stands,near,random,taken,ways}){
  const spots=waiting(then,taken).filter(([a])=>a<=(ways.at(-1)?.behind??9)), spot=spots[Math.floor(random()*Math.min(5,spots.length))], most=Math.min(95,(then.arrive-call.arrive-70)*.4)
  // Some walk together: the second goes the same way behind the first.
  const way=attempt%3===2 && ways.length?ways[Math.floor(random()*ways.length)]:near.length && attempt%3?outing(walks,near[Math.floor(random()**2*near.length)],random,most):verge(call,random,stands)
  if(!spot || !way) return null
  const [a,b]=spot, speed=way.limits[0][1](), out=rounded([...[[REAR+1.3,0],[REAR,.35],[REAR,1.9]].map(call.at),way.line.at(2)],1.2), back=[[a,b+.5],[a,b]].map(then.at)
  const first=new Line(out)
  const before=first.length-2
  const off=made([...out,...way.line.part(2,way.line.length-1.5).slice(1),...back],{...PASSENGER,boards:call.bus},speed,{halt:true,spots:way.spots.map(s=>({...s,line:s.line+before,exit:s.exit+before}))})
  const on=made(rounded([[a,b],[FRONT,Math.min(b,2.2)],[FRONT,.45],[FRONT-1.3,0]],.8).map(then.at),{...PASSENGER,boards:then.bus},1.25)
  // Clear of everything that stands there, from door to door.
  if(!free(off.line.part(2.2,off.line.length),stands) || !free(on.line.part(0,on.line.length-1.8),stands)) return null
  // One after the other through the doors. Whoever stands farther away sets off earlier.
  const walk=on.line.length/1.25
  for(const wait of [0,.5,1,1.6,2.4,3.4]){
    const drives=planPassenger(off,on,call.arrive+OPENS+order*2.3+wait/2,Math.max(then.arrive+.4,then.arrive+OPENS+1.7+order*APART+wait-walk),then.leave-1.8)
    if(drives) return {way,behind:a+.3,spot:then.at(spot),drives:[{track:off,drive:drives[0]},{track:on,drive:drives[1]}]}
  }
  return null
}
export function passengers(buses,walks,stands,random){
  const people=[], counts=[]
  for(const list of calls(buses)) list.forEach((call,k)=>{
    const then=next(list,k), tools={walks,stands,near:byStop(walks,call),random,taken:[],ways:[]}, goal=2+Math.floor(random()*5)
    let count=0
    for(let i=0;i<(!then?0:count<2?600:360) && count<goal;i++){
      const one=passenger(call,then,count,i,tools)
      if(!one) continue
      const seed=60+(people.length>>1)%39
      for(const {track,drive} of one.drives) people.push({track,drive,kind:2,seed})
      tools.taken.push(one.spot)
      tools.ways.push({...one.way,behind:one.behind})
      count++
    }
    counts.push({name:call.stop.name,count})
  })
  return {people,calls:counts}
}
