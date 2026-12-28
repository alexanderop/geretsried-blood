// Shows a few tiles as if they were the whole map: DISTRICT=0,0 node --import ./tools/district.mjs traffic.test.mjs
// Every program that reads tiles.json then sees the tile named there and those around it, nothing else changes for it. Whatever it writes
// goes to .cache/district/, and what lies there is read before the files of the town, so those stay as they are.
// With PLAN=1 that includes the timetables that were planned for the district alone. tools/quick.mjs uses all this.
import fs from 'node:fs'
import {syncBuiltinESMExports} from 'node:module'
import {dirname,relative} from 'node:path'
import {fileURLToPath} from 'node:url'
import {around,places} from './area.mjs'

const root=fileURLToPath(new URL('../',import.meta.url)), {DISTRICT='0,0',PLAN}=process.env, {crop,plan}=places(DISTRICT), layers=PLAN?[plan,crop]:[crop]
const {readFileSync,writeFileSync,existsSync,mkdirSync}=fs
// The path from the root, or nothing for a file that is not part of the project.
const inside=file=>{
  const name=relative(root,file instanceof URL?fileURLToPath(file):String(file))
  return name.startsWith('..')?null:name
}
const found=file=>{
  const name=inside(file), layer=name && layers.find(l=>existsSync(new URL(name,l)))
  return layer?new URL(name,layer):file
}
fs.existsSync=file=>existsSync(found(file))
fs.readFileSync=(file,...rest)=>{
  if(inside(file)!=='tiles.json') return readFileSync(found(file),...rest)
  const text=JSON.stringify(around(JSON.parse(readFileSync(file)),DISTRICT))
  return rest.length?text:Buffer.from(text)
}
fs.writeFileSync=(file,...rest)=>{
  const name=inside(file), goal=name===null?file:new URL(name,layers[0])
  if(name!==null) mkdirSync(dirname(fileURLToPath(goal)),{recursive:true})
  writeFileSync(goal,...rest)
}
syncBuiltinESMExports()
