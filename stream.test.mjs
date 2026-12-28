// Lets cars and a bus drive on a single street, as mainroads.mjs does it for the whole map: past a bus in a bay, behind one that stands in
// the lane, at a light, and across the end of the timetable.
import assert from 'node:assert/strict'
import {Line,dice,touch} from './traffic/geometry.mjs'
import {flowing} from './traffic/mainroads.mjs'
import {PERIOD,TICK,TICKS,isGreen,states} from './traffic/timetable.mjs'
import {BUS,CROWD,DRIVER} from './traffic/tuning.mjs'

const STOP=600, LIGHT=1000, LONG=1400
// How far beside the lane the bus stands: 3.4 m in a bay.
const aside=(s,bay)=>{const near=Math.max(0,1-Math.max(0,Math.abs(s-STOP)-12)/36);return bay*near*near*(3-2*near)}
const track=(points,spots)=>({line:new Line(points),limits:[[0,()=>16]],spots,ramps:[]})
function street(bay,seed){
  const light=()=>({kind:'free',left:false,group:0,line:LIGHT}), way={track:track([[0,0],[LONG,0]],[light()]),kind:DRIVER}
  const halt={kind:'halt',left:false,group:null,line:STOP+BUS.nose,stop:{osm:1},hold:20}
  const cars=Array.from({length:90},()=>({way,route:[],entry:{rank:2},haste:1})), line=Array.from({length:LONG/5+1},(_,k)=>[k*5,aside(k*5,bay)])
  return flowing(cars,[{track:track(line,[halt,light()])}],{lanes:[]},dice(seed))
}
// Everyone at every tick of the timetable: x, z, u, v, half length, half width, speed.
function moments({cars,buses}){
  const at=Array.from({length:TICKS},()=>[])
  for(const [list,kind] of [[cars,DRIVER],[buses,BUS]]) for(const {track:t,drive} of list) for(const [tick,x,z,u,v,speed] of states(t.pace,drive)) at[tick%TICKS].push([x,z,u,v,kind.half,kind.wide,speed,drive])
  return at
}
function check({cars,buses},title){
  const at=moments({cars,buses})
  assert.equal(cars.length,90,title+': nobody is left out')
  for(const list of at) list.forEach((a,k)=>{for(const b of list.slice(k+1)) assert.ok(!touch(a,b),`${title}: two touch each other at ${a[0].toFixed()},${a[1].toFixed()}`)})
  for(const {drive} of [...cars,...buses]) for(let k=2;k<drive.log.length;k+=2){
    const [s,v,next,then]=drive.log.slice(k-2,k+2)
    assert.ok(next>=s-.06 && next-s<17*TICK,title+': someone jumps')
    assert.ok((v-then)/TICK<=CROWD.abrupt,title+': someone brakes hard')
  }
  // The middle of a car is 2.08 m behind its front.
  for(const {drive} of cars){
    const k=Array.from({length:drive.log.length/2},(_,i)=>i).find(i=>drive.log[2*i]>=LIGHT-DRIVER.half), t=(drive.tick+k)*TICK
    assert.ok(isGreen({group:0},t) || isGreen({group:0},t-1.8),title+': a car passes a red light')
  }
  assert.equal(buses[0].drive.halts.length,1)
  assert.ok(buses[0].drive.halts[0].leave-buses[0].drive.halts[0].arrive>=20-TICK)
  return at
}
// The cars that are beside or behind the bus while it stands.
const during=(at,{drive:{halts:[{arrive,leave}]}})=>at.flatMap((list,tick)=>{
  const t=tick*TICK, from=arrive%PERIOD, on=(t-from+PERIOD)%PERIOD<leave-arrive
  return on?[list.filter(m=>m[4]===DRIVER.half)]:[]
})

const bay=street(3.4,3), beside=during(check(bay,'bay'),bay.buses[0]).flat().filter(m=>Math.abs(m[0]-STOP)<20)
assert.ok(beside.length>20 && beside.every(m=>m[6]>12),'cars pass a bus in a bay at their own pace')

const lane=street(0,3), waits=during(check(lane,'lane'),lane.buses[0]), queue=waits.map(list=>list.filter(m=>m[0]<STOP-7 && m[0]>STOP-60 && m[6]<.1).length)
assert.ok(Math.max(...queue)>=2,'a queue forms behind a bus in the lane')
assert.ok(waits.flat().every(m=>m[0]<STOP-BUS.half-DRIVER.half || m[0]>STOP+BUS.half),'nobody drives through the bus')

// The first and the last moment of the timetable belong together: everyone has moved on by one tick.
for(const {cars,buses} of [bay,lane]){
  const at=moments({cars,buses}), where=new Map(at[0].map(m=>[m[7],m]))
  let met=0
  for(const m of at[TICKS-1]) if(where.has(m[7]) && m[0]<LONG-20){met++;const [x,,,,,,speed]=where.get(m[7]);assert.ok(Math.abs(x-m[0]-(speed+m[6])/2*TICK)<.07,'someone jumps when the timetable starts again')}
  assert.ok(met>5)
}
assert.deepEqual(street(0,3).cars.map(c=>c.drive.log),lane.cars.map(c=>c.drive.log),'the same traffic every time')
console.log('Bus in a bay, bus in the lane, light and timetable wrap passed, up to',Math.max(...queue),'cars in the queue')
