// Where the ways of vehicles touch each other. Ways that share a street share its places, so every pair of places is compared only once.
import {touch} from './geometry.mjs'

// How two places belong together. CROSS: only one of them can be used at a time. JOIN: one comes in from the side and goes on in the same
// direction. ONCOMING and RIGHT say from where the other one comes.
export const CROSS=1, JOIN=2, ONCOMING=4, RIGHT=8
const GRID=.1, TURNS=120, CELL=7, LONG=.35, SIDE=.08
const cellOf=(x,z)=>(Math.floor(x/CELL)+4096)*8192+Math.floor(z/CELL)+4096

class Places{
  constructor(){this.known=new Map;this.boxes=[];this.cells=new Map}
  // The number of a place. Whoever stands less than a hand's breadth beside another one on the same heading uses the same place.
  add([x,z,u,v],kind){
    const angle=(Math.round(Math.atan2(v,u)/(2*Math.PI)*TURNS)+TURNS)%TURNS
    const key=(((Math.round(x/GRID)+65536)*131072+Math.round(z/GRID)+65536)*128+angle)*2+(kind.half>3?1:0)
    let id=this.known.get(key)
    if(id===undefined){
      id=this.boxes.length
      this.known.set(key,id)
      this.boxes.push([x,z,u,v,kind.half,kind.wide])
      const cell=cellOf(x,z), list=this.cells.get(cell)
      if(list) list.push(id);else this.cells.set(cell,[id])
    }
    return id
  }
  // All places that touch this one: number and relation, one after the other.
  beside(id){
    const me=this.boxes[id], [x,z,u,v,half,wide]=me, reach=Math.ceil((half+7.5)/CELL), found=[]
    for(let i=-reach;i<=reach;i++) for(let j=-reach;j<=reach;j++) for(const other of this.cells.get(cellOf(x+i*CELL,z+j*CELL))??[]){
      const b=this.boxes[other], dx=b[0]-x, dz=b[1]-z, far=half+wide+b[4]+b[5]
      if(dx*dx+dz*dz>far*far) continue
      const dot=u*b[2]+v*b[3], cross=u*b[3]-v*b[2]
      if(dot>.7){
        // On the same lane they follow each other. In a bend a bus is a little farther out than a car.
        const side=dz*u-dx*v
        if(Math.abs(side)>(half===b[4]?.7:1.3) && Math.abs(dx*u+dz*v)<3 && touch(me,b,0,half+b[4]<5?.45:.2)) found.push(other,JOIN|(side>0?RIGHT:0))
      }else if(touch(me,b,LONG,SIDE)) found.push(other,CROSS|(dot<-.2?ONCOMING:0)|(cross<-.3?RIGHT:0))
    }
    return found
  }
}
// Stretches of a way on which someone else may cross it, as [first, last] of its steps. Between two of them one can stand.
function stretches(steps){
  const list=[]
  for(const i of steps){const last=list.at(-1);if(last && i<=last[1]+3) last[1]=i;else list.push([i,i])}
  return list
}
// ways: {track, kind}, with the pace of each track. Gives every way its places, the steps that matter to others, and the stretches.
export function crossings(ways){
  const places=new Places
  for(const way of ways) way.place=Int32Array.from(way.track.pace.poses,pose=>places.add(pose,way.kind))
  const meets=places.boxes.map((_,id)=>places.beside(id))
  const crossed=meets.map(list=>list.some((v,k)=>k%2 && v&CROSS))
  for(const way of ways){
    const steps=[...way.place.keys()]
    way.shared=Int32Array.from(steps.filter(i=>meets[way.place[i]].length))
    way.runs=stretches(steps.filter(i=>crossed[way.place[i]]))
  }
  return meets
}
