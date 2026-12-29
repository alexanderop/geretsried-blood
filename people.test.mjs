import assert from 'node:assert/strict'
import {Line,Shelf} from './traffic/geometry.mjs'
import {PERIOD,TICKS,TICK,occupy,pace,rows} from './traffic/timetable.mjs'
import {gap,planPerson} from './traffic/people.mjs'
import {free} from './traffic/boarding.mjs'
import {WALKER,CYCLIST} from './traffic/tuning.mjs'

const busy=new Uint8Array(TICKS)
busy[1]=1
assert.equal(gap(busy,PERIOD-1,2,40),(TICKS+2)*TICK)
busy.fill(1)
assert.equal(gap(busy,0,2,40),null)
busy.fill(0,40/TICK)
assert.equal(gap(busy,0,2,40),40)

// A car blocks a crossing at ten seconds. Both walkers arrive before it
// leaves. The same place cannot be reserved twice, but a neighbour can wait.
const track=z=>{
  const line=new Line([[0,z],[30,z]])
  const t={line,limits:[[0,()=>1]],spots:[{line:10,exit:16}]}
  t.pace=pace(t,WALKER)
  return t
}
occupy('car',[[50,13,0,0,1,0]],2,.9)
const path=track(0), [drive]=planPerson(path,WALKER,0,false)
assert.deepEqual(drive.steps.map(s=>s.pose),['move','wait','move'])
const wait=drive.steps[1], keys=rows(path.pace,drive)
assert.ok(wait.duration>1 && wait.duration<=40)
assert.ok(wait.at*path.pace.step<10)
assert.ok(keys.some(([time,s,v])=>time===wait.t0+wait.duration && s===wait.at*path.pace.step && v===0))
assert.equal(planPerson(path,WALKER,PERIOD,false),null)
assert.ok(planPerson(track(.8),WALKER,0,false))
assert.ok(planPerson(path,WALKER,60,false))

// A faster rider would catch this walker. The same stretch is usable
// later, as well as in the other direction on the opposite side.
const lane=(z,speed,kind,reverse=false)=>{
  const points=[[0,z],[40,z]], line=new Line(reverse?points.reverse():points)
  const t={line,limits:[[0,()=>speed]],spots:[]}
  t.pace=pace(t,kind)
  return t
}
assert.ok(planPerson(lane(100,1,WALKER),WALKER,0,false))
assert.equal(planPerson(lane(100,4,CYCLIST),CYCLIST,5,false),null)
assert.ok(planPerson(lane(101,4,CYCLIST,true),CYCLIST,5,false))
assert.ok(planPerson(lane(100,4,CYCLIST),CYCLIST,50,false))
// A car that stands in its drive is not in the timetable before it leaves. Passengers still have to go round it. Nothing else stands out there.
const drives=new Shelf, beside=x=>[[9000+x,8990],[9000+x,9010]]
assert.ok(free(beside(0),drives))
drives.add([9000,9000,0,1,2.08,.88])
assert.ok(!free(beside(0),drives) && !free(beside(1.2),drives))
assert.ok(free(beside(1.6),drives))
console.log('Crossing gaps, kerb space, overtaking, timetable wrap and cars in drives passed')
