// Everything that stands or moves on the model, as buffers ready to draw.
import {TILE} from './names.js'
import {extent} from './extent.js'
import {load} from './load.js'
import {gl,show,picture,store,layout,plain,batch} from './gpu.js'

const ofKind=(rows,kind)=>{
  const list=[]
  for(let i=0;i<rows.length;i+=8) if(rows[i+7]===kind) list.push(...rows.subarray(i,i+8))
  return new Float32Array(list)
}

export function createWorld(engine,programs,figures){
  const {camera}=engine, tiles=[]
  // Returns a maker, so that every tile can have its own copies of one shared mesh.
  const shape=kind=>{
    const mesh=engine.form(kind), buffer=store(mesh)
    return ()=>batch(()=>layout(buffer,[[0,3,gl.FLOAT,36,0],[1,3,gl.FLOAT,36,12],[2,3,gl.FLOAT,36,24]]),mesh.length/9)
  }
  const prototype=kind=>shape(kind)()
  const filled=(kind,rows)=>{const b=prototype(kind);b.set(rows);return b}

  // Meshes per tree species for close by, further away and far away. Conifers have just one.
  const species=[[22,0,20],[23,1,21],[2],[10]].map(kinds=>kinds.map(shape)), clipped=shape(8), tuft=prototype(24)
  const crates=filled(7,engine.rows('produce')), beds=filled(7,engine.rows('blooms')), wheels=prototype(9)
  // Body style by seed: mostly hatchbacks and estates, some SUVs and vans.
  const styles=[0,1,0,2,1,0,2,3,1,0,2]
  // Four body styles near the lens and four simpler ones further away.
  const cars=[3,4,5,6,13,14,15,16].map(prototype)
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
  // Builds one tile and adds it to the model.
  async function raise(tile,raw){
    raw??=await load(tile.data,true)
    const photo=await picture('ortho',tile.photo,'image/jpeg'), ground=await picture('cover',tile.ground,'image/webp')
    const {mesh,count,plants,hedges,parked}=engine.tile(raw,tile.at), vao=plain(store(mesh))
    const trees=species.map((makers,kind)=>({rows:ofKind(plants,kind),levels:makers.map(make=>make())}))
    const greens=clipped(), bushes=clipped()
    greens.set(ofKind(hedges,0))
    bushes.set(ofKind(hedges,1))
    tiles.push({...tile,raw,photo,ground,count,vao,parked,trees,greens,bushes,x:tile.at[0]*TILE,z:tile.at[1]*TILE})
    seen=null
    measure()
  }
  // Sorts the trees by distance into their meshes, whenever the camera has moved a little.
  let seen=null
  function grow(){
    const at=[camera.eyeX,camera.eyeY,camera.eyeZ]
    if(seen && Math.hypot(...at.map((v,i)=>v-seen[i]))<3) return
    seen=at
    for(const tile of tiles) for(const {rows,levels} of tile.trees){
      const lists=levels.map(()=>[])
      for(let i=0;i<rows.length;i+=8){
        const away=Math.hypot(rows[i]-at[0],rows[i+5]*.6-at[1],rows[i+2]-at[2])
        lists[levels.length===1?0:away<70?0:away<170?1:2].push(...rows.subarray(i,i+8))
      }
      levels.forEach((tree,k)=>tree.set(new Float32Array(lists[k])))
    }
  }
  function park(moving){
    const lists=cars.map(()=>[])
    for(const all of [...tiles.map(t=>t.parked),moving]) for(let i=0;i<all.length;i+=8){
      const far=Math.hypot(all[i]-camera.eyeX,all[i+1]-camera.eyeY,all[i+2]-camera.eyeZ)>75
      lists[styles[Math.floor(all[i+6])%11]+(far?4:0)].push(...all.subarray(i,i+8))
    }
    cars.forEach((car,k)=>car.set(new Float32Array(lists[k])))
  }
  // Moves traffic, people and signals to a point in time.
  function update(time){
    grow()
    park(engine.rows('cars',time))
    const walking=engine.rows('people',time)
    people.forEach((figure,kind)=>figure.set(ofKind(walking,kind)))
    wheels.set(engine.rows('bikes',time))
    const lit=engine.signals(time)
    lenses.count=lit.length/4
    gl.bindBuffer(gl.ARRAY_BUFFER,lensBuffer)
    gl.bufferData(gl.ARRAY_BUFFER,lit,gl.STREAM_DRAW)
  }
  return {tiles,raise,update,lenses,tuft,crates,beds,wheels,cars,people}
}

// Baked figures: static rest pose plus a texture of poses (see tools/people.py).
function readFigures(file){
  const header=new DataView(file), people=[], poseRows=[], widest=4096, poseCount=36
  for(let i=0,at=4,first=0;i<header.getUint32(0,true);i++){
    const vertices=header.getUint32(at,true), indices=header.getUint32(at+4,true)
    at+=8
    const rest=store(new Int16Array(file,at,vertices*4)); at+=vertices*8
    const order=new Uint16Array(file,at,indices); at+=indices*2+(indices%2)*2
    const figure=batch(()=>{
      layout(rest,[[0,4,gl.SHORT,0,0]])
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,order,gl.STATIC_DRAW)
    },vertices)
    people.push(Object.assign(figure,{indices,first}))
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
