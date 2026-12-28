// The list of tiles, which version of each is on screen, and how one dissolves into the next.
import {TILE,HALF} from './names.js'
import {gl} from './gpu.js'

const SIDES=[[-1,0],[0,-1],[1,0],[0,1]]
// How long one version of a tile takes to dissolve into another, in seconds.
const TURN=.7

// manifest is tiles.json. soil, base, far and near are the versions of a tile (see versions.js), current is on screen and
// former the one that it replaces, turn how far that is. away is the distance to the camera, look the colours of the ground.
export function listTiles(manifest,terrain){
  const tiles=manifest.map(({at,look,flock})=>{
    const x=at[0]*TILE, z=at[1]*TILE
    return {at,look,flock,x,z,low:terrain.lowest,high:terrain.top(x,z,HALF),soil:null,base:null,far:null,near:null,current:null,former:null,leaving:null,turn:1,seen:true,away:0}
  })
  const byPlace=new Map(tiles.map(tile=>[tile.at.join(),tile])), tileAt=(column,row)=>byPlace.get(column+','+row)
  for(const tile of tiles) tile.beside=SIDES.map(([x,z])=>tileAt(tile.at[0]+x,tile.at[1]+z))
  // Where the map ends, cars drive on over its edge.
  for(const tile of tiles) tile.open=tile.beside.reduce((sides,other,k)=>sides+(other?0:1<<k),0)
  return {tiles,tileAt}
}
// Tells the shaders where the ground is, and which squares of the map have a tile.
export function outlineMap(programs,tiles,terrain,[west,north,east,south]){
  const sheet=new Uint32Array(32)
  for(const {at:[column,row]} of tiles){
    const i=column-Math.round((west+HALF)/TILE), j=row-Math.round((north+HALF)/TILE)
    if(i>31 || j>31) throw Error('The map is wider than 32 tiles')
    sheet[j]|=1<<i
  }
  programs.each(at=>{
    gl.uniform4f(at('grid'),...terrain.grid)
    gl.uniform4f(at('area'),west,north,east-west,south-north)
    gl.uniform1uiv(at('sheet'),sheet)
  })
}

export function discard(version){
  for(const {vao,buffer} of version.meshes){gl.deleteVertexArray(vao);gl.deleteBuffer(buffer)}
  for(const made of [version.photo,version.ground,version.field,version.signs]) if(made) gl.deleteTexture(made)
  for(const one of [...version.plants.flatMap(p=>p.levels),...version.greens ?? [],...version.bushes ?? [],...version.plumes ?? []]) one.free()
  version.gone=true
}
// Takes the detail of a tile away again. It dissolves into the distant version first.
export function clear(tile){
  const old=tile.near
  tile.near=null
  if(tile.current===old || tile.former===old) tile.leaving=old
  else discard(old)
}
// Moves every tile on towards the best version it has. changed is called while one dissolves. Says whether that goes on.
export function turnTiles(tiles,step,calm,changed){
  let busy=false
  for(const tile of tiles){
    if(tile.turn<1){
      tile.turn=calm || !tile.seen?1:Math.min(1,tile.turn+step/TURN)
      changed()
      if(tile.turn===1){
        if(tile.former===tile.leaving && tile.leaving){discard(tile.leaving);tile.leaving=null}
        tile.former=null
      }else busy=true
    }
    const best=tile.near ?? tile.far ?? tile.base
    if(tile.turn===1 && tile.current!==best){
      tile.former=tile.current
      tile.current=best
      tile.turn=0
      busy=true
    }
  }
  return busy
}
// How much of the traffic of a tile is there.
export const presence=tile=>!tile?0:tile.current.timetable?tile.turn:tile.former?.timetable?1-tile.turn:0
