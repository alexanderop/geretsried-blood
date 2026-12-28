// What every way needs before anyone drives on it, see stream.mjs.
import {CROSS,JOIN,ONCOMING,RIGHT} from './crossings.mjs'
import {CROWD} from './tuning.mjs'

const CELL=10, {slack:SLACK,quick:QUICK,spare:SPARE,full:FULL}=CROWD
const cellOf=(x,z)=>(Math.floor(x/CELL)+4096)*8192+Math.floor(z/CELL)+4096
// Who counts for someone who waits at a line. Nobody, if it is a light, or none at all.
export function mask({kind,left,group}){
  if(group===null && (kind==='yield' || kind==='stop')) return CROSS|JOIN
  return (group===null && kind==='equal'?RIGHT:0)|(left?ONCOMING:0)
}
export const stops=spot=>spot.kind==='halt' || mask(spot)>0

// When a bus is due to leave its stops, in seconds since it came in. That leaves it some time for lights and for
// others in its way, less on a main road than in the town.
function timetable({track:{pace:p},spots}){
  let i=0, time=0
  for(const s of spots) if(s.spot.kind==='halt'){
    for(let from=i;i<s.at;i++) time+=p.step/Math.max(1,Math.min(p.v[i],Math.sqrt(2*1.1*(i-from+1)*p.step),Math.sqrt(2*1.2*(s.at-i)*p.step)))*(p.v[i]>12?QUICK:SLACK)
    time+=s.spot.hold+SPARE
    s.leaves=time
  }
}


// Roundabouts, each with its middle, its radius and the metres that vehicles may take up in it. When it is full nobody gets out any more.
export const within=({x,z,r},[a,b])=>Math.hypot(a-x,b-z)<r
export function roundabouts(lanes){
  const rings=[]
  for(const {line} of lanes.filter(l=>l.ring)){
    const [x,z]=line.at(line.length/2), near=rings.find(r=>r.some(([a,b])=>Math.hypot(a-x,b-z)<40))
    if(near) near.push([x,z,line.length]);else rings.push([[x,z,line.length]])
  }
  return rings.map(parts=>{
    const mean=k=>parts.reduce((sum,p)=>sum+p[k],0)/parts.length, x=mean(0), z=mean(1)
    return {x,z,r:Math.max(...parts.map(([a,b])=>Math.hypot(a-x,b-z)))+2.5,room:parts.reduce((sum,p)=>sum+p[2],0)*FULL}
  })
}
// The places of a stretch in the order in which they become free again, and all places from which someone could touch it.
export function details(way,run,meets){
  if(run.own) return
  const until=new Map, others=new Set
  for(let i=run.first;i<=run.last;i++){
    until.set(way.place[i],i)
    const list=meets[way.place[i]]
    for(let k=0;k<list.length;k+=2) if(list[k+1]&CROSS) others.add(list[k])
  }
  run.own=[...until].sort((a,b)=>a[1]-b[1]);run.others=[...others]
}

// ---- One way ----
// Lines at which someone may have to wait. Whoever waits must not be in the way of others there. So a car stops farther back where a bus
// needs the room to turn. Gives the step at which it is clear of everyone, or the one it began at.
function clearing(way,meets){
  const {step}=way.track.pace, busy=new Set(way.shared)
  // A few metres after they have joined, two lanes are one. That is no place to wait either.
  const beside=new Set([...busy].filter(i=>meets[way.place[i]].some((v,k)=>k%2 && v&JOIN)).flatMap(i=>Array.from({length:Math.ceil(6/step)},(_,k)=>i+k)))
  for(const i of beside) busy.add(i)
  const back=(at,taken)=>{let i=at;while(i>1 && at-i<130 && taken.has(i)) i--;return taken.has(i)?null:i===at || taken.has(i-3)?i:Math.max(1,i-3)}
  return at=>back(at,busy)??back(at,beside)??at
}
function lines(way,meets,rings,clear){
  const {track,kind}=way, {pace:p,spots}=track
  // gate says over which line someone came, at is the step at which one waits, over the one at which one is past a light.
  const list=spots.filter(s=>s.kind!=='queue').map(spot=>({spot,gate:spot.lane?.id ?? track.line.at(spot.line).map(Math.round).join(),at:Math.max(1,Math.floor((spot.line-kind.nose)/p.step)),over:Math.ceil((spot.line-kind.half)/p.step)}))
  let halt=0
  for(const s of list){
    if(s.spot.kind==='halt'){halt=s.at;continue}
    // A bus that has just left its stop does not go back behind it.
    const at=clear(s.at)
    if(at>halt) s.at=at
  }
  list.forEach((s,k)=>{
    const before=list[k-1], inside=s.at+Math.round(14/p.step)
    s.ring=s.spot.kind==='halt'?undefined:rings.find(r=>!within(r,p.poses[s.at]) && within(r,p.poses[Math.min(p.n,inside)]))
    if(s.ring){let i=inside;while(i<p.n && within(s.ring,p.poses[i])) i++;s.out=i+Math.round(20/p.step)}
    // Who gives way just before a light still does so when it turns green.
    s.who=mask(s.spot) || (s.spot.group!==null && before && mask(before.spot)&JOIN && s.spot.line-before.spot.line<15?JOIN:0)
    // From where to where it is among those who come from another side.
    s.join=s.enter=null
    const end=Math.min(p.n,s.at+Math.round(48/p.step),list.slice(k+1).find(o=>stops(o.spot))?.at??1e9)
    for(let i=s.at;i<=end;i++) if(meets[way.place[i]].some((v,n)=>n%2 && v&JOIN)){s.enter??=i;s.join=i}
  })
  return list
}
// What every way needs besides its places: where its driver stops, and through which squares of the map it leads.
export function equip(way,squares,meets,rings){
  const {pace:p}=way.track, clear=clearing(way,meets), square=([x,z])=>{const k=cellOf(x,z);let n=squares.get(k);if(n===undefined) squares.set(k,n=squares.size);return n}
  way.spots=lines(way,meets,rings,clear)
  timetable(way)
  way.square=Int32Array.from(p.poses,square)
  way.hop=new Int32Array(p.n+1)
  for(let i=p.n;i>=0;i--) way.hop[i]=i===p.n?p.n+1:way.square[i]===way.square[i+1]?way.hop[i+1]:i+1
  // The squares that a body at each step reaches into, with some room beside it.
  const along=way.kind.half>3?[-7,-3.5,0,3.5,7]:[-3.1,0,3.1]
  way.reach=p.poses.map(([x,z,u,v])=>[...new Set(along.flatMap(a=>[-2,0,2].map(b=>square([x+u*a-v*b,z+v*a+u*b]))))])
  const runs=[]
  for(const [first,last] of way.runs){
    const wait=clear(first-1), before=runs.at(-1)
    // Without room to wait between two of them they are one.
    if(before && wait<=before.last) before.last=last;else runs.push({first,last,wait})
  }
  way.runs=runs
}
