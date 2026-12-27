// Everything that stands or moves on the model, as buffers ready to draw. Tiles near the camera have all
// their detail and traffic, the others a distant version. See stream.js for when they are loaded.
import {createChores} from './chores.js'
import {readFigures} from './figures.js'
import {createLight} from './light.js'
import {createMeshes} from './meshes.js'
import {createMoving} from './moving.js'
import {createFocus} from './sharpness.js'
import {createRoofs} from './roofs.js'
import {createStill} from './still.js'
import {listTiles,outlineMap,turnTiles,clear} from './tiles.js'
import {createVersions} from './versions.js'

// manifest is tiles.json, bounds the edges of the whole map. request asks for a frame.
export function createWorld({engine,crew,programs,figures,terrain,manifest,bounds,request,calm}){
  const {camera}=engine, {tiles,tileAt}=listTiles(manifest,terrain)
  outlineMap(programs,tiles,terrain,bounds)
  const meshes=createMeshes(engine), people=readFigures(figures), light=createLight(bounds), chores=createChores(crew,request)
  const {grow,changed}=createStill({engine,tiles,meshes}), {drive,lenses}=createMoving({engine,tiles,meshes,people})
  const {lay,raiseFar,raiseNear}=createVersions({tiles,tileAt,crew,chores,light,meshes,changed})
  const {focus,focusing}=createFocus(camera,chores.develop,request), shelter=createRoofs({engine,crew,tileAt,request})
  // One frame: step is the time since the last one, time that of the traffic. Says whether another frame is needed.
  function update(time,step){
    const eye=[camera.eyeX,camera.eyeY,camera.eyeZ]
    chores.work()
    const busy=turnTiles(tiles,step,calm,changed)
    tiles.forEach(focus)
    shelter()
    grow(eye)
    drive(time,eye)
    return busy || chores.waiting()
  }
  const tuning=()=>focusing() || chores.waiting() || tiles.some(tile=>tile.turn<1)
  // meshes and people are what renderer.js draws, besides the versions of the tiles.
  return {tiles,lay,raiseFar,raiseNear,clear,update,work:chores.work,tuning,meshes,people,lenses}
}
