// Draws a scene from above, at six moments one below the other or side by side, as an SVG. No browser is needed.
const PERIOD=600, GAP=6, HEAD=5, turn=t=>((t%PERIOD)+PERIOD)%PERIOD
// Around the first mistake if there is one, else around the stop of the bus or a change of the light.
function moments({scene,wrong,halt,lights}){
  if(wrong) return [-6,-3,-1,0,1,3].map(d=>[wrong.t+d,d?'':wrong.who])
  if(scene.look.times) return scene.look.times.map(t=>[t,''])
  if(scene.look.light){const {green:[from,to],cycle}=lights[0];return [[-20,'red'],[-1,'red'],[3,'green'],[8,'green'],[to-from-1,'green'],[to-from+6,'red']].map(([d,what])=>[cycle*3+from+d,'light '+what])}
  if(scene.look.turn) return null
  const {arrive,leave}=halt
  return [[arrive-4,'the bus comes'],[arrive+3,'it stands'],[(arrive+leave)/2,'it stands'],[leave,'it leaves'],[leave+5,''],[leave+12,'']]
}
// While the bus is nearest to the middle of the picture.
function nearest({film,scene:{look:{at:[x,z]}}}){
  let best=[1e9,0]
  for(const {t,all} of film) for(const b of all) if(b.bus){const d=Math.hypot(b.x-x,b.z-z);if(d<best[0]) best=[d,t]}
  return [-5,-3,-1,1,3,5].map(d=>[best[1]+d,''])
}
const path=(points,more)=>`<polyline points="${points.map(p=>p.map(v=>v.toFixed(2)).join()).join(' ')}" fill="none" ${more}/>`
const COLOURS={bus:'#1f6f8b',stands:'#c0392b',drives:'#2e7d4f'}
function body(b){
  const angle=Math.atan2(b.v,b.u)*180/Math.PI, tone=b.bus?COLOURS.bus:b.speed<.1?COLOURS.stands:COLOURS.drives
  return `<g transform="translate(${b.x.toFixed(2)} ${b.z.toFixed(2)})"><g transform="rotate(${angle.toFixed(1)})"><rect x="${-b.half}" y="${-b.wide}" width="${2*b.half}" height="${2*b.wide}" rx=".3" fill="${tone}"/><rect x="${b.half-.7}" y="${-b.wide+.2}" width=".4" height="${2*b.wide-.4}" fill="#fff"/></g><text y="${b.bus?b.wide+2:-b.wide-.9}" font-size="1.7" text-anchor="middle">${b.who} · ${b.speed.toFixed(1)}${b.state>4?' · doors':''}</text></g>`
}
// Shows the part that the scene asks for, or the place of a mistake if that lies elsewhere.
export function sheet(all){
  const {scene,film,lights,paths,wrong}=all, {at,wide,high}=scene.look, missed=wrong && (Math.abs(wrong.x-at[0])>wide/2 || Math.abs(wrong.z-at[1])>high/2), [x,z]=missed?[wrong.x,wrong.z]:at, columns=wide>high*2?1:3, W=wide+GAP, H=high+GAP+HEAD
  const lines=[...new Set(paths.map(p=>JSON.stringify(p)))].map(p=>JSON.parse(p)), step=film[1].t, list=moments(all)??nearest(all)
  const still=[...lines.map(p=>path(p,'stroke="#d5d2ca" stroke-width="4"')),...(scene.roads??[]).map(r=>path(r.points,`stroke="#d5d2ca" stroke-width="${r.wide}" stroke-linejoin="round"`)),...lines.map(p=>path(p,'stroke="#fff" stroke-width=".12" stroke-dasharray="1 1"')),
    ...(scene.walls??[]).map(w=>path(w,'stroke="#333" stroke-width=".4"')),...scene.tiles.map(([c,r])=>`<rect x="${c*440-220}" y="${r*440-220}" width="440" height="440" fill="none" stroke="#8e44ad" stroke-width=".25" stroke-dasharray="2 1"/>`)].join('')
  const panels=list.map(([time,what],k)=>{
    const t=turn(time), now=film[Math.round(t/step)], s=l=>((t-l.green[0])%l.cycle+l.cycle)%l.cycle, lamps=lights.map(l=>`<rect x="${l.x-.25}" y="${l.z-2.2}" width=".5" height="4.4" fill="${s(l)<l.green[1]-l.green[0]?'#27ae60':'#e74c3c'}"/>`).join('')
    return `<g transform="translate(${GAP+k%columns*W} ${GAP+Math.floor(k/columns)*H})"><text y="${HEAD-2}" font-size="3" font-weight="bold">${t.toFixed(1)} s ${what}</text><svg y="${HEAD}" width="${wide}" height="${high}" viewBox="${x-wide/2} ${z-high/2} ${wide} ${high}"><rect x="${x-wide/2}" y="${z-high/2}" width="100%" height="100%" fill="#eef1e6"/>${still}${lamps}${now.all.map(body).join('')}</svg></g>`
  })
  const w=GAP+columns*W, h=GAP*2+HEAD+Math.ceil(list.length/columns)*H, scale=1500/w
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="${Math.round(h*scale)}" viewBox="0 0 ${w} ${h}" font-family="Helvetica,Arial,sans-serif" fill="#222"><rect width="100%" height="100%" fill="#fff"/>${panels.join('')}<text x="${GAP}" y="${h-4}" font-size="2.6">${scene.about} Numbers: who · m/s. Red cars stand. Purple: borders of tiles.</text></svg>\n`
}
