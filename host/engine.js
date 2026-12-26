// The Blood engine. Wasm writes packed vertices, rows and camera matrices into fixed buffers.
import {TILE} from './names.js'

// Camera state after the two matrices, as listed in engine/camera.blood.
const SLOTS={heading:32,pitch:33,distance:34,targetX:35,targetZ:36,idle:37,flying:38,west:46,north:47,span:48,east:49,south:50,
  eyeX:51,eyeY:52,eyeZ:53,lift:54,near:55,far:56}
// Lamp light has 512 cells per tile, roof heights two per metre.
const LIGHT_CELLS=512, ROOF_CELLS=TILE*2

// area is the number of tiles in the rectangle around the whole model.
export async function startEngine(wasm,area){
  const {instance:{exports:e}}=await WebAssembly.instantiate(wasm)
  e.__wasm_call_ctors?.()
  const allocate=length=>{
    const ptr=e.blood_alloc(length*4,16)
    if(!ptr) throw Error('Wasm allocation failed')
    return [ptr,length]
  }
  // Everything is allocated up front: growing the Wasm memory later would detach the views.
  const input=allocate(512*1024), ends=allocate(4), city=allocate(8*1024*1024)
  const lenses=allocate(65536), state=allocate(60), rows=allocate(65536), mould=allocate(9*24000)
  const field=allocate(LIGHT_CELLS**2/2*area), grid=allocate(ROOF_CELLS**2/4*area)
  const bytes=([ptr,length])=>[ptr,length*4]
  const floats=([ptr,length],count=length)=>new Float32Array(e.memory.buffer,ptr,count)
  const matrices=floats(state), eyes=[...state,...bytes(grid)]
  const survey=raw=>{
    if(raw.byteLength>input[1]*4) throw Error('Survey buffer is too small')
    floats(input).set(new Float32Array(raw))
    return [input[0],raw.byteLength/4]
  }
  // Rows of eight floats, one per copy of a mesh. The buffer is reused, so callers get their own.
  const list=(name,...rest)=>floats(rows,e[name](...rest)*8).slice()

  const camera={view:matrices.subarray(0,16),sun:matrices.subarray(16,32),
    look:(aspect,dt,action,x,y,mode)=>e.view(...eyes,aspect,dt,action,x,y,mode),
    touch:(aspect,kind,x,y,u,v,mode)=>e.touch(...eyes,aspect,kind,x,y,u,v,mode)}
  for(const [name,slot] of Object.entries(SLOTS)) Object.defineProperty(camera,name,{get:()=>matrices[slot],set:value=>{matrices[slot]=value}})

  return {
    camera,
    // Static content of one tile. The mesh is only valid until the next call.
    tile(raw,[column,row]){
      const records=survey(raw), home=column===0 && row===0?1:0
      const count=e.mesh(...records,...city,column,row)
      // The sorted copy goes into the second half of the same buffer.
      const size=count*4, copy=[city[0]+size*4,size]
      if(size*2>city[1]) throw Error('City buffer is too small')
      e.sorted(city[0],size,...copy,...ends)
      return {mesh:floats(copy),ends:[...floats(ends,3)],plants:list('plants',...records,...rows),
        hedges:list('hedges',...records,...rows,home),parked:list('parked',...records,...rows,home)}
    },
    // Bakes lamp light, contact shade and roof heights for all tiles and limits the camera to them.
    bake(raws,[west,north,east,south]){
      Object.assign(camera,{west,north,east,south})
      floats(field).fill(0)
      floats(grid).fill(0)
      for(const raw of raws){
        const records=survey(raw)
        e.lighting(...records,...bytes(field),...state)
        e.roofs(...records,...bytes(grid),...state)
      }
      const wide=(east-west)*LIGHT_CELLS/TILE, deep=(south-north)*LIGHT_CELLS/TILE
      return {wide,deep,cells:new Uint8Array(e.memory.buffer,field[0],wide*deep*2)}
    },
    // One prototype mesh, nine floats per vertex.
    form:kind=>floats(mould,e.form(kind,...mould)*9).slice(),
    // produce and blooms stand still. cars, people and bikes take the time in seconds.
    rows:(name,...time)=>list(name,...rows,...time),
    signals:time=>floats(lenses,e.signals(...lenses,time)*4)
  }
}
