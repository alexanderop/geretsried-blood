// Works out the traffic of the whole map and writes one timetable per tile: node traffic/plan.mjs
// Needs the tiles from crop.py. The result is the same in every run.
import {Line,Shelf,dice,far,touch} from './geometry.mjs'
import {network,CAR,AXLES} from './roads.mjs'
import {router} from './routes.mjs'
import {homes} from './homes.mjs'
import {places,walks} from './shops.mjs'
import {berths,fleet,matching,parted} from './buses.mjs'
import {passengers} from './boarding.mjs'
import {PERIOD,TICK,TICKS,pace,fit,occupy,states,meets,trailing,inTheWay,numberOf} from './timetable.mjs'
import {tileOf,posts,names} from './survey.mjs'
import {planPerson} from './people.mjs'
import {footpaths} from './paths.mjs'
import {BUS,DRIVER,REVERSE,WALKER,CYCLIST,SIDE_STREETS,RESIDENTS,CUSTOMERS,PATH_USERS,wanted} from './tuning.mjs'
import {report} from './report.mjs'
import {save} from './write.mjs'

const random=dice(11), net=network(), ways=router(net,random), {lanes,track}=net

// ---- The plan so far ----
const trips=[], count=new Map(lanes.map(l=>[l,0])), tracks=new Map
let id=0
const lineOf=(route,begin=0,halt=false)=>{
  const k=route.map(l=>l.id).join()+'@'+begin
  if(!tracks.has(k)){const t=track(route,begin);if(t && !t.blocked){t.halt=halt;t.spots=[...t.spots,...queues(t.line)].sort((a,b)=>a.line-b.line);t.pace=pace(t,DRIVER)}tracks.set(k,t && !t.blocked?t:null)}
  return tracks.get(k)
}
// ---- Buses ----
// They have one way each and must be punctual at every stop, so they are planned before all cars. The same bus comes every ten minutes.
const fleets=[]
// Who drove how, by number, for those behind. And where buses stop, by squares of 40 m.
const drives=new Map, calling=new Map, block=(x,z)=>Math.floor(x/40)+','+Math.floor(z/40)
// Behind a bus that stands in the lane cars may wait.
function queues(line){
  const found=new Map
  for(const s of line.marks(20)) for(const [i,j] of [[0,0],[-40,0],[40,0],[0,-40],[0,40]]) for(const [x,z,u,v] of calling.get(block(line.at(s)[0]+i,line.at(s)[1]+j))??[]){
    const [gap,at]=line.nearest([x,z]), [a,b]=line.way(at)
    if(gap<2.2 && a*u+b*v>.9 && at>30) found.set(Math.round(at),{kind:'queue',buses:fleets.length,left:false,group:null,line:at-BUS.half-.9})
  }
  return [...found.values()]
}
// Would it run into itself when the timetable starts again?
const returns=list=>{
  const at=new Map
  for(const [tick,x,z,u,v] of list){
    const k=tick%TICKS, others=at.get(k)??[], me=[x,z,u,v,BUS.half,BUS.wide]
    if(others.some(q=>touch(me,q,.6,.12))) return true
    at.set(k,[...others,me])
  }
  return false
}
function aboard(route,track,drive){
  occupy(id,states(track.pace,drive),BUS.half,BUS.wide)
  drives.set(numberOf(id),()=>states(track.pace,drive))
  fleets.push({id,route,track,drive})
  id++
}
// A bus that turns round in the town rests there until it meets nobody on its way back where the street is too narrow for two, also
// not the next bus of its own line.
function home(route,track,from){
  track.pace=pace(track,BUS)
  for(let rest=20;rest<=PERIOD;rest+=10){
    // It has only just come itself, so nobody looks back here.
    const drive=fit(track,track.pace,from+TICK*1.5,{...BUS,gaps:[0]},id,rest)
    if(!drive || returns(states(track.pace,drive))) continue
    aboard(route,track,Object.assign(drive,{start:from,first:rest+TICK*1.5,rests:true}))
    return drive
  }
  throw Error('The bus '+route.ref+' never gets back from where it turns')
}
function buses(){
  report.stops(matching(net))
  for(const {route,track,lost} of fleet(net).sort((a,b)=>b.track.line.length-a.track.line.length)){
    const [there,back]=parted(track,route.turn)
    let best=null
    there.pace=pace(there,BUS)
    for(let k=0;k<30;k++){
      const drive=fit(there,there.pace,Math.floor(random()*PERIOD),BUS,id)
      if(drive && (!best || drive.wait<best.wait) && !returns(states(there.pace,drive))) best=drive
    }
    if(!best){report.noBus(route,'no time without another bus in the way');continue}
    aboard(route,there,best)
    const last=back?home(route,back,best.end):null
    report.bus(route,{halts:track.spots.filter(s=>s.kind==='halt').length,lost,seconds:(last??best).end-best.start,wait:best.wait+(last?.wait??0),rest:last?.first})
  }
  for(const b of berths(fleets)){const k=block(b[0],b[1]);calling.set(k,[...calling.get(k)??[],b])}
  tracks.clear()
}
// The same drive in a minute in which a bus is in the way. Whoever comes up to someone slower keeps to that one's pace, and
// everyone behind does the same.
function behind(t,start,most){
  const known=new Set
  let one=t
  for(let round=0;round<7;round++){
    const drive=fit(one,one.pace,start,DRIVER,id)
    if(drive) return drive.wait<most?{track:one,drive}:null
    const other=drives.get(inTheWay())
    if(!other || known.has(other)) return null
    known.add(other)
    one={...one,pace:trailing(one.pace,DRIVER,other())}
  }
  return null
}
const claim=(trip,routes)=>{
  drives.set(numberOf(trip.id),()=>trip.legs.flatMap(leg=>states(leg.track.pace,leg.drive)))
  for(const leg of trip.legs) occupy(trip.id,states(leg.track.pace,leg.drive),DRIVER.half,DRIVER.wide)
  for(const route of routes) for(const l of route) if(count.has(l)) count.set(l,count.get(l)+1)
  trips.push(trip)
}
// ---- Green waves ----
// Without them a drive along the whole B11 waits at every signal. The junction in the centre sets the pace: whoever
// passes it on green finds the signals before and after it green as well, as far as both directions allow that.
const weight=l=>wanted(l), trunk=l=>l.rank>=6?1:0, {cycle,green}=names.signals
// How many seconds before or after the junction in the centre cars reach each post, at full speed.
function arrivals(){
  const seen=new Map
  for(const lane of lanes.filter(l=>l.hand && l.signal && l.name.endsWith('straight on'))) for(let k=0;k<8;k++){
    const t=lineOf(ways.through(lane,trunk)??[lane]), here=t?.spots.find(s=>s.group!==null && !s.post)
    if(!here) continue
    // Seconds from the start of the line.
    const {v,step}=t.pace, times=[0]
    for(let i=1;i<v.length;i++) times.push(times[i-1]+2*step/(v[i-1]+v[i]))
    const at=s=>times[Math.min(times.length-1,Math.round(s/step))]
    for(const s of t.spots) if(s.post) seen.set(s.post,(seen.get(s.post)??new Set).add(Math.round(at(s.line)-at(here.line))))
  }
  return seen
}
// The delay with which most of them find a green light. Best is an arrival near its end, when those who waited here are on their way.
function delay(met){
  const [from,to]=green[3], main=green[0]
  let best=[-1,0]
  for(let shift=0;shift<cycle;shift++){
    let good=0
    for(const m of met) for(let t=main[0];t<=main[1];t++){const s=((t+m-shift)%cycle+cycle)%cycle;if(s>=from+1 && s<=to) good+=s>=from+10?1.3:1}
    if(good>best[0]) best=[good,shift]
  }
  return best[1]
}
function waves(){
  const seen=arrivals(), left=new Set(posts)
  for(const post of posts){
    if(!left.has(post)) continue
    // All posts of one junction change together.
    const junction=[post]
    left.delete(post)
    for(const p of junction) for(const q of left) if(far([p.x,p.z],[q.x,q.z])<60){left.delete(q);junction.push(q)}
    const met=junction.flatMap(p=>[...seen.get(p)??[]])
    if(!met.length) continue
    const shift=delay(met)
    for(const p of junction) p.shift=shift
    report.wave(post,shift)
  }
  // From here on the lines know the delays.
  tracks.clear()
}
const missing=l=>1-count.get(l)/wanted(l)
// ---- Main roads ----
// The signals repeat every minute, and so does the traffic on the main roads: a drive that fits once fits in every
// minute of the timetable. That leaves few drives to look for, however long the way. Some minutes are left out, so
// that no two look the same.
const MINUTES=PERIOD/cycle
// Does it meet its own copy that began a minute or several minutes later? It may have to stand for long, or cross its own way.
const holdsUp=({pace:p},drive)=>{
  const at=new Map
  for(const [tick,x,z] of states(p,drive)){
    const k=((tick%(cycle/TICK))+cycle/TICK)%(cycle/TICK), others=at.get(k)??[]
    if(others.some(q=>far(q,[x,z])<8)) return true
    at.set(k,[...others,[x,z]])
  }
  return false
}
// Per lane at the edge of the map the start of the latest drive.
const lead=new Map, vain=new Map
// The second before a drive on an empty road begins to get through without waiting.
function greenAt(t){
  const waits=Array.from({length:cycle},(_,s)=>fit(t,t.pace,s,{...DRIVER,gaps:[]},-1)?.wait??1e3)
  let best=0
  for(let s=1;s<cycle;s++) if(waits[s]-waits[(s+1)%cycle]>waits[best]-waits[(best+1)%cycle]) best=s
  return best
}
function pulse(route,need,patient){
  // It fails again as long as nobody has been added.
  const t=lineOf(route), tried=route.map(l=>l.id).join()
  if(!t || vain.get(tried)===trips.length) return false
  vain.set(tried,trips.length)
  // The drive for every minute does not look at the buses. They are only there in some.
  const free={...DRIVER,blind:fleets.length}
  let best=null
  // One behind the other: the first where the lights have just turned green, the next ones right behind it.
  const entry=route[0], first=lead.get(entry)??greenAt(t)
  for(let k=1;k<=cycle;k++){
    let start=first+k, found=fit(t,t.pace,start,free,id)
    if(!found) continue
    // Close up to the car in front, or the gaps would soon be too short for anyone else.
    for(let i=0,next;i<60 && (next=fit(t,t.pace,start-.4,free,id)) && next.wait<=found.wait+1;i++){found=next;start-=.4}
    if((!best || found.wait<best.wait) && !holdsUp(t,found)) best=found
    if(best?.wait<4+t.line.length*.002) break
  }
  if(!best || best.wait>patient+t.line.length*.02) return false
  lead.set(entry,best.start)
  // The place is kept in the other minutes as well, or the next drive would only fit in some of them.
  const others=visits.length || fleets.length
  const minutes=Array.from({length:MINUTES},(_,k)=>[random(),k]).sort((a,b)=>a[0]-b[0]).map(m=>m[1])
  let used=0
  minutes.forEach(k=>{
    const drive={...best,start:best.start+k*cycle,end:best.end+k*cycle,parts:best.parts.map(q=>({...q,t0:q.t0+k*cycle}))}
    let own=null
    // Buses and the customers of Am Stern do not come every minute. Where one is in the way someone else drives, who waits
    // for them, or this minute stays empty.
    if(others && states(t.pace,drive).some(([tick,x,z,u,v,speed])=>meets(tick,x,z,u,v,speed,DRIVER,-1))){
      own=used<need?behind(t,drive.start,best.wait+60):null
      // The next drive for every minute must not find a gap here that is not there in the others.
      occupy('gap'+id+'/'+k,states(t.pace,drive),DRIVER.half,DRIVER.wide,true)
      if(!own) return
    }
    if(used++<need) claim({id:id++,legs:[own??{track:t,drive}]},[route]);else occupy('kept'+id+'/'+k,states(t.pace,drive),DRIVER.half,DRIVER.wide)
  })
  return true
}
// Always the lane that lacks most, until a number of attempts have failed.
function flow(list,failures,patient=30,part=1){
  const failed=new Map
  for(let open;(open=list.filter(l=>wanted(l)*part-count.get(l)>=1 && !l.hits.length && (failed.get(l)??0)<failures)).length;){
    const lane=open.reduce((a,b)=>missing(b)>missing(a)?b:a), route=ways.through(lane,lane.rank>=6?trunk:weight)
    // The junction in the centre has its own numbers.
    const full=route?.some(l=>l!==lane && l.hand && l.share && count.get(l)>=l.share)
    if(!route || full || !pulse(route,Math.min(MINUTES,Math.ceil(wanted(lane)*part-count.get(lane))),patient)) failed.set(lane,(failed.get(lane)??0)+1)
  }
}
function mainRoads(){
  const hand=lanes.filter(l=>l.hand && l.share), straight=hand.filter(l=>l.name.endsWith('straight on')), main=lanes.filter(l=>!l.hand && l.rank>=6)
  const town=lanes.filter(l=>!l.hand && l.rank>=4.5 && l.rank<6)
  // Whoever turns onto the B11 is stopped by the next signal, in the way of those who come along at full speed.
  // Half of those who use the garage come first of all, so that somebody does.
  // The others go before the last tenth of the others, because a later car can wait behind an earlier one, but not the other
  // way round. Before all of them they would leave too many gaps. The left turn round the square crosses the B11 and finds
  // no gap that late, so it comes early as well.
  flow(hand.filter(l=>l.ramp),2,30,.5)
  flow(hand.filter(l=>l.name.startsWith('left and round')),6)
  flow(straight,2,30,.9)
  flow(hand.filter(l=>!straight.includes(l)),14)
  flow(straight,6)
  report.junction(hand,count)
  flow(main,6)
  report.mainRoads(main,count)
  // Whoever wants to park needs gaps on the streets of the town, so they come before those who only pass.
  customers()
  flow(town,4)
  fill(hand,40,8)
  report.through(hand,town,count)
}

// ---- Side streets ----
// A drive from edge to edge at any time. Tries moments until one leads through without much waiting.
function pass(route,tries){
  const t=lineOf(route)
  if(!t) return false
  let best=null
  const first=random()*PERIOD
  for(let i=0;i<tries;i++){
    const found=fit(t,t.pace,(first+i*.6180339887*PERIOD)%PERIOD,DRIVER,id)
    if(found && (!best || found.wait<best.wait)) best=found
    if(best?.wait<7+t.line.length*.004) break
  }
  if(!best) return false
  claim({id:id++,legs:[{track:t,drive:best}]},[route])
  return true
}
function fill(list,tries,rounds){
  for(let left=rounds;left>0;){
    const open=list.filter(l=>wanted(l) && !l.hits.length && missing(l)>.02).sort((a,b)=>missing(b)-missing(a))
    if(!open.length) break
    const lane=open[Math.floor(random()**2*Math.min(open.length,6))], route=ways.through(lane,weight)
    if(!route || !pass(route,tries)) left--
  }
}

// ---- Residents ----
// Where cars stand, and where they pass on their way out and in.
const stands=new Shelf, swept=new Shelf
const boxes=line=>line.marks(1).map(s=>[...line.pose(s,AXLES),...CAR])
const room=home=>!stands.hit([...home.at,home.u,home.v,...CAR],0,.15) && !swept.hit([...home.at,home.u,home.v,...CAR],0,.1)
const clear=list=>list.every(b=>!stands.hit(b,0,.1))
const settle=(home,ways)=>{stands.add([...home.at,home.u,home.v,...CAR]);for(const w of ways) for(const b of boxes(w)) swept.add(b)}
function leg(t,kind,start,first){
  if(!t || t.blocked) return null
  t.pace??=pace(t,kind)
  const drive=fit(t,t.pace,start,kind,id,first)
  return drive && {track:t,drive}
}
// Backs out of a drive and goes along a route. Returns two legs or null.
function setOff(out,route,start,halt){
  out.track??={line:out.back,limits:[[0,()=>1.7]],spots:[],ramps:[],flip:true,halt:true}
  const a=leg(out.track,REVERSE,start,.4)
  if(!a) return null
  for(const wait of [.8,2,3.6]){const t=lineOf(route,out.at,halt), b=leg(t,DRIVER,a.drive.end,wait);if(b) return [a,b]}
  return null
}
// Out for an errand and home again within one timetable.
function errand(home,visit){
  const out=ways.pick(home.outs,()=>1), back=ways.pick(home.ins,()=>1), start=random()*PERIOD, near=l=>weight(l)
  if(visit){
    const goal=ways.pick(visit.ins,()=>1), again=ways.pick(visit.outs,()=>1), there=ways.across(out.lane,goal.lane), home2=ways.across(again.lane,back.lane)
    if(!there || !home2 || !ways.sound(there) || !ways.sound(home2) || !room(visit)) return null
    if(!clear([...boxes(new Line([...goal.curve,visit.at])),...boxes(again.back)])) return null
    const first=setOff(out,[...there,goal.drive],start,true)
    if(!first) return null
    const second=setOff(again,[...home2,back.drive],first[1].drive.end+25+random()*70,true)
    if(!second || second[1].drive.end>start+PERIOD-25) return null
    return {legs:[...first,...second],routes:[there,home2],moves:[[home,[out.back,new Line([...back.curve,home.at])]],[visit,[again.back,new Line([...goal.curve,visit.at])]]]}
  }
  const away=ways.outward(out.lane,near,230), home2=ways.inward(back.lane,near,230)
  if(!away || !home2) return null
  const first=setOff(out,away,start,false)
  if(!first) return null
  for(let k=0;k<12;k++){
    const t=lineOf([...home2,back.drive],0,true), last=leg(t,DRIVER,first[1].drive.end+20+k*9+random()*8,null)
    if(last && last.drive.end<start+PERIOD-25) return {legs:[...first,last],routes:[away,home2],moves:[[home,[out.back,new Line([...back.curve,home.at])]]]}
  }
  return null
}
const perTile=new Map, used=new Set
const tileKey=h=>tileOf(...h.at).join()
// list are the homes that get a drive, houses all that could be visited.
function settleIn(list,houses,most){
  for(const home of list){
    if(used.has(home) || (perTile.get(tileKey(home))??0)>=most || !room(home)) continue
    for(let k=0;k<14;k++){
      const visit=k%2?ways.pick(houses,h=>h!==home && !used.has(h) && Math.hypot(h.at[0]-home.at[0],h.at[1]-home.at[1])>150?1/(1+far(h.at,home.at)/400):0):null
      const trip=errand(home,visit)
      if(!trip || trip.moves.some(([h,lines])=>!room(h) || lines.some(l=>!clear(boxes(l))))) continue
      for(const [h,lines] of trip.moves){settle(h,lines);used.add(h)}
      claim({id,home:true,legs:trip.legs},trip.routes)
      id++
      perTile.set(tileKey(home),(perTile.get(tileKey(home))??0)+1)
      break
    }
  }
}
function residents(){
  const houses=homes(net), shuffled=houses.map(h=>[random(),h]).sort((a,b)=>a[0]-b[0]).map(p=>p[1])
  // Streets with a dead end first: nobody else can use them.
  for(const lane of lanes.filter(l=>!l.exit && !ways.after.get(l).length)){
    let k=0
    for(const h of shuffled) if(k<RESIDENTS.deadEnd && h.outs.some(o=>o.lane===lane || o.lane===lane.twin)){const n=used.size;settleIn([h],houses,99);if(used.size>n) k++}
  }
  settleIn(shuffled,houses,RESIDENTS.tile)
  report.residents(trips.filter(t=>t.home).length,houses.length,perTile)
}

// ---- Customers ----
// They come from the edge of the map, stand in a bay for a few minutes and leave again. While one stands there, the
// others see the car like any other. The walks to the shops follow when all cars are known.
const visits=[]
const standing=(bay,from,to)=>{
  const list=[]
  for(let tick=Math.ceil(from/TICK);tick*TICK<to;tick++) list.push([tick,...bay.at,bay.u,bay.v,0])
  return list
}
function customer(bay){
  const near=l=>l.rank>=6?.05:weight(l)+1, into=ways.pick(bay.ins,()=>1), out=ways.pick(bay.outs,()=>1), come=ways.inward(into.lane,near,170), away=ways.outward(out.lane,near,170)
  if(!come || !away) return false
  const t=lineOf([...come,into.drive],0,true), first=leg(t,DRIVER,random()*PERIOD,null)
  if(!first || first.drive.wait>50) return false
  const arrive=first.drive.end, stay=135+random()*95
  for(let k=0;k<14;k++){
    const start=arrive+stay+k*3, rest=setOff(out,away,start,false)
    if(!rest || rest[1].drive.end>first.drive.start+PERIOD-20) continue
    const stand=standing(bay,arrive,start)
    if(stand.some(([tick,x,z,u,v])=>meets(tick,x,z,u,v,0,DRIVER,-1))) return false
    occupy(id,stand,DRIVER.half,DRIVER.wide)
    claim({id,home:true,legs:[first,...rest]},[come,away])
    visits.push({bay,arrive,leave:start})
    id++
    return true
  }
  return false
}
function customers(){
  const all=places(net)
  for(const [name,goal] of Object.entries(CUSTOMERS)){
    const list=all.filter(b=>b.lot.name===name)
    let done=0
    for(let k=0;k<goal*40 && done<goal;k++) if(customer(list[Math.floor(random()*list.length)])) done++
    report.customers(name,done,list.length)
  }
}
const buyers=[]
function shopping(){
  const {visit}=walks([...new Set(visits.map(v=>v.bay))])
  let lost=0
  visits.forEach((v,number)=>{
    const {doors}=v.bay.lot
    let legs=null
    // Where the driver cannot get out on the left, the passenger goes.
    // Whoever finds no quiet moment for a trolley comes back with a bag.
    for(let k=0;k<40 && !legs;k++) legs=visit(v,{...ways.pick(doors,d=>d.share),...k<16?{}:{trolley:undefined}},k%3===2?-1:1)
    if(!legs) lost++
    for(const {track,type,drive} of legs??[]) buyers.push({track,drive,kind:type,seed:600+number})
  })
  report.shopping(visits.length-lost,lost)
}

// ---- Everyone else ----
function sideStreets(){
  const open=lanes.filter(l=>!l.hand)
  for(const [low,high] of SIDE_STREETS) fill(open.filter(l=>l.rank>=low && l.rank<high),40,80)
  report.sideStreets(trips.length,open.filter(l=>!count.get(l)))
}

// ---- Passengers ----
function onBoard(){
  const {people,calls}=passengers(fleets,walkways,random)
  onFoot.push(...people)
  report.passengers(people.length,calls)
}

// ---- Riders and walkers ----
// They are planned last and wait at the kerb until the street is free.
const seenBy=[new Map,new Map], onFoot=[]
function stroll(walks,edge,rides,speed,failures){
  const way=walks.through(edge,rides,random,failures)
  if(!way) return false
  const length=way.steps.reduce((d,[e])=>d+e.line.length,0)*(way.returns?2:1)
  if(length>speed*PERIOD || way.stays && length<(rides?75:30)) return false
  const kind=rides?CYCLIST:WALKER, t=walks.track(way,rides,speed,(random()-.5)*.16)
  if(!t || t.blocked || t.line.length>speed*PERIOD) return false
  t.pace=pace(t,kind)
  const drives=planPerson(t,kind,random()*PERIOD,way.stays)
  if(!drives) return false
  for(const [part] of way.steps){
    const e=part.source??part
    seenBy[+rides].set(e,(seenBy[+rides].get(e)??0)+1)
  }
  const seed=rides?300+onFoot.length%100:60+onFoot.length%39
  for(const drive of drives) onFoot.push({track:t,drive,kind:rides?1:2,seed})
  return true
}
// Always the path with the fewest first.
function pathUsers(){
  const walks=walkways, mapped=walks.edges.filter(e=>e.path && e.line.length>8), major=e=>e.half===1.3
  const lists={'cycle paths':mapped.filter(major),'shared paths':mapped.filter(e=>e.bikes && !major(e)),paths:mapped,
    pavements:walks.edges.filter((e,k)=>e.pavement && e.line.length>40 && k%3===0)}
  for(const {on,rides,goal,speed} of PATH_USERS){
    const amount=e=>seenBy[+rides].get(e)??0, missed=new Map
    for(let level=0;level<goal;level++) for(const e of lists[on]){
      while(amount(e)===level && (missed.get(e)??0)<12){
        const failures=missed.get(e)??0
        if(!stroll(walks,e,rides,speed*(.96+.08*random()),failures)) missed.set(e,failures+1)
      }
    }
  }
  report.paths([...new Map(onFoot.map(p=>[p.track,p])).values()],mapped.length,mapped.filter(e=>!seenBy.some(map=>map.get(e))))
}

// Two buses in three have the older colours. Which line has which is not known.
const paint=route=>route.board%3===2?1:0
// Everyone's journeys in the form that write.mjs needs.
function journeys(){
  const legs=[...onFoot,...buyers,...fleets.map(({route,track,drive})=>({track,drive,kind:6,seed:1000+10*route.board+paint(route)}))]
  for(const {id,home,legs:list} of trips) list.forEach(({track,drive},k)=>{
    // A car stands in a drive before it backs out: at home since it came back, elsewhere since it arrived.
    const before=k?list[k-1].drive.end:list.at(-1).drive.end-PERIOD
    legs.push({track,drive,kind:0,seed:id,parked:home && track.flip?drive.start-before:0})
  })
  return legs
}

// Whoever has the fewest options goes first. The order counts: everyone keeps clear of those before.
waves()
buses()
mainRoads()
residents()
sideStreets()
shopping()
const walkways=footpaths(stands)
onBoard()
pathUsers()
save(journeys())
