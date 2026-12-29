// Builds tiles with its own copy of the engine. It runs in a worker (see crew.js), so that building
// one never holds up a frame.
import {TILE} from './names.js'
import {unpack} from './far.js'

// Lamp light and contact shade have 512 cells per tile. Around a tile 16 more are baked, because lamps shine across the border.
export const LIGHT={cells:512,rim:16}
// The same for the whole map, for tiles without detail: a quarter as fine.
export const GLOW={cells:LIGHT.cells/4,rim:LIGHT.rim/4}
// Roof heights, two per metre. Only nine tiles around the camera have them.
export const ROOF_CELLS=TILE*2

// module is the compiled engine, heights the file of ground heights from crop.py.
export async function startMason(module,heights){
  const {exports:e}=await WebAssembly.instantiate(module)
  e.__wasm_call_ctors?.()
  const allocate=length=>{
    const ptr=e.blood_alloc(length*4,16)
    if(!ptr) throw Error('Wasm allocation failed')
    return [ptr,length]
  }
  // Everything is allocated up front: growing the Wasm memory later would detach the views.
  const side=LIGHT.cells+2*LIGHT.rim
  const relief=allocate(heights.byteLength/4), input=allocate(512*1024), ends=allocate(4), city=allocate(10*1024*1024)
  const rows=allocate(65536), state=allocate(60), field=allocate(side*side/2), grid=allocate(ROOF_CELLS**2/4)
  const bytes=([ptr,length])=>[ptr,length*4]
  const floats=([ptr,length],count=length)=>new Float32Array(e.memory.buffer,ptr,count)
  floats(relief).set(new Float32Array(heights))
  const ground=(x,z)=>e.altitude(...relief,x,z)
  const fill=(block,list)=>{
    if(list.length>block[1]) throw Error('A tile is too large for the engine')
    floats(block).set(list)
    return [block[0],list.length]
  }
  const list=(name,...rest)=>floats(rows,e[name](...rest)*8).slice()
  // Bakes one tile and the rim around it into two bytes per cell.
  function light(records,[column,row]){
    const s=floats(state), reach=TILE/2*side/LIGHT.cells
    s.fill(0)
    s[46]=column*TILE-reach;s[47]=row*TILE-reach;s[49]=column*TILE+reach;s[50]=row*TILE+reach
    floats(field).fill(0)
    e.lighting(...records,...bytes(field),...state)
    return new Uint8Array(e.memory.buffer,field[0],side*side*2)
  }
  return {
    // The bare ground of a list of tiles, each with the sides where the map ends (see soil() in engine.blood).
    ground:places=>places.map(([[column,row],sides])=>floats(city,e.soil(...city,...relief,column,row,sides)*5).slice()),
    // Everything that stands still on one tile. mesh runs from coarse to fine, ends says where each part stops.
    tile(raw,at){
      const [column,row]=at, home=column===0 && row===0?1:0, records=fill(input,new Float32Array(raw)), baked=light(records,at).slice()
      const count=e.mesh(...records,...city,...relief,column,row)
      // The sorted copy goes behind it. It is longer, because triangles are cut where the ground bends.
      const size=count*5, copy=[city[0]+size*4,city[1]-size]
      if(size>copy[1]) throw Error('City buffer is too small')
      e.sorted(city[0],size,...copy,...ends,...relief)
      const levels=[...floats(ends,3)]
      return {mesh:floats(copy,levels[2]*5).slice(),ends:levels,light:baked,plants:list('plants',...records,...rows,...relief),
        hedges:list('hedges',...records,...rows,...relief,home),parked:list('parked',...records,...rows,...relief,home),smoke:list('smoke',...records,...rows,column,row)}
    },
    // The same tile for a view from far away.
    far(file,at){
      const {mesh,trees,lamps}=unpack(file,at,ground), records=new Float32Array((mesh.length/15+trees.length/8)*10)
      let n=0
      for(let i=0;i<mesh.length;i+=15,n+=10) records.set([mesh[i+3],...mesh.subarray(i,i+3),...mesh.subarray(i+5,i+8),...mesh.subarray(i+10,i+13)],n)
      for(let i=0;i<trees.length;i+=8,n+=10) records.set([3,trees[i],trees[i+2],trees[i+5]],n)
      const fine=light(fill(input,records),at), wide=GLOW.cells+2*GLOW.rim, glow=new Uint8Array(wide*wide*2), step=LIGHT.cells/GLOW.cells
      for(let j=0;j<wide;j++) for(let i=0;i<wide;i++){
        let sum=0
        for(let b=0;b<step;b++) for(let a=0;a<step;a++) sum+=fine[((j*step+b)*side+i*step+a)*2]
        glow[(j*wide+i)*2]=sum/step**2
      }
      const cell=TILE/GLOW.cells, place=(v,middle)=>(v-middle*TILE+TILE/2)/cell+GLOW.rim
      for(const [x,z,far] of lamps){
        const u=place(x,at[0]), v=place(z,at[1]), r=far/step
        for(let j=Math.max(0,Math.floor(v-r));j<Math.min(wide,v+r);j++) for(let i=Math.max(0,Math.floor(u-r));i<Math.min(wide,u+r);i++){
          const s=Math.max(0,1-((i+.5-u)**2+(j+.5-v)**2)/r**2), k=(j*wide+i)*2+1
          glow[k]=Math.max(glow[k],255*s*s*s)
        }
      }
      return {mesh,plants:trees,glow}
    },
    // Roof heights of one tile for the camera, from the file of its distant version.
    roofs(file,at){
      const mesh=fill(city,unpack(file,at,ground).mesh)
      floats(grid).fill(0)
      e.roofs(...mesh,...bytes(grid),...relief,...at)
      return new Uint8Array(e.memory.buffer,grid[0],ROOF_CELLS**2).slice()
    }
  }
}
