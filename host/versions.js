// Builds the versions of a tile from its files. Each is a list of meshes with a photo and a ground map, and what grows
// there. ends says where the coarse, middle and fine part of a mesh stop.
import {gl,store,plain,raster,decoded,upload} from './gpu.js'
import {Pile} from './levels.js'
import {discard} from './tiles.js'
import {photoLevel} from './sharpness.js'

const make=makers=>makers.map(one=>one())
const ofKind=(rows,kind)=>{
  const pile=new Pile
  for(let i=0;i<rows.length;i+=8) if(rows[i+7]===kind) pile.add(rows,i)
  return pile.list.slice()
}
// kinds are the versions of each species in meshes.js.
const flora=(rows,kinds)=>kinds.map((versions,kind)=>({rows:ofKind(rows,kind),versions})).filter(one=>one.rows.length)
  .map(({rows,versions})=>({rows,stages:versions.map(v=>v.level),levels:versions.map(v=>v.make())}))

// changed is called when a tile has a new version.
export function createVersions({tiles,tileAt,crew,chores,light,meshes,changed}){
  const {chore,deliver,develop}=chores, blank=raster('cover',gl.RGBA,gl.RGBA,1,1,new Uint8Array(4))
  // The bare ground of all tiles, in the average colours of their photos.
  async function lay(){
    const places=tiles.map(({at,beside:[w,n,e,s]})=>[at,(e?0:1)+(s?0:2)+(w?0:4)+(n?0:8)]), grounds=await crew.ground(places)
    tiles.forEach((tile,i)=>{
      const colours=Uint8Array.from(atob(tile.look),c=>c.charCodeAt(0)), buffer=store(grounds[i]), count=grounds[i].length/5
      tile.soil={vao:plain(buffer),ends:[count,count,count]}
      tile.current=tile.base={meshes:[tile.soil],photo:raster('ortho',gl.RGB,gl.RGB,8,8,colours),ground:blank,shrunk:[3,0],plants:[]}
    })
  }
  async function raiseFar(tile,[file,picture],signal){
    const {mesh,plants,glow}=await crew.far(file,tile.at), made=await deliver(mesh), count=mesh.length/5
    const photo=await develop('ortho',new Blob([picture],{type:'image/webp'}))
    signal.throwIfAborted()
    tile.file=file
    tile.far={meshes:[tile.soil,{...made,ends:[count,count,count]}],photo,ground:blank,shrunk:[3,0],plants:flora(plants,meshes.distant)}
    light.brighten(tile,glow)
    changed()
  }
  async function raiseNear(tile,[raw,timetable,photo,ground,signs],signal){
    const files=[new Blob([photo],{type:'image/jpeg'}),new Blob([ground],{type:'image/webp'})]
    const {mesh,ends,light:field,plants,hedges,parked,smoke}=await crew.tile(raw,tile.at)
    const version={meshes:[],files,shrunk:photoLevel(tile),light:field,parked,timetable:new Float32Array(timetable),plants:[]}
    try{
      signal.throwIfAborted()
      version.meshes=[{...await deliver(mesh),ends}]
      signal.throwIfAborted()
      version.photo=await develop('ortho',files[0],version.shrunk[0])
      version.ground=await develop('cover',files[1],version.shrunk[1])
      if(signs){const image=await decoded(signs,'image/svg+xml');version.signs=await chore(image.width*image.height*4,()=>upload('laeden',image))}
      signal.throwIfAborted()
    }catch(err){discard(version);throw err}
    version.plants=flora(plants,meshes.species)
    version.greens=make(meshes.hedges)
    version.bushes=make(meshes.bushes)
    version.plumes=make(meshes.smoke)
    version.smoke=smoke
    version.clipped=ofKind(hedges,0)
    version.shrubs=ofKind(hedges,1)
    tile.near=version
    for(let i=-1;i<2;i++) for(let j=-1;j<2;j++){
      const other=i || j?tileAt(tile.at[0]+i,tile.at[1]+j):null
      if(other?.near){light.blend(tile,other);light.shine(other.near)}
    }
    light.shine(version)
    changed()
  }
  return {lay,raiseFar,raiseNear}
}
