// Compares everything the engine generates with geometry.snapshot.json, so that a change
// that should not alter the model cannot do so unnoticed. After an intended change run
// node geometry.test.mjs --update and commit the new snapshot. Shaders are not covered.
// On a district alone (see tools/district.mjs) only its own parts are compared. --accept names what changed there, but does not fail.
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {unpack} from './host/far.js'
const at=name=>new URL('./'+name,import.meta.url)
const {instance:{exports:e}}=await WebAssembly.instantiate(readFileSync(at('city.wasm')))
e.__wasm_call_ctors?.()
const allocate=length=>[e.blood_alloc(length*4,16),length]
const view=([ptr,length],count=length)=>new Float32Array(e.memory.buffer,ptr,count)
const {tile:size,materials,forms,records:R,tiles:town}=JSON.parse(readFileSync(at('names.json')))
const tiles=JSON.parse(readFileSync(at('tiles.json')))
const survey=allocate(512*1024), city=allocate(10*1024*1024), rows=allocate(65536), mould=allocate(9*24000), ends=allocate(4)
const state=allocate(80), field=allocate(512*512/2), grid=allocate((size*2)**2/4), bytes=([ptr,length])=>[ptr,length*4]
const heights=readFileSync(at('heights.bin')), relief=allocate(heights.length/4)
new Uint8Array(e.memory.buffer,relief[0],heights.length).set(heights)
const now={}, seen=new Set, all=tiles.length===town.length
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
const load=(name,block,list)=>{
  if(list.length>block[1]) throw Error(name+' overflows its buffer')
  view(block).set(list)
  return [block[0],list.length]
}
for(const {at:[column,row],data,far,distant,look,flock} of tiles){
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
  note(name+'smoke',rows,e.smoke(...records,...rows,column,row)*8)
  note(name+'parked',rows,e.parked(...records,...rows,...relief,home)*8)
  if(flock) for(const seconds of [0,1234.5]) note(name+'birds at '+seconds,rows,e.birds(...rows,seconds,...flock)*8)
  // Bounds of the loaded tiles, here just this one (see area() in camera.blood).
  const s=view(state)
  s.fill(0)
  s[46]=(column-.5)*size;s[47]=(row-.5)*size;s[49]=(column+.5)*size;s[50]=(row+.5)*size;s[57]=column;s[58]=row
  view(field).fill(0)
  view(grid).fill(0)
  e.lighting(...records,...bytes(field),...state)
  note(name+'lighting',field,field[1])
  note(name+'lamps',rows,e.lanterns(...records,...rows)*3)
  // The distant version has the walls and roofs of the survey, also those that are built by hand close up, rounded to 2 cm, and the same trees.
  const source=[...view(survey,raw.length/4)], picked=(from,wanted)=>{const list=[];for(let i=0;i<source.length;i+=10) if(wanted(source[i])) list.push(...source.slice(i+1,i+from));return list}
  const walls=picked(10,m=>m>=1000 || m>=1 && m<2 || m>=R.far_roof && m<R.far_roof+1), grown=e.plants(...records,...rows,...relief)*8, trees=view(rows,grown).slice()
  const file=readFileSync(at(far)), small=unpack(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),[column,row],(x,z)=>e.altitude(...relief,x,z)), corners=[]
  for(let i=0;i<small.mesh.length;i+=15) if(small.mesh[i+3]>=1000 || small.mesh[i+3]<2) for(const k of [0,5,10]) corners.push(...small.mesh.subarray(i+k,i+k+3))
  // Triangles that vanish when rounded are left out, so the highest and the outermost points are compared.
  for(const k of [0,1,2]) for(const pick of ['min','max']){
    const reach=list=>{let best=NaN;for(let i=k;i<list.length;i+=3) best=Number.isNaN(best)?list[i]:Math[pick](best,list[i]);return best}
    if(walls.length && Math.abs(reach(walls)-reach(corners))>.03) throw Error(`${far} does not fit ${data}: run node tools/far.mjs`)
  }
  if(corners.length<walls.length*.97 || corners.length>walls.length) throw Error(far+' lacks walls or roofs')
  if(small.trees.length!==trees.length || trees.some((v,i)=>Math.abs(v-small.trees[i])>(i%8===1?.05:.011))) throw Error(far+' has other trees than '+data)
  if(!existsSync(at(distant)) || !look) throw Error(`Tile ${column},${row} has no distant photo: run python3 tools/far.py ${column} ${row}`)
  const distantMesh=load(name,city,small.mesh)
  note(name+'distant mesh',city,small.mesh.length)
  e.roofs(...distantMesh,...bytes(grid),...relief,column,row)
  note(name+'roofs',grid,grid[1])
  note(name+'ground',city,e.soil(...city,...relief,column,row,15)*5)
  for(const action of [0,5,6,7,11]){
    e.view(...state,...bytes(grid),...relief,1.6,0,action,1,0,0)
    e.view(...state,...bytes(grid),...relief,1.6,1,4,1,0,0)
    // The slots after these only say where a long flight began.
    view(state)[63]=0
    note(name+'view '+action,state,64)
  }
}
// The overview of the whole map, by day and with the low sun of dusk.
const across=tiles.map(t=>t.at[0]*size), down=tiles.map(t=>t.at[1]*size)
const whole=view(state)
for(const mode of [0,1]){
  whole.fill(0)
  view(grid).fill(0)
  if(!all) break
  whole[46]=Math.min(...across)-size/2;whole[47]=Math.min(...down)-size/2;whole[49]=Math.max(...across)+size/2;whole[50]=Math.max(...down)+size/2
  e.view(...state,...bytes(grid),...relief,1.6,0,0,1,0,mode)
  note('whole map view '+mode,state,64)
}
// Numbers without a form are empty, so a new one shows here as well.
const last=Math.max(...Object.values(forms).map(v=>[v,1].flat()).map(([first,count])=>first+count-1))
for(let kind=0;kind<=last;kind++) note('form '+kind,mould,e.form(kind,...mould)*9)
for(const [time,mode] of [[0,0],[32,0],[65,0],[315,0],[81,1],[81,2]]){
  note('life '+time+' mode '+mode,rows,e.life(...rows,...relief,time,mode,0,0)*8)
}
note('school run',rows,e.life(...rows,...relief,3,0,1,1)*8)
note('produce',rows,e.produce(...rows,...relief)*8)
note('blooms',rows,e.blooms(...rows,...relief)*8)
const plan=allocate(256*1024)
for(const {at:[column,row],traffic} of tiles){
  const raw=readFileSync(at(traffic)), timetable=[plan[0],raw.length/4]
  if(raw.length/4>plan[1]) throw Error(traffic+' overflows its buffer')
  new Uint8Array(e.memory.buffer,plan[0],raw.length).set(raw)
  for(const seconds of [0,17.3,59.5,1234.5]){
    for(const name of ['cars','buses','people','bikes']) note(`tile ${column},${row} ${name} at ${seconds}`,rows,e[name](...timetable,...rows,...relief,seconds,15)*8)
    const floats=e.signals(...timetable,...rows,...relief,seconds)*5
    note(`tile ${column},${row} signals at ${seconds}`,rows,floats)
    paint(rows,floats)
  }
}
// Every number in the mesh has a name, and every name is used. Blocks need one use.
const blocks=Object.entries(materials).map(([name,value])=>[name,...[value,1].flat()])
for(const id of seen) if(!blocks.some(([,first,count])=>id>=first && id<first+count)) throw Error('Material '+id+' is not in names.json')
if(all) for(const [name,first,count] of blocks) if(![...seen].some(id=>id>=first && id<first+count)) throw Error('No surface uses the material '+name)
if(process.argv.includes('--update')){
  if(!all) throw Error('The snapshot holds the whole town')
  writeFileSync(at('geometry.snapshot.json'),JSON.stringify(now,null,1)+'\n')
  console.log('Geometry: snapshot of',Object.keys(now).length,'parts written')
}else{
  const then=JSON.parse(readFileSync(at('geometry.snapshot.json')))
  const here=name=>all || !/^(tile|whole)/.test(name) || tiles.some(({at})=>name.startsWith(`tile ${at} `))
  const changed=[...new Set([...Object.keys(then).filter(here),...Object.keys(now)])].filter(name=>then[name]!==now[name])
  if(changed.length && process.argv.includes('--accept')) console.log('Geometry: accepted',changed.length,'changed parts:',changed.join(', '))
  else if(changed.length){
    console.error('The model changed. If that was intended: node geometry.test.mjs --update')
    for(const name of changed) console.error(' ',name+':',then[name]??'missing','->',now[name]??'missing')
    process.exit(1)
  }else console.log('Geometry:',Object.keys(now).length,'parts unchanged')
}
