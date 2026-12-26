// Everything that stands or moves on the model, as buffers ready to draw.
import {TILE} from './names.js'
import {extent} from './extent.js'
import {load} from './load.js'
import {canvas,gl,show,upload,store,layout,plain,batch} from './gpu.js'
import {FADES,NEVER,SLACK,metres,share,distanceTo} from './levels.js'

const ofKind=(rows,kind)=>{
  const list=[]
  for(let i=0;i<rows.length;i+=8) if(rows[i+7]===kind) list.push(...rows.subarray(i,i+8))
  return new Float32Array(list)
}

// request asks for a frame when a sharper photo has arrived.
export function createWorld(engine,programs,figures,terrain,request){
  const {camera}=engine, tiles=[]
  programs.each(at=>gl.uniform4f(at('grid'),...terrain.grid))
  // Returns a maker, so that every tile can have its own copies of one shared mesh.
  const shape=kind=>{
    const mesh=engine.form(kind), buffer=store(mesh)
    return ()=>batch(()=>layout(buffer,[[0,3,gl.FLOAT,36,0],[1,3,gl.FLOAT,36,12],[2,3,gl.FLOAT,36,24]]),mesh.length/9)
  }
  const prototype=kind=>shape(kind)()

  // Meshes per tree species for close by, further away, far away and the overview. Conifers have fewer.
  const species=[[22,0,20,25],[23,1,21,26],[2,27],[10,28]].map(kinds=>kinds.map(shape)), clipped=[8,29].map(shape), tuft=prototype(24)
  const crates=[7,34].map(prototype), beds=[7,34].map(prototype), wheels=[prototype(9)]
  const produce=engine.rows('produce'), blooms=engine.rows('blooms')
  // Body style by seed: mostly hatchbacks and estates, some SUVs and vans.
  const styles=[0,1,0,2,1,0,2,3,1,0,2]
  // Four body styles near the lens and simpler ones further away and in the overview.
  const cars=[0,1,2,3].map(style=>[3,13,30].map(kind=>prototype(kind+style)))
  const lensBuffer=gl.createBuffer(), lenses={vao:plain(lensBuffer),count:0}
  const people=readFigures(figures), baked=gl.createTexture()

  // Lamp light, contact shade, roof heights and the limits of the camera for all loaded tiles.
  function measure(){
    const [west,north,east,south]=extent(tiles)
    const {wide,deep,cells}=engine.bake(tiles.map(t=>t.raw),[west,north,east,south])
    show('field',baked)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,wide,deep,0,gl.RG,gl.UNSIGNED_BYTE,cells)
    for(const side of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,side,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    gl.activeTexture(gl.TEXTURE0)
    programs.each(at=>gl.uniform4f(at('area'),west,north,east-west,south-north))
  }
  // Puts the photo and the ground map on the graphics card, halved a number of times.
  async function develop(tile,shrunk){
    const [photo,ground]=await Promise.all(tile.files.map(async file=>{
      const whole=await createImageBitmap(file,{premultiplyAlpha:'none'})
      if(!shrunk) return whole
      const small=await createImageBitmap(whole,{resizeWidth:whole.width>>shrunk,resizeHeight:whole.height>>shrunk,resizeQuality:'high',premultiplyAlpha:'none'})
      whole.close()
      return small
    }))
    for(const old of [tile.photo,tile.ground]) if(old) gl.deleteTexture(old)
    Object.assign(tile,{photo:upload('ortho',photo),ground:upload('cover',ground),shrunk})
    photo.close()
    ground.close()
  }
  // Swaps a photo for a smaller or larger one well before the difference could be seen.
  function focus(tile){
    if(tile.busy) return
    const away=distanceTo(camera,tile,TILE/2), within=(fade,size)=>away<metres(fade)[1]*(tile.shrunk<=size?1.6:1.25)
    const wanted=within(FADES.TRIM,0)?0:within(FADES.PARTS,1)?1:3
    if(wanted===tile.shrunk) return
    tile.busy=true
    // After a failure the tile stays busy and keeps the photo it has.
    develop(tile,wanted).then(()=>{tile.busy=false;request()},err=>console.warn('The photo of map tile '+tile.at+' stays as it is.',err))
  }
  // Builds one tile and adds it to the model.
  async function raise({at,data,photo,ground},raw){
    raw??=await load(data,true)
    const files=await Promise.all([[photo,'image/jpeg'],[ground,'image/webp']].map(async([file,type])=>new Blob([await load(file,true)],{type})))
    const tile={at,raw,files,x:at[0]*TILE,z:at[1]*TILE}
    tile.low=terrain.lowest
    tile.high=terrain.top(tile.x,tile.z,TILE/2)
    await develop(tile,1)
    const {mesh,ends,plants,hedges,parked}=engine.tile(raw,at), make=makers=>makers.map(one=>one())
    Object.assign(tile,{ends,parked,vao:plain(store(mesh)),greens:make(clipped),bushes:[clipped[0]()],
      trees:species.map((makers,kind)=>({rows:ofKind(plants,kind),levels:make(makers)})),
      clipped:ofKind(hedges,0),shrubs:ofKind(hedges,1)})
    tiles.push(tile)
    seen=null
    measure()
  }
  // Sorts everything that stands still by distance, whenever the camera has moved a little.
  let seen=null
  function grow(){
    const at=[camera.eyeX,camera.eyeY,camera.eyeZ,canvas.height*1e3]
    if(seen && Math.hypot(...at.map((v,i)=>v-seen[i]))<SLACK) return
    seen=at
    const {TREES,HEDGES,BUSHES,SMALL,FRUIT}=FADES
    for(const tile of tiles){
      for(const {rows,levels} of tile.trees) share(levels,[...[[70,70],[170,170]].slice(0,levels.length-2),metres(TREES),NEVER],[rows],camera)
      share(tile.greens,[metres(HEDGES),NEVER],[tile.clipped],camera)
      share(tile.bushes,[metres(BUSHES)],[tile.shrubs],camera)
    }
    share(crates,[metres(FRUIT),metres(SMALL)],[produce],camera)
    share(beds,[metres(FRUIT),metres(SMALL)],[blooms],camera)
  }
  function park(moving){
    const lists=cars.map(()=>[])
    for(const all of [...tiles.map(t=>t.parked),moving]) for(let i=0;i<all.length;i+=8) lists[styles[Math.floor(all[i+6])%11]].push(...all.subarray(i,i+8))
    cars.forEach((levels,style)=>share(levels,[[75,75],metres(FADES.CARS),NEVER],[new Float32Array(lists[style])],camera))
  }
  // Moves traffic, people and signals to a point in time.
  function update(time){
    tiles.forEach(focus)
    grow()
    park(engine.rows('cars',time))
    const walking=engine.rows('people',time)
    people.forEach((levels,kind)=>share(levels,[metres(FADES.PEOPLE),NEVER],[ofKind(walking,kind)],camera))
    share(wheels,[metres(FADES.SMALL)],[engine.rows('bikes',time)],camera)
    const lit=engine.signals(time)
    lenses.count=lit.length/5
    gl.bindBuffer(gl.ARRAY_BUFFER,lensBuffer)
    gl.bufferData(gl.ARRAY_BUFFER,lit,gl.STREAM_DRAW)
  }
  return {tiles,raise,update,lenses,tuft,crates,beds,wheels,cars,people}
}

// The same figure with far fewer triangles: corners within a hand's width become one.
function coarser(rest,order){
  const first=new Map, corner=i=>{
    const key=[0,1,2].map(k=>Math.round(rest[i*4+k]/110)).join()
    if(!first.has(key)) first.set(key,i)
    return first.get(key)
  }
  const kept=[]
  for(let i=0;i<order.length;i+=3){
    const [a,b,c]=[0,1,2].map(k=>corner(order[i+k]))
    if(a!==b && b!==c && c!==a) kept.push(a,b,c)
  }
  return new Uint16Array(kept)
}
// Baked figures: static rest pose plus a texture of poses (see tools/people.py).
function readFigures(file){
  const header=new DataView(file), people=[], poseRows=[], widest=4096, poseCount=36
  for(let i=0,at=4,first=0;i<header.getUint32(0,true);i++){
    const vertices=header.getUint32(at,true), indices=header.getUint32(at+4,true)
    at+=8
    const corners=new Int16Array(file,at,vertices*4), rest=store(corners); at+=vertices*8
    const order=new Uint16Array(file,at,indices); at+=indices*2+(indices%2)*2
    people.push([order,coarser(corners,order)].map(list=>Object.assign(batch(()=>{
      layout(rest,[[0,4,gl.SHORT,0,0]])
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,list,gl.STATIC_DRAW)
    },vertices),{indices:list.length,first})))
    poseRows.push([first,vertices,new Int16Array(file,at,vertices*4*poseCount)])
    at+=vertices*8*poseCount
    first+=poseCount
  }
  show('poses',gl.createTexture())
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16I,widest,poseRows.length*poseCount)
  for(const [first,vertices,poses] of poseRows) gl.texSubImage2D(gl.TEXTURE_2D,0,0,first,vertices,poseCount,gl.RGBA_INTEGER,gl.SHORT,poses)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
  gl.activeTexture(gl.TEXTURE0)
  return people
}
