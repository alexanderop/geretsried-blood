// Small worlds that tell within seconds whether a change of the traffic is right: pnpm scene [name ...] [--picture]
import {spawn} from 'node:child_process'
import {readdirSync} from 'node:fs'
const root=new URL('../',import.meta.url), given=process.argv.slice(2), flags=given.filter(a=>a.startsWith('--')), wanted=given.filter(a=>!a.startsWith('--'))
const all=readdirSync(new URL('scenes/',root)).filter(n=>n.endsWith('.mjs')).map(n=>n.slice(0,-4)), names=wanted.length?wanted:all
const strange=[...wanted.filter(n=>!all.includes(n)),...flags.filter(f=>f!=='--picture')]
if(strange.length){console.error(`Unknown: ${strange.join(', ')}. There are ${all.join(', ')} and --picture.`);process.exit(1)}
// Each has a process of its own, because the planner keeps the whole map in memory.
const play=name=>new Promise(done=>{
  const child=spawn(process.execPath,['--import','./tools/scene-world.mjs','tools/scene-play.mjs',name,...flags],{cwd:root})
  let text=''
  for(const out of [child.stdout,child.stderr]) out.on('data',d=>{text+=d})
  child.on('close',code=>done({name,text,code}))
})
const failed=[]
for(const one of names.map(play)){
  const {name,text,code}=await one
  console.log(name+': '+text)
  if(code) failed.push(name)
}
console.log(failed.length?`FAIL: ${failed.join(', ')}`:`${names.length} of ${names.length} scenes ok`,`(${(performance.now()/1000).toFixed(1)} s)`)
process.exitCode=failed.length?1:0
