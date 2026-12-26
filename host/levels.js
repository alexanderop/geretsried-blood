// How much detail is drawn at which distance. What counts is how many metres one pixel
// covers, so a large screen keeps detail for longer.
import {canvas} from './gpu.js'

export const FOCAL=3.7320508
// Each part fades out while a pixel grows from the first to the second size in metres.
// TRIM is everything thinner than 20 cm, PARTS are eaves, chimneys and lamps (see sorted() in engine.blood).
export const FADES={TRIM:[.2,.4],PARTS:[1,1.7],SMALL:[.18,.3],TREES:[.4,.6],CARS:[.2,.3],PEOPLE:[.06,.09],FRUIT:[.02,.03],HEDGES:[.2,.3],BUSHES:[.2,.3]}
export const NEVER=[1e8,1e9]
// Distance in metres at which a pixel covers that size. The tiny pixels of phones count for less.
export const metres=([from,to])=>{const k=FOCAL*Math.sqrt(canvas.height*canvas.clientHeight)/2;return [from*k,to*k]}

// Distance from the camera to the nearest point of a square of the ground.
export function distanceTo(camera,{x,z,high},reach){
  const beside=(eye,middle)=>Math.max(0,Math.abs(eye-middle)-reach)
  return Math.hypot(beside(camera.eyeX,x),Math.max(0,camera.eyeY-high-20),beside(camera.eyeZ,z))
}
// Several versions of one mesh, finest first. ends says where each hands over to the next.
// Around that distance a copy is in both lists, and the shaders dissolve one into the other.
export function share(batches,ends,rows,camera){
  const limits=[[0,0],...ends,NEVER], lists=batches.map((batch,k)=>{batch.span=[...limits[k],...limits[k+1]];return []})
  for(const all of rows) for(let i=0;i<all.length;i+=8){
    const away=Math.hypot(all[i]-camera.eyeX,all[i+1]-camera.eyeY,all[i+2]-camera.eyeZ)
    // The camera moves up to SLACK metres before standing copies are sorted again.
    for(let k=0;k<batches.length;k++) if(away>=limits[k][0]-SLACK && away<limits[k+1][1]+SLACK) lists[k].push(...all.subarray(i,i+8))
  }
  batches.forEach((batch,k)=>batch.set(new Float32Array(lists[k])))
}
export const SLACK=3
