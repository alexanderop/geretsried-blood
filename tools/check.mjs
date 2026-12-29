// The check of the whole town: pnpm check. With --built it only tests what is already built: pnpm test.
// Each step is a program of its own that also runs alone, see run. What fails is shown at the end, and then the exit code is 1.
import {availableParallelism} from 'node:os'
import {node,runSteps,seconds} from './steps.mjs'

const given=process.argv.slice(2), built=given[0]==='--built'
if(given.length>(built?1:0)){console.error('Use pnpm check, or pnpm test for what is already built.');process.exit(1)}
// Two cores stay free for the system and the picture on the screen.
const limit=Math.max(1,availableParallelism()-2), CREW=Math.max(1,limit-3)
const BUILD=[
  {name:'names',run:['python3','names.py']},
  {name:'lint',run:['pnpm','lint'],after:['names']},
  {name:'engine',run:['sh','build.sh','engine'],after:['names']},
  {name:'crop',run:['python3','crop.py'],after:['names']},
  {name:'engine tests',run:['blood','test'],folder:'engine/',after:['engine']},
  {name:'distant tiles',run:node('tools/far.mjs'),after:['engine','crop']},
  // Plans only if something is different for the planner. That takes minutes.
  {name:'plan',run:node('traffic/build.mjs'),after:['engine','crop']},
  {name:'bundle',run:node('bundle.mjs'),after:['distant tiles','plan']}
]
const look=(part,more)=>({name:'browser: '+part,run:node('smoke.mjs',part),after:['bundle'],tell:true,...more})
const TESTS=[
  {name:'traffic',run:node('traffic.test.mjs'),env:{CORES:String(CREW)},after:['plan'],cores:CREW,tell:true},
  ...['views-390','views-1440','arrivals','weather','names-1440','names-390','search-1440','search-390'].map(part=>look(part)),
  {name:'people',run:node('people.test.mjs'),after:['plan']},
  {name:'street life',run:node('life.test.mjs'),after:['plan']},
  {name:'relief',run:node('relief.test.mjs'),after:['engine','crop']},
  {name:'geometry',run:node('geometry.test.mjs'),after:['distant tiles']},
  {name:'weather',run:node('weather.test.mjs'),after:['engine']},
  {name:'scenes',run:node('tools/scene.mjs'),after:['engine']},
  {name:'search',run:node('find.test.mjs'),after:['crop']},
  {name:'labels',run:node('labels.test.mjs'),after:['crop']},
  // These measure how smoothly the page runs. The sights only wait for them, so that not too many pages load at once before.
  ...['sights-1440','sights-390','speed-1440','speed-390','tiles-1440','tiles-390','blinks'].map(part=>look(part,{alone:true}))
]
const steps=built?TESTS:[...BUILD,...TESTS], failed=await runSteps(steps,limit)
console.log(`${failed.length?'\nFAIL: '+failed.join(', '):`ok: all ${steps.length} steps`} (${seconds(0).trim()})`)
process.exitCode=failed.length?1:0
