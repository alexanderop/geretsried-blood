// Who drives on the main roads, and when they set off. stream.mjs lets them all drive at once, together with the buses.
import {crossings} from './crossings.mjs'
import {equip,roundabouts} from './prepare.mjs'
import {Stream} from './stream.mjs'
import {PERIOD,TICK,TICKS,isGreen,pace} from './timetable.mjs'
import {names} from './survey.mjs'
import {report} from './report.mjs'
import {BUS,DRIVER,LEFT_TURNS,MAIN_ROADS,wanted} from './tuning.mjs'

const {cycle}=names.signals, trunk=l=>l.rank>=6?1:0

// ---- Who drives where ----
// Drivers for one lane after the other: always the one that lacks most, until its routes have failed too often.
export function drivers({lanes,track},ways,random){
  const count=new Map(lanes.map(l=>[l,0])), known=new Map, turning=new Map, trips=[]
  const wayOf=route=>{
    const k=route.map(l=>l.id).join()
    if(!known.has(k)){const t=track(route);if(t && !t.blocked) t.pace=pace(t,DRIVER);known.set(k,t && !t.blocked?{track:t,kind:DRIVER}:null)}
    return known.get(k)
  }
  // Those who turn left off a main road without a lane of their own hold up everyone behind them.
  const lefts=way=>way.track.spots.filter(s=>s.left && s.lane?.rank>=6).map(s=>s.lane)
  const crowded=(route,lane,way,n)=>way.track.line.length>MAIN_ROADS.longest || lefts(way).some(l=>(turning.get(l)??0)+n>LEFT_TURNS) ||
    route.some(l=>l.hand?l!==lane && l.share && count.get(l)+n>l.share:l.rank>=4.5 && count.get(l)+n>(l.rank>=6?MAIN_ROADS.most:wanted(l)))
  function fill(list,goal,weight,attempts=20){
    const failed=new Map
    for(let open;(open=list.filter(l=>goal(l)-count.get(l)>=1 && !l.hits.length && (failed.get(l)??0)<attempts)).length;){
      const lane=open.reduce((a,b)=>count.get(b)/goal(b)<count.get(a)/goal(a)?b:a), route=ways.through(lane,weight(lane)), way=route && wayOf(route), n=Math.min(PERIOD/cycle,Math.ceil(goal(lane)-count.get(lane)))
      if(!way || crowded(route,lane,way,n)){failed.set(lane,(failed.get(lane)??0)+1);continue}
      for(let k=0;k<n;k++) trips.push({way,route,entry:route[0],haste:1-MAIN_ROADS.patience*random()})
      for(const l of route) count.set(l,count.get(l)+n)
      for(const l of lefts(way)) turning.set(l,(turning.get(l)??0)+n)
    }
  }
  const hand=lanes.filter(l=>l.hand && l.share), main=lanes.filter(l=>!l.hand && l.rank>=6)
  // The junction in the centre first, and there those who turn. Few ways lead there without a left turn that holds up others.
  fill(hand.filter(l=>!l.name.endsWith('straight on')),wanted,l=>l.rank>=6?trunk:wanted)
  fill(hand,wanted,()=>trunk)
  fill(main,wanted,()=>trunk)
  fill(main,()=>MAIN_ROADS.goal,()=>wanted)
  return trips
}

// ---- When they set off ----
const mixed=(list,random)=>list.map(one=>[random(),one]).sort((a,b)=>a[0]-b[0]).map(p=>p[1])
// How many seconds after the start of the cycle one has to set off to find the first light just turned green.
function wave({track:{pace:{v,step},spots}}){
  const light=spots.find(s=>s.group!==null)
  if(!light) return 0
  let far=0, open=0
  for(let i=1;i*step<light.line;i++) far+=2*step/(v[i-1]+v[i])*(1+MAIN_ROADS.patience/2)
  while(open<cycle && !(isGreen(light,open+far) && !isGreen(light,open+far-1))) open++
  return open%cycle
}
// On a main road they come in groups, from the last light outside the map. Elsewhere they come at any time.
function depart(trips,random){
  const entries=new Map
  for(const t of trips) entries.set(t.entry,[...entries.get(t.entry)??[],t])
  for(const [lane,of] of entries){
    const list=mixed(of,random), n=list.length, minutes=PERIOD/cycle, open=lane.rank>=6?wave(list[0].way)+1:0
    list.forEach((t,k)=>{
      let at=(k+random())/n*PERIOD
      if(lane.rank>=6){
        const minute=Math.floor(k*minutes/n), first=Math.ceil(minute*n/minutes), group=Math.ceil((minute+1)*n/minutes)-first
        at=minute*cycle+open+(k-first+random()*.9)/group*Math.min(cycle-10,group*MAIN_ROADS.apart)
      }
      t.start=Math.floor(at/TICK)%TICKS
    })
  }
}

// ---- One round of the traffic ----
// Where everyone is after a whole round. Nobody has moved if it is the same as after the round before.
const snapshot=stream=>new Map(stream.movers.map(m=>[m.trip.id+':'+Math.floor((stream.tick-m.born)/TICKS),m]))
const settled=(before,now)=>before.size===now.size && [...now].every(([k,m])=>before.has(k) && Math.abs(before.get(k)-m.s)<1e-6)
// Few turn at the junction in the centre, so they stay.
const turns=t=>t.route.some(l=>l.hand && l.rank<6)
// Some take another way.
const leave=(stream,trips)=>{
  report.jam(trips.map(t=>t.way.track.line.at(t.way.track.line.length/2)),stream.movers.length)
  stream.trips=stream.trips.filter(t=>!trips.includes(t))
}
// Lets everyone drive until a whole round ends as it began. Returns the drives in it, and how many it took.
function rounds(stream){
  let before=new Map
  for(let round=1;round<=MAIN_ROADS.rounds;round++){
    const seen=new Set(stream.movers), touched=new Set
    stream.hardest=0;stream.abrupt.clear()
    for(let k=0;k<TICKS;k++){
      stream.step()
      for(const m of stream.movers) seen.add(m)
      for(const t of stream.clashes()) touched.add(t)
    }
    for(const t of stream.abrupt) touched.add(t)
    const now=snapshot(stream), waiting=[...stream.queues.values()].reduce((sum,q)=>sum+q.length,0), cars=stream.trips.filter(t=>t.way.kind!==BUS)
    if(!waiting && settled(before,now)){
      if(!touched.size) return {round,drives:drives(seen,stream.tick-TICKS)}
      leave(stream,cars.filter(t=>touched.has(t)).slice(0,1))
    }
    // If it does not settle, those who hold up most others find another way.
    else if(round%MAIN_ROADS.settle===0) leave(stream,cars.filter(t=>!turns(t)).sort((a,b)=>b.blame-a.blame).slice(0,MAIN_ROADS.leave))
    before=new Map([...now].map(([k,m])=>[k,m.s]))
    for(const t of stream.trips) t.blame=0
  }
  throw Error('The traffic on the main roads does not settle')
}
// The whole drive of everyone, from what happened in the round that began at the tick from. At its end everyone is where someone else was
// at its beginning who had set off a round earlier, and goes on like that one.
function drives(movers,from){
  const trips=new Map
  for(const m of movers) trips.set(m.trip,[...trips.get(m.trip)??[],m])
  return new Map([...trips].map(([trip,all])=>{
    all.sort((a,b)=>b.born-a.born)
    return [trip,{tick:all[0].from,log:all.flatMap(m=>m.log.slice(Math.max(0,from-m.from)*2,(from+TICKS-m.from)*2))}]
  }))
}
// A drive as the rest of the planner knows it.
function driven({way:{track,spots}},{tick,log}){
  const {pace:p}=track, start=tick*TICK, n=log.length/2, long=p.n*p.step, last=log[2*n-2]
  // It reaches the end of its way between two ticks.
  const end=start+(n-1)*TICK-(n>1 && log[2*n-1]>0?Math.max(0,last-long)/log[2*n-1]:0), halts=[]
  for(let k=0,next=0;k<n;k++){
    const halt=spots.filter(s=>s.spot.kind==='halt')[next]
    if(!halt) break
    if(log[2*k+1]>0 || Math.abs(log[2*k]-halt.at*p.step)>.31) continue
    const from=k
    while(k<n && log[2*k+1]===0) k++
    halts.push({stop:halt.spot.stop,at:halt.at,from,to:k-1,arrive:start+from*TICK,leave:start+(k-1)*TICK})
    next++
  }
  return {start,end,log,tick,halts}
}
// Lets cars and buses drive until every ten minutes are the same. Returns them with their drives, and the number of rounds.
export function flowing(cars,buses,{lanes},random){
  depart(cars,random)
  const trips=[...buses.map(({track})=>({way:{track,kind:BUS},entry:track,haste:1,start:Math.floor(random()*TICKS)})),...cars].map((t,id)=>({...t,id,blame:0})), all=[...new Set(trips.map(t=>t.way))]
  for(const {track,kind} of all) track.pace??=pace(track,kind)
  const meets=crossings(all), squares=new Map, rings=roundabouts(lanes)
  for(const way of all) equip(way,squares,meets,rings)
  const stream=new Stream(meets,squares,trips), {round,drives:found}=rounds(stream)
  report.settled(round,stream.hardest)
  const list=stream.trips.map(t=>({...t,track:t.way.track,drive:driven(t,found.get(t))}))
  return {buses:list.filter(t=>t.way.kind===BUS),cars:list.filter(t=>t.way.kind!==BUS)}
}
