// Lines, curves and boxes on the plan. x points east, z south, so the right of a heading (u, v) is (-v, u).
const mix=(a,b,t)=>a+(b-a)*t
export const far=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1])
export const clamp=(v,low,high)=>Math.min(high,Math.max(low,v))

export class Line{
  constructor(points){
    this.points=points.filter((p,i)=>!i || far(p,points[i-1])>.02)
    if(this.points.length<2) throw Error('A line needs two points')
    this.reach=[0]
    for(let i=1;i<this.points.length;i++) this.reach.push(this.reach[i-1]+far(this.points[i-1],this.points[i]))
    this.length=this.reach.at(-1)
  }
  index(s){
    let low=0, high=this.points.length-2
    while(low<high){const k=(low+high+1)>>1;if(this.reach[k]<=s) low=k;else high=k-1}
    return low
  }
  // Goes straight on beyond both ends, as along() in engine/traffic.blood.
  at(s){
    const k=this.index(s), a=this.points[k], b=this.points[k+1], t=(s-this.reach[k])/(this.reach[k+1]-this.reach[k])
    return [mix(a[0],b[0],t),mix(a[1],b[1],t)]
  }
  way(s){
    const k=this.index(s), a=this.points[k], b=this.points[k+1], d=this.reach[k+1]-this.reach[k]
    return [(b[0]-a[0])/d,(b[1]-a[1])/d]
  }
  // Where something with two axles stands, half their distance apart: [x, z, u, v].
  pose(s,half){
    const a=this.at(s-half), b=this.at(s+half), d=far(a,b)||1
    return [(a[0]+b[0])/2,(a[1]+b[1])/2,(b[0]-a[0])/d,(b[1]-a[1])/d]
  }
  // Places along it at most a step apart, both ends included.
  marks(step){
    const n=Math.ceil(this.length/step)
    return Array.from({length:n+1},(_,k)=>this.length*k/n)
  }
  part(from,to){
    const inner=this.points.filter((p,i)=>this.reach[i]>from+.01 && this.reach[i]<to-.01)
    return [this.at(from),...inner,this.at(to)]
  }
  nearest(p){
    let best=[1e9,0]
    for(let i=0;i+1<this.points.length;i++){
      const a=this.points[i], b=this.points[i+1], d=this.reach[i+1]-this.reach[i]
      const t=clamp(((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/d**2,0,1), g=Math.hypot(a[0]+(b[0]-a[0])*t-p[0],a[1]+(b[1]-a[1])*t-p[1])
      if(g<best[0]) best=[g,this.reach[i]+d*t]
    }
    return best
  }
}
function curve(a,b,c,d,count){
  const list=[]
  for(let i=0;i<=count;i++){
    const t=i/count, r=1-t, w=[r**3,3*r*r*t,3*r*t*t,t**3]
    list.push([0,1].map(k=>w[0]*a[k]+w[1]*b[k]+w[2]*c[k]+w[3]*d[k]))
  }
  return list
}
// A smooth bend from point a with heading u to point b with heading v.
export function bend(a,u,b,v){
  const d=far(a,b), turn=Math.acos(clamp(u[0]*v[0]+u[1]*v[1],-1,1))
  // The handle that makes a cubic follow a circle.
  const h=turn<.05?d/3:clamp(d*(4/3*Math.tan(turn/4))/(2*Math.sin(turn/2)),d/3,d*.8)
  return curve(a,[a[0]+u[0]*h,a[1]+u[1]*h],[b[0]-v[0]*h,b[1]-v[1]*h],b,Math.max(4,Math.ceil(d/.7)))
}
// Moves a line to its right by a distance per point, and rounds its corners.
export function shifted(points,offsets,radius=14){
  const n=points.length, ways=[]
  for(let i=0;i+1<n;i++){const d=far(points[i],points[i+1]);ways.push([(points[i+1][0]-points[i][0])/d,(points[i+1][1]-points[i][1])/d])}
  const moved=points.map((p,i)=>{
    const a=ways[Math.max(0,i-1)], b=ways[Math.min(n-2,i)], x=-(a[1]+b[1]), z=a[0]+b[0], l=Math.hypot(x,z)||1
    const stretch=1/Math.max(.5,(-a[1]*x+a[0]*z)/l)
    return [p[0]+x/l*offsets[i]*stretch,p[1]+z/l*offsets[i]*stretch]
  })
  return rounded(moved,radius)
}
// The widest bend that stays within half a metre of a corner. So a driver takes the slight corners of a mapped main road.
export const WIDE=turn=>Math.max(14,Math.min(400,.5/(1/Math.cos(turn/2)-1)))
// radius is a number, or a function of the angle.
export function rounded(points,radius){
  const out=[points[0]], n=points.length
  for(let i=1;i<n-1;i++){
    const [a,b,c]=[points[i-1],points[i],points[i+1]], d=far(a,b), e=far(b,c)
    if(d<.05 || e<.05) continue
    const u=[(b[0]-a[0])/d,(b[1]-a[1])/d], v=[(c[0]-b[0])/e,(c[1]-b[1])/e], turn=Math.acos(clamp(u[0]*v[0]+u[1]*v[1],-1,1))
    if(turn<.004){out.push(b);continue}
    const t=Math.min(d*.48,e*.48,Math.max(1,(typeof radius==='function'?radius(turn):radius)*Math.tan(Math.min(turn,2.6)/2)))
    if(turn<.03 && typeof radius!=='function'){out.push(b);continue}
    out.push(...bend([b[0]-u[0]*t,b[1]-u[1]*t],u,[b[0]+v[0]*t,b[1]+v[1]*t],v))
  }
  out.push(points[n-1])
  return out
}
// Do two boxes [x, z, u, v, half length, half width] touch?
export function touch(a,b,long=0,wide=0){
  const x=b[0]-a[0], z=b[1]-a[1], al=a[4]+long, aw=a[5]+wide, dot=Math.abs(a[2]*b[2]+a[3]*b[3]), cross=Math.abs(a[2]*b[3]-a[3]*b[2])
  return Math.abs(x*a[2]+z*a[3])<=al+b[4]*dot+b[5]*cross && Math.abs(-x*a[3]+z*a[2])<=aw+b[4]*cross+b[5]*dot &&
    Math.abs(x*b[2]+z*b[3])<=b[4]+al*dot+aw*cross && Math.abs(-x*b[3]+z*b[2])<=b[5]+al*cross+aw*dot
}
// Numbers that look random but are the same in every run.
export function dice(seed){
  let a=seed>>>0
  return ()=>{
    a=a+0x6D2B79F5>>>0
    let t=Math.imul(a^a>>>15,1|a)
    t=t+Math.imul(t^t>>>7,61|t)^t
    return ((t^t>>>14)>>>0)/4294967296
  }
}
// A list that always hands out its smallest entry [number, ...] first.
export class Heap{
  constructor(){this.list=[]}
  get size(){return this.list.length}
  push(one){
    const {list}=this
    let i=list.push(one)-1
    while(i){const up=(i-1)>>1;if(list[up][0]<=one[0]) break;list[i]=list[up];i=up}
    list[i]=one
  }
  pop(){
    const {list}=this, top=list[0], one=list.pop(), n=list.length
    if(!n) return top
    let i=0
    for(let k;(k=2*i+1)<n;i=k){if(k+1<n && list[k+1][0]<list[k][0]) k++;if(list[k][0]>=one[0]) break;list[i]=list[k]}
    list[i]=one
    return top
  }
}
// Finds boxes near a point without looking at all of them.
export class Shelf{
  constructor(size=8){this.size=size;this.cells=new Map}
  key(i,j){return (i+4096)*8192+j+4096}
  add(box,reach=Math.hypot(box[4],box[5])){
    const s=this.size
    for(let i=Math.floor((box[0]-reach)/s);i<=Math.floor((box[0]+reach)/s);i++) for(let j=Math.floor((box[1]-reach)/s);j<=Math.floor((box[1]+reach)/s);j++){
      const k=this.key(i,j), list=this.cells.get(k)
      if(list) list.push(box);else this.cells.set(k,[box])
    }
  }
  hit(box,long=0,wide=0,except){
    const s=this.size, reach=Math.hypot(box[4]+long,box[5]+wide)
    for(let i=Math.floor((box[0]-reach)/s);i<=Math.floor((box[0]+reach)/s);i++) for(let j=Math.floor((box[1]-reach)/s);j<=Math.floor((box[1]+reach)/s);j++)
      for(const other of this.cells.get(this.key(i,j))??[]) if((except===undefined || other[6]!==except) && touch(box,other,long,wide)) return other
    return null
  }
}
