// Checks what a change can have broken, on a district of about nine tiles: pnpm quick [column,row] [--all] [--accept]
// --all runs every step. --accept is for a change that is meant to alter the model: the geometry test then names the changed parts and goes on.
// No file of the town is written except city.wasm and the names from names.py, and those only from changed sources.
import {execFileSync,spawn} from 'node:child_process'
import {existsSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {homedir} from 'node:os'
import {delimiter,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {around,places} from './area.mjs'

const root=new URL('../',import.meta.url), given=process.argv.slice(2), all=given.includes('--all'), district=given.find(a=>/^-?\d+,-?\d+$/.test(a))??'0,0'
const tiles=around(JSON.parse(readFileSync(new URL('tiles.json',root))),district).map(t=>t.at.join()), strange=given.filter(a=>a!==district && !['--all','--accept'].includes(a))
if(strange.length || !tiles.includes(district)){console.error(strange.length?`Unknown: ${strange.join(' ')}. Use pnpm quick [column,row] [--all] [--accept].`:`There is no tile ${district}.`);process.exit(1)}

// ---- What has changed ----
// The first rule that fits a file says what it touches. A file that fits none runs everything.
const EVERYTHING=['traffic','engine','weather','host','data']
const RULES=[
  [/\.md$|^\.agents\/|^\.claude\/|^\.gitignore$|^\.nojekyll$|^LICENSE/,[]],
  [/^traffic\/|^scenes\/|^tools\/(scene.*|rules)\.mjs$|^(traffic|people)\.test\.mjs$|\.?traffic\.bin$/,['traffic']],
  [/^engine\/(?!names)|^city\.wasm$|^(geometry|relief|life)\.test\.mjs$|^geometry\.snapshot\.json$/,['engine']],
  [/^(light|names)\.glsl$|^weather\.test\.mjs$/,['weather','look']],
  [/\.(frag|vert|glsl)$|^tools\/look\.mjs$|^people\.bin$|\.(jpg|webp)$/,['look']],
  [/^host\/|^host\.js$|^index\.html$|^style\.css$|^bundle\.mjs$|^(find|labels)\.test\.mjs$|^(signs|boards|verkehr|tower)\.svg$/,['host']],
  [/^(crop|land|places)\.py$|^survey\/|^src\/data\/|^(tiles\/.*|district|heights)\.bin$|^places.*\.json$|^tools\/far\.mjs$/,['data']],
  // Tools that are run by hand, the linters, and the test that only pnpm check runs. The page in one file is made from the rest.
  [/^tools\/(?!quick|area|district).*\.(py|mjs)$|^\.oxlintrc\.json$|^ruff\.toml$|^smoke\.mjs$|^Geretsried\.html$/,[]]
]
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean)
const files=[...new Set([...git('diff','--name-only','-z','HEAD'),...git('ls-files','-z','--others','--exclude-standard')])], touched=new Map
for(const file of files) for(const area of RULES.find(([rule])=>rule.test(file))?.[1]??EVERYTHING) touched.set(area,[...touched.get(area)??[],file])
// The engine also holds the weather.
if(files.some(f=>/^engine\/(weather|names)/.test(f))) touched.set('weather',files)

// ---- The steps ----
const node=(file,...more)=>[process.execPath,file,...more], local=(file,...more)=>[process.execPath,'--import','./tools/district.mjs',file,...more]
const here={DISTRICT:district}, plan={...here,PLAN:'1'}, rules=(name,part)=>({name,run:local('traffic.test.mjs',part),env:plan,after:['district plan'],on:['traffic','engine','data']})
const crop=fileURLToPath(places(district).crop)
const STEPS=[
  {name:'names',run:['python3','names.py'],on:['engine','data','traffic','weather','host'],only:()=>files.includes('names.json') || all},
  {name:'lint',run:['pnpm','lint'],after:['names'],on:[]},
  {name:'scenes',run:node('tools/scene.mjs'),after:['engine'],on:['traffic','engine']},
  {name:'engine',run:['sh','build.sh','engine'],after:['names'],on:['engine']},
  {name:'engine tests',run:['blood','test'],folder:'engine/',after:['engine'],on:['engine']},
  {name:'crop',run:['python3','crop.py',crop,...tiles],after:['names'],on:['data']},
  {name:'distant tiles',run:local('tools/far.mjs'),env:here,after:['engine','crop'],on:['engine','data']},
  {name:'geometry',run:local('geometry.test.mjs',...given.filter(a=>a==='--accept')),env:here,after:['distant tiles'],on:['engine','data']},
  {name:'relief',run:local('relief.test.mjs'),env:here,after:['engine','crop'],on:['engine','data']},
  // The staged scenes fit the timetable of the town, and most of them are in the centre.
  {name:'street life',run:local('life.test.mjs'),env:{DISTRICT:'0,0'},after:['engine'],on:['engine']},
  {name:'crossings',run:local('people.test.mjs'),env:here,after:['engine','crop'],on:['traffic']},
  // Plans only if something is different for the planner, see traffic/facts.mjs.
  {name:'district plan',run:local('traffic/build.mjs'),env:plan,after:['engine','crop'],on:['traffic','engine','data']},
  rules('rules: cars and people','follow'),rules('rules: buses','buses'),rules('rules: main roads','roads'),
  {...rules('rules: customers','customers'),only:()=>tiles.includes('4,4'),why:'Am Stern is not in this district'},
  {name:'weather',run:node('weather.test.mjs'),after:['engine'],on:['weather']},
  {name:'search',run:node('find.test.mjs'),on:['host']},
  {name:'labels',run:node('labels.test.mjs'),on:['host']},
  // Shows that the page still fits into one file. It is not kept.
  {name:'bundle',run:local('bundle.mjs'),env:{DISTRICT:'0,0'},after:['names'],on:['host']},
  {name:'browser look',run:node('tools/look.mjs',district),after:['engine','distant tiles'],on:['host','look','weather','engine','data']}
]
// What the rules find in the plan of a district although nothing is wrong in the town. The plan is another one there, because lines and streets end at its edge.
const KNOWN={'4,4':'a bus passes a red light: 1320,1680 at 521.9 (1x)','3,5':'a bus leaves out a stop: 370 Königsdorf, Ortsmitte: Feuerwehr 1851,2527'}
// Why a step runs, or why not.
function choose(step){
  if(step.only && !step.only()) return {off:step.why??'names.json is the same'}
  if(all || !step.on.length) return {}
  return step.on.some(a=>touched.has(a))?{}:{off:`no change in ${step.on.join(', ')}`}
}
const chosen=STEPS.filter(s=>!choose(s).off), left=STEPS.filter(s=>choose(s).off), state=new Map

console.log(`District ${district}: ${tiles.length} tiles. Changed: ${files.length?[...files.slice(0,6),...files.length>6?[`${files.length-6} more`]:[]].join(', '):'nothing'}`)
console.log('Runs: '+chosen.map(s=>s.name).join(', '))
// What an earlier run has cropped may be out of date. Plans say themselves what they were made from.
const kept=new URL('.cache/district/',root)
if(existsSync(kept)) for(const name of readdirSync(kept)) rmSync(places(name).crop,{recursive:true,force:true})

const env={...process.env,PATH:[process.env.PATH,join(homedir(),'.blood/bin')].join(delimiter)}
const seconds=since=>((performance.now()-since)/1000).toFixed(1).padStart(5)+' s'
// The part of a report that says what is wrong: no stack, nothing that is ok, and what assert says only once.
const NOISE=/^\s+at |^node:internal|triggerUncaught|^\s*\^+$|^Node\.js v|ELIFECYCLE|^> |^\s+[\d.]+ s$| ok$/
function told(text){
  const lines=text.split(/^\s+generatedMessage:/m)[0].split('\n').filter(l=>l.trim() && !NOISE.test(l))
  return lines.slice(-30).map(l=>'    '+l.slice(0,400)).join('\n')
}
function start({name,run:[program,...args],env:more,folder=''}){
  const since=performance.now()
  return new Promise(done=>{
    let text=''
    const child=spawn(program,args,{cwd:new URL(folder,root),env:{...env,...more}})
    for(const out of [child.stdout,child.stderr]) out.on('data',d=>{text+=d})
    child.on('error',error=>{text+=error.message})
    child.on('close',code=>{
      console.log(`${code===0?'  ok  ':'  FAIL'} ${seconds(since)}  ${name}`)
      if(code!==0) console.log(told(text))
      else for(const line of text.split('\n')) if(/^Traffic: |^Geometry: |^ *\d+ px, /.test(line)) console.log('                '+line.trim().slice(0,300))
      done(code===0)
    })
  })
}
// Each step waits only for those it needs. The others run at the same time.
function result(step){
  if(!state.has(step.name)) state.set(step.name,(async()=>{
    for(const need of (step.after??[]).map(n=>chosen.find(s=>s.name===n)).filter(Boolean)) if(!await result(need)){
      console.log(`  FAIL     -     ${step.name}: not run, because "${need.name}" failed`)
      return false
    }
    return start(step)
  })())
  return state.get(step.name)
}
const results=await Promise.all(chosen.map(result)), failed=chosen.filter((_,k)=>!results[k])
if(left.length) console.log('Skipped:\n'+left.map(s=>`  ${s.name}: ${choose(s).off}`).join('\n'))
console.log('Only pnpm check covers: the traffic of the whole town and its other tiles, the search index, Geretsried.html, and all flights, controls and lightings in smoke.mjs.')
if(KNOWN[district] && failed.some(s=>s.name==='rules: buses')) console.log(`Known in this district without any change: "${KNOWN[district]}". Anything else is new.`)
console.log(`${failed.length?'FAIL: '+failed.map(s=>s.name).join(', '):`ok: ${chosen.length} of ${STEPS.length} steps`} (${seconds(0).trim()})`)
process.exitCode=failed.length?1:0
