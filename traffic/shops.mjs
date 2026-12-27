// Customers at Am Stern. They drive in, take a free bay, fetch a trolley, shop, load the car, bring the trolley back and
// leave. The bays and doors are in geretsried-stern.json, the cars are planned in plan.mjs, the walks at the end of this file.
import {Heap,Line,bend,rounded,far} from './geometry.mjs'
import {bays,beds,lots,solid,street} from './survey.mjs'
import {CAR,AXLES} from './roads.mjs'
import {pace} from './timetable.mjs'
import {planVisit} from './people.mjs'
import {SHOPPER} from './tuning.mjs'

// ---- Into a bay and out again ----
const free=line=>!line.marks(.4).some(s=>solid.hit([...line.pose(s,AXLES),...CAR],0,.06))
// The tightest bend that a car can take.
const drivable=line=>line.marks(.5).every(s=>{
  const [,,a,b]=line.pose(s-.5,.4), [,,c,d]=line.pose(s+.5,.4)
  return Math.abs(Math.atan2(a*d-b*c,a*c+b*d))<1/3.4
})
function entrance({at,u,v},lane){
  const [gap,s]=lane.line.nearest(at), q=lane.line.at(s)
  if(gap<3 || gap>9 || ((at[0]-q[0])*u+(at[1]-q[1])*v)/gap<.95) return null
  for(const straight of [2.4,1.8,1.2,.7]) for(const t of [5,5.8,4.4,6.6,3.8]){
    if(s-t<1 || s+3>lane.line.length) continue
    const p=lane.line.at(s-t), w=lane.line.way(s-t), b=[at[0]-u*straight,at[1]-v*straight], curve=bend(p,w,b,[u,v])
    if([curve,[...curve].reverse()].every(c=>drivable(new Line(c))) && free(new Line([...curve,at])))
      return {lane,at:s-t,curve,stand:[b,at],back:new Line([at,...[...curve].reverse()]),angle:Math.atan2(w[0]*v-w[1]*u,w[0]*u+w[1]*v)}
  }
  return null
}
// Every free bay with the lanes from which it can be reached. Leaving, a car backs out the same way and drives on.
export function places({lanes,enter}){
  let id=0
  return bays.map(bay=>{
    const ins=lanes.filter(l=>l.lot).map(l=>entrance(bay,l)).filter(Boolean)
    for(const o of ins){
      o.drive={id:'bay'+id++,line:new Line(o.stand),speed:()=>2,hits:[],drive:true}
      enter(o.lane,o.drive,o.at,o.curve,o.angle)
    }
    return {...bay,lot:lots.find(({back,zone})=>{const [d,s]=back(bay.at);return d>zone[0] && s>zone[1]-1 && d<zone[2] && s<zone[3]}),ins,outs:ins.map(o=>({...o}))}
  }).filter(b=>b.ins.length && b.lot)
}

// ---- On foot ----
// Where someone has to look before stepping into the middle of an aisle.
function crossings(line){
  const spots=[]
  let on=true
  for(let s=0;s<=line.length;s+=.3){
    const [gap,,half]=street(...line.at(s)), now=gap<half-.8
    if(now && !on && s>1.6) spots.push({line:s-.1,exit:line.length})
    if(!now && on && spots.length) spots.at(-1).exit=s
    on=now
  }
  return spots
}
// Squares of 25 cm along the rows, so that one line of them fits between two cars.
const CELL=.25, SIDE=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
export function walks(taken){
  const known=new Map, plans=new Map
  // People keep to the edge of an aisle and cross it by the shortest way.
  const aisle=(x,z)=>{const [gap,,half]=street(x,z);return gap<half-.25}
  const cost=(lot,i,j)=>{
    const key=lot.name+i+','+j
    if(!known.has(key)){
      const [x,z]=lot.at([i*CELL,j*CELL])
      const car=b=>{const dx=x-b.at[0], dz=z-b.at[1];return Math.abs(dx*b.u+dz*b.v)<2.55 && Math.abs(dz*b.u-dx*b.v)<1.22}
      const [west,north,east,south]=lot.zone, d=i*CELL, s=j*CELL, inside=d>west-4 && d<east+4 && s>north-6 && s<south+3
      known.set(key,!inside || solid.hit([x,z,...lot.along,.25,.25],0,.02) || taken.some(car)?Infinity:beds.has(Math.floor(x*2)+','+Math.floor(z*2))?12:aisle(x,z)?3:1)
    }
    return known.get(key)
  }
  const clear=(lot,a,b)=>{
    const n=Math.ceil(far(a,b)/.12), most=n*.12<7?3:1
    for(let k=0;k<=n;k++) if(cost(lot,Math.round((a[0]+(b[0]-a[0])*k/n)/CELL),Math.round((a[1]+(b[1]-a[1])*k/n)/CELL))>most) return false
    return true
  }
  // The shortest way between two places of a car park, in its own metres.
  function way(lot,from,to){
    const [a,b]=[from,to].map(p=>p.map(v=>Math.round(v/CELL))), name=p=>p.join(), goal=name(b)
    const best=new Map([[name(a),0]]), via=new Map, open=new Heap, done=new Set
    open.push([0,a])
    while(open.size && !done.has(goal)){
      const [,p]=open.pop(), key=name(p)
      if(done.has(key)) continue
      done.add(key)
      for(const [i,j] of SIDE){
        const q=[p[0]+i,p[1]+j], k=name(q), d=best.get(key)+Math.hypot(i,j)*(k===goal?1:cost(lot,...q))
        if(d<(best.get(k)??1e6)){best.set(k,d);via.set(k,p);open.push([d+Math.hypot(q[0]-b[0],q[1]-b[1]),q])}
      }
    }
    if(!done.has(goal)) return null
    const cells=[b]
    while(name(cells[0])!==name(a)) cells.unshift(via.get(name(cells[0])))
    const points=cells.map(p=>p.map(v=>v*CELL)), short=[from]
    // Straight across wherever nothing is in the way.
    for(let i=0;i<points.length-1;){
      let k=points.length-1
      while(k>i+1 && !clear(lot,points[i],points[k])) k--
      short.push(k===points.length-1?to:points[k])
      i=k
    }
    return short
  }
  // before and after are places right beside a car or behind a door, where the squares are too coarse.
  function track(lot,stops,speed){
    const key=lot.name+stops.flat().map(v=>v.toFixed(1)).join()+speed
    if(plans.has(key)) return plans.get(key)
    const [before,from,to,after]=stops, points=way(lot,from,to)
    let made=null
    if(points){
      const line=new Line(rounded([before,...points,after].map(lot.at),.5))
      made={line,spots:crossings(line),limits:[[0,()=>speed]],ramps:[],halt:true}
      made.pace=pace(made,SHOPPER)
    }
    plans.set(key,made)
    return made
  }
  // kind is what movers() in engine/traffic.blood draws: 2 on foot, 3 with a trolley, 4 with a full one, 5 with a bag.
  function visit({bay,arrive,leave},door,side){
    const {lot}=bay, [d,s]=lot.back(bay.at), [e,f]=lot.back([bay.at[0]+bay.u,bay.at[1]+bay.v]), u=e-d, v=f-s
    const beside=(ahead,left)=>[d+u*ahead+v*left,s+v*ahead-u*left]
    const seat=[beside(.6,1.25*side),beside(.1,1.25*side)], boot=[beside(-2.42,0),beside(-3,0)], [p,q]=lot.back(door.at), [g,h]=lot.back([door.at[0]+door.in[0],door.at[1]+door.in[1]])
    const shop=[[p+(g-p)*1.5,q+(h-q)*1.5],[p-(g-p)*.75,q-(h-q)*.75]], stand=door.trolley===undefined?null:lot.back(lot.trolleys[door.trolley].at), rack=stand && [stand,stand]
    const leg=(from,to,kind,speed,pause=0)=>({track:track(lot,[...from,...[...to].reverse()],speed),type:kind,kind:SHOPPER,pause})
    const there=rack?[leg(seat,rack,2,1.3,1.4),leg(rack,shop,3,1.1)]:[leg(seat,shop,2,1.3)]
    const home=rack?[leg(shop,boot,4,1,8.5),leg(boot,rack,3,1.15,1.2),leg(rack,seat,2,1.35)]:[leg(shop,seat,5,1.25)]
    if([...there,...home].some(l=>!l.track)) return null
    return planVisit(there,home,arrive+1.6,leave-1.2)
  }
  return {visit}
}
