// Works out the traffic of the whole map and writes one timetable per tile: node traffic/plan.mjs
// Needs the tiles from crop.py. The result is the same in every run.
import {Line,Shelf,dice,far} from './geometry.mjs'
import {network,CAR,AXLES} from './roads.mjs'
import {router} from './routes.mjs'
import {homes} from './homes.mjs'
import {PERIOD,pace,fit,occupy,stands as inTheWay,states} from './timetable.mjs'
import {tileOf} from './survey.mjs'
import {footpaths,PERSON,RIDER} from './paths.mjs'
import {save} from './write.mjs'

const random=dice(11), net=network(), ways=router(net,random), {lanes,track}=net
const began=performance.now(), say=(...words)=>console.log(...words,`(${((performance.now()-began)/1000).toFixed(1)} s)`)
// Everything about driving, in metres and seconds. gaps are ticks before and after that the place must be free.
const DRIVER={half:CAR[0],wide:CAR[1],axles:AXLES,sideways:2.4,brake:1.9,pull:1.8,nose:2.7,gaps:[0,-3,3,-6,6,-11,11],follow:6,long:.6,side:.1,slots:8,patience:62,budget:90}
// Cars per timetable in each lane. The B11 carries about 37,000 a day, the rest is invented.
const wanted=l=>l.hand?l.share??0:l.rank>=6?112:l.rank>=5?40:l.rank>=4?16:l.rank>=2.5?8:l.rank>=2?3:1

const trips=[], count=new Map(lanes.map(l=>[l,0])), tracks=new Map
let id=0
const lineOf=(route,begin=0,halt=false)=>{
  const k=route.map(l=>l.id).join()+'@'+begin
  if(!tracks.has(k)){const t=track(route,begin);if(t) t.halt=halt;if(t && !t.blocked) t.pace=pace(t,DRIVER);tracks.set(k,t && !t.blocked?t:null)}
  return tracks.get(k)
}
const claim=(trip,routes)=>{
  for(const leg of trip.legs) occupy(trip.id,states(leg.track.pace,leg.drive),DRIVER.half,DRIVER.wide)
  for(const route of routes) for(const l of route) if(count.has(l)) count.set(l,count.get(l)+1)
  trips.push(trip)
}
// A drive from edge to edge. Tries moments until one leads through without much waiting.
function pass(route,tries,calm=7,close=false){
  const t=lineOf(route)
  if(!t) return false
  let best=null
  // Moments spread evenly over the timetable, in mixed order.
  const first=random()*PERIOD
  for(let i=0;i<tries;i++){
    let start=(first+i*.6180339887*PERIOD)%PERIOD, found=fit(t,t.pace,start,DRIVER,id)
    if(!found) continue
    // On a busy road close up to the car in front, or the gaps would soon be too short for anyone else.
    if(close) for(let k=0,next;k<60 && (next=fit(t,t.pace,start-.4,DRIVER,id)) && next.wait<=found.wait+1;k++){found=next;start-=.4}
    const cost=found.wait
    if(!best || cost<best.cost) best={cost,found}
    if(cost<calm) break
  }
  if(!best) return false
  claim({id:id++,legs:[{track:t,drive:best.found}]},[route])
  return true
}
const weight=l=>wanted(l), trunk=l=>l.rank>=6?1:0
const missing=l=>1-count.get(l)/wanted(l)
function fill(list,tries,rounds){
  for(let round=0,left=rounds;left>0;round++){
    const open=list.filter(l=>wanted(l) && !l.hits.length && missing(l)>.02).sort((a,b)=>missing(b)-missing(a))
    if(!open.length) break
    const lane=open[Math.floor(random()**2*Math.min(open.length,6))], route=ways.through(lane,lane.rank>=6?trunk:weight)
    if(!route || !pass(route,tries,7,lane.rank>=5)) left--
  }
}
const hand=lanes.filter(l=>l.hand && l.share), main=lanes.filter(l=>!l.hand && l.rank>=6)
const shares=(list,tries,left)=>{for(const l of list) for(let k=left;count.get(l)<l.share && k>0;){const r=ways.through(l,l.name.startsWith('B11')?trunk:weight);if(!r || !pass(r,tries,20,l.rank>=6)) k--}}
shares(hand,400,12)
say('Junction:',hand.map(l=>`${l.name} ${count.get(l)}/${l.share}`).join(', '))
fill(main,60,60)
say('Main roads:',main.map(l=>count.get(l)).join(' '))

// ---- Residents ----
const REVERSE={...DRIVER,pull:.9,brake:1,sideways:1}, stands=new Shelf, swept=new Shelf
const houses=homes(net), ends=new Set(lanes.filter(l=>!l.exit && !ways.after.get(l).length))
const boxes=(line,step=1)=>{const list=[];for(let s=0;s<=line.length;s+=step) list.push([...line.pose(s,AXLES),...CAR]);return list}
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
function settleIn(list,most){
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
const shuffled=houses.map(h=>[random(),h]).sort((a,b)=>a[0]-b[0]).map(p=>p[1])
// Streets with a dead end first: nobody else can use them.
for(const lane of ends){let k=0;for(const h of shuffled) if(k<2 && h.outs.some(o=>o.lane===lane || o.lane===lane.twin)){const n=used.size;settleIn([h],99);if(used.size>n) k++}}
settleIn(shuffled,7)
say('Residents:',trips.filter(t=>t.home).length,'of',houses.length,'drives, per tile',[...perTile].map(([k,n])=>k+': '+n).join('; '))
// ---- Everyone else ----
for(const [low,high] of [[4.5,6],[3.5,4.5],[2.4,3.5],[0,2.4]]) fill(lanes.filter(l=>!l.hand && l.rank>=low && l.rank<high),40,80)
const open=lanes.filter(l=>!l.hand)
say('Other streets:',trips.length,'drives. Without traffic:',open.filter(l=>!count.get(l)).map(l=>l.line.at(l.line.length/2).map(Math.round).join()).join(' '))

// ---- Riders and walkers ----
// They are planned last and wait at the kerb until the street is free.
const WALKER={half:PERSON[0],wide:PERSON[1],axles:.3,sideways:.9,brake:1.2,pull:1.2,nose:.35,gaps:[0,-4,4,-8,8],follow:8,long:.2,side:.16,slots:1,patience:90,budget:80,soft:true}
const CYCLIST={...WALKER,half:RIDER[0],wide:RIDER[1],axles:.53,sideways:1.7,brake:1.6,pull:.9,nose:1.1}
const walks=footpaths(stands), seenBy=[new Map,new Map], onFoot=[]
function stroll(edge,rides,speed){
  const way=walks.through(edge,rides,random)
  if(!way || way.stays && rides) return false
  const kind=rides?CYCLIST:WALKER, t=walks.track(way,rides,speed)
  if(!t || t.blocked || way.stays && t.line.length<50) return false
  t.pace=pace(t,kind)
  const name='w'+onFoot.length, drives=way.stays?rounds(t,kind,name):[calmest(t,kind,name)].filter(Boolean)
  if(!drives?.length) return false
  for(const [e] of way.steps) seenBy[+rides].set(e,(seenBy[+rides].get(e)??0)+1)
  const seed=rides?300+onFoot.length%100:60+onFoot.length%39
  drives.forEach((drive,k)=>{
    occupy(name,states(t.pace,drive),kind.half,kind.wide)
    onFoot.push({track:t,drive,kind:rides?1:2,seed,parked:way.stays && !k?Math.max(0,drive.start+PERIOD-drives.at(-1).end):0})
  })
  return true
}
function calmest(t,kind,name){
  let best=null
  for(let i=0;i<25;i++){
    const drive=fit(t,t.pace,random()*PERIOD,kind,name,null)
    if(drive && (!best || drive.wait<best.wait)) best=drive
    if(best?.wait<5) break
  }
  return best
}
// The same round again and again, so that the last one ends where and when the first began.
function rounds(t,kind,name){
  const once=fit(t,t.pace,0,{...kind,gaps:[]},name,.3)
  const n=once && Math.floor(PERIOD/(once.end*1.03+4))
  if(!n) return null
  for(let k=0;k<20;k++){
    const start=random()*PERIOD, list=[]
    for(let i=0,at=start;i<n;i++){
      const drive=fit(t,t.pace,at,kind,name,start+i*PERIOD/n-at+.3)
      if(!drive || drive.end>start+(i+1)*PERIOD/n) break
      list.push(drive);at=drive.end
    }
    if(list.length===n && !inTheWay(t.pace,0,list.at(-1).end,start+PERIOD,kind,name)) return list
  }
  return null
}
// Always the path with the fewest first. Cycle paths are busier than the rest.
const mapped=walks.edges.filter(e=>e.path && e.line.length>8), major=mapped.filter(e=>e.half===1.3)
for(const [list,rides,goal,speed] of [[major,true,10,4.4],[mapped.filter(e=>e.bikes && e.half!==1.3),true,1,4],[major,false,4,1.3],[mapped,false,1,1.25],[walks.edges.filter((e,k)=>e.pavement && e.line.length>40 && k%4===0),false,1,1.3]]){
  const amount=e=>seenBy[+rides].get(e)??0, missed=new Map
  for(let open;(open=list.filter(e=>amount(e)<goal && (missed.get(e)??0)<8)).length;){
    const e=open.reduce((a,b)=>amount(b)<amount(a)?b:a)
    if(!stroll(e,rides,speed*(.96+.08*random()))) missed.set(e,(missed.get(e)??0)+1)
  }
}
const lonely=mapped.filter(e=>!seenBy.some(map=>map.get(e)))
say('Paths:',onFoot.filter(p=>p.kind===1).length,'riders,',onFoot.filter(p=>p.kind===2).length,'walkers.',lonely.length,'of',mapped.length,'path sections without anyone:',lonely.map(e=>e.line.at(e.line.length/2).map(Math.round).join()).join(' '))

const legs=[...onFoot]
for(const {id,home,legs:list} of trips) list.forEach(({track,drive},k)=>{
  // A car stands in a drive before it backs out: at home since it came back, elsewhere since it arrived.
  const before=k?list[k-1].drive.end:list.at(-1).drive.end-PERIOD
  legs.push({track,drive,kind:0,seed:id,parked:home && track.flip?drive.start-before:0})
})
save(legs)
