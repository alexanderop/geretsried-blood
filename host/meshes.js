// The meshes of which many copies are drawn. Several versions of one thing are listed from fine to coarse.
import {gl,store,layout,batch} from './gpu.js'
import {TREES} from './levels.js'

// Mesh of each version in TREES. The order is that of the last number in the rows of plants() in engine/models.blood:
// two broadleaf trees, spruce and pine.
const SPECIES=[
  {twigs:22,leaves:0,thin:20,sparse:25,crown:35,low:39},
  {twigs:23,leaves:1,thin:21,sparse:26,crown:36,low:40},
  {leaves:2,thin:2,sparse:27,crown:37,low:41},
  {leaves:10,thin:10,sparse:28,crown:38,low:42}
]
// Body style by seed: mostly hatchbacks and estates, some SUVs and vans.
const STYLES=[0,1,0,2,1,0,2,3,1,0,2]
export const styleOf=(rows,i)=>STYLES[Math.floor(rows[i+6])%STYLES.length]

export function createMeshes(engine){
  // Returns a maker, so that every tile can have its own copies of one shared mesh.
  const form=kind=>{
    const mesh=engine.form(kind), buffer=store(mesh)
    return {mesh:()=>layout(buffer,[[0,3,gl.FLOAT,36,0],[1,3,gl.FLOAT,36,12],[2,3,gl.FLOAT,36,24]]),vertices:mesh.length/9}
  }
  const shape=(kind,caster)=>{const {mesh,vertices}=form(kind);return ()=>batch(mesh,vertices,caster)}
  const prototype=kind=>shape(kind)(), make=makers=>makers.map(one=>one())
  const species=SPECIES.map(kinds=>{
    const crown=form(kinds.crown)
    return TREES.filter(level=>level.name in kinds).map(level=>({level,make:shape(kinds[level.name],level.shade?crown:null)}))
  })
  const hedges=[8,29].map(kind=>shape(kind))
  // Four body styles near the lens and simpler ones further away. Parked cars have their own copies, which rarely change.
  const bodies=[0,1,2,3].map(style=>{const plainest=form(30+style);return [3,13,30].map((kind,k)=>shape(kind+style,k===1?plainest:null))})
  return {
    // Makers for the copies of one tile. Tiles without detail only have the last versions of each tree.
    species,distant:species.map(versions=>versions.filter(({level})=>level.distant)),hedges,bushes:hedges.slice(0,1),
    // Shared by the whole map.
    tuft:prototype(24),crates:[7,34].map(prototype),beds:[7,34].map(prototype),wheels:[prototype(9)],cars:bodies.map(make),parked:bodies.map(make)
  }
}
