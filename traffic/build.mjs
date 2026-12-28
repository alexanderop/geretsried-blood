// Plans the traffic again if anything it depends on has changed: node traffic/build.mjs
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
const root=new URL('../',import.meta.url), at=name=>new URL(name,root), tiles=JSON.parse(readFileSync(at('tiles.json')))
const towns='src/data/towns/geretsried-', inputs=['city.wasm','names.json','tiles.json','heights.bin',...tiles.map(t=>t.data),...['roads','lanes','paths','buses','stern'].map(n=>towns+n+'.json'),...readdirSync(at('traffic/')).map(n=>'traffic/'+n)]
const digest=names=>{const hash=createHash('sha256').update(process.version);for(const name of names) hash.update(name).update(readFileSync(at(name)));return hash.digest('hex')}
const outputs=tiles.map(t=>t.traffic), stamp=at('.cache/traffic.txt'), planned=()=>outputs.every(n=>existsSync(at(n)))?digest(outputs):''
// The stamp holds the files that went in, what the planner takes from them (see facts.mjs), and the plan that came out.
const [files,known,plan]=existsSync(stamp)?readFileSync(stamp,'utf8').split('\n'):[], now=digest(inputs), whole=plan && plan===planned()
if(whole && files===now) console.log('Traffic: nothing has changed')
else{
  // This takes seconds, a plan takes minutes.
  const {facts}=await import('./facts.mjs'), seen=facts()
  if(whole && known===seen) console.log('Traffic: nothing that the planner looks at has changed')
  else{
    await import('./plan.mjs')
    console.log('Traffic: planned again')
  }
  mkdirSync(at('.cache/'),{recursive:true})
  writeFileSync(stamp,[now,seen,planned()].join('\n'))
}
