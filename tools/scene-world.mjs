// Puts the small world of a scene in the place of the town: node --import ./tools/scene-world.mjs tools/scene-play.mjs <name>
// The planner reads all its data through one line of traffic/survey.mjs. That line looks here first. Everything else is the code of the town.
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'

const root=new URL('../',import.meta.url), names=JSON.parse(readFileSync(new URL('names.json',root))), R=names.records
const {default:scene}=await import(new URL(`scenes/${process.argv[2]}.mjs`,root))
// The files of the town snapshot count from another point, see local() in survey.mjs.
const mapped=([x,z])=>[x+54,253-z], pairs=list=>list.slice(1).map((b,k)=>[list[k],b])
const {tiles,roads=[],walls=[],stops=[]}=scene, nodes=new Map
const node=p=>{const k=p.join();if(!nodes.has(k)) nodes.set(k,nodes.size+1);return nodes.get(k)}
// Records of ten numbers, as crop.py writes them: the drawn streets and walls of 2.5 m.
const records=[...roads.flatMap(r=>pairs(r.points).map(([a,b])=>[R.road,...a,...b,r.wide/2,2,0,0,0])),
  ...walls.flatMap(w=>pairs(w).map(([a,b])=>[R.wall,a[0],0,a[1],b[0],0,b[1],a[0],2.5,a[1]]))]
// The first line of the town calls at the stops. The planner asks for the others as well, but they find none.
const towns='src/data/towns/geretsried-', refs=[...new Set(JSON.parse(readFileSync(new URL(towns+'buses.json',root))).lines.map(l=>l.ref))].sort(), files={
  'tiles.json':tiles.map(at=>({at,data:'scene/'+at,traffic:`.cache/scenes/${process.argv[2]}_${at.join('_')}.bin`})),
  [towns+'roads.json']:{ways:roads.map((r,k)=>({osm:k+1,highway:r.highway,maxspeed:String(r.speed),nodes:r.points.map(node),points:r.points.map(mapped)})),signs:[],bans:[]},
  [towns+'buses.json']:{stops:stops.map((at,k)=>({osm:k+1,name:'Stop '+(k+1),at:mapped(at)})),bays:[],lines:refs.map((ref,n)=>({ref,from:'a',to:'b',stops:n?[]:stops.map((_,k)=>k+1),ways:n?[]:roads.map((_,k)=>k+1)}))},
  [towns+'lanes.json']:{zone:[],bays:[],lanes:[]},
  [towns+'stern.json']:{}
}
for(const at of tiles) files['scene/'+at]=Buffer.from(new Float32Array(at===tiles[0]?records.flat():[]).buffer)
globalThis.small={scene,file:name=>{const f=files[name];return Buffer.isBuffer(f)?f:f && JSON.stringify(f)}}

const LINE="const read=name=>readFileSync(new URL('../'+name,import.meta.url))"
registerHooks({load(url,context,next){
  const found=next(url,context)
  if(!url.endsWith('/traffic/survey.mjs')) return found
  const source=String(found.source)
  if(!source.includes(LINE)) throw Error('traffic/survey.mjs reads its files in another way now, see tools/scene-world.mjs')
  return {...found,source:source.replace(LINE,LINE.replace('=>','=>globalThis.small.file(name)??'))}
}})
