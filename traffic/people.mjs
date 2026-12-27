// Plan a single departure. The car timetable is fixed. Each kerb can delay
// the next step, but never changes any earlier step.
import {PERIOD,TICK,TICKS,run,calendar,meets,nearCars} from './timetable.mjs'
import {touch} from './geometry.mjs'

const crossings=new Map
function crossing(p,kind,at,exit){
  const poses=p.poses.slice(at,exit+1)
  const key=kind.half+':'+poses.map(([x,z])=>Math.round(x*2)+','+Math.round(z*2)).join(';')
  if(!crossings.has(key)) crossings.set(key,calendar(poses,kind))
  return crossings.get(key)
}

// First departure with enough consecutive free ticks, including across the timetable boundary.
export function gap(busy,arrival,duration,patience){
  let start=Math.ceil(arrival/TICK)
  const last=Math.floor((arrival+patience)/TICK), span=Math.ceil(duration/TICK)
  for(let k=start;start<=last;k++){
    if(busy[k%TICKS]) start=k+1
    else if(k-start>=span) return start*TICK
  }
  return null
}

// A long stretch on the carriageway is a shared lane. Short adjoining
// crossings without room to stop between them need a single gap.
function kerbs(t,kind){
  const p=t.pace, stops=[]
  for(const spot of t.spots){
    const at=Math.floor((spot.line-kind.nose)/p.step)
    const exit=Math.min(p.n,Math.ceil((spot.exit+kind.half)/p.step))
    if(at<3 || at>p.n-3 || spot.exit-spot.line>35) continue
    const previous=stops.at(-1)
    if(previous && at<previous.exit+3) previous.exit=exit
    else stops.push({at,exit})
  }
  return stops
}
function journey(p,stops,kind,start,loop){
  const steps=[]
  let from=loop?0:null, time=start
  for(let i=0;i<=stops.length;i++){
    const to=stops[i]?.at??null, r=run(p,kind,from,to)
    if(i){
      const {at,exit}=stops[i-1], busy=crossing(p,kind,at,exit)
      const when=gap(busy,time,r.t[exit-at],kind.patience)
      if(when===null) return null
      if(when>time) steps.push({pose:'wait',at,t0:time,duration:when-time})
      time=when
    }
    steps.push({pose:'move',at:r.first,t0:time,duration:r.t.at(-1),r})
    time+=r.t.at(-1)
    if(time>start+PERIOD) return null
    from=to
  }
  return {start,end:time,steps}
}

// A stretch covers up to four metres, or a pause. The middle of a
// moving stretch is at most two metres along the path from either end.
// Add room for a rider and the safety margin to each half of a stretch.
const occupied=new Map, size=12, reach=3.3, bucket=50
function keys({x,z,begin,end},visit){
  for(let i=Math.floor((x-reach)/size);i<=Math.floor((x+reach)/size);i++)
    for(let j=Math.floor((z-reach)/size);j<=Math.floor((z+reach)/size);j++)
      for(let k=Math.floor(begin/bucket);k<=Math.floor((end-1)/bucket);k++)
        if(visit((i*8192+j)*TICKS+k*bucket%TICKS)) return true
  return false
}
function body(s,tick){
  const {step:{r,at,t0},track,kind}=s
  if(!r) return [...track.pace.poses[at],kind.half,kind.wide]
  const dt=tick*TICK-t0
  let i=s.i
  while(i+2<r.t.length && r.t[i+1]<=dt) i++
  const q=dt-r.t[i], speed=r.v[i]+(r.v[i+1]-r.v[i])*q/(r.t[i+1]-r.t[i])
  const distance=(at+i)*track.pace.step+(speed+r.v[i])*q/2
  return [...track.line.pose(distance,kind.axles),kind.half,kind.wide]
}
function conflict(s,other){
  if(Math.abs(s.x-other.x)>2*reach || Math.abs(s.z-other.z)>2*reach) return false
  for(const shift of [-TICKS,0,TICKS]){
    const end=Math.min(s.end,other.end+shift)
    for(let tick=Math.max(s.begin,other.begin+shift);tick<end;tick++)
      if(touch(body(s,tick),body(other,tick-shift),s.kind.long,.04)) return true
  }
  return false
}
function blocked(s){
  if(keys(s,key=>occupied.get(key)?.some(other=>conflict(s,other)))) return true
  // Check unmarked driveways and shared lanes too. The car grid extends
  // 5.6 metres around each car, enough to cover the whole short stretch.
  if(nearCars(s.x,s.z)) for(let tick=s.begin;tick<s.end;tick++){
    const [x,z,u,v]=body(s,tick)
    if(meets(tick,x,z,u,v,0,s.kind,-1)) return true
  }
  return false
}
function stretches(track,kind,step,list){
  const {at,t0,r,duration}=step
  for(let i=0;i<(r?r.t.length-1:1);i+=8){
    const j=r?Math.min(i+8,r.t.length-1):0
    const begin=Math.ceil((t0+(r?r.t[i]:0))/TICK), end=Math.ceil((t0+(r?r.t[j]:duration))/TICK)
    if(begin===end) continue
    const [x,z]=track.pace.poses[at+Math.floor((i+j)/2)]
    const s={x,z,begin,end,i,track,kind,step}
    if(blocked(s)) return false
    list.push(s)
  }
  return true
}
export function planPerson(t,kind,start,loop){
  const stops=kerbs(t,kind), first=journey(t.pace,stops,kind,start,loop)
  if(!first) return null
  const drives=[first], list=[]
  if(loop){
    const count=Math.floor(PERIOD/(first.end-start+5))
    for(let i=1;i<count;i++){
      const next=journey(t.pace,stops,kind,start+i*PERIOD/count,true)
      if(!next || next.end>start+(i+1)*PERIOD/count) break
      drives.push(next)
    }
    drives.forEach((drive,i)=>{
      const until=drives[i+1]?.start??start+PERIOD
      drive.steps.push({pose:'wait',at:t.pace.n,t0:drive.end,duration:until-drive.end})
      drive.end=until
    })
  }
  for(const drive of drives) for(const step of drive.steps) if(!stretches(t,kind,step,list)) return null
  for(const s of list) keys(s,key=>{
    const others=occupied.get(key)
    if(others) others.push(s)
    else occupied.set(key,[s])
  })
  return drives
}
