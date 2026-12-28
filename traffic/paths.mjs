// The network for riders and walkers: mapped foot and cycle paths (geretsried-paths.json) and the
// pavements beside the streets, which join them. Streets are crossed only where a path or a corner leads over.
import {Heap,Line,shifted,far} from './geometry.mjs'
import {json,local,onMap,street,solid,dodged} from './survey.mjs'

const name=([x,z])=>x.toFixed(1)+' '+z.toFixed(1), PAVEMENT=.95
export const PERSON=[.25,.25], RIDER=[.9,.3]
// The market keeps to itself: its visitors walk in loops of their own, see people.blood.
const market=[81,-48,-.64,.768,42,5.4]

// Half a circle between the two sides at the end of a circuit.
const about=(one,b)=>{
  const a=one.at(-1), [u,v]=new Line(one).way(1e9), r=Math.max(.3,far(a,b)/2), turn=[]
  for(let k=1;k<8;k++){const t=k/8*Math.PI;turn.push([(a[0]+b[0])/2+(a[0]-b[0])/2*Math.cos(t)+u*r*Math.sin(t),(a[1]+b[1])/2+(a[1]-b[1])/2*Math.cos(t)+v*r*Math.sin(t)])}
  return turn
}

export function footpaths(stands){
  const edges=[], around=new Map
  const link=(a,b,points,more)=>{
    const line=new Line(points), e={id:edges.length,a,b,line,cost:line.length,...more}
    edges.push(e)
    for(const [n,m] of [[a,b],[b,a]]) if(n) around.set(n,[...around.get(n)??[],[m,e]])
    return e
  }
  // Cuts a line where the map ends. Calls use with a part and whether it reaches each end.
  const trimmed=(points,use)=>{
    const line=new Line(points), n=Math.ceil(line.length)
    let from=null
    for(let k=0;k<=n;k++){
      const s=line.length*k/n, yes=onMap(...line.at(s),6)
      if(yes && from===null) from=s
      if(from!==null && (!yes || k===n)){if(s-from>3) use(line.part(from,s),from<.5,yes && k===n);from=null}
    }
  }
  const {ways:roads}=json('src/data/towns/geretsried-roads.json'), {paths}=json('src/data/towns/geretsried-paths.json')
  const zones=roads.filter(r=>r.highway==='pedestrian').map(r=>({...r,bicycle:'yes'}))
  const streets=roads.filter(r=>!/primary|motorway|trunk|pedestrian/.test(r.highway) && r.points.some(p=>onMap(...local(p),40))).map(r=>r.points.map(local))
  const mapped=[...paths,...zones].filter(p=>p.points.some(q=>onMap(...local(q),40))).map(p=>({...p,points:p.points.map(local),
    half:p.bicycle==='designated'?1.3:/track|pedestrian/.test(p.highway)?1.5:.95,bikes:p.highway!=='steps' && p.bicycle!=='no' && (/designated|yes/.test(p.bicycle) || /cycleway|track|path/.test(p.highway))}))
  // Points where several lines meet, and what leaves them.
  const uses=new Map, beside=new Set(streets.flat().map(name))
  for(const line of [...streets,...mapped.map(p=>p.points)]) line.forEach((p,i)=>uses.set(name(p),(uses.get(name(p))??0)+(i && i<line.length-1?2:1)))
  const parts=points=>{
    const list=[]
    let from=0
    points.forEach((p,i)=>{if(i && (uses.get(name(p))!==2 || i===points.length-1)){list.push(points.slice(from,i+1));from=i}})
    return list
  }
  // Round what stands on the path, with room for two.
  const round=points=>{const line=new Line(points), way=dodged(line,[.3,.7],.3,.05,1.6,1.6);return way===line?points:[points[0],...way.points.slice(1,-1),points.at(-1)]}
  const arms=new Map, arm=(p,q,ends)=>arms.set(name(p),[...arms.get(name(p))??[],{p,angle:Math.atan2(q[1]-p[1],q[0]-p[0]),...ends}])
  let made=0
  // A street has a pavement on either side, which begins behind the corner. Riders use the street itself
  // where no path leads on.
  for(const line of streets) for(const points of parts(line)){
    const middle=new Line(points), half=street(...middle.at(middle.length/2))[2]
    if(half>=1.5 && middle.length>6){
      const cut=Math.min(half,middle.length*.3), id='s'+made++
      trimmed(middle.part(cut,middle.length-cut),(part,whole,through)=>link(whole?id+'a':null,through?id+'b':null,part,{half,bikes:true,riders:true,street:true}))
      arm(points[0],middle.at(cut),{road:{key:id+'a',at:middle.at(cut)}})
      arm(points.at(-1),middle.at(middle.length-cut),{road:{key:id+'b',at:middle.at(middle.length-cut)}})
    }
    const cut=half+1.7
    if(half<1.9 || middle.length<Math.max(9,cut*2+1)) continue
    const id=made++
    // Line leaves out points that lie on top of each other.
    const {points:kerb}=new Line(middle.part(cut,middle.length-cut))
    for(const side of [1,-1]){
      const walk=shifted(kerb,kerb.map(()=>side*(half+PAVEMENT)),2)
      trimmed(walk,(part,whole,through)=>link(whole?`${id}a${side}`:null,through?`${id}b${side}`:null,part,{pavement:true,half:.7}))
    }
    const ends=(end,flip)=>[1,-1].map(side=>({key:`${id}${end}${side}`,at:null,side:side*flip}))
    const spot=(s,side)=>{const [x,z]=middle.at(s), [u,v]=middle.way(s);return [x-v*side*(half+PAVEMENT),z+u*side*(half+PAVEMENT)]}
    const first=ends('a',1), last=ends('b',-1)
    first.forEach((e,k)=>e.at=spot(cut,[1,-1][k]));last.forEach((e,k)=>e.at=spot(middle.length-cut,[1,-1][k]))
    arm(points[0],middle.at(cut),{right:first.find(e=>e.side===1),left:first.find(e=>e.side===-1),street:true})
    arm(points.at(-1),middle.at(middle.length-cut),{right:last.find(e=>e.side===1),left:last.find(e=>e.side===-1),street:true})
  }
  for(const path of mapped) for(const points of parts(path.points)){
    const line=new Line(points), id='p'+made++
    // Where a path runs into a street it ends at the pavement.
    const cuts=[points[0],points.at(-1)].map(p=>beside.has(name(p)) && line.length>12?street(...p)[2]+PAVEMENT:0)
    trimmed(line.part(cuts[0],line.length-cuts[1]),(part,whole,through)=>link(whole?id+'a':null,through?id+'b':null,round(part),{path:true,half:path.half,bikes:path.bikes,way:path.osm}))
    for(const [p,q,end,cut] of [[points[0],line.at(Math.min(line.length,cuts[0]+1)),'a',cuts[0]],[points.at(-1),line.at(Math.max(0,line.length-cuts[1]-1)),'b',line.length-cuts[1]]]){
      const key={key:id+end,at:line.at(cut)}
      arm(p,q,{left:key,right:key,bikes:path.bikes})
    }
  }
  // At a junction every way leads to the next one round the corner, and across the streets.
  for(let list of arms.values()){
    const join=(e,f,more)=>{if(e.key!==f.key && far(e.at,f.at)<26) link(e.key,f.key,far(e.at,f.at)<.05?[e.at,[e.at[0]+.03,e.at[1]]]:[e.at,f.at],{half:.7,...more})}
    const wheels=list.filter(a=>a.road || a.bikes).map(a=>a.road ?? a.right)
    wheels.forEach((a,i)=>{for(const b of wheels.slice(i+1)) if(a.key[0]==='s' || b.key[0]==='s') join(a,b,{bikes:true,riders:true})})
    list=list.filter(a=>!a.road).sort((a,b)=>a.angle-b.angle)
    const onlyPaths=!list.some(a=>a.street)
    list.forEach((a,i)=>{
      // Angles grow to the right: the right side of one arm faces the left side of the next.
      const b=list[(i+1)%list.length]
      if(onlyPaths){for(const c of list.slice(i+1)) join(a.right,c.right,{bikes:a.bikes && c.bikes,half:.95})}
      else if(list.length>1 || a.street) join(a.right,b.left,{bikes:a.bikes && b.bikes})
      if(a.street) join(a.left,a.right,{crossing:true})
      // Riders go straight over a street that their path crosses.
      if(!onlyPaths && a.bikes) for(const c of list.slice(i+1)) if(c.bikes && c!==b) join(a.right,c.right,{bikes:true,riders:true,crossing:true})
    })
  }
  // ---- One side of the way for each direction ----
  const free=(line,half,wide)=>{
    let hits=0
    for(let s=0;s<=line.length;s+=.5){
      const box=[...line.pose(s,.3),half,wide]
      if(solid.hit(box,0,.04) || stands.hit(box,.3,.3) || Math.abs((box[0]-market[0])*market[2]+(box[1]-market[1])*market[3])<market[4] && Math.abs((box[0]-market[0])*-market[3]+(box[1]-market[1])*market[2])<market[5]) hits++
    }
    return hits
  }
  // Distance from the middle of an edge in one direction, or null if nobody gets through.
  function keep(e,forward,rides){
    const k=(rides?'r':'w')+(forward?1:0)
    if(e[k]!==undefined) return e[k]
    if(rides && !e.bikes || !rides && e.riders) return e[k]=null
    const points=forward?e.line.points:[...e.line.points].reverse(), right=e.street?Math.min(1.9,e.half-.6):rides?Math.min(.34,e.half-.4):Math.min(.52,e.half-.25)
    for(const d of [right,right/2,right+.3,0,-right/2,-right,-right-.3]) if(!free(new Line(shifted(points,points.map(()=>d),1)),...(rides?RIDER:PERSON))) return e[k]=d
    return e[k]=null
  }
  // ---- Ways through the network ----
  // Cheapest ways within a local budget, as node -> [cost, from node, edge].
  function spread(from,rides,random,avoid,limit){
    const best=new Map([[from,[0,null,null]]]), open=new Heap, done=new Set
    open.push([0,from])
    while(open.size){
      const [c,n]=open.pop()
      if(done.has(n)) continue
      done.add(n)
      for(const [m,e] of around.get(n)??[]){
        if(avoid.has(e) || keep(e,e.a===n,rides)===null) continue
        const d=c+e.cost*(.7+random()*.8)*(e.crossing?3:1)*(e.pavement?1.3:1)*(e.street?3:1)
        const id=m??'out'+e.id
        if(d<=limit && d<(best.get(id)?.[0]??1e9)){best.set(id,[d,n,e]);if(m) open.push([d,m])}
      }
    }
    return best
  }
  const chain=(best,id)=>{const list=[];for(let at=id;best.get(at)[1]!==null;at=best.get(at)[1]) list.push([best.get(at)[2],best.get(at)[1]]);return list}
  // From edge to edge of the map by way of one edge. steps: [edge, forward].
  function through(e,rides,random,failures){
    // If neither junction is usable, turn back a few metres before it.
    if(failures>=10 && e.path && e.line.length>20){
      const cut=Math.min(e.line.length*.2,2+random()*6)
      const part={line:new Line(e.line.part(cut,e.line.length-cut)),half:e.half,bikes:e.bikes,source:e}
      return {steps:[[part,true]],returns:true,stays:true}
    }
    const local=failures>=4
    if(keep(e,true,rides)===null) return null
    const ends=[e.a,e.b], used=new Set([e]), halves=[]
    for(const n of local?[]:ends){
      if(!n){halves.push([]);continue}
      const best=spread(n,rides,random,used,rides?650:285), outs=[...best.keys()].filter(k=>k.startsWith('out'))
      if(!outs.length){halves.push(null);continue}
      outs.sort((a,b)=>best.get(a)[0]-best.get(b)[0])
      const list=chain(best,outs[Math.floor(random()**2*Math.min(4,outs.length))]).reverse()
      for(const [f] of list) used.add(f)
      halves.push(list.map(([f,from])=>[f,f.a===from]))
    }
    const long=list=>list.reduce((sum,[f])=>sum+f.line.length,0)
    if(local || halves.includes(null) && !halves.some(h=>h && (rides || long(h)<300))){
      // The edge of the map is out of reach or far away. Then people go for a short walk, to and fro.
      used.clear();used.add(e)
      const sides=ends.map(n=>{
        if(!n) return []
        const best=spread(n,rides,random,used,local?random()*85:110), far=[...best.keys()].sort((a,b)=>best.get(b)[0]-best.get(a)[0])[0], list=chain(best,far).reverse()
        for(const [f] of list) used.add(f)
        return list.map(([f,from])=>[f,f.a===from])
      })
      return {steps:[...[...sides[0]].reverse().map(([f,forward])=>[f,!forward]),[e,true],...sides[1]],returns:true,stays:true}
    }
    const [a,b]=halves, back=list=>[...list].reverse().map(([f,forward])=>[f,!forward])
    if(a && b) return {steps:[...back(a),[e,true],...b]}
    // One end leads nowhere: turn round there and come back on the other side.
    const way=a?[...back(a),[e,true]]:b?[...back(b),[e,false]]:null
    return way && {steps:way,returns:true}
  }
  function track({steps,returns,stays},rides,speed,offset){
    const one=list=>{
      const points=[], offsets=[]
      for(const [e,forward] of list){
        const d=keep(e,forward,rides)
        if(d===null) return null
        for(const p of forward?e.line.points:[...e.line.points].reverse()){
          if(points.length && far(points.at(-1),p)<.4){offsets[offsets.length-1]=(offsets.at(-1)+d)/2;continue}
          points.push(p);offsets.push(d+offset)
        }
      }
      return points.length>1?shifted(points,offsets,rides?3.2:1.3):null
    }
    const there=one(steps)
    if(!there) return null
    let points=there
    if(returns){
      const home=one([...steps].reverse().map(([e,f])=>[e,!f]))
      if(!home) return null
      points=[...there,...about(there,home[0]),...home,...stays?[...about(home,there[0]),there[0]]:[]]
    }
    // Where one piece meets the next a corner may still be in the way.
    const box=rides?RIDER:PERSON, plain=new Line(points), line=free(plain,...box)?dodged(plain,box,.3,.06,.9,.9):plain, spots=[]
    // Wait at the kerb, not on the street.
    let on=true
    for(let s=0;s<=line.length;s+=.4){
      const [gap,,half]=street(...line.at(s)), now=gap<half+.1
      if(now && !on && s>3) spots.push({line:s-.1,exit:line.length})
      if(!now && on && spots.length) spots.at(-1).exit=s
      on=now
    }
    return {line,spots,limits:[[0,()=>speed]],ramps:[],halt:stays,blocked:free(line,...box) || stays && far(line.at(0),line.at(line.length))>.2 || stays && [0,line.length/2].some(s=>{const [gap,,half]=street(...line.at(s));return gap<half+.4})}
  }
  return {edges,through,track,spread,chain}
}
