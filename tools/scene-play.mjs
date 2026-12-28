// Plays one scene as the town is made: plans it with mainroads.mjs, cuts it into tiles with write.mjs, and follows everyone through the compiled
// engine. Then it asks the rules in rules.mjs. tools/scene.mjs runs it for each scene.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {Line,dice} from '../traffic/geometry.mjs'
import {flowing} from '../traffic/mainroads.mjs'
import {fleet} from '../traffic/buses.mjs'
import {network} from '../traffic/roads.mjs'
import {router} from '../traffic/routes.mjs'
import {outside,tiles,TILE,HALF,names} from '../traffic/survey.mjs'
import {PERIOD,TICK,TICKS,states} from '../traffic/timetable.mjs'
import {Stream} from '../traffic/stream.mjs'
import {BUS,CROWD,DRIVER} from '../traffic/tuning.mjs'
import {save} from '../traffic/write.mjs'
import {STEP,braking,calls,contact,doors,drawn,drift,handover,idle,jump,passing,queue,red,released,scrape,turned,wrap} from './rules.mjs'
import {sheet} from './scene-picture.mjs'

const {scene}=globalThis.small, {street,expect={},walls=[]}=scene, read=name=>readFileSync(new URL('../'+name,import.meta.url))
const {cycle,green}=names.signals

// Buses have numbers from here on.
const BUSES=1000

// ---- The world ----
// One straight lane to the east. bay says how many metres beside it the bus stands.
function lane({from,to,z=0,speed=16,stops=[],light,cars}){
  const long=to-from, aside=s=>stops.reduce((sum,{at,bay})=>{const near=Math.max(0,1-Math.max(0,Math.abs(s+from-at)-12)/36);return sum+bay*near*near*(3-2*near)},0)
  const signal=()=>light?[{kind:'free',left:false,group:light.group,line:light.at-from}]:[]
  const track=(points,spots)=>({line:new Line(points),limits:[[0,()=>speed]],spots:spots.sort((a,b)=>a.line-b.line),ramps:[]})
  const halts=stops.map(({at,hold},k)=>({kind:'halt',left:false,group:null,line:at-from+BUS.nose,stop:{osm:k+1},hold}))
  const way={track:track([[from,z],[to,z]],signal()),kind:DRIVER}, wide=Array.from({length:Math.ceil(long/5)+1},(_,k)=>Math.min(long,k*5)).map(s=>[from+s,z+aside(s)])
  return {net:{lanes:[]},cars:Array.from({length:cars},()=>({way,route:[],entry:{rank:2},haste:1})),buses:stops.length?[{track:track(wide,[...halts,...signal()])}]:[]}
}
// Streets, stops and walls as in the town. Cars come in on every lane and leave where the way leads them.
function town(random){
  const net=network(), ways=router(net,random), cars=[]
  for(const l of net.lanes.filter(l=>l.entry)){
    const route=ways.outward(l,()=>1), track=route && net.track(route)
    if(!track || track.blocked) throw Error('No car gets through from '+l.line.at(0).map(Math.round))
    const way={track,kind:DRIVER}
    for(let k=0;k<scene.cars;k++) cars.push({way,route,entry:l,haste:1})
  }
  return {net,cars,buses:fleet(net)}
}
// The planner leaves out whoever touches someone or brakes too hard, and tries again. This remembers the first of them.
let trouble=null
const step=Stream.prototype.step
Stream.prototype.step=function(){
  step.call(this)
  if(trouble) return
  const [trip]=[...this.clashes(),...this.abrupt], m=this.movers.find(m=>m.trip===trip)
  // Whom it touches is whoever is nearest.
  const other=m && this.movers.filter(o=>o!==m).sort((a,b)=>Math.hypot(a.x-m.x,a.z-m.z)-Math.hypot(b.x-m.x,b.z-m.z))[0], name=({half,trip:{id}})=>half>3?'bus '+(BUSES+id):'car '+id
  if(m) trouble={what:this.abrupt.has(trip)?`brakes with more than ${CROWD.abrupt} m/s²`:'touches another',at:{t:this.tick*TICK%PERIOD,x:m.x,z:m.z,who:name(m)+(this.abrupt.has(trip)?'':' and '+name(other))}}
}
function plan(){
  const random=dice(scene.seed??3), {net,cars,buses}=street?lane(street):town(random), found=flowing(cars,buses,net,random)
  return {...found,asked:cars.length,fleet:buses.length}
}

// ---- The film ----
const bodies=wasm()
function wasm(){
  const {exports:e}=new WebAssembly.Instance(new WebAssembly.Module(read('city.wasm')))
  e.__wasm_call_ctors?.()
  const store=raw=>{const at=e.blood_alloc(raw.length,16);new Uint8Array(e.memory.buffer,at,raw.length).set(raw);return [at,raw.length/4]}
  const relief=store(read('heights.bin')), size=16384, out=e.blood_alloc(size*4,16), has=(x,z)=>tiles.some(({at})=>at[0]===x && at[1]===z)
  const open=([c,r])=>[[-1,0],[0,-1],[1,0],[0,1]].reduce((sum,[x,z],k)=>sum+(has(c+x,r+z)?0:1<<k),0)
  let cut=null
  return t=>{
    cut??=tiles.map(({at,traffic})=>[store(read(traffic)),open(at)])
    const all=[]
    for(const [table,sides] of cut) for(const [call,kind] of [[e.cars,DRIVER],[e.buses,BUS]]){
      const n=call(...table,out,size,...relief,t,sides)*8, f=new Float32Array(e.memory.buffer,out,n)
      for(let i=0;i<n;i+=8) all.push({who:f[i+6],bus:kind===BUS,x:f[i],z:f[i+2],u:f[i+3],v:f[i+4],half:kind.half,wide:kind.wide,state:f[i+7],speed:0})
    }
    return {t,all}
  }
}
// Everyone at every moment of the timetable and a second more, with his speed.
function shoot(){
  const film=[]
  let was=new Map
  for(let i=0;i<=(PERIOD+1)/STEP;i++){
    const one=bodies(i*STEP)
    for(const b of one.all){const o=was.get(b.who);b.speed=o?Math.hypot(b.x-o.x,b.z-o.z)/STEP:14}
    was=new Map(one.all.map(b=>[b.who,b]))
    film.push(one)
  }
  return film
}
const inside=(x,z)=>tiles.some(({at})=>Math.max(Math.abs(x-at[0]*TILE),Math.abs(z-at[1]*TILE))<=HALF)
// As in traffic.test.mjs: a car has to be there while all of it is on the model, a bus while any part of it is.
const inView=b=>b.bus?[-1,-.5,0,.5,1].some(a=>[-1,1].some(s=>inside(b.x+b.u*a*b.half-b.v*s*b.wide,b.z+b.v*a*b.half+b.u*s*b.wide))):[[-1,-1],[-1,1],[1,-1],[1,1]].every(([a,b2])=>inside(b.x+a,b.z+b2))

// ---- What is checked ----
const box=([a,b])=>{const d=Math.hypot(b[0]-a[0],b[1]-a[1]);return {x:(a[0]+b[0])/2,z:(a[1]+b[1])/2,u:(b[0]-a[0])/d,v:(b[1]-a[1])/d,half:d/2,wide:0}}
const solid=walls.flatMap(w=>w.slice(1).map((b,k)=>box([w[k],b])))
const lights=street?.light?[{x:street.light.at,z:street.z??0,u:1,v:0,green:green[street.light.group],cycle}]:[]
// Everyone at every tick, also beyond the edge of the tiles.
function planned(drives){
  const film=Array.from({length:TICKS},(_,k)=>({t:k*TICK,all:[]}))
  for(const d of drives){const {half,wide}=d.bus?BUS:DRIVER;for(const [tick,x,z,u,v] of states(d.p,d)) film[tick%TICKS].all.push({who:d.who,bus:d.bus,x,z,u,v,half,wide})}
  return film
}
function judge({cars,buses,asked,fleet},again,film){
  const drives=[...cars.map(c=>({...c,who:c.id})),...buses.map((b,k)=>({...b,who:BUSES+k,bus:true}))].map(({who,bus,track:{pace:p},drive})=>({who,bus,p,...drive,at:s=>{const [x,z]=p.poses[Math.min(p.n,Math.round(s/p.step))];return {x,z}}}))
  // A bus leaves when it has stood long enough, and not before the time that prepare.mjs gives it.
  const halts=buses.flatMap(({way,drive},k)=>drive.halts.map(h=>{const {spot,leaves}=way.spots.find(s=>s.at===h.at);return {...h,who:BUSES+k,x:way.track.pace.poses[h.at][0],z:way.track.pace.poses[h.at][1],hold:spot.hold,due:Math.max(h.arrive+spot.hold,drive.start+leaves)}}))
  const stops=(street?.stops??scene.stops).length, logs=p=>JSON.stringify([...p.cars,...p.buses].map(c=>c.drive.log))
  const plans=planned(drives), kept={text:`${cars.length} of ${asked} cars and ${buses.length} of ${fleet} buses drive`,ok:cars.length===asked && buses.length===fleet && (fleet>0 || !stops)}, clean={text:trouble?`someone ${trouble.what}, so the planner leaves cars out`:'the planner has to leave nobody out',ok:!trouble,at:trouble?.at}
  return [kept,clean,contact(plans,' in the plan'),contact(film),drift(film,plans),...jump(film,inView),...braking(drives),drawn(film),idle(film,lights),wrap(film,expect.wrap),
    ...lights.length?[red(film,lights)]:[],...solid.length?[scrape(film.map(m=>({t:m.t,all:m.all.filter(b=>b.bus)})),solid),scrape(film.map(m=>({t:m.t,all:m.all.filter(b=>!b.bus)})),solid)]:[],
    ...stops?[doors(film),...calls(halts,stops,expect.leaves)]:[],
    ...expect.passing?passing(film,expect.passing):[],...expect.queue?queue(film,expect.queue):[],...expect.released?released(film,lights,expect.released):[],
    ...expect.handover?handover(film,expect.handover,(a,b,step)=>Array.from({length:Math.round((b-a)/step)},(_,k)=>bodies(a+k*step))):[],...expect.turned?turned(film,expect.turned,outside):[],
    {text:'planned twice it is the same traffic',ok:logs(again)===logs({cars,buses})}]
}
const line=({text,ok,at})=>`  ${text.padEnd(74)} ${ok?'ok':'FAIL'+(at?` at ${at.t.toFixed(1)} s, ${at.x.toFixed()},${at.z.toFixed()}, ${at.who}`:'')}`

const say=console.log, draw=process.argv.includes('--picture')
console.log(scene.about)
// The planner tells about its progress.
console.log=()=>{}
let checks
try{
  mkdirSync(new URL('../.cache/scenes/',import.meta.url),{recursive:true})
  const found=plan(), again=plan()
  save([...found.cars.map(({track,drive,id})=>({track,drive,kind:0,seed:id})),...found.buses.map(({track,drive},k)=>({track,drive,kind:6,seed:BUSES+k}))])
  const film=shoot()
  checks=judge(found,again,film)
  if(draw){
    const file=new URL(`../.cache/scenes/${process.argv[2]}.svg`,import.meta.url), halt=found.buses[0]?.drive.halts[0], wrong=checks.find(c=>!c.ok && c.at)?.at
    writeFileSync(file,sheet({scene,film,lights,wrong,halt,paths:[...found.cars,...found.buses].map(c=>c.track.line.points)}))
    checks.picture=decodeURIComponent(file.pathname)
  }
}catch(error){checks=[...trouble?[{text:'someone '+trouble.what,ok:false,at:trouble.at}]:[],{text:'It cannot be planned: '+error.message+' '+(error.stack.split('\n').find(l=>l.includes('/traffic/'))??'').trim().replace(/file:.*\/traffic/,'traffic'),ok:false}]}
for(const c of checks) say(line(c))
if(checks.picture) say('  Picture: '+checks.picture)
say(`  ${(performance.now()/1000).toFixed(1)} s`)
process.exitCode=checks.every(c=>c.ok)?0:1
