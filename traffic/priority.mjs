// Who has to wait for whom on the main roads: lights, lines, bends that others need as well, and buses at their stops. See stream.mjs.
import {JOIN} from './crossings.mjs'
import {details,mask,stops,within} from './prepare.mjs'
import {TICK,isGreen} from './timetable.mjs'
import {CROWD} from './tuning.mjs'

const AHEAD=12, FIRST=3, {gap:GAP}=CROWD
// Seconds until one is so far ahead, pulling away up to the speed most.
export function arrival(far,speed,pull,most){
  if(far<=0) return 0
  if(speed>=most) return far/Math.max(most,.3)
  const run=(most*most-speed*speed)/2/pull
  return far<run?(-speed+Math.sqrt(speed*speed+2*pull*far))/pull:(most-speed)/pull+(far-run)/most
}
// Does one stand or drive behind another, perhaps with more between them? Round a roundabout such a row can lead back to those who come
// the other way. They are not in it.
function behind(one,other){
  if(one.leader===other) return true
  if(one.u*other.u+one.v*other.v<0 && one.speed>.3) return false
  for(let m=one.leader,k=0;m && k<20;m=m.leader,k++) if(m===other) return true
  return false
}
// Can one of a row not go on before another one does?
function waits(one,other){
  for(let m=one,k=0;m && k<20;m=m.leader,k++) if(m.leader===other || m.barred===other) return true
  return false
}

export class Priority{
  constructor(meets){
    this.meets=meets
    // Per place: the first three who will be there, when and how fast, and the tick in which they said so.
    const n=meets.length*FIRST
    this.stamp=new Int32Array(meets.length).fill(-9);this.due=new Float64Array(n);this.fast=new Float64Array(n);this.who=Array(n).fill(null)
    // And who has taken a place that others need too, or asks for it.
    this.locks=Array(meets.length);this.asks=Array(meets.length)
  }
  // ---- Those who come ----
  // Tells everyone at the places ahead when this one will be there. Nobody is announced beyond a line at which he has to wait himself.
  announce(m){
    const {way,p,kind,s,speed}=m, {shared}=way, limit=this.horizon(m)
    while(m.seen<shared.length && shared[m.seen]<m.at) m.seen++
    for(let k=m.seen;k<shared.length && shared[k]<=limit;k++){
      const i=shared[k], t=arrival(i*p.step-s,speed,kind.pull,Math.max(speed,m.most(i)))
      if(t>AHEAD) break
      this.tell(way.place[i],m,t,Math.min(m.most(i),Math.sqrt(speed*speed+2*kind.pull*Math.max(0,i*p.step-s))))
    }
  }
  horizon(m){
    const {way,p,kind,s,speed}=m
    let limit=p.n
    for(let k=m.next;k<way.spots.length;k++){
      const {spot,at,over}=way.spots[k]
      if(at*p.step-s>250) break
      if(spot.group===null?['yield','stop','halt'].includes(spot.kind):!isGreen(spot,this.tick*TICK+arrival(over*p.step-s,speed,kind.pull,m.most(at)))){limit=at;break}
    }
    // Whoever stands and cannot go on lets others go first.
    if(speed<1 && m.stop<1e9) limit=Math.min(limit,m.stop/p.step)
    if(m.leader && (m.leader.speed<1 || m.leader.pending)) limit=Math.min(limit,(m.room-m.half-GAP+.5)/p.step)
    return Math.max(limit,m.at)
  }
  tell(q,m,t,fast){
    const from=q*FIRST
    if(this.stamp[q]!==this.tick){this.stamp[q]=this.tick;for(let k=0;k<FIRST;k++) this.due[from+k]=1e9}
    for(let k=from;k<from+FIRST;k++) if(this.due[k]<1e9 && this.who[k]===m) return
    let k=from+FIRST-1
    if(this.due[k]<=t) return
    for(;k>from && this.due[k-1]>t;k--){this.due[k]=this.due[k-1];this.fast[k]=this.fast[k-1];this.who[k]=this.who[k-1]}
    this.due[k]=t;this.fast[k]=fast;this.who[k]=m
  }
  // May someone go on from a line without being in the way of those who come? who says who counts. ease is how hard they may have to
  // brake for someone who joins them.
  gap(m,{at,gate},who,ease){
    const {way,p,kind,s,speed}=m, end=Math.min(p.n,at+Math.round(48/p.step),way.spots.find(o=>o.at>at+4 && stops(o.spot))?.at??1e9)
    // Whoever has waited for long is content with a shorter gap.
    const bold=who===JOIN?0:Math.min(1,m.waited*TICK/20)
    m.dueBy=null
    let slow=1e9
    for(let i=Math.max(at,m.at);i<=end;i++){
      slow=Math.min(slow,m.most(i))
      const list=this.meets[way.place[i]], far=Math.max(0,i*p.step-s)
      if(!list.length) continue
      const mine={who,gate,bold,ease,t:arrival(far,speed,kind.pull,Math.max(slow,1)),speed:Math.min(m.most(i),Math.sqrt(speed*speed+2*kind.pull*far))}
      for(let k=0;k<list.length;k+=2) if(this.stamp[list[k]]===this.tick && (m.dueBy=this.rival(m,list[k]*FIRST,list[k+1],mine))) return false
    }
    return true
  }
  // Who of those who are due at a place comes too soon?
  rival(m,from,kin,{who,gate,bold,ease,t,speed}){
    for(let e=from;e<from+FIRST && this.due[e]<t+9;e++){
      const other=this.who[e]
      if(!(kin&who) && !(kin&JOIN && other.ghost!==null)) continue
      // Nobody counts who has come over the same line before, or who cannot go before this one does.
      if(other===m || other.gates.includes(gate) || other.speed<1 && waits(other,m)) continue
      if(m.invited && kin&JOIN && this.due[e]*(other.speed+this.fast[e])/2>other.speed*other.speed/3+6) continue
      // Someone on the lane that this one joins has to have room to slow down gently.
      const fast=this.fast[e], need=kin&JOIN?Math.max(t+1.2,(Math.max(0,fast*fast-speed*speed)/2/(ease+bold*.4)+7)/Math.max(1,fast)):t+1.3-bold*.3
      if(this.due[e]<need) return other
    }
    return null
  }
  // ---- Stretches that others cross ----
  // Takes one of them. Only if nobody else has it, nobody has waited for it longer, and there is room behind it.
  take(m,run){
    details(m.way,run,this.meets)
    const need=(run.last+1)*m.p.step+m.half+GAP+.2, patient=m.since!==null && this.tick-m.since>120/TICK
    m.barred=null
    m.full=(m.leader===null || m.leader.speed<2) && m.exit<need
    if(m.full || m.guests>0 && m.exit-m.guests<need) return false
    for(const q of run.others){
      const ask=this.asks[q]
      // Whoever is behind this one can wait, and whoever is in front is followed.
      for(const o of this.locks[q]??[]) if(o!==m && !behind(o,m) && !behind(m,o)){m.barred=o;return false}
      if(ask && !patient && ask.by!==m && ask.tick>=this.tick-1 && ask.since<(m.since??this.tick)) return false
    }
    this.hold(m,run)
    m.since=null
    return true
  }
  hold(m,run){
    details(m.way,run,this.meets)
    for(const [q] of run.own) (this.locks[q]??=[]).push(m)
    m.held.push({run,k:0});m.stretch++
  }
  free(m,q){const list=this.locks[q];list.splice(list.indexOf(m),1)}
  // Gives back what lies behind it, or everything.
  release(m,at){
    for(const h of m.held){const {own}=h.run;while(h.k<own.length && own[h.k][1]<at) this.free(m,own[h.k++][0])}
    while(m.held.length && m.held[0].k===m.held[0].run.own.length) m.held.shift()
  }
  // Whoever is first at a stretch gets it first. Those who have to give way do not count.
  ask(m,run){
    m.since??=this.tick
    if(m.full || m.speed>1 && m.s<m.ruled || m.room<run.first*m.p.step) return
    for(const [q] of run.own){const a=this.asks[q];if(!a || a.tick<this.tick-1 || a.by===m || a.since>m.since) this.asks[q]={by:m,since:m.since,tick:this.tick}}
  }
  // Is there room in a roundabout, and nobody on the way to it in the narrow street through which one wants to leave it?
  roomy(m,{ring,out}){
    if(this.movers.reduce((sum,o)=>sum+(within(ring,[o.x,o.z])?2*o.half+GAP:0),2*m.half+GAP)>ring.room) return false
    const {runs}=m.way, narrow=o=>o.held.some(({run})=>(run.last-run.first)*o.p.step>40)
    for(let k=m.stretch;k<runs.length && runs[k].first<out;k++){
      details(m.way,runs[k],this.meets)
      if(runs[k].others.some(q=>this.locks[q]?.some(o=>o!==m && !behind(o,m) && narrow(o)))) return false
    }
    return true
  }
  // ---- Lines at which one may have to stop ----
  // A bus at its stop. It leaves when it has stood long enough and someone lets it in.
  call(m,entry){
    const {p}=m, {spot,at}=entry
    if(m.speed>0 || m.s<at*p.step-.3) return false
    m.stood??=this.tick
    // No bus leaves before its time.
    const over=Math.min((this.tick-m.stood)*TICK-spot.hold,(this.tick-m.born)*TICK-entry.leaves)
    // Drivers must let a bus leave its stop (StVO § 20). Whoever can still stop does so when it has waited for a moment.
    m.invited=over>4
    if(over<-1e-6 || !this.gap(m,entry,JOIN,Math.min(1.9,1.3+over*.05))) return false
    // It must not get stuck half way out.
    const run=m.way.runs[m.stretch]
    if(entry.join!==null && run && run.first*p.step<m.s+40 && !this.take(m,run)){this.ask(m,run);return false}
    this.join(m,entry);m.stood=null
    return true
  }
  // Is the light green when this one gets there, also if it is slower than it would like to be?
  lit(m,{spot,at,over}){
    if(spot.group===null) return true
    const now=this.tick*TICK, far=over*m.p.step-m.s, soon=arrival(far,m.speed,m.kind.pull,Math.max(m.speed,m.most(at))), late=m.speed<1?soon:far/m.speed
    return isGreen(spot,now+soon) && isGreen(spot,now+late)
  }
  // At a light only those count who are already on their way to the same lane.
  light(m,entry){
    if(entry.join===null || m.speed>5) return true
    if(!this.gap(m,entry,entry.who,1.9)) return false
    if((m.speed<1 || entry.at*m.p.step-m.s<4) && m.ghost===null) this.join(m,entry)
    return true
  }
  // May it go over a line?
  pass(m,entry){
    const {spot,at}=entry, line=at*m.p.step
    if(!this.lit(m,entry)) return false
    if(!mask(spot)) return this.light(m,entry)
    if(m.leader && m.room<line+m.half || spot.kind==='stop' && spot.group===null && (m.speed>0 || line-m.s>2)) return false
    if(entry.ring && !this.roomy(m,entry) || !this.gap(m,entry,entry.who,1.5)) return false
    const run=m.way.runs[m.stretch]
    if(run && run.first*m.p.step<line+14 && !this.take(m,run)){
      // After a while someone lets him go.
      if(m.waited*TICK>12) this.ask(m,run)
      return false
    }
    this.join(m,entry)
    m.ruled=m.s+45
    return true
  }
  // It is about to be among those who come from another side, and they know at once.
  join(m,entry){
    if(entry.join!==null){
      if(m.ghost===null) m.joined=this.tick
      m.ghost=entry.join;m.firm=false;m.entering=stops(entry.spot) || entry.spot.group!==null?entry:null
    }
    if(m.ghost===null) return
    this.show(m)
    m.stop=1e9;m.pending=false
    this.announce(m)
  }
  // Someone who has left the line but is not among the others yet can still think better of it, if he was held up on the way.
  hesitate(m){
    const {entering:entry,p,s,speed,kind}=m
    if(!entry) return 1e9
    const place=(entry.enter-5)*p.step, halt=entry.spot.kind==='halt'
    if(s>place || speed*speed/2/kind.brake>place-s){m.entering=null;m.firm=halt || entry.who>0;return 1e9}
    if(!this.gap(m,entry,halt?JOIN:entry.who,1.9)){m.ghost=null;return place}
    if(m.ghost===null){m.ghost=entry.join;m.joined=this.tick}
    return 1e9
  }
  // The first line at which it has to wait.
  line(m,sight,stop){
    const {way:{spots},p,s}=m
    m.pending=stop<1e9
    for(let k=m.next;k<spots.length;k++){
      const entry=spots[k], {spot}=entry, place=entry.at*p.step, halt=spot.kind==='halt', ruled=halt || mask(spot)>0
      if(place>Math.min(sight,stop)) break
      if(!ruled && this.late(m,spot,place)){
        if(k===m.next && (place<s-.3 || spot.group===null)){m.next++;this.over(m,entry);this.join(m,entry)}
        continue
      }
      if(!(halt?this.call(m,entry):this.pass(m,entry))){m.pending=ruled;return Math.min(stop,place)}
      if(ruled){m.next=k+1;this.over(m,entry)}
    }
    return stop
  }
  over(m,{gate}){m.gates=[gate,...m.gates.slice(0,3)]}
  // Is there nothing to wait for, or is it too late to stop at a light that has just changed?
  late({s,speed,kind},{group},place){return group===null || place<s-.3 || speed*speed/2/Math.max(.01,place-s)>kind.brake*1.35}
  // The place at which it has to stop, as far as it matters now.
  barrier(m){
    const {speed,p:{step}}=m, sight=m.s+speed*speed/2/m.kind.brake+speed*.4+1.2, stop=this.line(m,sight,this.hesitate(m))
    // Whoever stops at a light gives back what lies behind it.
    while(m.held.length && m.held.at(-1).run.first*step>Math.max(m.s,stop)){
      const {run}=m.held.pop()
      for(const [q] of run.own) this.free(m,q)
      m.stretch--
    }
    for(let run;(run=m.way.runs[m.stretch]);){
      const place=(run.wait*step<m.s-.1?run.first-1:run.wait)*step
      if(place>=Math.min(stop,sight)) break
      if(this.take(m,run)) continue
      this.ask(m,run)
      return place
    }
    return stop
  }
}
