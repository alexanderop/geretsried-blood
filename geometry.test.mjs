// Compares everything the engine generates with geometry.snapshot.json, so that a change
// that should not alter the model cannot do so unnoticed. After an intended change run
// node geometry.test.mjs --update and commit the new snapshot. Shaders are not covered.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const at=name=>new URL('./'+name,import.meta.url)
const {instance:{exports:e}}=await WebAssembly.instantiate(readFileSync(at('city.wasm')))
e.__wasm_call_ctors?.()
const allocate=length=>[e.blood_alloc(length*4,16),length]
const view=([ptr,length],count=length)=>new Float32Array(e.memory.buffer,ptr,count)
const {tile:size,materials}=JSON.parse(readFileSync(at('names.json')))
const tiles=JSON.parse(readFileSync(at('tiles.json')))
const survey=allocate(512*1024), city=allocate(8*1024*1024), rows=allocate(65536), mould=allocate(9*24000), ends=allocate(4)
const state=allocate(60), field=allocate(512*512/2), grid=allocate((size*2)**2/4), bytes=([ptr,length])=>[ptr,length*4]
const heights=readFileSync(at('heights.bin')), relief=allocate(heights.length/4)
new Uint8Array(e.memory.buffer,relief[0],heights.length).set(heights)
const now={}, seen=new Set
const paint=(block,floats)=>{
  const f=view(block,floats)
  for(let i=3;i<floats;i+=5) seen.add(Math.floor(f[i])>=1000?materials.building:Math.floor(f[i]))
}
// Area from above of each material.
const measure=(block,floats)=>{
  const f=view(block,floats), kinds=new Map
  for(let i=0;i<floats;i+=15){
    const kind=Math.floor(f[i+3]), sum=kinds.get(kind)??0
    kinds.set(kind,sum+Math.abs((f[i+5]-f[i])*(f[i+12]-f[i+2])-(f[i+7]-f[i+2])*(f[i+10]-f[i]))/2)
  }
  return kinds
}
// Rows that differ are reported by name with their size, the hash shows the rest.
const note=(name,block,floats)=>{
  if(floats>block[1]) throw Error(name+' overflows its buffer')
  now[name]=floats+' '+createHash('sha256').update(new Uint8Array(e.memory.buffer,block[0],floats*4)).digest('hex').slice(0,16)
}
for(const {at:[column,row],data} of tiles){
  const raw=readFileSync(at(data)), records=[survey[0],raw.length/4], name=`tile ${column},${row} `, home=column===0 && row===0?1:0
  if(raw.length/4>survey[1]) throw Error(data+' overflows the survey buffer')
  new Uint8Array(e.memory.buffer,survey[0],raw.length).set(raw)
  const floats=e.mesh(...records,...city,...relief,column,row)*5
  note(name+'mesh',city,floats)
  paint(city,floats)
  // The host draws a copy that is sorted from coarse to fine and cut where the ground bends.
  const copy=[city[0]+floats*4,city[1]-floats]
  e.sorted(city[0],floats,...copy,...ends,...relief)
  const sorted=view(ends)[2]*5
  note(name+'sorted',copy,sorted)
  note(name+'levels',ends,3)
  // Cutting changes the number of triangles, but not their area seen from above.
  const flat=measure(city,floats), cut=measure(copy,sorted)
  for(const [kind,area] of flat) if(!(Math.abs(area-cut.get(kind))<area*1e-3+.01)) throw Error(`${name}loses triangles of ${kind} when sorted`)
  note(name+'plants',rows,e.plants(...records,...rows,...relief)*8)
  note(name+'hedges',rows,e.hedges(...records,...rows,...relief,home)*8)
  note(name+'parked',rows,e.parked(...records,...rows,...relief,home)*8)
  // Bounds of the loaded tiles, here just this one (see area() in camera.blood).
  const s=view(state)
  s.fill(0)
  s[46]=(column-.5)*size;s[47]=(row-.5)*size;s[49]=(column+.5)*size;s[50]=(row+.5)*size
  view(field).fill(0)
  view(grid).fill(0)
  e.lighting(...records,...bytes(field),...state)
  e.roofs(...records,...bytes(grid),...state,...relief)
  note(name+'lighting',field,field[1])
  note(name+'roofs',grid,grid[1])
  for(const action of [0,5,6,7,11]){
    e.view(...state,...bytes(grid),...relief,1.6,0,action,1,0,0)
    e.view(...state,...bytes(grid),...relief,1.6,1,4,1,0,0)
    note(name+'view '+action,state,state[1])
  }
}
// The overview of the whole map, by day and with the low sun of dusk.
const across=tiles.map(t=>t.at[0]*size), down=tiles.map(t=>t.at[1]*size)
const sky=allocate((size*2)**2/4*(Math.max(...across)-Math.min(...across)+size)*(Math.max(...down)-Math.min(...down)+size)/size**2)
const whole=view(state)
for(const mode of [0,1]){
  whole.fill(0)
  whole[46]=Math.min(...across)-size/2;whole[47]=Math.min(...down)-size/2;whole[49]=Math.max(...across)+size/2;whole[50]=Math.max(...down)+size/2
  e.view(...state,...bytes(sky),...relief,1.6,0,0,1,0,mode)
  note('whole map view '+mode,state,state[1])
}
for(let kind=0;kind<=34;kind++) note('form '+kind,mould,e.form(kind,...mould)*9)
note('produce',rows,e.produce(...rows,...relief)*8)
note('blooms',rows,e.blooms(...rows,...relief)*8)
const plan=allocate(256*1024)
for(const {at:[column,row],traffic} of tiles){
  const raw=readFileSync(at(traffic)), timetable=[plan[0],raw.length/4]
  if(raw.length/4>plan[1]) throw Error(traffic+' overflows its buffer')
  new Uint8Array(e.memory.buffer,plan[0],raw.length).set(raw)
  for(const seconds of [0,17.3,59.5,1234.5]){
    for(const name of ['cars','people','bikes']) note(`tile ${column},${row} ${name} at ${seconds}`,rows,e[name](...timetable,...rows,...relief,seconds,15)*8)
    const floats=e.signals(...timetable,...rows,...relief,seconds)*5
    note(`tile ${column},${row} signals at ${seconds}`,rows,floats)
    paint(rows,floats)
  }
}
// Every number in the mesh has a name, and every name is used. Blocks need one use.
const blocks=Object.entries(materials).map(([name,value])=>[name,...[value,1].flat()])
for(const id of seen) if(!blocks.some(([,first,count])=>id>=first && id<first+count)) throw Error('Material '+id+' is not in names.json')
for(const [name,first,count] of blocks) if(![...seen].some(id=>id>=first && id<first+count)) throw Error('No surface uses the material '+name)
if(process.argv.includes('--update')){
  writeFileSync(at('geometry.snapshot.json'),JSON.stringify(now,null,1)+'\n')
  console.log('Geometry: snapshot of',Object.keys(now).length,'parts written')
}else{
  const then=JSON.parse(readFileSync(at('geometry.snapshot.json')))
  const changed=[...new Set([...Object.keys(then),...Object.keys(now)])].filter(name=>then[name]!==now[name])
  if(changed.length){
    console.error('The model changed. If that was intended: node geometry.test.mjs --update')
    for(const name of changed) console.error(' ',name+':',then[name]??'missing','->',now[name]??'missing')
    process.exit(1)
  }
  console.log('Geometry:',Object.keys(now).length,'parts unchanged')
}
