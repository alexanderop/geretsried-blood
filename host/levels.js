// How much detail is drawn at which distance. What counts is how many metres one pixel
// covers, so a large screen keeps detail for longer.
import {canvas,coarse} from './gpu.js'

export const FOCAL=3.7320508
// Each part fades out while a pixel grows from the first to the second size in metres.
// TRIM is everything thinner than 20 cm, PARTS are eaves, chimneys and lamps (see sorted() in engine.blood).
// TRAFFIC and CROWD are the last of the cars and people. SWAY is how far the wind moves a tree: beyond that it stands still.
export const FADES={TRIM:[.2,.4],PARTS:[1,1.7],SMALL:[.18,.3],CARS:[.2,.3],PEOPLE:[.06,.09],FRUIT:[.02,.03],HEDGES:[.2,.3],BUSHES:[.2,.3],TRAFFIC:[.75,1],CROWD:[.6,.9],SWAY:[.35,.7],BIRDS:[.25,.4],SMOKE:[.13,.22]}
// Birds are never drawn beyond this many metres, however large the screen is. So there are at most 60 of them.
export const FLIGHT=800
// The versions of a tree, finest first. Each ends where a pixel covers more than until, or at a distance of within metres.
// shade: its shadow comes from the closed crown, which costs far less. distant: tiles without detail have it as well.
// meshes.js says which mesh a species has for each. A species may lack some of them.
export const TREES=[
  {name:'twigs',within:[70,70]},
  {name:'leaves',within:[170,170]},
  {name:'thin',until:[.3,.45],shade:true},
  {name:'sparse',until:[.45,.65],shade:true,distant:true},
  {name:'crown',until:[1.8,2.4],shade:true,distant:true},
  {name:'low',until:[5,8],distant:true}
]
// A tile is loaded in detail once a pixel covers less than the first size there, and removed beyond the second.
export const DETAIL=[1,1.25]
// But never more tiles than this, the nearest first. Another few may stay until they are in the way.
// PHOTOS of them have their photo at full size.
export const MOST=coarse?{tiles:9,spare:1,photos:4}:{tiles:16,spare:2,photos:9}
// Names, by the metres that one point of the page covers where they stand. Each is shown below its size, districts above theirs.
// QUIET: districts step back. MINOR: bus stops and the like. KIND: a second line says what a place is. SIGN: the sign of the shop itself can be read.
export const NAMES={DISTRICTS:.6,QUIET:2,MAIN:2,ALL:.6,MINOR:.3,KIND:.15,SIGN:.045}
// A name that is shown stays until its limit is passed by this factor, so that it does not flicker there.
export const STAYS=1.15
// Ranks from survey/labels.py: main streets and landmarks from here on, minor places below.
export const LANDMARK=70, MINOR_RANK=30
export const mostNames=()=>innerWidth<700?15:40
export const NEVER=[1e8,1e9]
// Distance in metres at which a pixel covers that size. The tiny pixels of phones count for less.
export const metres=([from,to])=>{const k=FOCAL*Math.sqrt(canvas.height*canvas.clientHeight)/2;return [from*k,to*k]}
// Where the versions end, in metres from the camera.
export const treeEnds=()=>new Map(TREES.map(level=>[level,level.within ?? metres(level.until)]))
export const carEnds=()=>[[75,75],metres(FADES.CARS),metres(FADES.TRAFFIC)]

export const birdEnds=()=>[metres(FADES.BIRDS).map((away,k)=>Math.min(away,[FLIGHT*.75,FLIGHT][k]))]

// Distance from a point to the nearest part of a square of the ground.
export function distanceTo([x,y,z],tile,reach){
  const beside=(eye,middle)=>Math.max(0,Math.abs(eye-middle)-reach)
  return Math.hypot(beside(x,tile.x),Math.max(0,y-tile.high-20),beside(z,tile.z))
}
const farthest=([x,y,z],tile,reach)=>Math.hypot(Math.abs(x-tile.x)+reach,Math.max(Math.abs(y-tile.low),Math.abs(y-tile.high-40)),Math.abs(z-tile.z)+reach)

// A list of rows that is filled again and again without leaving garbage.
export class Pile{
  data=new Float32Array(64*8)
  size=0
  // part is how much of a car or person is there while its tile comes or goes. model.frag reads it from the fraction.
  add(rows,i,part=1){
    if(this.size===this.data.length){const old=this.data;this.data=new Float32Array(old.length*2);this.data.set(old)}
    for(let k=0;k<8;k++) this.data[this.size+k]=rows[i+k]
    if(part<1) this.data[this.size+7]+=(1-part)*.45
    this.size+=8
  }
  get list(){return this.data.subarray(0,this.size)}
}
// One for each version, as many as the mesh with the most of them has.
const piles=[]
// Several versions of one mesh, finest first. ends says where each hands over to the next.
// Around that distance a copy is in both lists, and the shaders dissolve one into the other.
// put(sort) receives a function that sorts one row by its distance. slack is how far the camera may move before that is done again.
export function share(batches,ends,eye,put,slack=SLACK){
  const steps=[[0,0],...ends], [x,y,z]=eye
  while(piles.length<batches.length) piles.push(new Pile)
  piles.forEach(pile=>{pile.size=0})
  put((rows,i,part)=>{
    const away=Math.hypot(rows[i]-x,rows[i+1]-y,rows[i+2]-z)
    for(let k=0;k<batches.length;k++) if(away>=steps[k][0]-slack && away<steps[k+1][1]+slack) piles[k].add(rows,i,part)
  })
  batches.forEach((batch,k)=>{
    batch.span=[...steps[k],...steps[k+1]]
    batch.set(piles[k].list)
  })
}
// The same for rows that stand on one tile. If all of them fall to one version, that is only done once.
export function shareTile(batches,ends,eye,rows,tile,reach){
  const steps=[[0,0],...ends], low=distanceTo(eye,tile,reach)-SLACK, high=farthest(eye,tile,reach)+SLACK
  let whole=batches.findIndex((_,k)=>low>=steps[k][1] && high<steps[k+1][0])
  if(low>=steps[batches.length][1]) whole=-2
  if(whole===-1){
    share(batches,ends,eye,everyRow(rows))
    batches.whole=null
    return
  }
  batches.forEach((batch,k)=>{batch.span=[...steps[k],...steps[k+1]]})
  if(batches.whole===whole) return
  batches.whole=whole
  batches.forEach((batch,k)=>batch.set(k===whole?rows:rows.subarray(0,0)))
}
export const SLACK=3
// All rows of a list, for put above.
export const everyRow=(rows,size=rows.length)=>sort=>{for(let i=0;i<size;i+=8) sort(rows,i)}
