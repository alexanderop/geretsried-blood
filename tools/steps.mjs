// Runs steps of a check at the same time, as far as they do not need each other. tools/check.mjs and tools/quick.mjs use it.
// A step is {name, run: [program, ...arguments]} and may have: env and folder for its process, after: names of the steps it needs, cores: how many it
// keeps busy, alone: true if nothing else may run meanwhile, tell: true to show all it prints, not only the lines that sum something up.
import {spawn} from 'node:child_process'
import {homedir} from 'node:os'
import {delimiter,join} from 'node:path'
const root=new URL('../',import.meta.url), env={...process.env,PATH:[process.env.PATH,join(homedir(),'.blood/bin')].join(delimiter)}
export const seconds=since=>((performance.now()-since)/1000).toFixed(1).padStart(5)+' s'
export const node=(file,...more)=>[process.execPath,file,...more]
// The part of a report that says what is wrong: no stack, nothing that is ok, and what assert says only once.
const NOISE=/^\s+at |^node:internal|triggerUncaught|^\s*\^+$|^Node\.js v|ELIFECYCLE|^> |^\s+[\d.]+ s$| ok$/
function told(text){
  const lines=text.split(/^\s+generatedMessage:/m)[0].split('\n').filter(l=>l.trim() && !NOISE.test(l))
  return lines.slice(-120).map(l=>'    '+l.slice(0,400)).join('\n')
}
const SUMS=/^Traffic: |^Geometry: |^ *\d+ px, /
// Ends with what the step printed, if it failed.
function start({name,run:[program,...args],env:more,folder='',tell}){
  const since=performance.now()
  return new Promise(done=>{
    let text=''
    const child=spawn(program,args,{cwd:new URL(folder,root),env:{...env,...more}})
    for(const out of [child.stdout,child.stderr]) out.on('data',d=>{text+=d})
    child.on('error',error=>{text+=error.message})
    child.on('close',code=>{
      console.log(`${code===0?'  ok  ':'  FAIL'} ${seconds(since)}  ${name}`)
      if(code===0) for(const line of text.split('\n')) if(line.trim() && (tell || SUMS.test(line))) console.log('                '+line.trim().slice(0,300))
      done(code===0?null:told(text) || '    It ended without a word.')
    })
  })
}
// Steps start in the order of the list as soon as there is room for them. Those that run alone come last. One that needs a failed step is
// not run. At the end come the reports of all that failed. The answer is their names.
export async function runSteps(steps,limit=Infinity){
  const left=new Set(steps), running=new Map, passed=new Set, failed=new Map
  const waits=step=>(step.after??[]).filter(n=>steps.some(s=>s.name===n) && !passed.has(n))
  const fits=step=>!running.size || !step.alone && [...running.keys()].reduce((sum,s)=>sum+(s.cores??1),step.cores??1)<=limit
  function next(){
    for(const step of left){
      const lost=waits(step).find(n=>failed.has(n))
      if(lost){left.delete(step);failed.set(step.name,`    not run, because "${lost}" failed`);console.log(`  FAIL     -     ${step.name}: not run, because "${lost}" failed`);return true}
      if(waits(step).length || !fits(step) || step.alone && [...left].some(s=>!s.alone)) continue
      left.delete(step)
      running.set(step,start(step).then(report=>{running.delete(step);if(report===null) passed.add(step.name);else failed.set(step.name,report)}))
      return true
    }
    return false
  }
  while(left.size || running.size){
    while(next());
    if(running.size) await Promise.race(running.values())
    else if(left.size) throw Error('These steps wait for each other: '+[...left].map(s=>s.name).join(', '))
  }
  for(const [name,report] of failed) console.log(`\nFAIL ${name}\n${report}`)
  return [...failed.keys()]
}
