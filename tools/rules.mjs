// What traffic may never do, with the limits. The scenes (tools/scene.mjs) use all of it, traffic.test.mjs the limits.
// Everyone is a body {who, bus, x, z, u, v, half, wide, speed, state}. A film is a list of {t, all}, one entry per STEP seconds of the timetable.
import {PERIOD,TICK} from '../traffic/timetable.mjs'

export const LIMITS={
  // m/s² as planned from tick to tick, and as drawn by the engine.
  brake:3, drawn:3.2,
  // Metres that a car moves in .05 s and a bus in .1 s, at most.
  car:1.7, bus:2.4,
  // Seconds for which one may still pass a light that has changed.
  amber:3,
  // Metres that a bus may move with open doors.
  doors:.001
}
export const STEP=.05
// Metres in a tick of the planner, metres off the pace where the timetable starts again, metres between plan and engine, seconds without a reason, and the longest time from the
// moment at which a bus is ready to that at which it moves.
const FAST=17, BACK=.06, WRAP=.07, DRIFT=.15, IDLE=3
const name=b=>(b.bus?'bus ':'car ')+b.who
const fail=(t,b)=>({t:((t%PERIOD)+PERIOD)%PERIOD,x:b.x,z:b.z,who:name(b)})
// What a rule has measured: ok is false if anything is wrong, and then at says when, where and who.
const result=(text,at,ok=!at)=>({text,at,ok})
// The room between two bodies along the axis on which they are farthest apart. Not above zero, they touch.
function room(a,b){
  let most=-1e9
  const x=b.x-a.x, z=b.z-a.z
  for(const [u,v] of [[a.u,a.v],[-a.v,a.u],[b.u,b.v],[-b.v,b.u]]){
    let r=Math.abs(x*u+z*v)
    for(const c of [a,b]) r-=c.half*Math.abs(c.u*u+c.v*v)+c.wide*Math.abs(c.u*v-c.v*u)
    most=Math.max(most,r)
  }
  return most
}
// How far another one is ahead of this one, and to its right.
const seen=(a,b)=>{const x=b.x-a.x, z=b.z-a.z;return [x*a.u+z*a.v,z*a.u-x*a.v]}
const near=(a,b,far)=>Math.abs(a.x-b.x)<far && Math.abs(a.z-b.z)<far
const most=(list,of)=>list.reduce((a,b)=>of(b)>of(a)?b:a)

// ---- Rules for everyone ----
export function contact(film,where=''){
  let least=[1e9]
  for(const {t,all} of film) all.forEach((a,k)=>{for(const b of all.slice(k+1)) if(near(a,b,15)){const r=room(a,b);if(r<least[0]) least=[r,t,a,b]}})
  const [r,t,a,b]=least
  return a?result(`the least room between two is ${r.toFixed(2)} m${where}`,r>0?null:{...fail(t,a),who:name(a)+' and '+name(b)}):result('nobody meets anybody',null)
}
export function scrape(film,walls){
  let least=[1e9]
  for(const {t,all} of film) for(const b of all) for(const w of walls){const r=room(b,w);if(r<least[0]) least=[r,t,b]}
  const [r,t,b]=least
  return result(`${name(b)} keeps ${r.toFixed(2)} m from what stands beside the road`,r>0?null:fail(t,b))
}
// Nobody appears, vanishes, jumps or is there twice while any of it is in view.
export function jump(film,inView){
  let far=[0], twice=null, lost=null, was=new Map
  for(const {t,all} of film){
    const now=new Map
    for(const b of all){
      if(now.has(b.who)) twice??=fail(t,b)
      now.set(b.who,b)
      const o=was.get(b.who)
      if(o){const d=Math.hypot(b.x-o.x,b.z-o.z);if(d>far[0]) far=[d,t,b]}
    }
    for(const [from,to] of [[was,now],[now,was]]) if(was.size) for(const b of from.values()) if(!to.has(b.who) && inView(b)) lost??=fail(t,b)
    was=now
  }
  const [d,t,b]=far, limit=Math.min(LIMITS.car,FAST*STEP+BACK)
  return [result(`nobody moves more than ${d.toFixed(2)} m in ${STEP} s`,d<limit?null:fail(t,b)),result(lost?'someone appears or vanishes in view':'nobody appears or vanishes in view',lost),
    result(twice?'someone is there twice':'nobody is there twice',twice)]
}
// drives: {who, bus, log, tick, at}, with place and speed at every tick as in stream.mjs. at tells where a place is.
export function braking(drives){
  let hard=[-1], odd=null
  for(const d of drives) for(let k=2;k<d.log.length;k+=2){
    const [s,v,next,then]=d.log.slice(k-2,k+2), b=(v-then)/TICK, at=()=>[(d.tick+k/2)*TICK,{...d,...d.at(next)}]
    if(b>hard[0]) hard=[b,...at()]
    if(next<s-BACK || next-s>=FAST*TICK) odd??=fail(...at())
  }
  const [b,t,who]=hard
  return [result(`${name(who)} brakes hardest, with ${b.toFixed(1)} m/s²`,b<=LIMITS.brake?null:fail(t,who)),result(odd?'someone jumps in the plan':'nobody jumps in the plan',odd)]
}
// The engine draws everyone where the plan has him, nose and tail.
export function drift(film,plans){
  let far=[0]
  for(const [k,{t,all}] of plans.entries()){
    const now=new Map(film[Math.round(t/STEP)].all.map(b=>[b.who,b]))
    for(const p of all) for(const s of [-p.half,p.half]){
      const b=now.get(p.who), d=b?Math.hypot(p.x+p.u*s-b.x-b.u*s,p.z+p.v*s-b.z-b.v*s):0
      if(d>far[0]) far=[d,k*TICK,b]
    }
  }
  const [d,t,b]=far
  return result(`as drawn everyone is within ${d.toFixed(2)} m of his place in the plan`,d<DRIFT?null:fail(t,b))
}
export function drawn(film){
  let hard=[0]
  const slow=4, was=new Map
  for(let i=0;i<film.length;i+=slow) for(const b of film[i].all){
    const o=was.get(b.who), v=o && o.i===i-slow?Math.hypot(b.x-o.b.x,b.z-o.b.z)/slow/STEP:undefined
    if(o?.v!==undefined && v!==undefined && (o.v-v)/slow/STEP>hard[0]) hard=[(o.v-v)/slow/STEP,film[i].t,b]
    was.set(b.who,{b,v,i})
  }
  const [b,t,who]=hard
  return result(`as drawn nobody brakes with more than ${b.toFixed(1)} m/s²`,b<=LIMITS.drawn?null:fail(t,who))
}
// Is a light green or amber? green is [from, to] in a cycle.
const shows=({green:[from,to],cycle},t)=>{const s=((t-from)%cycle+cycle)%cycle;return s>=.3-STEP && s<to-from+LIMITS.amber}
export function red(film,lights){
  let passed=0, wrong=null, was=new Map
  for(const {t,all} of film){
    for(const b of all) for(const l of lights){
      const o=was.get(b.who), nose=c=>(c.x-l.x)*l.u+(c.z-l.z)*l.v+c.half
      if(!o || !near(b,l,15) || b.u*l.u+b.v*l.v<.8 || Math.abs((b.z-l.z)*l.u-(b.x-l.x)*l.v)>2 || nose(o)>=0 || nose(b)<0) continue
      passed++
      if(!shows(l,t)) wrong??=fail(t,b)
    }
    was=new Map(all.map(b=>[b.who,b]))
  }
  return result(wrong?'someone passes a red light':`${passed} pass the light, nobody on red`,wrong,passed>0 && !wrong)
}
// Why does this one stand? Someone close in front, a red light, its own stop, a bus that wants to leave its bay, or someone who comes from another side.
function reason(b,all,lights,t){
  if(b.bus && b.state>=3) return true
  if(lights.some(l=>{const [ahead,side]=seen(b,l);return ahead>-1 && ahead-b.half<6 && Math.abs(side)<2 && !(shows(l,t) && shows(l,t-2))})) return true
  return all.some(o=>{
    if(o===b) return false
    const [ahead,side]=seen(b,o), dot=o.u*b.u+o.v*b.v, gap=ahead-b.half-o.half
    return ahead>0 && (dot>.7?gap<6 && Math.abs(side)<b.wide+o.wide:gap<40 && o.speed>.1) || o.bus && ahead>-o.half && gap<40 && Math.abs(side)<6
  })
}
export function idle(film,lights){
  let longest=[0]
  const since=new Map
  for(let i=0;i<film.length;i+=4){
    const {t,all}=film[i], here=new Set
    for(const b of all) if(b.speed<.1 && !reason(b,all,lights,t)){
      here.add(b.who)
      if(!since.has(b.who)) since.set(b.who,t)
      if(t-since.get(b.who)>longest[0]) longest=[t-since.get(b.who),t,b]
    }
    for(const who of since.keys()) if(!here.has(who)) since.delete(who)
  }
  const [s,t,b]=longest
  return result(s?`${name(b)} stands without a reason for ${s.toFixed(1)} s`:'nobody stands without a reason',s<=IDLE?null:fail(t,b))
}
export function doors(film){
  let was=new Map, open=0, wrong=null
  for(const {t,all} of film){
    for(const b of all) if(b.state>4 && b.bus){
      const o=was.get(b.who)
      if(!(o?.state>4)) open++
      if(o && Math.hypot(b.x-o.x,b.z-o.z)>LIMITS.doors) wrong??=fail(t,b)
    }
    was=new Map(all.map(b=>[b.who,b]))
  }
  return result(wrong?'a bus drives with open doors':`the doors open ${open===1?'once':open+' times'}, never while the bus moves`,wrong,open>0 && !wrong)
}
// The film goes on a little into the next timetable. There everyone keeps his pace.
export function wrap(film,least=1){
  const end=Math.round(PERIOD/STEP), at=i=>new Map(film[i].all.map(b=>[b.who,b])), [a,b,c,d]=[end-5,end-4,end,end+4].map(at)
  let worst=[0], met=0
  for(const [who,o] of b){
    const n=c.get(who), e=a.get(who), f=d.get(who)
    if(!n || !e || !f) continue
    met++
    const off=Math.abs(Math.hypot(n.x-o.x,n.z-o.z)-(o.speed+n.speed)/2*4*STEP)
    if(off>worst[0]) worst=[off,PERIOD,n]
  }
  return result(`${met} drive on when the timetable starts again, at most ${worst[0].toFixed(2)} m off their pace`,worst[0]<WRAP?null:fail(0,worst[2]),met>=least && worst[0]<WRAP)
}
// halts: {who, arrive, leave, hold, due, x, z}. due is when the bus may leave at the earliest.
export function calls(halts,wanted,within){
  const short=halts.find(h=>h.leave-h.arrive<h.hold-TICK), slow=halts.length?most(halts,h=>h.leave-h.due):null, late=slow && slow.leave-slow.due>within, at=h=>fail(h.leave,{...h,bus:true})
  return [result(`the bus calls at ${halts.length} of ${wanted} stops`,null,halts.length===wanted),
    ...slow?[result(`it stands for ${Math.min(...halts.map(h=>h.leave-h.arrive)).toFixed(1)} s, at least ${slow.hold}`,short?at(short):null),result(`it leaves ${(slow.leave-slow.due).toFixed(1)} s after it is ready, at most ${within}`,late?at(slow):null)]:[]]
}

// ---- What a scene may expect ----
const atStop=(film,use)=>{for(let i=0;i<film.length;i+=4) for(const b of film[i].all) if(b.bus && b.state>=4) use(b,film[i].all.filter(c=>!c.bus),film[i].t)}
// Those who go by a bus in its bay, in moments of .2 s.
export function passing(film,{least,speed}){
  let count=0, slow=[1e9]
  atStop(film,(b,cars,t)=>{for(const c of cars) if(near(b,c,20)){count++;if(c.speed<slow[0]) slow=[c.speed,t,c]}})
  return [result(`cars are beside the bus in ${count} moments, at least ${least}`,null,count>=least),result(`the slowest passes it with ${slow[0].toFixed(1)} m/s, at least ${speed}`,slow[0]>speed?null:fail(slow[1],slow[2]??{}))]
}
export function queue(film,{least}){
  let longest=0, passed=null
  const waited=new Map, was=new Map
  atStop(film,(b,cars,t)=>{
    let n=0
    for(const c of cars){
      const [ahead,side]=seen(b,c)
      if(ahead<-7 && ahead>-60 && Math.abs(side)<1.3 && c.speed<.1){n++;waited.set(c.who,{t,c})}
      if(was.get(c.who)?.t>t-.3 && was.get(c.who).ahead<0 && ahead>=0) passed??=fail(t,c)
      was.set(c.who,{t,ahead})
    }
    longest=Math.max(longest,n)
  })
  for(const {t,all} of film) for(const c of all) if(c.speed>5 && waited.get(c.who)?.t<t) waited.delete(c.who)
  const [stuck]=waited.values()
  return [result(`${longest} cars queue behind the bus, at least ${least}`,null,longest>=least),result(passed?'a car drives past or through the bus':'nobody drives past or through the bus',passed),
    result(stuck?`${waited.size} never get going again`:'the queue dissolves',stuck?fail(stuck.t,stuck.c):null)]
}
// How many wait at a light, and how long after it turns green the first of them is on its way.
export function released(film,[light],{least,within}){
  let longest=0, waiting=[], slow=[0], stuck=null
  const {green:[from],cycle}=light
  for(let i=0;i<film.length;i+=4){
    const {t,all}=film[i], s=((t-from)%cycle+cycle)%cycle, here=all.filter(b=>{const [ahead,side]=seen(b,light);return ahead>0 && ahead<80 && Math.abs(side)<2 && b.speed<.1}).sort((a,b)=>seen(a,light)[0]-seen(b,light)[0])
    if(s<.2 && t>1){waiting=here;longest=Math.max(longest,here.length)}
    const [first]=waiting
    if(first && here.some(b=>b.who===first.who) && s>slow[0] && s<cycle/2) slow=[s,t,first]
    // All of them are gone when it turns red again.
    if(s>light.green[1]-from && s<light.green[1]-from+.2) for(const b of here) if(waiting.some(w=>w.who===b.who)) stuck??=fail(t,b)
  }
  return [result(`${longest} wait at the red light, at least ${least}`,null,longest>=least),result(`the first leaves ${slow[0].toFixed(1)} s after it turns green, at most ${within}`,slow[0]<=within?null:fail(slow[1],slow[2])),
    result(stuck?'someone who waited stays behind on green':'the whole queue leaves on green',stuck)]
}
// Looks at every moment at which someone crosses a border more closely. look films a short time in steps of a few milliseconds.
export function handover(film,{x,cars,buses},look){
  const met=[0,0]
  let wrong=null, was=new Map
  for(const {t,all} of film){
    for(const b of all){
      const o=was.get(b.who)
      if(!o || (o.x<x)===(b.x<x)) continue
      met[b.bus?1:0]++
      for(const m of look(t-STEP*2,t+STEP,.002)) if(m.all.filter(c=>c.who===b.who).length!==1) wrong??={...fail(m.t,b),many:m.all.filter(c=>c.who===b.who).length}
    }
    was=new Map(all.map(b=>[b.who,b]))
  }
  return [result(`${met[0]} cars and ${met[1]} buses cross the border at ${x} m, at least ${cars} and ${buses}`,null,met[0]>=cars && met[1]>=buses),
    result(wrong?`at the border someone is there ${wrong.many} times`:'each is there exactly once at every moment of it',wrong)]
}
// The bus gets round the corner with its wheels on the asphalt. outside tells how far a point is beyond the kerb.
export function turned(film,{angle,kerb},outside){
  let far=[-9], sum=0, was=null
  for(const {t,all} of film){
    const b=all.find(b=>b.bus)
    if(b && was?.who===b.who) sum=Math.max(sum,Math.acos(Math.min(1,Math.abs(was.u*b.u+was.v*b.v)))*180/Math.PI)
    if(!was && b) was=b
    if(b) for(const a of [-3,3]){const d=outside(b.x+b.u*a,b.z+b.v*a);if(d>far[0]) far=[d,t,b]}
  }
  return [result(`the bus turns by ${sum.toFixed()}°, at least ${angle}`,null,sum>=angle),result(`its axles stay ${(-far[0]).toFixed(2)} m inside the kerb, at least ${kerb}`,-far[0]>=kerb?null:fail(far[1],far[2]))]
}
