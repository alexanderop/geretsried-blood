// The parts of the labels that need no page: opening hours, turned rectangles and where a name fits along a street.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {readHours} from './host/hours.js'
import {boxOf,overlap,within} from './host/boxes.js'
import {pointsAlong,fits,upright} from './host/lines.js'

assert.deepEqual(readHours('24/7'),[['Every day','Open 24 hours']])
assert.deepEqual(readHours('06:00-22:00'),[['Every day','06:00–22:00']])
assert.deepEqual(readHours('Mo-Fr 08:30-12:00, Mo-Fr 13:00-18:00, Sa 08:30-12:30'),[['Mon–Fri','08:30–12:00, 13:00–18:00'],['Sat','08:30–12:30']])
assert.deepEqual(readHours('Mo-Fr 08:30-12:00,13:00-18:00; Su,PH off'),[['Mon–Fri','08:30–12:00, 13:00–18:00'],['Sun, Holidays','Closed']])
assert.deepEqual(readHours('Mo 10:00-12:00, 16:00-18:00, Th 10:00-12:00, "Nach Vereinbarung"'),[['Mon','10:00–12:00, 16:00–18:00'],['Thu','10:00–12:00'],['','Nach Vereinbarung']])
assert.deepEqual(readHours('We-Th 14:00-18:00, Fr08:00-12:00'),[['Wed–Thu','14:00–18:00'],['Fri','08:00–12:00']])
// Nothing of the notation is left in any of them.
const town=JSON.parse(await readFile(new URL('./src/data/towns/geretsried.json',import.meta.url)))
for(const {hours} of town.places) if(hours) for(const [days,times] of readHours(hours)){
  assert.match(days,/^(Every day|((Mon|Tue|Wed|Thu|Fri|Sat|Sun|Holidays)(–|, |$))*)$/,hours)
  assert.match(times,days?/^(Closed|Open 24 hours|\d\d:\d\d–\d\d:\d\d(, \d\d:\d\d–\d\d:\d\d)*)$/:/^[^"\d;]+$/,hours)
}

const box=(x,y,w,h,a=0)=>({x,y,w,h,a})
assert.deepEqual(boxOf({left:10,top:20,width:40,height:10}),box(30,25,20,5))
assert.ok(overlap(box(0,0,10,5),box(15,0,10,5)) && !overlap(box(0,0,10,5),box(21,0,10,5)) && overlap(box(0,0,10,5),box(21,0,10,5),3))
// Two slanted names side by side: the upright rectangles around them would touch.
assert.ok(!overlap(box(0,0,50,5,Math.PI/4),box(20,0,50,5,Math.PI/4)) && overlap(box(0,0,50,5,Math.PI/4),box(10,0,50,5,Math.PI/4)))
assert.ok(within(box(50,50,40,5),100,100,5) && !within(box(50,50,40,5,Math.PI/2),100,80,5))

const [straight]=pointsAlong([[0,0,200,0]],()=>7)
assert.ok(straight.length===11 && straight.every(([,y])=>y===7.5))
const seen=straight.map(([x])=>[x+100,100]), [middle]=fits(seen,80,400,200).sort((a,b)=>a.cost-b.cost)
assert.ok(middle.x===200 && middle.a===0)
assert.equal(fits(seen,320,400,200).length,0,'A name far longer than its street has no place')
assert.ok(fits([...seen.slice(0,6),...seen.slice(1,6).map((_,k)=>[200,100+k*20+20])],120,400,300).every(({i})=>i<4 || i>6),'A name does not go round a corner')
// Readable from both ends of the street, and without flipping when it is almost upright.
assert.ok(fits(seen.toReversed(),80,400,200).every(({a})=>Math.abs(a)<=Math.PI/2))
assert.equal(upright(1.56,-1.55),1.56-Math.PI)
assert.equal(upright(1.2,-1.5),1.2)
console.log('Labels: hours, rectangles and lines')
