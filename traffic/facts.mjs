// Everything the planner learns from outside: the values that survey.mjs took from the engine and the data, the map files it reads itself, and its
// own code. As long as they stay the same, the plan does. A new colour in the engine is not among them, a lamp post that moves is.
// What is not among them cannot be read any more, so that no plan can depend on something that build.mjs does not notice.
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import * as survey from './survey.mjs'
import {drawn,json,names,staged,tiles} from './survey.mjs'
import {TICK,TICKS} from './timetable.mjs'

// These follow from the values below: the tiles, the streets and what stands in the way.
const FOLLOW=['dodged','json','local','onMap','outside','staged','street','tileOf']
const NAMES=['tile','signals','busDoors',...Object.keys(json('src/data/towns/geretsried-stern.json'))], TILES=['at','traffic'], WATCHED=['names.json','tiles.json']

// Leaves only some entries of an object readable.
function seal(object,keep){
  for(const key of Object.keys(object)) if(!keep.includes(key)) Object.defineProperty(object,key,{get(){throw Error(`The planner reads "${key}", which traffic/facts.mjs does not watch`)}})
  return Object.fromEntries(keep.filter(key=>key in object).map(key=>[key,object[key]]))
}
// JSON would write some numbers alike.
const exact=(key,v)=>v instanceof Set || v instanceof Map?[...v]:typeof v==='number' && (!Number.isFinite(v) || Object.is(v,-0))?'number '+(Object.is(v,-0)?'-0':v):v

export function facts(){
  const hash=createHash('sha256').update(process.version), note=(name,value)=>hash.update('\n'+name+' ').update(JSON.stringify(value,exact))
  const folder=new URL('./',import.meta.url), code=readdirSync(folder).filter(n=>n!=='build.mjs').sort().map(name=>[name,readFileSync(new URL(name,folder),'utf8')]), files=new Set
  for(const [name,text] of code){
    note(name,text)
    if(/from '\.\.|import\(/.test(text)) throw Error(`traffic/${name} uses code outside traffic/, which facts.mjs does not watch`)
    if(/readFile/.test(text) && !['facts.mjs','survey.mjs'].includes(name)) throw Error(`traffic/${name} reads a file. Use json() of survey.mjs, so that facts.mjs knows`)
    if(/\bjson\([^')]/.test(text) && name!=='facts.mjs') throw Error(`traffic/${name} calls json() without the name of the file, which facts.mjs needs`)
    for(const [,file] of text.matchAll(/\bjson\('([^']+)'\)/g)) if(name!=='survey.mjs' || !WATCHED.includes(file)) files.add(file)
  }
  if(WATCHED.some(file=>files.has(file))) throw Error('Only survey.mjs may read '+WATCHED.join(' and ')+', so that facts.mjs knows what is used of them')
  for(const file of files) note(file,json(file))
  note('names',seal(names,NAMES))
  note('tiles',tiles.map(t=>seal(t,TILES)))
  note('drawn',drawn)
  for(const [key,value] of Object.entries(survey)){
    if(['names','tiles','drawn','solid'].includes(key)) continue
    if(typeof value!=='function') note(key,value)
    else if(!FOLLOW.includes(key)) throw Error(`survey.mjs exports ${key}(), which traffic/facts.mjs does not know`)
  }
  // Walls, plants, parked cars and furniture: half a million boxes.
  for(const [cell,boxes] of survey.solid.cells) hash.update(Float64Array.of(cell,...boxes.flatMap(b=>[b.length,...b])))
  for(let tick=0;tick<TICKS;tick++) hash.update(Float64Array.from(staged(tick*TICK)))
  return hash.digest('hex')
}
