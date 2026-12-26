// Cars that live here: they stand in front of their garage, back out into the street, drive away
// and come home again. This also gives streets with a dead end their traffic.
import {Line,bend,far} from './geometry.mjs'
import {garages,solid,onMap,outside,TILE} from './survey.mjs'
import {CAR,AXLES} from './roads.mjs'

export function homes(net){
  const {lanes,enter}=net, list=[], near=new Map, size=30
  for(const l of lanes) if(!l.hand && l.rank<4.5 && !l.hits.length) for(let s=0;s<=l.line.length;s+=6){
    const k=l.line.at(s).map(v=>Math.floor(v/size)).join()
    near.set(k,(near.get(k)??new Set).add(l))
  }
  const free=(line,from=0)=>{for(let s=from;s<=line.length;s+=.4) if(solid.hit([...line.pose(s,AXLES),...CAR],0,.12)) return false;return true}
  let id=0
  for(const g of garages){
    const at=[g.x+g.u*2.75,g.z+g.v*2.75]
    if(!onMap(...at) || solid.hit([...at,g.u,g.v,...CAR],0,.1)) continue
    // A car that stands there must not reach into any street, not even into one round the corner.
    if([-1,1].some(a=>[-1,1].some(b=>outside(at[0]+g.u*a*CAR[0]-g.v*b*CAR[1],at[1]+g.v*a*CAR[0]+g.u*b*CAR[1])<.1))) continue
    const found=new Set
    for(const i of [-1,0,1]) for(const j of [-1,0,1]) for(const l of near.get([Math.floor(at[0]/size)+i,Math.floor(at[1]/size)+j].join())??[]) found.add(l)
    const ins=[], outs=[]
    for(const l of found){
      const [gap,s]=l.line.nearest(at), q=l.line.at(s), u=l.line.way(s)
      // The street lies in front of the door, and the car stands clear of the pavement.
      if(gap<4.6+l.half*.5 || gap>17 || ((q[0]-at[0])*g.u+(q[1]-at[1])*g.v)/gap<.85) continue
      for(const t of [4.6,5.6,7]){
        const a=s-t
        if(a<3 || s+3>l.line.length) continue
        const p=l.line.at(a), w=l.line.way(a), front=Math.max(.3,gap-t), b=[at[0]+g.u*front,at[1]+g.v*front]
        const curve=bend(p,w,b,[-g.u,-g.v]), stand=[b,at], whole=new Line([...curve,at])
        if(!ins.some(o=>o.lane===l) && free(whole)) ins.push({lane:l,at:a,curve,stand,angle:Math.atan2(w[0]*-g.v-w[1]*-g.u,-(w[0]*g.u+w[1]*g.v))})
        const back=new Line([at,...bend(b,[g.u,g.v],p,[-w[0],-w[1]])])
        if(!outs.some(o=>o.lane===l) && free(back)) outs.push({lane:l,at:a,back})
      }
    }
    if(!ins.length || !outs.length) continue
    for(const o of ins){
      o.drive={id:'drive'+id++,line:new Line(o.stand),speed:()=>2.2,hits:[],drive:true}
      enter(o.lane,o.drive,o.at,o.curve,o.angle)
    }
    list.push({at,u:-g.u,v:-g.v,ins,outs})
  }
  return list
}
