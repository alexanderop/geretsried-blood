// Packs the page into one file that opens from disk, without a server.
import {readFileSync,writeFileSync} from 'node:fs'
import {SHADERS,PICTURES,ENGINE,TILES,CENTRE,FIGURES,HEIGHTS,SEARCH,SIGHTS} from './host/assets.js'
const read=(name,encoding)=>readFileSync(new URL('./'+name,import.meta.url),encoding)

// One file holds the centre only. The website loads the other tiles.
const [centre]=JSON.parse(read(TILES))
if(centre.data!==CENTRE) throw Error(`The first tile in ${TILES} must be ${CENTRE}`)
const names=[ENGINE,CENTRE,FIGURES,HEIGHTS,centre.photo,centre.ground,centre.traffic,centre.far,centre.distant,centre.signs,...PICTURES.map(([,file])=>file),...SHADERS]
const assets=Object.fromEntries(names.map(name=>[name,read(name).toString('base64')]))
assets[TILES]=Buffer.from(JSON.stringify([centre])).toString('base64')
// Written by places.py from the same data, for the centre alone.
assets[SEARCH]=read('places.centre.json').toString('base64')
assets[SIGHTS]=read(SIGHTS).toString('base64')
// Pictures of the sights in the centre.
const here=new Set(JSON.parse(read('places.centre.json')).places.map(place=>place[2]))
for(const [,sights] of JSON.parse(read(SIGHTS))) for(const [id] of sights) if(here.has(id)) assets[`sights/${id}.webp`]=read(`sights/${id}.webp`).toString('base64')
const embedded=`const assets=${JSON.stringify(assets)}
async function load(path,binary=false){
  const bytes=Uint8Array.from(atob(assets[path]),c=>c.charCodeAt(0))
  return binary?bytes.buffer:new TextDecoder().decode(bytes)
}
`
// Joins the modules in the order they need each other. They then share one scope, so two
// modules cannot use the same name at the top level, and an import cannot rename.
const done=new Set, owner=new Map
function join(path){
  if(done.has(path)) return ''
  done.add(path)
  const needs=[], source=path==='host/load.js'?embedded:read(path,'utf8')
  const body=source.replace(/^import \{([^}]*)\} from '\.\/(.+)'$/gm,(line,list,file)=>{
    if(/ as /.test(list)) throw Error(`${path}: imports cannot be renamed: ${line}`)
    needs.push(path.includes('/')?path.replace(/[^/]*$/,file):file)
    return ''
  }).replace(/^export /gm,'')
  if(/^\s*(import|export)\b/m.test(body)) throw Error(path+': only plain named imports and exports can be bundled')
  for(const [,name] of body.matchAll(/^(?:async )?(?:function|const|let|class) ([\w$]+)/gm)){
    if(owner.has(name)) throw Error(`${path} and ${owner.get(name)} both declare ${name}`)
    owner.set(name,path)
  }
  return needs.map(join).join('')+body
}
const swap=(html,from,to)=>{
  if(!html.includes(from)) throw Error('index.html lacks '+from)
  return html.replace(from,()=>to)
}
let html=read('index.html','utf8')
html=swap(html,'<link rel="stylesheet" href="style.css">',`<style>${read('style.css','utf8')}</style>`)
html=swap(html,'<script type="module" src="host.js"></script>',`<script type="module">${join('host.js')}</script>`)
writeFileSync(new URL('./Geretsried.html',import.meta.url),html)
