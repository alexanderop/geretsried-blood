// The bus lines (geretsried-buses.json from OpenStreetMap): on which lane each stop lies, the way from stop to stop, and
// the line that something 12 m long drives along it. plan.mjs sends the buses, boarding.mjs the passengers.
import {Heap,Line,clamp,far} from './geometry.mjs'
import {json,local,onMap,outside,solid} from './survey.mjs'
import {BUS,BUS_LINES} from './tuning.mjs'
import {report} from './report.mjs'

const town=json('src/data/towns/geretsried-buses.json'), roads=new Map(json('src/data/towns/geretsried-roads.json').ways.map(w=>[w.osm,w.points.map(local)]))
const stops=town.stops.map(s=>({...s,at:local(s.at)})).filter(s=>onMap(...s.at))

// Buses do not cross car parks, but they have lanes of their own.
const open=lane=>!lane.lot || lane.lot==='bus'

// ---- Stops ----
// Every stop belongs to the nearest lane that has it on its right. Lanes on which its lines run come first.
function lanesAt(stop,lanes,rides){
  return lanes.filter(l=>open(l) && l.line.length>4).map(lane=>{
    const [gap,at]=lane.line.nearest(stop.at), q=lane.line.at(at), [u,v]=lane.line.way(at), right=(stop.at[1]-q[1])*u-(stop.at[0]-q[0])*v
    return {lane,at,gap,right,score:gap+(rides(lane)?0:6)}
  }).filter(m=>m.gap<11 && m.right>.4 && m.right>m.gap*.7).sort((a,b)=>a.score-b.score)
}

// Which stops have no lane, how many there are on the map, and at how many of them the lines that run call.
export const matching=({lanes})=>{
  const called=new Set(town.lines.filter(l=>BUS_LINES.includes(l.ref)).flatMap(l=>l.stops))
  return {all:stops.length,called:stops.filter(s=>called.has(s.osm)).length,lost:stops.filter(s=>!lanesAt(s,lanes,()=>true).length)}
}

// ---- From stop to stop ----
// Which lanes follow the mapped course of a line? A stretch may be missing, then the way goes on along other streets.
function follows(route){
  const near=new Set, name=(x,z)=>Math.floor(x/4)+','+Math.floor(z/4)
  for(const id of route.ways){
    const points=roads.get(id)
    if(!points) continue
    const line=new Line(points)
    for(const s of line.marks(2)){const [x,z]=line.at(s);for(const i of [-4,0,4]) for(const j of [-4,0,4]) near.add(name(x+i,z+j))}
  }
  const known=new Map
  return lane=>{
    if(!known.has(lane)){const marks=lane.line.marks(4);known.set(lane,marks.filter(s=>near.has(name(...lane.line.at(s)))).length>marks.length*.7)}
    return known.get(lane)
  }
}
// The quickest way from one of several lanes to a lane that is wanted, as a list of lanes.
function way(starts,wanted,{follow,rides,closed}){
  const best=new Map(starts.map(l=>[l,0])), via=new Map, queue=new Heap, done=new Set
  for(const l of starts) queue.push([0,l])
  while(queue.size){
    const [c,a]=queue.pop()
    if(done.has(a)) continue
    done.add(a)
    if(wanted(a) && (via.has(a) || starts.includes(a))){const list=[a];while(via.has(list[0])) list.unshift(via.get(list[0]));return list}
    for(const b of follow(a)){
      if(!open(b) || b.hand && !rides(b) || closed.has(a.id+','+b.id)) continue
      const d=c+(b.line.length/Math.max(3,b.speed(b.line.length/2))+2)*(rides(b)?1:b.rank<2?60:9)
      if(d<(best.get(b)??1e9)){best.set(b,d);via.set(b,a);queue.push([d,b])}
    }
  }
  return null
}
function course(route,net,closed=new Set){
  const rides=follows(route), {lanes}=net, found=[], lost=[]
  for(const id of route.stops){
    const stop=stops.find(s=>s.osm===id)
    if(!stop) continue
    const [match]=lanesAt(stop,lanes,rides)
    if(match) found.push({stop,...match});else lost.push(stop)
  }
  if(!found.length) return null
  const tools={follow:net.follow,rides,closed}, list=way(lanes.filter(l=>l.entry && open(l)),l=>l===found[0].lane,tools)
  if(!list) return {lost:[...found.map(f=>f.stop),...lost],why:'no way in'}
  const calls=[{...found[0],index:list.length-1}]
  for(const next of found.slice(1)){
    const last=calls.at(-1)
    if(next.lane===last.lane && next.at>last.at+15){calls.push({...next,index:last.index});continue}
    const more=way(net.follow(list.at(-1)).filter(l=>open(l) && !closed.has(list.at(-1).id+','+l.id)),l=>l===next.lane,tools)
    if(!more){lost.push(next.stop);continue}
    list.push(...more)
    calls.push({...next,index:list.length-1})
  }
  if(!list.at(-1).exit){
    const out=way(net.follow(list.at(-1)).filter(l=>!closed.has(list.at(-1).id+','+l.id)),l=>l.exit,tools)
    if(!out) return {lost,why:'no way out'}
    list.push(...out)
  }
  return {list,calls,lost}
}

// ---- The line of a bus ----
// A bus cannot follow the line of a car. It needs wider bends, for which it swings out to the other side as far as the
// carriageway allows, and it stops close to the kerb. So the line of a car is bent, metre by metre, like a rod between rails.
// pull says how hard the lane holds it.
const TRACK=1.12, BODY=[BUS.half,BUS.wide], soft=t=>{const k=clamp(t,0,1);return k*k*(3-2*k)}
// Where the middle of a standing bus is: its front door at the pole. Moved a little where the street bends or something is in the way.
function berth(line,at){
  const straight=s=>{const [a,b]=line.way(s-BUS.half), [c,d]=line.way(s+BUS.half);return a*c+b*d}
  let best=null
  for(const back of [6.1,5.2,7,4.2,8,3,9.5,2,11,1,13]){
    const s=at-back
    if(s<20 || s>line.length-20) continue
    const cost=(1-straight(s))*60+Math.abs(back-6.1)*.05
    if(!best || cost<best.cost) best={s,cost}
  }
  return best?.s
}
// Their places in the order of the drive. A line can pass the same stop twice, so each is looked for behind the one before it.
function called(line,calls){
  let from=0
  return calls.map(({stop,lane,at})=>{
    const p=lane.line.at(at), [u,v]=lane.line.way(at)
    let best=null
    for(let s=from;s<line.length;s++){
      const g=far(line.at(s),p), [a,b]=line.way(s)
      if(g<4 && a*u+b*v>.7 && (!best || g<best.g)) best={g,s}
      if(best && g>12) break
    }
    if(best) from=best.s
    return {stop,at:best && berth(line,best.s)}
  }).filter(c=>c.at)
}
// How far to the right of the lane the kerb, or that of a bay, lets a bus stand.
function berthed(line,at){
  const [x,z]=line.at(at), [,,u,v]=line.pose(at,3)
  let kerb=0
  // The junction at the Rathaus is drawn by hand. There the bus stops in its lane.
  if(outside(x,z)>0) return 0
  while(kerb<7 && outside(x-v*(kerb+.1),z+u*(kerb+.1))<0) kerb+=.1
  const near=[-12,-8,-4,0,4,8,12].map(s=>line.pose(at+s,BUS.axles)), clear=d=>!near.some(([x,z,u,v])=>solid.hit([x-v*d,z+u*d,u,v,...BODY],0,.15))
  let d=clamp(kerb-BUS.wide-.22,-.4,5)
  while(d>0 && !clear(d)) d-=.1
  return d
}
function rod(line,halts,pull){
  const n=Math.ceil(line.length), step=line.length/n, aim=[]
  for(let i=0;i<=n;i++){
    const s=i*step, [x,z]=line.at(s), [,,u,v]=line.pose(s,1.5)
    let d=0
    for(const {at} of halts){const near=soft((25-Math.abs(s-at))/19);if(near>0) d=near*berthed(line,at)}
    aim.push([x-v*d,z+u*d])
  }
  const p=aim.map(q=>[...q]), busy=new Uint8Array(n+1)
  // Only the parts around a bend, or beside something, have to move.
  const wake=(i,reach)=>busy.fill(1,Math.max(3,i-reach),Math.min(n-2,i+reach+1))
  for(let i=2;i<n-1;i++) if(bent(p,i)>.75/BUS.turn || outside(...p[i])>-TRACK) wake(i,24)
  relax(p,aim,busy,800,pull)
  for(let round=0,look=null;round<90;round++){
    const list=beside(p,look)
    if(!list.length) break
    busy.fill(0)
    for(const {i,u,v,side} of list){
      wake(i,20)
      for(let k=-9;k<=9;k++) if(aim[i+k] && i+k>3 && i+k<n-3){const m=.03*side*(1-Math.abs(k)/10);for(const q of [aim[i+k],p[i+k]]){q[0]-=v*m;q[1]+=u*m}}
    }
    relax(p,aim,busy,40,pull)
    // Nothing else has moved.
    look=[...busy.keys()].filter(i=>busy[i])
  }
  return new Line(p)
}
const bent=(p,i)=>{
  const a=p[i-2], b=p[i], c=p[i+2], e=[b[0]-a[0],b[1]-a[1]], f=[c[0]-b[0],c[1]-b[1]]
  return Math.abs(Math.atan2(e[0]*f[1]-e[1]*f[0],e[0]*f[0]+e[1]*f[1]))/((Math.hypot(...e)+Math.hypot(...f))/2)
}
function relax(p,aim,busy,rounds,pull){
  const list=[...busy.keys()].filter(i=>busy[i])
  for(let round=0;round<rounds;round++){
    for(const i of list){
      const k=bent(p,i)*BUS.turn, q=p[i]
      // What is bent too much moves in, and its neighbours move out by as much. So a tight corner swings wide instead of being cut.
      if(k>.94){const f=.5*Math.min(1,k-.84);for(const c of [0,1]){const m=((p[i-2][c]+p[i+2][c])/2-q[c])*f;q[c]+=m;p[i-2][c]-=m*.45;p[i+2][c]-=m*.45}}
      else for(const c of [0,1]) q[c]+=(aim[i][c]-q[c])*pull
    }
    for(const i of list){
      const q=p[i], f=outside(...q)+TRACK
      if(f<=0) continue
      const gx=outside(q[0]+.1,q[1])+TRACK-f, gz=outside(q[0],q[1]+.1)+TRACK-f, l=Math.hypot(gx,gz)
      if(l>.001){const m=Math.min(f,.3)*.6/l;q[0]-=gx*m;q[1]-=gz*m}
    }
  }
}
// Where the body comes too close to something: the point, its heading, and the side that is free.
function beside(p,places){
  const list=[]
  for(const i of places??p.keys()){
    if(i<3 || i>p.length-4) continue
    const [a,b]=[p[i-3],p[i+3]], d=far(a,b), u=(b[0]-a[0])/d, v=(b[1]-a[1])/d, x=(a[0]+b[0])/2, z=(a[1]+b[1])/2, hit=solid.hit([x,z,u,v,...BODY],.05,.16)
    // A long wall counts where it is nearest.
    if(hit){
      const t=clamp((x-hit[0])*hit[2]+(z-hit[1])*hit[3],-hit[4],hit[4]), side=(hit[1]+hit[3]*t-z)*u-(hit[0]+hit[2]*t-x)*v
      list.push({i,u,v,side:side>0?-1:1})
    }
  }
  return list
}
// Beyond the edge of the map it goes on until the whole bus is out of sight.
function prolonged(line){
  const [a,b]=[line.at(0),line.at(line.length)], [u,v]=line.way(0), [g,h]=line.way(line.length), out=9
  return new Line([[a[0]-u*out,a[1]-v*out],...line.points,[b[0]+g*out,b[1]+h*out]])
}
// The way of a bus in the form that timetable.mjs plans: line, places to wait, speed limits.
function trackOf({list,calls},net,pull){
  const plain=net.track(list), whole=prolonged(plain.line), halts=called(whole,calls), line=rod(whole,halts,pull), n=line.points.length-1, step=whole.length/n
  // The points of both lines belong together one by one, so every place on one has its place on the other.
  const over=s=>{const k=clamp(s/step,0,n), i=Math.min(n-1,Math.floor(k));return line.reach[i]+(line.reach[i+1]-line.reach[i])*(k-i)}
  const back=s=>{const i=line.index(clamp(s,0,line.length));return (i+(s-line.reach[i])/(line.reach[i+1]-line.reach[i]))*step-9}
  const speed=s=>{const at=back(s);let k=0;while(k+1<plain.limits.length && plain.limits[k+1][0]<=at) k++;return plain.limits[k][1](clamp(at,0,plain.line.length))}
  // Two mapped points can belong to one stop.
  const stands=halts.filter((h,k)=>!k || h.at-halts[k-1].at>14).map(({stop,at},k)=>({kind:'halt',left:false,group:null,line:over(at)+BUS.nose,stop,hold:BUS.hold[0]+(stop.osm*7+k*3)%(BUS.hold[1]-BUS.hold[0]+1)}))
  return {line,limits:[[0,speed]],ramps:[],spots:[...plain.spots.map(s=>({...s,line:over(s.line+9)})),...stands].sort((a,b)=>a.line-b.line)}
}
// Where it would hit something, or where a bend or a kerb is worse than a driver could manage: [place, what].
function faults(line){
  const found=[]
  for(const s of line.marks(.5)){
    const pose=line.pose(s,BUS.axles), [,,a,b]=line.pose(s-1.5,.7), [,,c,d]=line.pose(s+1.5,.7), bend=Math.abs(Math.atan2(a*d-b*c,a*c+b*d))/3
    const what=solid.hit([...pose,...BODY],0,.01)?'something in the way':outside(...line.at(s))>.45?'the kerb':bend>1/4?'a bend of '+(1/bend).toFixed(1)+' m':null
    if(what) found.push([line.at(s),what])
  }
  return found
}
// Closes the turn beside the first fault, or the way into that lane. False if there is none.
function shut(list,closed,[at]){
  const near=list.map(lane=>lane.line.nearest(at)), k=near.reduce((best,[gap],i)=>gap<near[best][0]?i:best,0), ends=near[k][1]>list[k].line.length-20 && k+1<list.length
  if(!ends && !k) return false
  closed.add(ends?list[k].id+','+list[k+1].id:list[k-1].id+','+list[k].id)
  return true
}

// Where a line ends at a stop in the town and starts again from there, its bus turns round and goes back. If that is so at
// both ends, it turns at the one from which the edge of the map is farther.
function services(net){
  const place=id=>stops.find(s=>s.osm===id)?.name, meet=(a,b)=>a.to===b.from && a.to===place(a.stops.at(-1)) && b.from===place(b.stops[0])
  const join=(a,b)=>({...b,from:a.from,turn:b.stops[0],stops:[...a.stops.slice(0,-1),...b.stops],ways:[...a.ways,...b.ways]})
  const long=route=>course(route,net)?.list?.reduce((sum,lane)=>sum+lane.line.length,0) ?? Infinity
  const all=town.lines.map((route,board)=>({...route,board}))
  return BUS_LINES.flatMap(ref=>{
    const [a,b]=all.filter(r=>r.ref===ref), whole=b?[[a,b],[b,a]].filter(([one,two])=>meet(one,two)).map(pair=>join(...pair)):[]
    return whole.length?whole.sort((a,b)=>long(a)-long(b)).slice(0,1):b?[a,b]:[a]
  })
}
// Every line that runs, in both directions. A turn that no bus can make is closed, and the way goes round it.
export function fleet(net){
  return services(net).flatMap(route=>{
    const closed=new Set
    for(let round=0;round<8;round++){
      const found=course(route,net,closed)
      if(!found?.list){report.noBus(route,found?.why ?? 'no stop on the map');return []}
      let track, wrong
      for(const pull of [.01,.007,.004,.002]){
        track=trackOf(found,net,pull);wrong=faults(track.line)
        if(!wrong.length) break
      }
      if(!wrong.length) return [{route,track,lost:found.lost}]
      report.fault(route,wrong)
      if(!shut(found.list,closed,wrong[0])) break
    }
    report.noBus(route,'a place it cannot pass')
    return []
  })
}
// Where the bus of a line turns round, its way is planned in two parts, so that it can rest there until the other side is free.
export function parted(track,turn){
  const spot=track.spots.find(s=>s.kind==='halt' && s.stop.osm===turn)
  if(!spot) return [track]
  const at=spot.line-BUS.nose, {line,limits:[[,speed]]}=track, [here,there]=[line.part(0,at),line.part(at,line.length)].map(p=>new Line(p))
  return [{...track,line:here,halt:true,spots:track.spots.filter(s=>s.line<at)},
    {...track,line:there,rests:spot.stop,limits:[[0,s=>speed(s+at)]],spots:track.spots.filter(s=>s.line>spot.line+4).map(s=>({...s,line:s.line-at}))}]
}
// Where the buses stand at their stops: x, z and the way they look.
export const berths=buses=>buses.flatMap(({track})=>[...track.rests?[0]:[],...track.spots.filter(s=>s.kind==='halt').map(s=>Math.floor((s.line-BUS.nose)/track.pace.step))].map(k=>track.pace.poses[k]))
