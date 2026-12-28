// What the other linters do not find: notes of blood lint, which alone never fail, and code that nothing uses. pnpm lint runs it.
import {spawnSync} from 'node:child_process'
import {globSync,readFileSync} from 'node:fs'
const root=new URL('../',import.meta.url), found=[]
// It ends with an error when it finds something, but the report is complete.
const {stdout,error}=spawnSync('blood',['lint','--json','--dead'],{cwd:new URL('engine/',root),encoding:'utf8'})
if(error) throw error
const blood=JSON.parse(stdout)
if(!blood.findings) throw Error('blood lint: '+stdout)
for(const {rule,span,message} of blood.findings) found.push(`engine/${span.file}:${span.line} ${message} (${rule})`)
// names.blood is generated and holds all shared numbers, also those that only other languages need.
for(const {name,file} of blood.dead.dead) if(file!=='names.blood') found.push(`engine/${file} nothing uses ${name}`)

// Every export needs an import in another file. What a file does not use itself is found by oxlint. TICKS belongs to PERIOD and TICK.
const files=globSync('{*,host/*,traffic/*,tools/*}.{js,mjs}',{cwd:root}).map(path=>[path,readFileSync(new URL(path,root),'utf8')])
const imported=new Set(files.flatMap(([,text])=>[...text.matchAll(/^import \{([^}]*)\}|\{([^{}]*)\}=await import\(/gm)].flatMap(([,list,later])=>(list??later).split(',').map(name=>name.trim()))))
for(const [path,text] of files) for(const [,first,rest] of text.matchAll(/^export (?:async )?(?:function|const|class) ([\w$]+)(.*)/gm))
  for(const name of [first,...[...rest.matchAll(/, ?([A-Z_]+)=/g)].map(m=>m[1])]) if(!imported.has(name) && name!=='TICKS') found.push(`${path} nothing imports ${name}`)

if(found.length){console.error(found.join('\n'));process.exit(1)}
console.log('Blood has no notes, and every export is used')
