// Plan a single departure. The car timetable is fixed. Each kerb can delay
// the next step, but never changes any earlier step.
import {PERIOD,TICK,TICKS,run,calendar,meets,nearCars} from './timetable.mjs'
import {touch} from './geometry.mjs'
import {staged} from './survey.mjs'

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
  // Between two of the places that pace() has worked out.
  const {poses,n,step}=track.pace, far=at+i+(speed+r.v[i])*q/2/step, k=Math.min(n-1,Math.floor(far)), f=far-k, a=poses[k], b=poses[k+1], u=a[2]+(b[2]-a[2])*f, v=a[3]+(b[3]-a[3])*f, l=Math.hypot(u,v)||1
  return [a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,u/l,v/l,kind.half,kind.wide]
}
function conflict(s,other){
  if(Math.abs(s.x-other.x)>2*reach || Math.abs(s.z-other.z)>2*reach) return false
  for(const shift of [-TICKS,0,TICKS]){
    const begin=Math.max(s.begin,other.begin+shift), end=Math.min(s.end,other.end+shift)
    if(begin>=end) continue
    // Two who both stand still need to be compared only once.
    const last=s.step.r || other.step.r?end:begin+1, me=s.step.r?null:body(s,begin), him=other.step.r?null:body(other,begin-shift)
    for(let tick=begin;tick<last;tick++) if(touch(me??body(s,tick),him??body(other,tick-shift),s.kind.long,.04)) return true
  }
  return false
}
// The staged people keep to their own times, so everyone else goes round them. cast lists them for every tick.
const cast=Array.from({length:TICKS},(_,tick)=>staged(tick*TICK)), scenery=new Set, plot=v=>Math.floor(v/4)
for(const list of cast) for(let i=0;i<list.length;i+=2) for(const a of [-3,0,3]) for(const b of [-3,0,3]) scenery.add(plot(list[i]+a)+','+plot(list[i+1]+b))
function intrudes(s){
  if(!scenery.has(plot(s.x)+','+plot(s.z))) return false
  for(let tick=s.begin;tick<s.end;tick++){
    const [x,z,u,v]=body(s,tick), list=cast[(tick%TICKS+TICKS)%TICKS]
    for(let i=0;i<list.length;i+=2){
      const dx=list[i]-x, dz=list[i+1]-z
      if(Math.abs(dx*u+dz*v)<s.kind.half+.45 && Math.abs(dx*v-dz*u)<s.kind.wide+.4) return true
    }
  }
  return false
}
function blocked(s){
  if(intrudes(s)) return true
  if(keys(s,key=>occupied.get(key)?.some(other=>conflict(s,other)))) return true
  // Check unmarked driveways and shared lanes too. The grid extends
  // 3.5 metres around each car or bus, enough to cover the whole short stretch.
  if(nearCars(s.x,s.z)) for(let tick=s.begin;tick<s.end;tick++){
    const [x,z,u,v]=body(s,tick)
    if(meets(tick,x,z,u,v,0,s.kind,s.kind.boards||-1)) return true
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
// Several walks one after the other, by one person who waits in between. Each begins as soon as nobody is in the way.
const DELAYS=[0,.6,1.4,2.4,4,6,9,13,18,24,31]
function follow(parts,begin,list){
  const drives=[]
  let ready=begin
  for(const {track,kind,type,pause} of parts){
    const stops=kerbs(track,kind), last=drives.at(-1)
    let found=null
    for(const delay of DELAYS){
      const drive=journey(track.pace,stops,kind,ready+delay,false), tried=[...list]
      if(!drive) continue
      const hold=last && {pose:'wait',at:last.track.pace.n,t0:last.drive.end,duration:drive.start-last.drive.end}
      if(hold && !stretches(last.track,kind,hold,tried)) return null
      if(!drive.steps.every(step=>stretches(track,kind,step,tried))) continue
      found={drive,tried}
      if(hold && hold.duration>.01){last.drive.steps.push(hold);last.drive.end=drive.start}
      break
    }
    if(!found) return null
    list=found.tried
    drives.push({track,type,drive:found.drive})
    ready=found.drive.end+pause
  }
  return {drives,list}
}
// To a shop and back, with at least a quarter of a minute inside. It has to end in time.
export function planVisit(there,back,begin,end){
  const first=follow(there,begin,[])
  if(!first) return null
  const inside=first.drives.at(-1).drive.end+15, long=back.reduce((sum,{track,pause})=>sum+track.line.length/track.limits[0][1]()+2+pause,0)
  for(let start=end-long;start>=inside;start-=6){
    const last=follow(back,start,first.list)
    if(!last || last.drives.at(-1).drive.end>end) continue
    remember(last.list)
    return [...first.drives,...last.drives]
  }
  return null
}
// Off a bus, for a walk and back to the stop, and at a given time into the next bus. off ends where this person waits, and on begins there.
export function planPassenger(off,on,begin,board,latest){
  const list=[], first=journey(off.pace,kerbs(off,off.kind),off.kind,begin,true), last=journey(on.pace,[],on.kind,board,true)
  if(!first || !last || first.end>board-2 || last.end>latest) return null
  const hold={pose:'wait',at:off.pace.n,t0:first.end,duration:board-first.end}
  if(!first.steps.every(step=>stretches(off,off.kind,step,list)) || !stretches(off,{...off.kind,boards:0},hold,list) || !last.steps.every(step=>stretches(on,on.kind,step,list))) return null
  first.steps.push(hold)
  first.end=board
  remember(list)
  return [first,last]
}
function remember(list){
  for(const s of list) keys(s,key=>{
    const others=occupied.get(key)
    if(others) others.push(s)
    else occupied.set(key,[s])
  })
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
  remember(list)
  return drives
}
