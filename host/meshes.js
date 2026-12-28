// The meshes of which many copies are drawn. Several versions of one thing are listed from fine to coarse.
import {FORMS,SHUTTLE} from './names.js'
import {gl,store,layout,batch} from './gpu.js'
import {TREES} from './levels.js'

// Mesh of each version in TREES. The order is that of the last number in the rows of plants() in engine/models.blood:
// two broadleaf trees, spruce and pine.
const SPECIES=[
  ...[0,1].map(k=>({twigs:FORMS.broadleaf_twigs+k,leaves:FORMS.broadleaf+k,thin:FORMS.broadleaf_thin+k,sparse:FORMS.broadleaf_sparse+k,crown:FORMS.broadleaf_crown+k,low:FORMS.broadleaf_low+k})),
  {leaves:FORMS.spruce,thin:FORMS.spruce,sparse:FORMS.spruce_sparse,crown:FORMS.spruce_crown,low:FORMS.spruce_low},
  {leaves:FORMS.pine,thin:FORMS.pine,sparse:FORMS.pine_sparse,crown:FORMS.pine_crown,low:FORMS.pine_low}
]
// Body style by seed: mostly hatchbacks and estates, some SUVs and vans.
const STYLES=[0,1,0,2,1,0,2,3,1,0,2]
export const styleOf=(rows,i)=>rows[i+6]===SHUTTLE?3:STYLES[Math.floor(rows[i+6])%STYLES.length]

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
  const hedges=[FORMS.hedge,FORMS.hedge_sparse].map(kind=>shape(kind))
  // Four body styles near the lens and simpler ones further away. Parked cars have their own copies, which rarely change.
  const bodies=[0,1,2,3].map(style=>{const plainest=form(FORMS.car_far+style);return [FORMS.car,FORMS.car_middle,FORMS.car_far].map((kind,k)=>shape(kind+style,k===1?plainest:null))})
  // Buses have the same three versions.
  const plain=form(FORMS.bus+2), buses=[0,1,2].map(k=>shape(FORMS.bus+k,k===1?plain:null))
  const fruit=()=>[FORMS.fruit,FORMS.fruit_far].map(prototype)
  return {
    // Makers for the copies of one tile. Tiles without detail only have the last versions of each tree.
    species,distant:species.map(versions=>versions.filter(({level})=>level.distant)),hedges,bushes:hedges.slice(0,1),smoke:[shape(FORMS.smoke)],
    // Shared by the whole map.
    props:Array.from({length:FORMS.swing-FORMS.bag+1},(_,i)=>[prototype(FORMS.bag+i)]),
    birds:[prototype(FORMS.bird)],
    tuft:prototype(FORMS.tuft),crates:fruit(),beds:fruit(),wheels:[prototype(FORMS.bicycle)],cars:bodies.map(make),buses:make(buses),parked:bodies.map(make)
  }
}
