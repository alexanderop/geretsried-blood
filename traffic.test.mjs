// Follows everyone through the compiled engine, on all tiles and for a whole timetable. Cars may only
// enter or leave at the edge of the model or below ground on the garage ramp, and must never overlap.
// They keep clear of parked cars, walls, trees and everything built by hand. Riders and walkers may only enter or leave at the edge.
// Buses are followed in the same way. They call at every stop of their lines, and people get on and off only while they stand.
// The centre is followed once more on its own, as in Geretsried.html.
// node traffic.test.mjs buses roads follow customers runs only the parts that are named. On a district alone (see tools/district.mjs) the
// numbers that only the whole town reaches are not asked for: how many people take a bus and how many cars wait behind one.
// The timetable is cut into parts that several workers follow at the same time (tools/traffic-follow.mjs). Here they are put together
// in their order, so that a total or a failure is the same as from one that looks at all of it. CORES says how many workers there are.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {availableParallelism} from 'node:os'
import {Worker} from 'node:worker_threads'
import {TILE} from './host/names.js'
import {shelve} from './tools/traffic-table.mjs'

const read=name=>readFileSync(new URL('./'+name,import.meta.url)), json=name=>JSON.parse(read(name))
const names=json('names.json'), tiles=json('tiles.json'), PERIOD=read(tiles[0].traffic).readFloatLE(0)
const whole=tiles.length===names.tiles.length, parts=process.argv.slice(2), asked=part=>!parts.length || parts.includes(part), has=(c,r)=>tiles.some(({at})=>at[0]===c && at[1]===r)

// ---- Workers ----
// Whoever is free takes the next job. A job that fails ends the test.
const crew=Array.from({length:Number(process.env.CORES)||Math.max(1,availableParallelism()-2)},()=>new Worker(new URL('./tools/traffic-follow.mjs',import.meta.url)))
const waiting=[], idle=[], open=new Map, counted=Promise.withResolvers()
let number=0
const give=()=>{while(waiting.length && idle.length) idle.pop().postMessage(waiting.shift())}
const ask=job=>new Promise(done=>{const id=number++;open.set(id,done);waiting.push({...job,id});give()})
for(const worker of crew){
  worker.on('error',error=>{console.error(error);process.exit(1)})
  worker.on('message',({id,answer,counts})=>{
    if(counts) counted.resolve(counts)
    else if(id!==undefined){open.get(id)(answer);open.delete(id)}
    // What everyone gets has no number.
    else return
    idle.push(worker)
    give()
  })
}
let used=0
// Lets the workers follow one part from its first step to the last, some seconds each. The answer is the list of what they saw.
const SECONDS={customers:300,buses:40,roads:155,follow:20}
async function watch(part,count,step,more={}){
  const length=Math.round(SECONDS[part]*(more.only?5:1)/step/10)*10, jobs=[]
  for(let from=0;from<count;from+=length) jobs.push(ask({act:'watch',part,count,from,to:Math.min(count,from+length),...more}))
  const seen=await Promise.all(jobs)
  used=Math.max(used,...seen.map(s=>s.used))
  return seen.map(s=>s.seen)
}
const sum=(seen,key)=>seen.reduce((n,s)=>n+s[key],0), most=(seen,key)=>Math.max(...seen.map(s=>s[key]))
// Places with the moments at which something is wrong there, as in one long look.
function list(seen,key){
  const all=new Map
  for(const s of seen) for(const [k,times] of s[key]) all.set(k,[...all.get(k)??[],...times])
  return [...all].map(([k,v])=>`${k} at ${v.slice(0,3).map(t=>t.toFixed(1))} (${v.length}x)`)
}
// Goes on after a failure, so that a run tells all of them.
const failures=[]
const check=test=>{try{test()}catch(error){failures.push(error.message)}}
const nothing=(found,what)=>{if(found.length) failures.push([what+':',...found.slice(0,8),...found.length>8?[`and ${found.length-8} more places`]:[]].join('\n  '))}

// Finding the furniture and loading the numbers of the planner takes seconds each.
const pieces=tiles.map((_,tile)=>ask({act:'furniture',tile}))
const {BUS,BUS_LINES}=await import('./traffic/tuning.mjs'), {local}=await import('./traffic/survey.mjs'), {LIMITS}=await import('./tools/rules.mjs')
const furniture=shelve(await Promise.all(pieces))

// Customers at Am Stern have numbers from 600. They may only appear beside a standing car or in the door of a shop,
// and nobody drives into them or their trolleys. A car that stands may be touched, for they get out of it.
const shops=json('src/data/towns/geretsried-stern.json'), town=json('src/data/towns/geretsried-buses.json')
const doors=['stern','heininger'].flatMap(name=>{
  const {x,z,angle}=names[name], u=Math.cos(angle), v=Math.sin(angle)
  return shops[name].doors.map(({d,s})=>[x+u*d-v*s,z+v*d+u*s])
})
const primary=json('src/data/towns/geretsried-roads.json').ways.filter(w=>w.highway==='primary').flatMap(({points})=>points.slice(1).map((p,k)=>[local(points[k]),local(p)]))
for(const worker of crew) worker.postMessage({act:'numbers',table:furniture.table,LIMITS,BUS:{half:BUS.half,wide:BUS.wide},primary,doors})
async function customers(only){
  // As many steps as a sum of tenths needs to pass the end.
  let count=0
  for(let t=0;t<=PERIOD;t+=.1) count++
  const seen=await watch('customers',count,.1,{only})
  return ()=>{
    console.log('Customers at Am Stern: up to',most(seen,'most'),'on foot at once')
    check(()=>assert.ok(most(seen,'most')>5,'hardly anyone shops at Am Stern'))
    nothing(list(seen,'wrong'),'a customer appears or vanishes in the open')
    nothing(list(seen,'met'),'a customer walks through something or is run over')
  }
}

// ---- Buses ----
const atBus=(b,q)=>{const dx=q.x-b.x, dz=q.z-b.z;return [dx*b.u+dz*b.v,-dx*b.v+dz*b.u]}
// One entry per stand, also for a bus that stands while one part ends and the next begins.
function standsOf(seen){
  const all=new Map
  for(const {waits} of seen) for(const [key,stand] of waits) if(all.has(key)) all.get(key).until=stand.until;else all.set(key,{...stand,ref:town.lines[Math.floor((stand.seed-1000)/10)].ref})
  return [...all.values()]
}
function calls(stands){
  // What the timetable owes: every stop on the map of every line that runs.
  const where=new Map(town.stops.map(s=>[s.osm,{...s,at:local(s.at)}])), missed=[]
  let made=0
  for(const line of town.lines.filter(l=>BUS_LINES.includes(l.ref))) for(const osm of line.stops){
    const {name,at:[x,z]}=where.get(osm)
    if(!tiles.some(({at})=>Math.max(Math.abs(x-at[0]*TILE),Math.abs(z-at[1]*TILE))<=TILE/2)) continue
    // The pole is on the right of the bus, near its front, and it stands there for at least 12 seconds.
    const met=stands.filter(b=>b.ref===line.ref).filter(b=>{const [along,side]=atBus(b,{x,z});return along>-6 && along<20 && side>.4 && side<11})
    if(met.some(b=>b.until-b.from>=BUS.hold[0]-.3)) made++;else missed.push(line.ref+' '+line.to+': '+name+' '+Math.round(x)+','+Math.round(z)+' ('+met.length+')')
  }
  return {made,missed}
}
async function buses(title,only){
  const seen=await watch('buses',Math.floor(PERIOD/.1+1)+1,.1,{only}), stands=standsOf(seen), {made,missed}=calls(stands), [entered,left]=['entered','left'].map(k=>sum(seen,k))
  return ()=>{
    console.log(`${title}: up to ${most(seen,'most')} buses, ${made} calls at stops, ${entered} people get on and ${left} off`)
    nothing(list(seen,'jumps'),'a bus appears or vanishes in view')
    nothing(list(seen,'hits'),'a bus touches a car or another bus')
    nothing(list(seen,'scrapes'),'a bus drives through a parked car, a wall, a tree or furniture')
    nothing(list(seen,'lights'),'a bus passes a red light')
    nothing(list(seen,'doors'),'a bus drives with open doors')
    nothing(list(seen,'moving'),'someone boards a moving bus or is touched by one')
    if(only) return
    nothing(missed,'a bus leaves out a stop')
    if(!whole) return
    check(()=>assert.ok(entered>100 && left>100,'too few people take a bus'))
    // The two lines that stay on the B11 stop there as well.
    const at=name=>town.stops.filter(s=>s.name===name).map(s=>local(s.at))
    for(const [name,refs] of [['Rathaus B11',['374','X970']],['Sankt Nikolaus',['374']],['Stein B11',['374']]]) for(const ref of refs)
      check(()=>assert.equal(new Set(stands.filter(b=>b.ref===ref && at(name).some(([x,z])=>Math.hypot(b.x-x,b.z-z)<24)).map(b=>Math.round(b.u+b.v))).size,2,`Line ${ref} does not stop at ${name} in both directions`))
  }
}

// ---- Main roads ----
// Cars get past a bus in a bay at their own pace, and queue behind one that stands in the lane. Nobody brakes hard, also not when the
// timetable starts again, and enough cars drive straight on through the junction in the centre.
async function mainRoads(){
  const seen=await watch('roads',Math.floor((PERIOD+20)/.2)+1,.2,{round:PERIOD/.2}), passed=seen.flatMap(s=>s.passed), queued=new Map, driving=new Map
  for(const s of seen){
    for(const [seed,i] of s.queued) if(!queued.has(seed)) queued.set(seed,i)
    for(const [seed,i] of s.driving) driving.set(seed,i)
  }
  const through=sum(seen,'through'), quick=passed.filter(v=>v>10).length
  return ()=>{
    console.log(`Main roads: ${through} cars straight on through the junction, ${passed.length} pass a bus in a bay, ${quick} of them faster than 36 km/h, ${queued.size} queue behind a bus, hardest braking ${most(seen,'hardest').toFixed(1)} m/s²`)
    if(has(0,0)) check(()=>assert.ok(through>=150,'too few cars get through the junction'))
    if(whole) check(()=>assert.ok(passed.length>=20 && quick>=passed.length/2,'a bus in a bay holds up the cars'))
    if(whole) check(()=>assert.ok(queued.size>=5,'nobody queues behind a bus in its lane'))
    nothing([...queued].filter(([seed,i])=>!(driving.get(seed)>i)).map(([seed])=>'car '+seed),'a queue behind a bus does not dissolve')
    nothing(list(seen,'hard'),'someone brakes hard')
  }
}

async function follow(title,only){
  // The fastest cars drive 1.3 m in a step. The last one is the first of the next timetable.
  const seen=await watch('follow',Math.floor(PERIOD/.05+1)+1,.05,{only})
  return ()=>{
    console.log(`${title}: up to ${most(seen,'most')} cars, ${most(seen,'passing')} riders and walkers, ${sum(seen,'crossed')} times over a stop line at a signal, in ${PERIOD} s`)
    nothing(list(seen,'ran'),'a car passes a red light')
    nothing(list(seen,'jumps'),'cars appear or vanish in view')
    nothing(list(seen,'crashes'),'cars overlap')
    nothing(list(seen,'scraped'),'a car drives through a parked one, a wall or a tree')
    nothing(list(seen,'bumped'),'someone goes through a lamp post or other furniture')
    nothing(list(seen,'lost'),'someone on a path appears or vanishes in view')
    nothing(list(seen,'close'),'someone on a path is run over')
  }
}
const title=whole?`All ${tiles.length} tiles`:`${tiles.length} tiles`, centre=[tiles[0].at.join()], alone=whole && tiles.length>1, reports=[]
if(asked('customers') && has(4,4)) reports.push(customers(tiles.filter(({at})=>at[0]>=3 && at[0]<=5 && at[1]>=3 && at[1]<=5).map(({at})=>at.join())))
if(asked('buses')) reports.push(buses(title))
if(asked('roads')) reports.push(mainRoads())
if(asked('follow')) reports.push(follow(title))
if(alone && asked('follow')) reports.push(follow('The centre alone',centre))
if(alone && asked('buses')) reports.push(buses('The centre alone',centre))
for(const report of await Promise.all(reports)) report()
console.log('Standing:',Object.entries(await counted.promise).map(([k,n])=>n+' '+k).join(', ')+', furniture on',Math.round(furniture.size*.15**2),'m².','Rows: up to',used,'of',65536,'floats')
for(const failure of failures) console.error('FAIL '+failure)
process.exit(failures.length?1:0)
