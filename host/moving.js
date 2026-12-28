// Cars, people, bicycles and lit signals at a point in time.
import {HALF,FORMS,WEATHER_LOOP} from './names.js'
import {gl,plain} from './gpu.js'
import {FADES,FLIGHT,Pile,metres,share,everyRow,distanceTo,carEnds,birdEnds} from './levels.js'
import {styleOf} from './meshes.js'
import {presence} from './tiles.js'

// The clock of the weather. Its loop keeps the numbers small enough for the shaders, however long the page is open.
export const airtime=time=>time%WEATHER_LOOP
// Someone who leads over to a tile without detail dissolves on the last metres. Nobody vanishes at once.
const VERGE=25
// part is how much of the traffic of this tile is there, sides the same for the tiles beside it. into picks the pile for a row.
function distribute(rows,tile,part,sides,into){
  for(let i=0;i<rows.length;i+=8){
    const u=rows[i]-tile.x, v=rows[i+2]-tile.z, gaps=[u+HALF,v+HALF,HALF-u,HALF-v]
    let there=part
    for(let k=0;k<4;k++) if(sides[k]<1 && gaps[k]<VERGE) there=Math.min(there,sides[k]+(1-sides[k])*Math.max(0,gaps[k]/VERGE))
    if(there>0) into(rows,i)?.add(rows,i,there)
  }
}

export function createMoving({engine,tiles,meshes,people}){
  const {cars,wheels,props,birds,buses}=meshes, calling=new Pile, flying=new Pile, objects=props.map(()=>new Pile), driving=cars.map(()=>new Pile), walking=people.map(()=>new Pile), riding=new Pile
  const lensBuffer=gl.createBuffer(), lenses={vao:plain(lensBuffer),count:0}, glass=new Float32Array(65536)
  // The pile of someone in the simulation, or of what they carry: things have a negative number.
  function pileOf(rows,i){
    const code=rows[i+7]
    if(code>=0) return walking[code%3]
    rows[i+7]=0
    if(-code===FORMS.bicycle) return riding
    if(-code===FORMS.car+3) return driving[3]
    return objects[-code-FORMS.bag]
  }
  // Birds belong to no version of a tile: they are there before its detail comes and after it goes. None fly at night.
  function flock(time,eye,mode){
    flying.size=0
    if(mode!==2) for(const {flock} of tiles) if(flock && Math.hypot(eye[0]-flock[0],eye[2]-flock[1])<FLIGHT+HALF){
      const rows=engine.birds(airtime(time),flock)
      for(let i=0;i<rows.length;i+=8) flying.add(rows,i)
    }
    share(birds,birdEnds(),eye,everyRow(flying.data,flying.size),0)
  }
  // Only tiles with detail count, not the whole town.
  function drive(time,eye,mode){
    flock(time,eye,mode)
    for(const pile of [...driving,...walking,...objects,riding,calling]) pile.size=0
    const limit=metres(FADES.TRAFFIC)[1], crowd=metres(FADES.CROWD)[1], small=metres(FADES.SMALL)[1]
    let count=0
    for(const tile of tiles){
      const part=presence(tile), away=distanceTo(eye,tile,HALF)
      if(!part || away>limit) continue
      const sides=tile.beside.map(other=>other?presence(other):1)
      engine.timetable((tile.current.timetable?tile.current:tile.former).timetable)
      distribute(engine.moving('cars',tile.open,time),tile,part,sides,(rows,i)=>driving[styleOf(rows,i)])
      distribute(engine.moving('buses',tile.open,time),tile,part,sides,()=>calling)
      if(away<crowd) distribute(engine.moving('people',tile.open,time),tile,part,sides,(rows,i)=>{
        const id=rows[i+6]
        // The simulated market winds down at dusk. Keep the stone carriers.
        if(id<58 && id%[1,2,6][mode] || mode===2 && id>=100 && id<112) return null
        return pileOf(rows,i)
      })
      if(away<crowd) distribute(engine.life(time,mode,tile.at),tile,part,sides,pileOf)
      if(away<small) distribute(engine.moving('bikes',tile.open,time),tile,part,sides,()=>riding)
      if(part<.5) continue
      const lit=engine.lit(time)
      if(count+lit.length>glass.length) throw Error('Too many signals are lit')
      glass.set(lit,count)
      count+=lit.length
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,lensBuffer)
    gl.bufferData(gl.ARRAY_BUFFER,glass.subarray(0,count),gl.STREAM_DRAW)
    lenses.count=count/5
    const all=pile=>everyRow(pile.data,pile.size)
    cars.forEach((levels,style)=>share(levels,carEnds(),eye,all(driving[style]),0))
    share(buses,carEnds(),eye,all(calling),0)
    people.forEach((levels,kind)=>share(levels,[metres(FADES.PEOPLE),metres(FADES.CROWD)],eye,all(walking[kind]),0))
    props.forEach((levels,i)=>share(levels,[metres(FADES.CROWD)],eye,all(objects[i]),0))
    share(wheels,[metres(FADES.SMALL)],eye,all(riding),0)
  }
  return {drive,lenses}
}
