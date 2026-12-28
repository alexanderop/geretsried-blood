// Plants, parked cars and market goods: sorted by distance whenever the camera has moved a little.
import {HALF} from './names.js'
import {canvas} from './gpu.js'
import {FADES,NEVER,SLACK,metres,share,shareTile,everyRow,treeEnds,carEnds} from './levels.js'
import {styleOf} from './meshes.js'
import {presence} from './tiles.js'

export function createStill({engine,tiles,meshes}){
  const {crates,beds,parked}=meshes, produce=engine.rows('produce'), blooms=engine.rows('blooms')
  // Where the camera was the last time.
  let seen=null
  function grow(eye){
    const at=[...eye,canvas.height*1e3]
    if(seen && Math.hypot(...at.map((v,i)=>v-seen[i]))<SLACK) return
    seen=at
    const trees=treeEnds(), hedges=[metres(FADES.HEDGES),NEVER], bushes=[metres(FADES.BUSHES)], smoke=[metres(FADES.SMOKE)], goods=[metres(FADES.FRUIT),metres(FADES.SMALL)]
    for(const tile of tiles) for(const version of [tile.current,tile.former]){
      if(!version) continue
      for(const {rows,stages,levels} of version.plants) shareTile(levels,stages.map(level=>trees.get(level)),eye,rows,tile,HALF)
      if(!version.timetable) continue
      shareTile(version.greens,hedges,eye,version.clipped,tile,HALF)
      shareTile(version.bushes,bushes,eye,version.shrubs,tile,HALF)
      shareTile(version.plumes,smoke,eye,version.smoke,tile,HALF)
    }
    parked.forEach((levels,style)=>share(levels,carEnds(),eye,sort=>{
      for(const tile of tiles) for(const version of [tile.current,tile.former]) if(version?.parked){
        const part=presence(tile), rows=version.parked
        for(let i=0;i<rows.length;i+=8) if(styleOf(rows,i)===style) sort(rows,i,part)
      }
    }))
    share(crates,goods,eye,everyRow(produce))
    share(beds,goods,eye,everyRow(blooms))
  }
  // changed makes the next frame sort again.
  return {grow,changed(){seen=null}}
}
