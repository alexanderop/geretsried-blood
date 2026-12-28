// The main roads as one stream: all cars and buses move on together, tick by tick. Everyone follows whoever is in front, brakes for red
// lights and gives way where the rules ask for it, see priority.mjs. Signals, buses and departures repeat, so after a few rounds the
// traffic does as well, and one round of it becomes the timetable.
import {touch} from './geometry.mjs'
import {Priority,arrival} from './priority.mjs'
import {TICK,TICKS} from './timetable.mjs'
import {CROWD} from './tuning.mjs'

const {gap:GAP,react:REACT,hard:HARD,abrupt:ABRUPT}=CROWD
// How fast one may be so as to stop behind someone who brakes as hard as oneself. gap is the room between both when they stand.
const safe=(gap,other,brake)=>gap<=0?0:-brake*REACT+Math.sqrt((brake*REACT)**2+other**2+2*brake*gap)
// How fast one may be so as to stop at a place.
const halting=(gap,speed,brake)=>{const h=brake*TICK/2, free=gap-speed*TICK/2;return free<=0?0:-h+Math.sqrt(h*h+2*brake*free)}

// ---- One vehicle ----
class Mover{
  constructor(trip,s,tick,born=tick){
    const {kind,track:{pace:p}}=trip.way
    Object.assign(this,{trip,born,way:trip.way,p,kind,s,speed:0,next:0,tick,from:tick,stretch:0,held:[],since:null,stood:null,ruled:-1,waited:0,full:false,exit:1e9,need:0,guests:0,barred:null,gates:[],dueBy:null,safe:1e9,room:1e9,leader:null,ghost:null,joined:0,entering:null,firm:false,invited:false,stop:1e9,upcoming:0,x:0,z:0,u:0,v:0,half:kind.half,wide:kind.wide,owner:null,log:[],swings:false,done:false,seen:0})
    this.owner=this
    this.pose()
  }
  get at(){return Math.min(this.p.n,Math.floor(this.s/this.p.step))}
  pose(){
    const {poses,step,n}=this.p, q=Math.min(n,this.s/step), i=Math.min(n-1,Math.floor(q)), f=q-i, a=poses[i], b=poses[i+1]
    this.x=a[0]+(b[0]-a[0])*f;this.z=a[1]+(b[1]-a[1])*f;this.u=a[2]+(b[2]-a[2])*f;this.v=a[3]+(b[3]-a[3])*f
  }
  // A sharp bend is taken slowly, but nobody stands still in it.
  most(i){return Math.max(1.2,this.p.v[Math.min(this.p.n,i)]*this.trip.haste)}
}

export class Stream extends Priority{
  constructor(meets,squares,trips){
    super(meets)
    this.trips=trips;this.movers=[];this.tick=0
    this.heads=new Int32Array(squares.size).fill(-1);this.used=[];this.bodies=[];this.chain=[]
    this.queues=new Map
    this.hardest=0;this.abrupt=new Set
    this.underway()
  }
  // ---- Who is where ----
  enter(body,squares){
    const n=this.bodies.push(body)-1
    for(const q of squares){
      if(this.heads[q]<0) this.used.push(q)
      this.chain.push(this.heads[q],n);this.heads[q]=this.chain.length-2
    }
  }
  survey(){
    for(const q of this.used) this.heads[q]=-1
    this.used.length=0;this.bodies.length=0;this.chain.length=0
    for(const m of this.movers){
      this.enter(m,m.way.reach[m.at])
      if(m.ghost!==null && !(m.speed<1 && (m.stop-m.s<1 || m.waited>10))) this.show(m)
    }
  }
  // Someone who is about to come in from the side, at the place where he will be on the lane, and when.
  show(m){
    const [x,z,u,v]=m.p.poses[m.ghost], when=arrival(Math.max(0,m.ghost*m.p.step-m.s),m.speed,m.kind.pull,m.most(m.ghost))
    this.enter({x,z,u,v,half:m.half,wide:m.wide,owner:m,when},m.way.reach[m.ghost])
  }
  // Is this one there before him?
  first(m,b,far){
    if(b.owner.invited) return far<m.speed*m.speed/3.8+2
    const lead=b.when-arrival(far,m.speed,m.kind.pull,m.most(m.at))
    // Who can no longer stop has to be let in, unless this one is long past.
    if(b.owner.firm && b.owner.speed>2) return lead>2.5
    return lead>.5 || lead>-.5 && m.ghost!==null && m.joined<b.owner.joined
  }
  // How far a driver has to look for whoever stands behind the next crossing.
  beyond(m){
    const run=m.way.runs[m.stretch], {step}=m.p
    return run && run.first*step<m.s+20?run.last+Math.ceil((m.half+GAP+1)/step):0
  }
  // Where someone who stands at an angle begins to be in the way.
  slanted(m,b,place){
    const {poses,step,n}=m.p, box=[b.x,b.z,b.u,b.v,b.half,b.wide], reach=m.half+b.half+1
    for(let i=Math.max(m.at,Math.floor((place-reach)/step));i<=Math.min(n,(place+reach)/step);i++) if(touch([...poses[i],m.half,m.wide],box,.2,b.speed>.3?.3:.03)) return i*step+m.half
    return 1e9
  }
  // How far ahead someone else is on the way of this one, or 0 if he is not on it.
  ahead(m,b,k,last){
    const {p}=m, near=i=>{const [x,z,u,v]=p.poses[i];return (b.x-x)*u+(b.z-z)*v}, i=Math.max(0,Math.min(p.n,k+Math.round(near(k)/p.step))), [x,z,u,v]=p.poses[i], place=i*p.step+near(i), dot=u*b.u+v*b.v
    if(place<=m.s || dot<.7 && (b!==last || dot<0)) return 0
    // Whoever has come over the same line and swings out in a bend is still in front.
    const wide=b.swings && b.gates.some(g=>m.gates.includes(g))
    if(Math.abs((b.z-z)*u-(b.x-x)*v)>m.wide+b.wide+b.half*Math.sqrt(Math.max(0,1-dot*dot))+(wide?1.3:.05)) return 0
    b.near=dot>.99 || wide?place-b.half:0
    return place
  }
  // The slowest of all those in front whose pace someone has to keep.
  follow(m){
    const {way,p,kind,s,speed}=m, end=Math.min(p.n,Math.max(m.at+Math.ceil((speed*speed/2/kind.brake+speed*REACT+14)/p.step),this.beyond(m))), last=m.leader, guests=[], front=new Set
    m.safe=1e9;m.need=0;m.room=1e9;m.exit=1e9;m.leader=null
    for(let k=m.at;k<=end;k=way.hop[k]) for(let q=this.heads[way.square[k]];q>=0;q=this.chain[q]){
      const b=this.bodies[this.chain[q+1]], place=b.owner===m?0:this.ahead(m,b,k,last)
      if(!place) continue
      if(b===b.owner){front.add(b);this.heed(m,b,place,last)}
      else if(!this.first(m,b,place-s)){
        // Behind someone who comes in from the side one arrives a little later than he does.
        m.safe=Math.min(m.safe,Math.max(1,(place-s-kind.half-b.half-GAP)/(b.when+1.2)))
        guests.push(b)
      }
    }
    // Those who will come in between need room as well.
    m.guests=guests.reduce((sum,b)=>sum+(front.has(b.owner)?0:2*b.half+GAP),0)
  }
  // Keeps the distance to one of them.
  heed(m,b,place,last){
    const {s,speed,kind,way,p}=m, run=way.runs[m.stretch], through=run && (run.last-run.first)*p.step>40?run.last*p.step:0
    // Side by side, whoever is a little ahead goes first.
    if(place-s<kind.half+b.half){
      const lead=(m.x-b.x)*b.u+(m.z-b.z)*b.v, trail=(b.x-m.x)*m.u+(b.z-m.z)*m.v
      if(lead>trail || lead===trail && m.tick<b.tick) return
    }
    const room=b.near || this.slanted(m,b,place)
    // In a long narrow street others may be on their way before.
    if(room>through) m.exit=Math.min(m.exit,room+b.speed*b.speed/2/b.kind.brake)
    // Those who pass beyond the line at which this one waits do not matter yet.
    if(room-kind.half>m.stop-.6 && m.stop-s<4 && b!==last) return
    m.need=Math.max(m.need,Math.max(0,speed*speed-b.speed*b.speed)/2/Math.max(.3,room-s-kind.half-.5))
    m.safe=Math.min(m.safe,safe(room-s-kind.half-GAP,b.speed,kind.brake))
    if(room<m.room){m.room=room;m.leader=b}
  }
  // ---- One tick ----
  drive(m){
    const {p,kind,speed,s}=m, stop=this.barrier(m)
    let next=Math.min(speed+kind.pull*TICK,m.most(Math.round((s+speed*TICK)/p.step)),m.safe)
    if(stop<1e9) next=Math.min(next,halting(stop-s,speed,kind.brake))
    // Nobody brakes harder than he has to.
    next=Math.max(next,speed-Math.max(kind.brake*1.2,Math.min(HARD,m.need))*TICK,0)
    if(speed===0 && next<.3 && (m.safe<.3 || stop-s<.15)) next=0
    if(speed<.3 && next<.12) next=0
    m.upcoming=next;m.stop=stop
  }
  move(m){
    const {p}=m, braking=(m.speed-m.upcoming)/TICK
    this.hardest=Math.max(this.hardest,braking)
    if(braking>ABRUPT) this.abrupt.add(m.trip)
    m.s+=(m.speed+m.upcoming)/2*TICK;m.speed=m.upcoming
    // The last centimetres.
    if(m.speed<.2 && Math.abs(m.stop-m.s)<.06){m.s=m.stop;m.speed=0}
    m.waited=m.speed<.1?m.waited+1:0
    if(m.speed<1) this.blame(m)
    if(m.ghost!==null && m.s>=m.ghost*p.step){m.ghost=null;m.invited=false}
    m.done=m.s>=p.n*p.step-.01
    this.release(m,m.done?1e9:m.at)
    if(m.half>3) m.swings=this.swings(m)
    m.log.push(m.s,m.speed)
    m.pose()
  }
  // Whoever cannot go on is to blame for all those behind him.
  blame(m){
    let first=m
    for(let k=0;k<60 && first.leader && first.leader.speed<1;k++) first=first.leader
    if(first.stop<1e9) first.trip.blame++
  }
  // A long vehicle may swing out in a bend. Nobody drives up beside it there, only where it stops.
  swings({p,at,s,way}){
    const k=Math.round(7/p.step), a=p.poses[Math.max(0,at-k)], b=p.poses[Math.min(p.n,at+k)]
    return a[2]*b[2]+a[3]*b[3]<.97 && !way.spots.some(e=>e.spot.kind==='halt' && Math.abs(e.at*p.step-s)<50)
  }
  // Is someone else where this one wants to come in?
  taken(m){
    const box=[m.x,m.z,m.u,m.v,m.half,m.wide]
    return m.way.reach[m.at].some(square=>{
      for(let q=this.heads[square];q>=0;q=this.chain[q]){const b=this.bodies[this.chain[q+1]];if(touch(box,[b.x,b.z,b.u,b.v,b.half,b.wide],2)) return true}
      return false
    })
  }
  // Nobody comes in who could not stop before a stretch that someone else has.
  opens(m){
    for(let run;(run=m.way.runs[m.stretch]) && run.wait*m.p.step<m.speed**2/2/m.kind.brake+2;) if(!this.take(m,run)){
      for(const {run:{own}} of m.held) for(const [q] of own) this.free(m,q)
      return false
    }
    return true
  }
  // The buses that came in before the first tick stand at the stop that they leave next.
  underway(){
    for(const trip of this.trips) for(let born=trip.start-TICKS;;born-=TICKS){
      const next=trip.way.spots.findIndex(e=>e.spot.kind==='halt' && e.leaves>-born*TICK)
      if(next<0) break
      this.survey()
      for(let s=trip.way.spots[next].at*trip.way.track.pace.step;s>0;s-=15){
        const m=new Mover(trip,s,0,born)
        if(this.taken(m)) continue
        m.next=next
        for(let run;(run=trip.way.runs[m.stretch]) && run.first<=m.at;) if(run.last<m.at) m.stretch++;else this.hold(m,run)
        this.movers.push(m)
        break
      }
    }
  }
  // Who touches someone else? Nobody should, but the rules above do not prove it.
  clashes(){
    const list=[], box=b=>[b.x,b.z,b.u,b.v,b.half,b.wide]
    this.survey()
    for(const m of this.movers) for(const square of m.way.reach[m.at]) for(let q=this.heads[square];q>=0;q=this.chain[q]){
      const b=this.bodies[this.chain[q+1]]
      if(b===b.owner && b!==m && touch(box(m),box(b),.05,.03)) list.push(m.trip)
    }
    return list
  }
  // Whoever is due comes in at the edge of the map as soon as there is room.
  arrive(){
    for(const trip of this.trips) if(trip.start===this.tick%TICKS){const q=this.queues.get(trip.entry)??[];q.push(trip);this.queues.set(trip.entry,q)}
    for(const queue of this.queues.values()){
      if(!queue.length) continue
      const late=(this.tick-queue[0].start)%TICKS, m=new Mover(queue[0],0,this.tick,this.tick-late)
      m.speed=m.most(0)
      this.follow(m)
      if(this.taken(m) || m.safe<Math.min(3,m.speed)) continue
      m.speed=Math.min(m.speed,m.safe)
      if(!this.opens(m)) continue
      m.log.push(0,m.speed)
      this.movers.push(m);queue.shift()
      this.enter(m,m.way.reach[0])
    }
  }
  step(){
    this.survey()
    this.arrive()
    for(const m of this.movers) this.follow(m)
    for(const m of this.movers) this.announce(m)
    for(const m of this.movers) this.drive(m)
    this.tick++
    for(const m of this.movers) this.move(m)
    if(this.movers.some(m=>m.done)) this.movers=this.movers.filter(m=>!m.done)
  }
}
