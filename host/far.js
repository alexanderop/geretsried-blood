// Reads the distant version of a tile, see tools/far.mjs for the format.
import {TILE} from './names.js'

// ground gives the height of the ground at a point. Returns triangles as in vertex() of engine/engine.blood,
// trees as rows like plants() in engine/models.blood, and street lamps as x, z and reach.
export function unpack(file,[column,row],ground){
  const [runs,points,count,plants,lights]=new Uint32Array(file,0,5), ox=column*TILE, oz=row*TILE
  let at=20
  const next=(Kind,length)=>{const list=new Kind(file,at,length);at+=length*Kind.BYTES_PER_ELEMENT;return list}
  const material=next(Float32Array,runs), floor=next(Float32Array,runs), corners=[0,1,2].map(()=>next(Int16Array,points))
  const long=next(Uint16Array,runs), [treeX,treeZ]=[0,1].map(()=>next(Int16Array,plants)), number=next(Uint16Array,plants)
  const [lampX,lampZ]=[0,1].map(()=>next(Int16Array,lights)), high=next(Uint8Array,plants), kind=next(Uint8Array,plants), reach=next(Uint8Array,lights)
  // Corner distances are last so the preceding arrays stay aligned.
  const steps=new Uint8Array(file,at)
  let cursor=0
  const mesh=new Float32Array(count*15), trees=new Float32Array(plants*8), lamps=[]
  for(let run=0,i=0,newest=0,n=0;run<runs;run++) for(const end=i+long[run]*3;i<end;i++){
    const step=steps[cursor++]
    const k=newest-(step===255 ? steps[cursor++]+256*steps[cursor++] : step)
    if(k===newest) newest++
    mesh[n++]=ox+corners[0][k]/50
    mesh[n++]=corners[1][k]/50
    mesh[n++]=oz+corners[2][k]/50
    mesh[n++]=material[run]
    // Water has no floor of its own.
    mesh[n]=floor[run]>-9999?floor[run]:ground(mesh[n-4],mesh[n-2])
    n++
  }
  if(cursor!==steps.length) throw Error('Invalid distant mesh length')
  for(let i=0;i<plants;i++){
    const x=ox+treeX[i]/50, z=oz+treeZ[i]/50, k=number[i], turn=k*2.4
    trees.set([x,ground(x,z),z,Math.cos(turn),Math.sin(turn),high[i]/2,k%97/97,kind[i]>2?1:kind[i]>1?3:kind[i]>0?2:k%2],i*8)
  }
  for(let i=0;i<lights;i++) lamps.push([ox+lampX[i]/50,oz+lampZ[i]/50,reach[i]])
  return {mesh,trees,lamps}
}
