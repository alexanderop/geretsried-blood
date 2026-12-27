// Follow the staged routines through Blood, including the moving traffic
// and furniture that a placement change could put in their way.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {solid,names} from './traffic/survey.mjs'
import {PERIOD} from './traffic/timetable.mjs'

const read=name=>readFileSync(new URL(name,import.meta.url))
const {instance:{exports:e}}=await WebAssembly.instantiate(read('city.wasm'))
e.__wasm_call_ctors?.()
function put(name){
  const f=read(name), at=e.blood_alloc(f.length,16)
  new Uint8Array(e.memory.buffer,at,f.length).set(f)
  return [at,f.length/4]
}
const data=put('traffic.bin'), campus=put('tiles/1_1.traffic.bin'), relief=put('heights.bin'), size=65536, out=e.blood_alloc(size*4,16)
const rows=new Float32Array(e.memory.buffer,out,size)
const take=n=>Array.from({length:n},(_,i)=>Array.from(rows.subarray(i*8,i*8+8)))
const life=(t,mode=0,tile=0)=>take(e.life(out,size,...relief,t,mode,tile,tile))
const traffic=(name,t,schedule=data)=>take(e[name](...schedule,out,size,...relief,t,0))
const action=code=>names.actions[Math.floor(code/3)]??names.poses[Math.floor(code/3)-36]
const activities=t=>life(t).filter(r=>r[7]>=0).map(r=>action(r[7]))
const has=(t,object,mode=0)=>life(t,mode).some(r=>r[7]===-names.forms[object])

assert.deepEqual(life(0),life(PERIOD))
assert.equal(life(12,0,1).filter(r=>r[7]===-names.forms.satchel).length,3)
assert.deepEqual(life(320,0,1),[])
assert.deepEqual(life(12,0,-1),[])
assert.ok(has(0,'satchel') && has(0,'parcel') && !has(0,'pram'))
assert.ok(has(320,'pram') && has(320,'cafe') && !has(320,'satchel'))
assert.ok(has(0,'dog',2) && !has(0,'guitar',2))
assert.ok(life(0,2).length<life(0,1).length)
assert.ok(activities(11).includes('repair') && activities(32).includes('wave'))
assert.ok(activities(names.shuttleStart+2).includes('run') && activities(names.shuttleStart+8).includes('wave'))
assert.ok(traffic('cars',names.shuttleStart+3.8).some(([x,,z,,,,id])=>id===names.shuttle && Math.hypot(x-71.5,z-118.7)<7),
  'A new traffic plan has moved the shuttle. Give names.json the number of a car that passes 71.5, 118.7, and as shuttleStart the second 3.8 before it')
const bagHeight=t=>life(t).find(r=>r[7]===-names.forms.bag)[1]
assert.ok(bagHeight(34)>bagHeight(36)+.3 && bagHeight(39)>bagHeight(36)+.3)

// At the Alm, tables stay put while hands lift bread and mugs independently.
const almAt=[names.alm.x,names.alm.z].map(v=>Math.round(v/names.tile))
const dinner=(t,mode=0)=>take(e.life(out,size,...relief,t,mode,...almAt))
const meal=dinner(0), diners=meal.filter(r=>r[7]>=0)
assert.ok(diners.length>=20 && diners.every(r=>action(r[7])==='eat'))
assert.deepEqual(meal,dinner(PERIOD))
assert.deepEqual(meal,dinner(0,1))
assert.deepEqual(dinner(0,2),[])
const heightsOf=kind=>Array.from({length:80},(_,i)=>dinner(i/4).filter(r=>r[7]===-names.forms[kind]).map(r=>r[1]))
for(const kind of ['mug','bread','plate']){
  const samples=heightsOf(kind)
  assert.ok(samples.every(list=>list.length===diners.length))
  for(const [index] of diners.entries()){
    const y=samples.map(list=>list[index]), change=Math.max(...y)-Math.min(...y)
    if(kind==='plate') assert.equal(change,0)
    else assert.ok(change>.25 && change<.40,kind+' at seat '+index)
  }
}

// Königsberger Weg 4: the rubbish leaves the house and stays at the bins. Nobody jumps on the way.
const flats=t=>take(e.life(out,size,...relief,t,0,4,4)), carrier=t=>flats(t).find(r=>r[6]===660)
const rubbish=t=>flats(t).some(r=>r[7]===-names.forms.bag)
assert.ok(rubbish(5) && !rubbish(40) && carrier(40) && !carrier(60))
for(let t=1.1;t<44.9;t+=.1){
  const a=carrier(t), b=carrier(t+.05)
  assert.ok(Math.hypot(a[0]-b[0],a[2]-b[2])<.2,'someone jumps at '+t.toFixed(1))
}

// In the yard behind it a child sits on a moving swing, and another one goes round the slide without a jump.
const child=(t,id)=>flats(t).find(r=>r[6]===id), swings=t=>flats(t).filter(r=>r[7]===-names.forms.swing)
assert.equal(swings(1).length,2)
for(let t=0;t<30;t+=.05){
  assert.ok(Math.abs(swings(t)[0][5]-child(t,670)[5])<1e-6,'child and seat swing apart')
  const a=child(t,671), b=child(t+.05,671)
  assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<.35,'a child jumps at '+t.toFixed(2))
}
assert.ok(Math.abs(swings(PERIOD-.01)[0][5]-swings(0)[0][5])<.03)

function checkStreet(actors,time,name,schedule){
  for(const [x,,z,u,v] of traffic(name,time,schedule)) for(const [a,,b,,,,id] of actors){
    const dx=x-a, dz=z-b
    if(Math.abs(dx)>3 || Math.abs(dz)>3) continue
    const car=name==='cars'
    assert.ok(Math.abs(dx*u+dz*v)>=(car?2.5:.54) || Math.abs(dx*v-dz*u)>=(car?1.3:.52),id+' meets '+name+' at '+time)
  }
}
function checkStage(list,time,schedule){
  const actors=list.filter(r=>r[7]>=0)
  const door=list.find(r=>r[7]===-names.forms.entrance)
  for(const [x,y,z,u,v,phase,id,code] of list){
    assert.ok(Number.isFinite(x+y+z+u+v+phase+id+code))
    if(code<0){
      assert.ok(-code===names.forms.car[0]+3 || Object.values(names.forms).includes(-code))
      continue
    }
    assert.ok(action(code))
    // The bakery customer passes through the modelled doorway.
    if(!door || Math.hypot(x-door[0],z-door[2])>.55)
      assert.ok(!solid.hit([x,z,u,v,.22,.2]),id+' hits furniture at '+time)
    for(const [a,,b,,,,other] of actors)
      if(other>id) assert.ok(Math.hypot(a-x,b-z)>=.55,id+' meets '+other+' at '+time)
  }
  checkStreet(actors,time,'cars',schedule)
  checkStreet(actors,time,'people',schedule)
}
for(let t=0;t<PERIOD;t+=.25){
  checkStage(life(t),t,data)
  if(t<300) checkStage(life(t,0,1),t,campus)
}
console.log('Street life: errands, groups, props and clearances over a full timetable')
