// Plans the traffic again if anything it depends on has changed: node traffic/build.mjs
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
const root=new URL('../',import.meta.url), at=name=>new URL(name,root), tiles=JSON.parse(readFileSync(at('tiles.json')))
const towns='src/data/towns/geretsried-', inputs=['city.wasm','names.json','tiles.json','heights.bin',...tiles.map(t=>t.data),...['roads','lanes','paths','buses','stern'].map(n=>towns+n+'.json'),...readdirSync(at('traffic/')).map(n=>'traffic/'+n)]
const digest=names=>{const hash=createHash('sha256');for(const name of names) hash.update(name).update(readFileSync(at(name)));return hash.digest('hex')}
const outputs=tiles.map(t=>t.traffic), stamp=at('.cache/traffic.txt'), now=()=>digest(inputs)+' '+(outputs.every(n=>existsSync(at(n)))?digest(outputs):'')
if(existsSync(stamp) && readFileSync(stamp,'utf8')===now()) console.log('Traffic: nothing has changed')
else{
  await import('./plan.mjs')
  mkdirSync(at('.cache/'),{recursive:true})
  writeFileSync(stamp,now())
}
