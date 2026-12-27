// Everything that stands or moves on the model, as buffers ready to draw. Tiles near the camera have all
// their detail and traffic, the others a distant version. See stream.js for when they are loaded.
import {TILE} from './names.js'
import {GLOW,LIGHT} from './mason.js'
import {canvas,gl,show,paper,store,layout,plain,batch,decoded,upload} from './gpu.js'
import {FADES,NEVER,SLACK,Pile,metres,share,shareTile,distanceTo} from './levels.js'

const HALF=TILE/2, SIDES=[[-1,0],[0,-1],[1,0],[0,1]]
// How long one version of a tile takes to dissolve into another, in seconds.
const TURN=.7
// Bytes that may go to the graphics card in one frame.
const LOAD=3e6
const ofKind=(rows,kind)=>{
  const pile=new Pile
  for(let i=0;i<rows.length;i+=8) if(rows[i+7]===kind) pile.add(rows,i)
  return pile.list.slice()
}

// tiles are the entries of tiles.json, bounds the edges of the whole map. request asks for a frame.
export function createWorld({engine,crew,programs,figures,terrain,manifest,bounds,request,calm}){
  const {camera}=engine, [west,north,east,south]=bounds
  const tiles=manifest.map(entry=>{
    const x=entry.at[0]*TILE, z=entry.at[1]*TILE
    return {at:entry.at,look:entry.look,x,z,low:terrain.lowest,high:terrain.top(x,z,HALF),soil:null,far:null,near:null,current:null,former:null,turn:1,seen:true,away:0}
  })
  const byPlace=new Map(tiles.map(tile=>[tile.at.join(),tile])), beside=(tile,[x,z])=>byPlace.get((tile.at[0]+x)+','+(tile.at[1]+z))
  for(const tile of tiles) tile.beside=SIDES.map(side=>beside(tile,side))
  // Where the map ends, cars drive on over its edge.
  for(const tile of tiles) tile.open=tile.beside.reduce((sides,other,k)=>sides+(other?0:1<<k),0)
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
  // Returns a maker, so that every tile can have its own copies of one shared mesh.
  const form=kind=>{
    const mesh=engine.form(kind), buffer=store(mesh)
    return {mesh:()=>layout(buffer,[[0,3,gl.FLOAT,36,0],[1,3,gl.FLOAT,36,12],[2,3,gl.FLOAT,36,24]]),vertices:mesh.length/9}
  }
  const shape=(kind,caster)=>{const {mesh,vertices}=form(kind);return ()=>batch(mesh,vertices,caster)}
  const prototype=kind=>shape(kind)(), make=makers=>makers.map(one=>one())

  // Meshes per tree species for close by, further away and far away. Conifers have fewer. The distant version of
  // a tile only has the last three. From the middle on a closed crown throws the shadows.
  const species=[[22,0,20,25,35,39],[23,1,21,26,36,40],[2,2,27,37,41],[10,10,28,38,42]].map(kinds=>{
    const crown=form(kinds.at(-2)), last=kinds.length-1
    return kinds.map((kind,k)=>shape(kind,k>=last-3 && k<last?crown:null))
  }), distant=species.map(makers=>makers.slice(-3))
  const clipped=[8,29].map(kind=>shape(kind)), tuft=prototype(24)
  const crates=[7,34].map(prototype), beds=[7,34].map(prototype), wheels=[prototype(9)]
  const produce=engine.rows('produce'), blooms=engine.rows('blooms')
  // Body style by seed: mostly hatchbacks and estates, some SUVs and vans.
  const styles=[0,1,0,2,1,0,2,3,1,0,2], styleOf=(rows,i)=>styles[Math.floor(rows[i+6])%11]
  // Four body styles near the lens and simpler ones further away. Parked cars have their own copies, which rarely change.
  const bodies=[0,1,2,3].map(style=>{const plain=form(30+style);return [3,13,30].map((kind,k)=>shape(kind+style,k===1?plain:null))}), cars=bodies.map(make), parked=bodies.map(make)
  const lensBuffer=gl.createBuffer(), lenses={vao:plain(lensBuffer),count:0}
  const people=readFigures(figures)

  // ---- Light on the ground ----
  const texture=(unit,format,type,wide,deep,data)=>{
    const made=gl.createTexture()
    show(unit,made)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1)
    gl.texImage2D(gl.TEXTURE_2D,0,format,wide,deep,0,type,gl.UNSIGNED_BYTE,data)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,4)
    for(const side of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,side,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    gl.activeTexture(gl.TEXTURE0)
    return made
  }
  const glowWide=(east-west)/TILE*GLOW.cells, glowDeep=(south-north)/TILE*GLOW.cells, glow=new Uint8Array(glowWide*glowDeep*2)
  const glowing=texture('glow',gl.RG8,gl.RG,glowWide,glowDeep,glow), blank=texture('cover',gl.RGBA,gl.RGBA,1,1,new Uint8Array(4))
  show('glow',glowing)
  gl.activeTexture(gl.TEXTURE0)
  // Adds the light of one tile to the coarse picture of the whole map.
  function brighten(tile,light){
    const side=GLOW.cells+2*GLOW.rim, left=(tile.x-HALF-west)/TILE*GLOW.cells-GLOW.rim, top=(tile.z-HALF-north)/TILE*GLOW.cells-GLOW.rim
    const from=Math.max(0,left), to=Math.min(glowWide,left+side), first=Math.max(0,top), last=Math.min(glowDeep,top+side), patch=new Uint8Array((to-from)*(last-first)*2)
    let n=0
    for(let j=first;j<last;j++) for(let i=from;i<to;i++) for(let c=0;c<2;c++){
      const k=(j*glowWide+i)*2+c
      patch[n++]=glow[k]=Math.max(glow[k],light[((j-top)*side+i-left)*2+c])
    }
    show('glow',glowing)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1)
    gl.texSubImage2D(gl.TEXTURE_2D,0,from,first,to-from,last-first,gl.RG,gl.UNSIGNED_BYTE,patch)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,4)
    gl.activeTexture(gl.TEXTURE0)
  }
  // Lamps, trees and walls beside a border also count on the other side: both fields get the brighter value where they overlap.
  const side=LIGHT.cells+2*LIGHT.rim
  function blend(a,b){
    const dx=(b.at[0]-a.at[0])*LIGHT.cells, dz=(b.at[1]-a.at[1])*LIGHT.cells, one=a.near.light, two=b.near.light
    for(let j=Math.max(0,dz);j<Math.min(side,side+dz);j++) for(let i=Math.max(0,dx)*2;i<Math.min(side,side+dx)*2;i++){
      const k=j*side*2+i, m=(j-dz)*side*2+i-dx*2
      if(one[k]>two[m]) two[m]=one[k];else one[k]=two[m]
    }
  }
  function shine(version){
    if(version.field) gl.deleteTexture(version.field)
    version.field=texture('field',gl.RG8,gl.RG,side,side,version.light)
  }

  // ---- Work that is spread over the frames ----
  const chores=[]
  // Runs a piece of work in one of the next frames. weight is the number of bytes it moves.
  const chore=(weight,run)=>new Promise((yes,no)=>{chores.push({weight,run,yes,no});request()})
  function work(){
    for(let done=0;chores.length && (!done || done+chores[0].weight<=LOAD);){
      const {weight,run,yes,no}=chores.shift()
      done+=weight
      try{yes(run())}catch(err){no(err)}
    }
  }
  async function deliver(mesh){
    const buffer=gl.createBuffer(), step=LOAD/4
    for(let from=0;from<mesh.length || !from;from+=step) await chore(Math.min(step,mesh.length-from)*4,()=>{
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
      if(!from) gl.bufferData(gl.ARRAY_BUFFER,mesh.byteLength,gl.STATIC_DRAW)
      gl.bufferSubData(gl.ARRAY_BUFFER,from*4,mesh,from,Math.min(step,mesh.length-from))
    })
    return {buffer,vao:plain(buffer)}
  }
  // Puts a picture on the graphics card, halved a number of times.
  async function develop(unit,file,halved=0){
    const {width,height,data}=await crew.photo(file,halved), rows=Math.max(1,Math.floor(LOAD/2/width/4))
    let made
    for(let from=0;from<height;from+=rows){
      const count=Math.min(rows,height-from), piece=data.subarray(from*width*4,(from+count)*width*4)
      await chore(piece.length,()=>{
        made??=paper(unit,width,height)
        show(unit,made)
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,from,width,count,gl.RGBA,gl.UNSIGNED_BYTE,piece)
        if(from+count===height) gl.generateMipmap(gl.TEXTURE_2D)
        gl.activeTexture(gl.TEXTURE0)
      })
    }
    return made
  }

  // ---- Versions of a tile ----
  // Each is a list of meshes with a photo and a ground map, and what grows there. ends says where the coarse, middle and fine part of a mesh stop.
  const flora=(rows,kinds)=>kinds.map((makers,kind)=>({rows:ofKind(rows,kind),makers})).filter(one=>one.rows.length).map(({rows,makers})=>({rows,levels:make(makers)}))
  // The bare ground of all tiles, in the average colours of their photos.
  async function lay(){
    const places=tiles.map(({at,beside:[w,n,e,s]})=>[at,(e?0:1)+(s?0:2)+(w?0:4)+(n?0:8)]), grounds=await crew.ground(places)
    tiles.forEach((tile,i)=>{
      const colours=Uint8Array.from(atob(tile.look),c=>c.charCodeAt(0)), buffer=store(grounds[i]), count=grounds[i].length/5
      tile.soil={vao:plain(buffer),ends:[count,count,count]}
      tile.current=tile.base={meshes:[tile.soil],photo:texture('ortho',gl.RGB,gl.RGB,8,8,colours),ground:blank,shrunk:[3,0],plants:[]}
    })
  }
  async function raiseFar(tile,[file,picture],signal){
    const {mesh,plants,glow:light}=await crew.far(file,tile.at), made=await deliver(mesh), count=mesh.length/5
    const photo=await develop('ortho',new Blob([picture],{type:'image/webp'}))
    signal.throwIfAborted()
    tile.file=file
    tile.far={meshes:[tile.soil,{...made,ends:[count,count,count]}],photo,ground:blank,shrunk:[3,0],plants:flora(plants,distant)}
    brighten(tile,light)
    seen=null
  }
  async function raiseNear(tile,[raw,timetable,photo,ground,signs],signal){
    const files=[new Blob([photo],{type:'image/jpeg'}),new Blob([ground],{type:'image/webp'})]
    const {mesh,ends,light,plants,hedges,parked:cars}=await crew.tile(raw,tile.at)
    const version={meshes:[],files,shrunk:levelOf(tile),light,parked:cars,timetable:new Float32Array(timetable),plants:[]}
    try{
      signal.throwIfAborted()
      version.meshes=[{...await deliver(mesh),ends}]
      signal.throwIfAborted()
      version.photo=await develop('ortho',files[0],version.shrunk[0])
      version.ground=await develop('cover',files[1],version.shrunk[1])
      if(signs){const image=await decoded(signs,'image/svg+xml');version.signs=await chore(image.width*image.height*4,()=>upload('laeden',image))}
      signal.throwIfAborted()
    }catch(err){discard(version);throw err}
    version.plants=flora(plants,species)
    version.greens=make(clipped)
    version.bushes=[clipped[0]()]
    version.clipped=ofKind(hedges,0)
    version.shrubs=ofKind(hedges,1)
    tile.near=version
    for(let i=-1;i<2;i++) for(let j=-1;j<2;j++){
      const other=i || j?beside(tile,[i,j]):null
      if(other?.near){blend(tile,other);shine(other.near)}
    }
    shine(version)
    seen=null
  }
  function discard(version){
    for(const {vao,buffer} of version.meshes){gl.deleteVertexArray(vao);gl.deleteBuffer(buffer)}
    for(const made of [version.photo,version.ground,version.field,version.signs]) if(made) gl.deleteTexture(made)
    for(const one of [...version.plants.flatMap(p=>p.levels),...version.greens ?? [],...version.bushes ?? []]) one.free()
    version.gone=true
  }
  // Takes the detail of a tile away again. It dissolves into the distant version first.
  function clear(tile){
    const old=tile.near
    tile.near=null
    if(tile.current===old || tile.former===old) tile.leaving=old
    else discard(old)
  }
  // Moves every tile on towards the best version it has.
  function turn(step){
    let busy=false
    for(const tile of tiles){
      if(tile.turn<1){
        tile.turn=calm || !tile.seen?1:Math.min(1,tile.turn+step/TURN)
        seen=null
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
  const presence=tile=>!tile?0:tile.current.timetable?tile.turn:tile.former?.timetable?1-tile.turn:0

  // How often the photo and the ground map of a tile are halved. The finest are only used close by, where they can be seen.
  function levelOf(tile,old=[9,9]){
    const within=(size,less)=>tile.away<metres([size,size])[0]*(old[0]<=less?1.3:1.1), crisp=tile.away<metres([.2,.2])[0]*(old[1]?1.1:1.4)
    const photo=tile.finest && within(.4,0)?0:within(.8,1)?1:2
    return [photo,crisp && !photo?0:Math.max(1,photo)]
  }
  let focusing=false
  const tuning=()=>focusing || chores.length>0 || tiles.some(tile=>tile.turn<1)
  function focus(tile){
    const version=tile.near
    if(focusing || !version || version.busy || camera.flying>0) return
    const wanted=levelOf(tile,version.shrunk), k=wanted.findIndex((v,i)=>v!==version.shrunk[i])
    if(k<0) return
    version.busy=focusing=true
    const name=['photo','ground'][k]
    // After a failure the tile stays busy and keeps the picture it has.
    develop(['ortho','cover'][k],version.files[k],wanted[k]).then(made=>{
      if(version.gone){gl.deleteTexture(made);return}
      gl.deleteTexture(version[name])
      version[name]=made
      version.shrunk[k]=wanted[k]
      version.busy=false
    },err=>console.warn('A photo of map tile '+tile.at+' stays as it is.',err)).finally(()=>{focusing=false;request()})
  }

  // ---- The roofs around the camera ----
  const places=Array.from({length:9},()=>({name:null,waiting:false})), third=v=>(v%3+3)%3
  function shelter(){
    const column=Math.floor((camera.eyeX+HALF)/TILE), row=Math.floor((camera.eyeZ+HALF)/TILE)
    camera.column=column
    camera.row=row
    for(let i=-1;i<2;i++) for(let j=-1;j<2;j++){
      const name=(column+i)+','+(row+j), tile=byPlace.get(name), k=third(row+j)*3+third(column+i), place=places[k]
      if(place.name!==name && place.filled){engine.roofs(k);place.filled=false}
      if(place.name!==name) place.name=name
      if(place.filled || place.waiting || !tile?.file) continue
      place.waiting=true
      crew.roofs(tile.file,tile.at).then(list=>{
        place.waiting=false
        if(place.name===name){engine.roofs(k,list);place.filled=true}
        request()
      },()=>{})
    }
  }

  // ---- What stands still ----
  // Sorted by distance, whenever the camera has moved a little.
  let seen=null
  const carEnds=()=>[[75,75],metres(FADES.CARS),metres(FADES.TRAFFIC)]
  function grow(eye){
    const at=[...eye,canvas.height*1e3]
    if(seen && Math.hypot(...at.map((v,i)=>v-seen[i]))<SLACK) return
    seen=at
    const {TREES,HEDGES,BUSHES,SMALL,FRUIT,WOODS,GROVES,FOREST}=FADES, trees=metres(TREES), hedges=[metres(HEDGES),NEVER], bushes=[metres(BUSHES)], woods=[metres(WOODS),metres(GROVES),metres(FOREST)]
    for(const tile of tiles) for(const version of [tile.current,tile.former]){
      if(!version) continue
      for(const {rows,levels} of version.plants) shareTile(levels,version.timetable?[...[[70,70],[170,170]].slice(6-levels.length),trees,...woods]:woods,eye,rows,tile,HALF)
      if(!version.timetable) continue
      shareTile(version.greens,hedges,eye,version.clipped,tile,HALF)
      shareTile(version.bushes,bushes,eye,version.shrubs,tile,HALF)
    }
    parked.forEach((levels,style)=>share(levels,carEnds(),eye,sort=>{
      for(const tile of tiles) for(const version of [tile.current,tile.former]) if(version?.parked){
        const part=presence(tile), rows=version.parked
        for(let i=0;i<rows.length;i+=8) if(styleOf(rows,i)===style) sort(rows,i,part)
      }
    }))
    const stalls=rows=>sort=>{for(let i=0;i<rows.length;i+=8) sort(rows,i)}
    share(crates,[metres(FRUIT),metres(SMALL)],eye,stalls(produce))
    share(beds,[metres(FRUIT),metres(SMALL)],eye,stalls(blooms))
  }

  // ---- What moves ----
  const driving=cars.map(()=>new Pile), walking=people.map(()=>new Pile), riding=new Pile, glass=new Float32Array(65536)
  // Someone who leads over to a tile without detail dissolves on the last metres. Nobody vanishes at once.
  const VERGE=25
  function gather(rows,tile,part,sides,into){
    for(let i=0;i<rows.length;i+=8){
      const u=rows[i]-tile.x, v=rows[i+2]-tile.z, gaps=[u+HALF,v+HALF,HALF-u,HALF-v]
      let there=part
      for(let k=0;k<4;k++) if(sides[k]<1 && gaps[k]<VERGE) there=Math.min(there,sides[k]+(1-sides[k])*Math.max(0,gaps[k]/VERGE))
      if(there>0) into(rows,i).add(rows,i,there)
    }
  }
  // Moves traffic, people and signals to a point in time. Only tiles with detail count, not the whole town.
  function drive(time,eye){
    for(const pile of [...driving,...walking,riding]) pile.size=0
    const limit=metres(FADES.TRAFFIC)[1], crowd=metres(FADES.CROWD)[1], small=metres(FADES.SMALL)[1]
    let count=0
    for(const tile of tiles){
      const part=presence(tile), away=distanceTo(eye,tile,HALF)
      if(!part || away>limit) continue
      const sides=tile.beside.map(other=>other?presence(other):1)
      engine.timetable((tile.current.timetable?tile.current:tile.former).timetable)
      gather(engine.moving('cars',tile.open,time),tile,part,sides,(rows,i)=>driving[styleOf(rows,i)])
      if(away<crowd) gather(engine.moving('people',tile.open,time),tile,part,sides,(rows,i)=>walking[rows[i+7]])
      if(away<small) gather(engine.moving('bikes',tile.open,time),tile,part,sides,()=>riding)
      if(part<.5) continue
      const lit=engine.lit(time)
      if(count+lit.length>glass.length) throw Error('Too many signals are lit')
      glass.set(lit,count)
      count+=lit.length
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,lensBuffer)
    gl.bufferData(gl.ARRAY_BUFFER,glass.subarray(0,count),gl.STREAM_DRAW)
    lenses.count=count/5
    const all=pile=>sort=>{for(let i=0;i<pile.size;i+=8) sort(pile.data,i)}
    cars.forEach((levels,style)=>share(levels,carEnds(),eye,all(driving[style]),0))
    people.forEach((levels,kind)=>share(levels,[metres(FADES.PEOPLE),metres(FADES.CROWD)],eye,all(walking[kind]),0))
    share(wheels,[metres(FADES.SMALL)],eye,all(riding),0)
  }
  // One frame: step is the time since the last one, time that of the traffic. Says whether another frame is needed.
  function update(time,step){
    const eye=[camera.eyeX,camera.eyeY,camera.eyeZ]
    work()
    const busy=turn(step)
    tiles.forEach(focus)
    shelter()
    grow(eye)
    drive(time,eye)
    return busy || chores.length>0
  }
  return {tiles,lay,raiseFar,raiseNear,clear,update,work,tuning,lenses,tuft,crates,beds,wheels,cars,parked,people}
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
