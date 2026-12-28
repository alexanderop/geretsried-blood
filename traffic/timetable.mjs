// The timetable repeats after PERIOD seconds. Movers are added one after another. Each looks for a way
// to drive that keeps clear of all earlier ones, by waiting where the rules of the road allow it.
import {touch} from './geometry.mjs'
import {names} from './survey.mjs'

export const PERIOD=600, TICK=.2, TICKS=Math.round(PERIOD/TICK)
const {cycle,green}=names.signals, STEP=.5, SIZE=12, DOORS=3
// Seconds of green left at t, or 0. A little of the amber phase counts.
// Signals outside the centre run later than the junction by the shift of their post, see waves() in plan.mjs.
const isGreen=({group,post},t)=>{const s=(((t-(post?.shift??0))%cycle)+cycle)%cycle;return s>=green[group][0]+.3 && s<=green[group][1]+1.2}

// ---- Who is where and when ----
// The entries of a square of the map at one tick form a chain: heads holds the newest one, chain the one before it.
// An entry has x, z, u, v, half length, half width, speed and the number of its owner in bodies.
const heads=new Map, owners=new Map, FIELDS=8, key=(i,j)=>(i+2048)*4096+j+2048
let bodies=new Float32Array(FIELDS*65536), chain=new Int32Array(65536), entries=1
export const numberOf=id=>{if(!owners.has(id)) owners.set(id,owners.size+1);return owners.get(id)}
// kept is true for a place that nobody takes: see pulse() in plan.mjs.
export function occupy(id,states,half,wide,kept=false){
  // states: tick, x, z, u, v, speed
  // A body is entered in every square from whose middle line someone could touch it: 5.6 m around a car, 9.5 m around a bus.
  const owner=numberOf(id)*(kept?-1:1), near=half+3.52
  for(const [tick,x,z,u,v,speed] of states){
    const k=((tick%TICKS)+TICKS)%TICKS
    for(let i=Math.floor((x-near)/SIZE);i<=Math.floor((x+near)/SIZE);i++) for(let j=Math.floor((z-near)/SIZE);j<=Math.floor((z+near)/SIZE);j++){
      if(entries===chain.length){
        const [b,c]=[bodies,chain]
        bodies=new Float32Array(b.length*2);bodies.set(b)
        chain=new Int32Array(c.length*2);chain.set(c)
      }
      let square=heads.get(key(i,j))
      if(!square) heads.set(key(i,j),square=new Int32Array(TICKS))
      bodies.set([x,z,u,v,half,wide,speed,owner],entries*FIELDS)
      chain[entries]=square[k]
      square[k]=entries++
    }
  }
}
const around=(x,z)=>heads.get(key(Math.floor(x/SIZE),Math.floor(z/SIZE)))

// ---- One drive ----
// How fast a mover may be at every half metre of its line: limits, bends, and gentle braking before them.
export function pace(track,kind){
  const {line,limits}=track, n=Math.max(2,Math.ceil(line.length/STEP)), step=line.length/n, v=new Float64Array(n+1), poses=[]
  for(let i=0;i<=n;i++) poses.push(line.pose(i*step,kind.axles))
  let k=0
  for(let i=0;i<=n;i++){
    const s=i*step
    while(k+1<limits.length && limits[k+1][0]<=s) k++
    const a=poses[Math.max(0,i-2)], b=poses[Math.min(n,i+2)], turn=Math.abs(Math.atan2(a[2]*b[3]-a[3]*b[2],a[2]*b[2]+a[3]*b[3]))/((Math.min(n,i+2)-Math.max(0,i-2))*step)
    v[i]=Math.min(limits[k][1](s),Math.sqrt(kind.sideways/Math.max(turn,1e-4)))
  }
  if(track.halt) v[n]=0
  for(let i=n-1;i>=0;i--) v[i]=Math.min(v[i],Math.sqrt(v[i+1]**2+2*kind.brake*step))
  for(let i=1;i<=n;i++) v[i]=Math.min(v[i],Math.sqrt(v[i-1]**2+2*kind.pull*step))
  return {v,poses,step,n,runs:new Map}
}
// The same pace, but nowhere faster than someone else drove on the same street: whoever comes up behind a bus stays behind it.
// Where that one stood, the others creep up to it. steps is its drive as given by states().
export function trailing(p,kind,steps){
  const cells=new Map, key=(x,z)=>Math.floor(x/6)*65536+Math.floor(z/6)
  steps.forEach(([,...at],i)=>{if(i%2) return;const k=key(at[0],at[1]), list=cells.get(k);if(list) list.push(at);else cells.set(k,[at])})
  const v=p.v.map((most,i)=>{
    const [x,z,u,w]=p.poses[i]
    let near=5, other=most
    for(const a of [-6,0,6]) for(const b of [-6,0,6]) for(const [g,h,c,d,speed] of cells.get(key(x+a,z+b))??[]){const away=Math.hypot(g-x,h-z);if(away<near && c*u+d*w>.8 && Math.abs((g-x)*w-(h-z)*u)<2.4){near=away;other=Math.max(speed,3)}}
    return Math.min(most,other)
  })
  for(let i=p.n-1;i>=0;i--) v[i]=Math.min(v[i],Math.sqrt(v[i+1]**2+2*kind.brake*p.step))
  for(let i=1;i<=p.n;i++) v[i]=Math.min(v[i],Math.sqrt(v[i-1]**2+2*kind.pull*p.step))
  return {...p,v,runs:new Map}
}
// The drive from one stop to the next, or to the end of the line: seconds since it began and speed per half metre.
// Without from it begins at full speed, without to it does not stop again. calm lists stretches that are driven
// slower: [first step, last step, speed].
export function run(p,kind,from,to,calm=[]){
  const k=from+':'+to+calm, known=p.runs.get(k)
  if(known) return known
  const first=from??0, last=to??p.n, t=new Float64Array(last-first+1), v=new Float64Array(last-first+1)
  for(let i=first;i<=last;i++){
    let most=p.v[i]
    if(from!==null) most=Math.min(most,Math.sqrt(2*kind.pull*(i-first)*p.step))
    if(to!==null) most=Math.min(most,Math.sqrt(2*kind.brake*(last-i)*p.step))
    for(const [a,b,slow] of calm) if(i>=a && i<=b) most=Math.min(most,slow)
    v[i-first]=most
  }
  if(calm.length){
    for(let i=v.length-2;i>=0;i--) v[i]=Math.min(v[i],Math.sqrt(v[i+1]**2+2*kind.brake*p.step))
    for(let i=1;i<v.length;i++) v[i]=Math.min(v[i],Math.sqrt(v[i-1]**2+2*kind.pull*p.step))
  }
  for(let i=1;i<v.length;i++) t[i]=t[i-1]+2*p.step/Math.max(v[i-1]+v[i],.05)
  const made={first,last,t,v}
  if(p.runs.size>400) p.runs.clear()
  p.runs.set(k,made)
  return made
}
// Calls visit with tick, x, z, u, v, speed for every tick of a run that starts at t0.
function travel(p,r,t0,from,to,visit){
  let k=0
  const n=r.last-r.first
  if(n<1) return null
  for(let tick=Math.ceil(Math.max(t0,from)/TICK-1e-6);tick*TICK<=Math.min(to,t0+r.t[n])+1e-6;tick++){
    const t=tick*TICK-t0
    while(k<n-1 && r.t[k+1]<=t) k++
    const d=r.t[k+1]-r.t[k], q=Math.min(d,Math.max(0,t-r.t[k])), f=Math.min(1,(r.v[k]*q+(r.v[k+1]-r.v[k])/d*q*q/2)/p.step)
    const a=p.poses[r.first+k], b=p.poses[r.first+k+1], u=a[2]+(b[2]-a[2])*f, v=a[3]+(b[3]-a[3])*f, l=Math.hypot(u,v)||1
    const stop=visit(tick,a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,u/l,v/l,r.v[k]+(r.v[k+1]-r.v[k])*q/d)
    if(stop) return stop
  }
  return null
}
// The first other mover that comes too close. Something long looks around itself at several places.
export function meets(tick,x,z,u,v,speed,kind,id){
  if(!kind.looks) return found(tick,x,z,u,v,speed,kind,id,around(x,z))
  for(const ahead of kind.looks){const b=found(tick,x,z,u,v,speed,kind,id,around(x+u*ahead,z+v*ahead));if(b) return b}
  return null
}
// Whom someone need not look out for. Whoever boards may touch the own bus while it stands. A drive for every minute is looked for
// without the buses, which come first and so have the lowest numbers, but it minds the places that are only kept, with a number below zero.
const spared=(o,kind,id)=>{
  const owner=bodies[o+7]
  return owner<0?!kind.blind:owner<=kind.blind || owner===id && (!kind.boards || bodies[o+6]===0)
}
function found(tick,x,z,u,v,speed,kind,id,square){
  if(!square) return null
  const me=[x,z,u,v,kind.half,kind.wide]
  for(const shift of kind.gaps){
    const near=Math.abs(shift)
    for(let n=square[((tick+shift)%TICKS+TICKS)%TICKS];n;n=chain[n]){
      const o=n*FIELDS, other=bodies[o+4], reach=kind.half+other+2
      if(Math.abs(bodies[o]-x)>reach || Math.abs(bodies[o+1]-z)>reach) continue
      if(spared(o,kind,id)) continue
      const dot=u*bodies[o+2]+v*bodies[o+3]
      // Long gaps are for crossing paths. In a line of cars a second is enough.
      if(near>kind.follow && (Math.abs(dot)>.8 || speed<.3 && bodies[o+6]<.3)) continue
      if(touch(me,bodies.subarray(o,o+6),near && !kind.soft?0:kind.long,near && !kind.soft?0:kind.side)) return {dot,cross:u*bodies[o+3]-v*bodies[o+2],tick,owner:bodies[o+7]}
    }
  }
  return null
}
const clash=(p,r,t0,from,to,kind,id)=>travel(p,r,t0,from,to,(tick,x,z,u,v,speed)=>meets(tick,x,z,u,v,speed,kind,id))
function stands(p,at,from,to,kind,id){
  const [x,z,u,v]=p.poses[at]
  for(let tick=Math.ceil(from/TICK-1e-6);tick*TICK<=to+1e-6;tick++){const b=meets(tick,x,z,u,v,0,kind,id);if(b) return b}
  return null
}
const CAR_LENGTH=6.4
// May one wait at a spot for what is in the way? Behind a stop one waits for buses only.
function allowed(spot,b){
  if(spot.kind==='queue') return b.dot>.6 && b.owner<=spot.buses
  if(b.dot>.6 || spot.kind==='yield' || spot.kind==='stop' || spot.group!==null) return true
  if(spot.kind==='equal' && b.cross<-.3) return true
  return spot.left && b.dot<-.2
}
// Drops back behind someone in front by driving slower for a while. Returns the slower run or null.
function eased(p,kind,{r,t0,from,sure,calm},{tick,dot}){
  if(!kind.eases || dot<.6 || calm.length===kind.eases) return null
  const steps=t=>{let low=0, high=r.t.length-1;while(low<high){const k=(low+high)>>1;if(r.t[k]<t-t0) low=k+1;else high=k};return low+r.first}
  const at=steps(tick*TICK), settled=steps(sure)+1, early=Math.max(settled,at-Math.round(120/p.step))
  let most=0
  for(let k=early;k<=at;k++) most=Math.max(most,r.v[k-r.first])
  // It brakes before that stretch, but not on the part that is settled.
  const begin=Math.max(early,settled+Math.ceil(most**2*(1-.75**2)/2/kind.brake/p.step))
  if((at-begin)*p.step<12) return null
  const next=[...calm,[begin,at,most*.75]]
  return {calm:next,r:run(p,kind,from,null,next)}
}
// The number of whoever was in the way farthest along when fit() last failed.
let obstacle=null
export const inTheWay=()=>obstacle?.owner
// Finds the stops for one way through the network. first is how long it stands before it starts, null for
// a flying start. Returns {parts, wait, end} or null.
export function fit(track,p,start,kind,name,first=null){
  obstacle=null
  const id=numberOf(name)
  const {spots}=track, index=s=>Math.round(s/p.step), stop=spots.map(s=>Math.floor((s.line-kind.nose)/p.step)), over=spots.map(s=>Math.ceil((s.line-kind.half)/p.step))
  // A long drive has more places at which it may have to wait.
  let budget=kind.budget*(1+spots.filter(s=>s.kind!=='queue').length*.4)
  // done holds the settled parts, r and t0 the open one, sure how far that is settled, calm where it is slower.
  // Up to kept its speed must stay as it is, because it has to pass a signal in time.
  function solve(i,done,r,t0,from,sure,calm=[],kept=sure){
    if(budget--<0) return null
    let end=Infinity, blocker
    if(i<spots.length){
      // Look as far as the point where braking for the next stop would begin.
      let k=Math.min(stop[i],r.last)
      while(k>r.first && r.v[k-r.first]>=Math.sqrt(2*kind.brake*(stop[i]-k)*p.step)) k--
      end=t0+r.t[Math.max(0,k-r.first)]
    }
    blocker=clash(p,r,t0,sure,end,kind,id)
    if(blocker){
      if(!obstacle || blocker.tick>obstacle.tick) obstacle=blocker
      const slower=eased(p,kind,{r,t0,from,sure:Math.max(sure,kept),calm},blocker), next=slower && solve(i,done,slower.r,t0,from,sure,slower.calm,kept)
      return next?.parts?next:{blocker}
    }
    if(i>=spots.length) return {parts:[...done,{r,t0}],end:t0+r.t.at(-1)}
    const spot=spots[i], settled=Math.max(sure,end), crosses=(q,t)=>t+q.t[Math.max(0,over[i]-q.first)], passes=(q,t)=>spot.group===null || isGreen(spot,crosses(q,t))
    if(spot.kind!=='stop' && spot.kind!=='halt' && passes(r,t0)){
      const next=solve(i+1,done,r,t0,from,settled,calm,Math.max(kept,spot.group===null?0:crosses(r,t0)))
      if(next?.parts) return next
      blocker=next?.blocker
      if(!blocker) return null
    }
    if(spot.kind==='halt') return call(i,done,r,t0,from,sure,calm)
    if(blocker && !allowed(spot,blocker)) return {blocker}
    const waits=queue(i,done,r,t0,from,sure,calm,passes,crosses)
    return waits===false?{blocker}:waits
  }
  // Waits at a spot, or behind those who wait there already. False if that does not help, null if there is no time to look any further.
  function queue(i,done,r,t0,from,sure,calm,passes,crosses){
    for(let slot=0;slot<kind.slots;slot++){
      const at=stop[i]-index(slot*CAR_LENGTH)
      // Nor may the queue reach back over a signal that it has just passed.
      if(at<=r.first+4 || spots.some((s,j)=>j<i && s.group!==null && at<over[j]+2/p.step)) break
      const come=run(p,kind,from,at,calm), there=t0+come.t.at(-1)
      if(clash(p,come,t0,sure,there,kind,id) || stands(p,at,there,there+.4,kind,id)) continue
      const leave=run(p,kind,at,null), parts=[...done,{r:come,t0}]
      let safe=there+.4
      for(let w=spots[i].kind==='stop'?1:.4;w<kind.patience;w+=.4){
        if(!passes(leave,there+w)) continue
        // Someone else may need the place where this one stands.
        if(stands(p,at,safe,there+w,kind,id)) break
        safe=there+w
        const next=solve(i+1,parts,leave,there+w,at,there+w,[],crosses(leave,there+w))
        if(next?.parts) return next
        if(budget<0) return null
      }
      return false
    }
    return false
  }
  // A bus stops exactly at its place, and stands there for some time.
  function call(i,done,r,t0,from,sure,calm){
    const {hold}=spots[i], at=stop[i], come=run(p,kind,from,at,calm), there=t0+come.t.at(-1)
    if(at<=r.first || clash(p,come,t0,sure,there,kind,id) || stands(p,at,there,there+hold,kind,id)) return null
    const leave=run(p,kind,at,null), parts=[...done,{r:come,t0,halt:spots[i]}]
    for(let w=hold;w<hold+kind.patience && budget>0;w+=.4){
      if(stands(p,at,there+hold,there+w,kind,id)) return null
      const next=solve(i+1,parts,leave,there+w,at,there+w,[],there+w)
      if(next?.parts) return next
    }
    return null
  }
  if(first!==null && stands(p,0,start,start+first,kind,id)) return null
  const t0=start+(first??0), free=run(p,kind,first===null?null:0,null), found=solve(0,[],free,t0,first===null?null:0,t0)
  if(!found?.parts) return null
  // The time it loses on the way.
  return {parts:found.parts,wait:found.end-t0-free.t.at(-1),end:found.end,start,first:first??0}
}
// Every tick of a drive.
export function states(p,{parts,start,first}){
  const list=[]
  const hold=(at,from,to)=>{const [x,z,u,v]=p.poses[at];for(let tick=Math.ceil(from/TICK-1e-6);tick*TICK<to-1e-6;tick++) list.push([tick,x,z,u,v,0])}
  if(first) hold(0,start,start+first)
  parts.forEach(({r,t0},k)=>{
    travel(p,r,t0,-Infinity,Infinity,(...state)=>{list.push(state)})
    if(parts[k+1]) hold(r.last,t0+r.t.at(-1),parts[k+1].t0)
  })
  return list
}
// Time, position and speed at every half metre.
export function rows(p,{parts,start,first,steps,rests}){
  if(steps){
    const rows=[]
    for(const {pose,at,t0,duration,r} of steps){
      if(pose==='wait'){
        // Keep tile cuts possible during a long pause at the end of a circuit.
        for(let t=60;t<duration;t+=60) rows.push([t0+t,at*p.step,0])
        rows.push([t0+duration,at*p.step,0])
      }
      else for(let i=rows.length?1:0;i<r.t.length;i++) rows.push([t0+r.t[i],(at+i)*p.step,r.v[i]])
    }
    return rows
  }
  const list=first?[rests?[start,0,0,DOORS]:[start,0,0]]:[]
  for(const {r,t0,halt} of parts){
    for(let i=0;i<r.t.length;i++) list.push([t0+r.t[i],(r.first+i)*p.step,r.v[i]])
    // At a stop the doors open, see movers() in engine/traffic.blood.
    if(halt) list.at(-1).push(DOORS)
  }
  return list
}
// Few points in time that describe the same drive: time, position, speed, lights. In between runs a cubic.
export function keys(rows,origin){
  const light=i=>{const a=rows[i], b=rows[i+1];return !b?0:a[3]??(a[2]<.05 && b[2]<.05?1:(b[2]-a[2])/Math.max(b[0]-a[0],.01)<-.5?1:0)}
  const list=[], add=(r,state)=>list.push([r[0]-origin,r[1],r[2]<.03?0:r[2],state])
  const error=(i,j)=>{
    const [t0,s0,v0]=rows[i], [t1,s1,v1]=rows[j], d=t1-t0
    let worst=0
    for(let k=i+1;k<j;k++){
      const t=(rows[k][0]-t0)/d, t2=t*t, t3=t2*t, s=(2*t3-3*t2+1)*s0+(t3-2*t2+t)*d*v0+(3*t2-2*t3)*s1+(t3-t2)*d*v1
      worst=Math.max(worst,Math.abs(s-rows[k][1]))
    }
    return worst
  }
  for(let i=0;i<rows.length-1;){
    const state=light(i)
    let j=i+1
    while(j+1<rows.length && rows[j+1][0]-rows[i][0]<25 && light(j)===state && error(i,j+1)<.03) j++
    add(rows[i],state)
    i=j
  }
  add(rows.at(-1),0)
  return list
}

// Cars have finished planning. A crossing calendar marks ticks when any part of
// the crossing is occupied, including a margin either side of a moving car.
export function calendar(poses,kind){
  const busy=new Uint8Array(TICKS), margin=Math.max(...kind.gaps)
  for(const [x,z,u,v] of poses){
    const square=around(x,z)
    if(!square) continue
    const box=[x,z,u,v,kind.half,kind.wide]
    for(let k=0;k<TICKS;k++){
      for(let n=square[k];n;n=chain[n]){
        const i=n*FIELDS
        if(bodies[i+7]<0) continue
        const far=bodies[i+4]+2.92
        if(Math.abs(x-bodies[i])>far || Math.abs(z-bodies[i+1])>far) continue
        if(!touch(box,bodies.subarray(i,i+6),kind.long+.3,kind.side)) continue
        for(let j=-margin;j<=margin;j++) busy[(k+j+TICKS)%TICKS]=1
        break
      }
    }
  }
  return busy
}
export const nearCars=(x,z)=>around(x,z)!==undefined
