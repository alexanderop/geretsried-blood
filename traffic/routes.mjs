// Finds ways through the street network.
import {Heap} from './geometry.mjs'

export function router(net,random){
  const {lanes,follow,turn}=net, before=new Map, after=new Map
  for(const a of lanes){
    // A lane or turn on which a car would touch something is not used.
    const next=follow(a).filter(b=>!turn(a,b).hits && !b.hits.length)
    after.set(a,next)
    for(const b of next) before.set(b,[...before.get(b)??[],a])
  }
  // Cheapest ways from one lane to all others, or to it.
  function spread(from,way,cost,most=1e9,avoid){
    const best=new Map([[from,0]]), via=new Map, open=new Heap, done=new Set
    open.push([0,from])
    while(open.size){
      const [c,a]=open.pop()
      if(done.has(a)) continue
      done.add(a)
      if(c>most) break
      for(const b of way.get(a)??[]){
        if(avoid?.has(b)) continue
        const d=c+cost.get(b)
        if(d<(best.get(b)??1e9)){best.set(b,d);via.set(b,a);open.push([d,b])}
      }
    }
    return {best,via}
  }
  const costs=()=>new Map(lanes.map(l=>[l,(l.line.length/Math.max(2,l.speed(l.line.length/2))+3)*(.7+.8*random())*(l.name?.includes('car park')?4:1)]))
  // Picks one of several with a probability that follows its weight.
  function pick(list,weight){
    const w=list.map(weight), sum=w.reduce((a,b)=>a+b,0)
    let r=random()*sum
    for(let i=0;i<list.length;i++) if((r-=w[i])<=0) return list[i]
    return list.at(-1)
  }
  const chain=(via,at)=>{const list=[at];while(via.has(at)) list.push(at=via.get(at));return list}
  // To and fro on the same street would need a turn in the road.
  const sound=route=>!route.some((l,i)=>l.twin && route.includes(l.twin) || route.indexOf(l)!==i)
  function outward(lane,weight,most,avoid){
    const {best,via}=spread(lane,after,costs(),most,avoid), exits=[...best.keys()].filter(l=>l.exit && (l===lane || via.has(l)) && sound(chain(via,l)))
    if(!exits.length) return null
    return chain(via,pick(exits,l=>weight(l)*Math.exp(-best.get(l)/90)+1e-9)).reverse()
  }
  function inward(lane,weight,most){
    const {best,via}=spread(lane,before,costs(),most), entries=[...best.keys()].filter(l=>l.entry && (l===lane || via.has(l)) && sound(chain(via,l)))
    if(!entries.length) return null
    return chain(via,pick(entries,l=>weight(l)*Math.exp(-best.get(l)/90)+1e-9))
  }
  function across(from,to){
    const {best,via}=spread(from,after,costs())
    return from!==to && best.has(to)?chain(via,to).reverse():null
  }
  // From the edge of the map to its edge by way of one lane.
  function through(lane,weight){
    for(let k=0;k<6;k++){
      const a=inward(lane,weight), b=a && outward(lane,weight,1e9,new Set(a.flatMap(l=>l.twin?[l,l.twin]:[l])))
      if(b && sound([...a,...b.slice(1)])) return [...a,...b.slice(1)]
    }
    return null
  }
  return {through,inward,outward,across,sound,pick,after}
}
