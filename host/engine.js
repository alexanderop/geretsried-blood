// The Blood engine of the running model: camera, traffic and prototype meshes. Tiles are built in mason.js.
import {TILE} from './names.js'
import {ROOF_CELLS} from './mason.js'
import {extent} from './extent.js'

// Camera state after the two matrices, as listed in engine/camera.blood.
const SLOTS={heading:32,pitch:33,distance:34,targetX:35,targetZ:36,idle:37,flying:38,goalX:42,goalZ:43,goalY:44,west:46,north:47,span:48,east:49,south:50,
  eyeX:51,eyeY:52,eyeZ:53,lift:54,near:55,far:56,column:57,row:58,middleX:59,middleZ:60,across:61,deep:62}

// Heading of the overview in engine/camera.blood.
const OVERVIEW_TURN=.62

export async function startEngine(module,heights){
  const {exports:e}=await WebAssembly.instantiate(module)
  e.__wasm_call_ctors?.()
  const allocate=length=>{
    const ptr=e.blood_alloc(length*4,16)
    if(!ptr) throw Error('Wasm allocation failed')
    return [ptr,length]
  }
  // Everything is allocated up front: growing the Wasm memory later would detach the views.
  const relief=allocate(heights.byteLength/4)
  const lenses=allocate(65536), state=allocate(80), rows=allocate(65536), plan=allocate(256*1024), mould=allocate(9*24000)
  // Roof heights of nine tiles around the camera, however large the map is.
  const grid=allocate(9*ROOF_CELLS**2/4)
  const bytes=([ptr,length])=>[ptr,length*4]
  const floats=([ptr,length],count=length)=>new Float32Array(e.memory.buffer,ptr,count)
  const matrices=floats(state), eyes=[...state,...bytes(grid),...relief]
  floats(relief).set(new Float32Array(heights))
  // Rows of eight floats, one per copy of a mesh. The buffer is reused by the next call.
  const list=(name,...rest)=>floats(rows,e[name](...rest)*8)
  const roofs=k=>new Uint8Array(e.memory.buffer,grid[0]+k*ROOF_CELLS**2,ROOF_CELLS**2)

  const camera={houses:0,view:matrices.subarray(0,16),sun:matrices.subarray(16,32),
    look:(aspect,dt,action,x,y,mode)=>e.view(...eyes,aspect,dt,action,x,y,mode),
    touch:(aspect,kind,x,y,u,v,mode)=>e.touch(...eyes,aspect,kind,x,y,u,v,mode),
    // Starts a flight: x, z and height of the target above the ground, then heading, pitch and distance.
    visit:(aspect,...view)=>e.visit(...state,...relief,aspect,...view),
    altitude:(x,z)=>e.altitude(...relief,x,z),
    // Does a house hide this point? Knows the houses of the nine tiles around the camera.
    covered:(x,y,z)=>e.covered(...eyes,x,y,z)===1,
    // Where the eye will be when the flight under way has landed.
    goal(){
      const [turn,pitch,distance,x,z,y]=matrices.subarray(39,45), flat=distance*Math.cos(pitch)
      return [x+flat*Math.sin(turn),y+distance*Math.sin(pitch),z+flat*Math.cos(turn)]
    }}
  for(const [name,slot] of Object.entries(SLOTS)) Object.defineProperty(camera,name,{get:()=>matrices[slot],set:value=>{matrices[slot]=value}})

  let timetable=[plan[0],0]
  return {
    camera,
    // Limits the camera to the rectangle around some tiles, and fits the overview to them.
    limit(tiles){
      const [west,north,east,south]=extent(tiles), a=Math.cos(OVERVIEW_TURN), b=Math.sin(OVERVIEW_TURN)
      // Corners as seen from there: u to the right, v towards the viewer.
      const corners=tiles.flatMap(({at})=>[[-.5,-.5],[.5,-.5],[-.5,.5],[.5,.5]].map(([i,j])=>[(at[0]+i)*TILE,(at[1]+j)*TILE])), range=list=>[Math.min(...list),Math.max(...list)]
      const [left,right]=range(corners.map(([x,z])=>x*a-z*b)), [back,front]=range(corners.map(([x,z])=>x*b+z*a)), u=(left+right)/2, v=(back+front)/2
      Object.assign(camera,{west,north,east,south,middleX:u*a+v*b,middleZ:v*a-u*b,across:(right-left)/TILE/(a+b),deep:(front-back)/TILE/(a+b)})
    },
    // Roof heights for one of the nine places around the camera. Without a list the place is cleared.
    roofs(place,list){
      if(list) roofs(place).set(list);else roofs(place).fill(0)
      // Tells the labels that other houses may be in the way now.
      camera.houses++
    },
    // One prototype mesh, nine floats per vertex.
    form:kind=>floats(mould,e.form(kind,...mould)*9).slice(),
    // produce and blooms stand still.
    rows:name=>list(name,...rows,...relief).slice(),
    // Traffic of one tile: first its file from traffic/plan.mjs, then what is wanted of it at a time in seconds. open
    // says on which sides the model ends (see over() in engine/traffic.blood). The lists are only valid until the next call.
    timetable(data){
      if(data.length>plan[1]) throw Error('Timetable buffer is too small')
      floats(plan).set(data)
      timetable=[plan[0],data.length]
    },
    // Birds of one flock, see survey/flocks.py. air is the clock of the weather.
    birds:(air,flock)=>list('birds',...rows,air,...flock),
    life:(time,mode,at)=>list('life',...rows,...relief,time,mode,...at),
    moving:(name,open,time)=>list(name,...timetable,...rows,...relief,time,open),
    lit:time=>floats(lenses,e.signals(...timetable,...lenses,...relief,time)*5)
  }
}
