// What crop.py knows about the tiles: drawn streets, signals and garages. What stands in the way comes from
// the engine, exactly as it is drawn, so that nobody walks through a lamp post.
import {readFileSync} from 'node:fs'
import {Line,Shelf,far} from './geometry.mjs'
const read=name=>readFileSync(new URL('../'+name,import.meta.url))
export const json=name=>JSON.parse(read(name))
export const names=json('names.json'), tiles=json('tiles.json'), TILE=names.tile, HALF=TILE/2
const R=names.records
const own=new Set(tiles.map(t=>t.at.join()))
export const tileOf=(x,z)=>[Math.floor((x+HALF)/TILE),Math.floor((z+HALF)/TILE)]
// Is a point on the map, or within a few metres of it?
export const onMap=(x,z,margin=0)=>(margin?[[-1,-1],[-1,1],[1,-1],[1,1]]:[[0,0]]).some(([a,b])=>own.has(tileOf(x+a*margin,z+b*margin).join()))
export const local=([x,y])=>[x-54,253-y]
const streets=json('src/data/towns/geretsried-roads.json').ways
function nodeAt(node){
  for(const way of streets){const k=way.nodes.indexOf(node);if(k>=0) return way.points[k]}
  throw Error('No street has the node '+node)
}

// The car parks at Am Stern (geretsried-stern.json): their aisles as ways like those of OpenStreetMap, and the bays without a car.
const frames=Object.entries(json('src/data/towns/geretsried-stern.json')).filter(([name])=>names[name]).map(([name,plan])=>{
  const {x,z,angle}=names[name], c=Math.cos(angle), s=Math.sin(angle)
  return {name,plan,way:([a,b])=>[c*a-s*b,s*a+c*b],at:([a,b])=>[x+c*a-s*b,z+s*a+c*b],back:([a,b])=>[(a-x)*c+(b-z)*s,(b-z)*c-(a-x)*s]}
})
const AISLE=3
export const bays=[], lots=frames.map(({name,plan,way,at,back})=>({name,at,back,along:way([1,0]),zone:plan.zone,
  doors:plan.doors.map(d=>({...d,at:at([d.d,d.s]),in:way(d.in)})),trolleys:plan.trolleys.map(p=>({at:at(p)}))}))
export const aisles=frames.flatMap(({name,plan,at})=>plan.ways.map((list,k)=>({osm:name+k,highway:'service',maxspeed:15,lot:true,
  nodes:list.map((p,i)=>{const node=plan.junctions[p];return typeof node==='number'?node:name+(node?p:k+'-'+i)}),
  // The network begins with the metres of the town snapshot. A number stands for a node of a street there.
  points:list.map(p=>{const node=plan.junctions[p];if(typeof node==='number') return nodeAt(node);const [x,z]=at(node??p);return [x+54,253-z]})})))

// Bays and lanes for buses only (geretsried-buses.json). They are drawn like any street. Cars leave them alone.
export const busways=json('src/data/towns/geretsried-buses.json').bays.map(b=>({...b,highway:'service',maxspeed:30,lot:'bus'}))

// drawn are the streets as they are painted.
export const posts=[], garages=[], paths=[], drawn=[]
// Boxes: x, z, direction, half length, half width.
export const solid=new Shelf
// Squares of half a metre that are planted at Am Stern, where nobody should walk.
export const beds=new Set
const {instance:{exports:e}}=await WebAssembly.instantiate(read('city.wasm'))
e.__wasm_call_ctors?.()
const store=raw=>{const at=e.blood_alloc(raw.length,16);new Uint8Array(e.memory.buffer,at,raw.length).set(raw);return [at,raw.length/4]}
const relief=store(read('heights.bin')), space=8*1024*1024, out=e.blood_alloc(space*4,16), low=new Set(['ground','edge','road','drive'].map(name=>names.materials[name]))
function plant(t){
  for(let j=0;j<=1;j+=.02) for(let k=0;k<=1-j;k+=.02) beds.add(Math.floor((t[0]+(t[5]-t[0])*j+(t[10]-t[0])*k)*2)+','+Math.floor((t[2]+(t[7]-t[2])*j+(t[12]-t[2])*k)*2))
}
// Everything on a tile between knee and head, as squares of a quarter of a metre.
function furniture(tile,records){
  const n=e.mesh(...records,out,space,...relief,...tile.at)*5, f=new Float32Array(e.memory.buffer,out,n), known=new Set, STEP=.25
  for(let i=0;i<n;i+=15){
    const y=[f[i+1],f[i+6],f[i+11]], kind=Math.floor(f[i+3])
    if(kind===names.materials.ground_cover && f[i]>1560) plant(f.subarray(i,i+15))
    if(kind>=R.wall || kind===R.roof || low.has(kind) || Math.min(...y)>1.6 || Math.max(...y)<.35) continue
    const [a,b,c]=[0,5,10].map(k=>[f[i+k],f[i+k+1],f[i+k+2]]), d=Math.max(...[[a,b],[b,c],[c,a]].map(([p,q])=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]))), parts=Math.min(400,Math.ceil(d/.2))
    for(let j=0;j<=parts;j++) for(let k=0;k<=parts-j;k++){
      const [x,h,z]=[0,1,2].map(q=>a[q]+((b[q]-a[q])*j+(c[q]-a[q])*k)/parts), at=Math.floor(x/STEP)*1e6+Math.floor(z/STEP)
      if(h<.35 || h>1.6 || known.has(at)) continue
      known.add(at)
      solid.add([(Math.floor(x/STEP)+.5)*STEP,(Math.floor(z/STEP)+.5)*STEP,1,0,STEP/2,STEP/2])
    }
  }
  const home=tile.at.join()==='0,0'?1:0, rows=(name,use,...rest)=>{const n=e[name](...records,out,space,...relief,...rest)*8, f=new Float32Array(e.memory.buffer,out,n);for(let i=0;i<n;i+=8) use(f.subarray(i,i+8))}
  rows('plants',r=>solid.add([r[0],r[2],1,0,.3,.3]))
  rows('hedges',r=>solid.add([r[0],r[2],r[3],r[4],r[7]?.4:.62,r[7]?.4:.36]),home)
  rows('parked',r=>solid.add([r[0],r[2],r[3],r[4],2.08,.88]),home)
}
for(const tile of tiles){
  const raw=read(tile.data), f=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4)
  for(let i=0;i<f.length;i+=10){
    const kind=f[i], x=f[i+1], z=f[i+2], r=f.subarray(i,i+10)
    if(kind>=R.wall && kind<R.far_wall){
      for(let k=0;k<3;k++){
        const a=i+1+k*3, b=i+1+(k+1)%3*3, d=Math.hypot(f[b]-f[a],f[b+2]-f[a+2])
        if(f[a+1]<.3 && f[b+1]<.3 && d>.1){
          const wall=[(f[a]+f[b])/2,(f[a+2]+f[b+2])/2,(f[b]-f[a])/d,(f[b+2]-f[a+2])/d,d/2,.03]
          solid.add(wall)
        }
      }
    }
    else if(kind===R.road && r[6]<3) drawn.push({a:[x,z],b:[r[3],r[4]],half:r[5],kind:r[6]})
    else if(kind===R.signal) posts.push({x,z,u:r[3],v:r[4],phase:r[5]})
    else if(kind===R.garage_door) garages.push({x,z,u:r[3],v:r[4],wide:r[5]})
    else if(kind===R.bay && !r[5]) bays.push({at:[x,z],u:r[3],v:r[4]})
    else if(kind===R.path) paths.push({a:[x,z],b:[r[3],r[4]],half:r[5]})
  }
  furniture(tile,store(raw))
}
// The people of the staged scenes (engine/life.blood) by day at one moment, as x and z.
const scenes=tiles.filter(({at})=>e.life(out,space,...relief,0,0,...at) || e.life(out,space,...relief,320,0,...at))
export function staged(seconds){
  const list=[]
  for(const {at} of scenes){
    const n=e.life(out,space,...relief,seconds,0,...at)*8, f=new Float32Array(e.memory.buffer,out,n)
    for(let i=0;i<n;i+=8) if(f[i+7]>=0) list.push(f[i],f[i+2])
  }
  return list
}
for(const {points} of aisles) for(let k=1;k<points.length;k++) drawn.push({a:local(points[k-1]),b:local(points[k]),half:AISLE,kind:3})
// Nearest drawn street: distance, point on its middle, half width.
const shelf=new Map, cell=(x,z)=>Math.floor(x/20)+','+Math.floor(z/20)
for(const road of drawn){
  const d=far(road.a,road.b), seen=new Set
  for(let s=0;s<=d+5;s+=5){
    const t=Math.min(1,s/d), k=cell(road.a[0]+(road.b[0]-road.a[0])*t,road.a[1]+(road.b[1]-road.a[1])*t)
    if(!seen.has(k)){seen.add(k);shelf.set(k,[...shelf.get(k)??[],road])}
  }
}
export function street(x,z){
  let best=[1e9,[x,z],0]
  for(const i of [-20,0,20]) for(const j of [-20,0,20]) for(const {a,b,half} of shelf.get(cell(x+i,z+j))??[]){
    const d=far(a,b)**2, t=Math.min(1,Math.max(0,((x-a[0])*(b[0]-a[0])+(z-a[1])*(b[1]-a[1]))/d)), p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t], g=far(p,[x,z])
    if(g<best[0]) best=[g,p,half]
  }
  return best
}

// How far a point lies outside the nearest carriageway. Below zero it is on it.
export function outside(x,z){
  let best=99
  const list=close.get(patch(x,z))
  if(list) for(const {a,b,half,square} of list){
    const u=b[0]-a[0], v=b[1]-a[1], t=Math.min(1,Math.max(0,((x-a[0])*u+(z-a[1])*v)/square)), dx=a[0]+u*t-x, dz=a[1]+v*t-z
    best=Math.min(best,Math.sqrt(dx*dx+dz*dz)-half)
  }
  return best
}
// Streets by squares of 10 m, each with everything within 14 m of it.
const close=new Map, patch=(x,z)=>Math.floor(x/10)*65536+Math.floor(z/10)
for(const {a,b,half} of drawn){
  const d=far(a,b), n=Math.ceil(d/5), one={a,b,half,square:Math.max(d*d,1e-6)}, seen=new Set
  for(let k=0;k<=n;k++) for(const i of [-14,-7,0,7,14]) for(const j of [-14,-7,0,7,14]){
    const key=patch(a[0]+(b[0]-a[0])*k/n+i,a[1]+(b[1]-a[1])*k/n+j)
    if(seen.has(key)) continue
    seen.add(key)
    const list=close.get(key)
    if(list) list.push(one);else close.set(key,[one])
  }
}
// Moves a line aside where something stands in the way, as a driver goes round a parked car. left and right
// are the most it may move.
export function dodged(track,box,axles,margin,left,right){
  for(let round=0;round<3;round++){
    const n=Math.ceil(track.length), need=[]
    for(let k=0;k<=n;k++){
      const [x,z,u,v]=track.pose(k,axles), free=d=>!solid.hit([x+v*d,z-u*d,u,v,...box],0,margin)
      let d=0
      while(d>left || -d>right || !free(d)){d=d<=0?-d+.15:-d;if(Math.abs(d)>Math.max(left,right)+.2){d=0;break}}
      need.push(d)
    }
    if(!need.some(d=>d)) break
    // Out and back again over ten metres.
    const move=k=>need.reduce((most,d,j)=>{const g=Math.abs(j-k), m=g>=14?0:d*(g<4?1:.5+.5*Math.cos((g-4)/10*Math.PI));return Math.abs(m)>Math.abs(most)?m:most},0)
    track=new Line(need.map((d,k)=>{const [x,z]=track.at(Math.min(k,track.length)), [u,v]=track.pose(k,axles).slice(2), m=move(k);return [x+v*m,z-u*m]}))
  }
  return track
}
