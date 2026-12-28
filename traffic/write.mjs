// Writes one timetable per tile. Each holds the parts of all journeys that touch the tile, so that a
// tile needs no other one. The format is read by engine/traffic.blood.
import {writeFileSync} from 'node:fs'
import {far} from './geometry.mjs'
import {PERIOD,rows,keys} from './timetable.mjs'
import {tiles,TILE,HALF,posts,tileOf} from './survey.mjs'

// Movers that reach over the edge are kept until they are this far outside. The second number is for buses.
const OVER=[3.2,9.5]
// Leaves out points that lie on a straight line.
function thin(points,least=.012){
  if(points.length<3) return points
  const a=points[0], b=points.at(-1), d=far(a,b)
  let worst=0, at=0
  for(let i=1;i<points.length-1;i++){
    // A round ends where it began, and someone may walk a step beyond the end and back.
    const p=points[i], t=d<.01?-1:((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/d/d, g=t<0?far(a,p):t>1?far(b,p):Math.abs((p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]))/d
    if(g>worst){worst=g;at=i}
  }
  return worst<least?[a,b]:[...thin(points.slice(0,at+1),least).slice(0,-1),...thin(points.slice(at),least)]
}
// How far one stretch may reach into those before and after it: half of them, or all where the map ends.
function room(stretches,n,end,exists){
  const {name,from,to}=stretches[n], last=stretches[n-1], next=stretches[n+1], share=other=>exists(other.name)?.5:1
  return [!last?0:last.name===name?from:Math.ceil(from-(from-last.from)*share(last)),!next?end:next.name===name?to:Math.floor(to+(next.to-to)*share(next))]
}
// legs: {track, drive, kind, seed, parked}. parked is how long it stood there before the leg began.
export function save(legs){
  const files=new Map(tiles.map(t=>[t.at.join(),{runs:[],lines:[],keys:[],known:new Map,floats:0}]))
  for(const {track,drive,kind,seed,parked=0} of legs){
    const p=track.pace, line=track.line, start=drive.start-parked, list=rows(p,drive)
    const points=keys(list,start)
    // Lights go out while it is parked.
    if(parked) points.unshift([0,0,0,2],[Math.max(.1,parked-2),0,0,1])
    const pose=s=>{const q=Math.min(p.n,s/p.step), i=Math.min(p.n-1,Math.floor(q)), a=p.poses[i], b=p.poses[i+1];return [a[0]+(b[0]-a[0])*(q-i),a[1]+(b[1]-a[1])*(q-i)]}, seen=parked?[[start,0],...list]:list, end=seen.length-1
    // Stretches on one tile. The next tile takes over at exactly the same moment, a multiple of 1/1024 s.
    const exact=t=>Math.round(t*1024)/1024, stretches=[]
    for(let i=0;i<=end;i++){
      const [x,z]=pose(seen[i][1]), name=tileOf(x,z).join(), last=stretches.at(-1)
      // Slow walkers can be on a tile for longer than the timetable: they get several stretches.
      if(last?.name===name && seen[i][0]-last.enter<PERIOD-150){last.to=i;continue}
      let t=seen[i][0]
      if(last && last.name===name) last.leave=exact(t)
      else if(last){
        // The moment at which the middle crosses the border.
        const [a,b]=pose(seen[i-1][1]), [c,r]=last.name.split(',').map(Number), f=[[a,x,c],[b,z,r]].map(([from,to,k])=>
          Math.floor((to+HALF)/TILE)===k?1:((k+(to>from?.5:-.5))*TILE-from)/(to-from))
        t=seen[i-1][0]+(t-seen[i-1][0])*Math.max(0,Math.min(1,...f))
        last.leave=exact(t)
      }
      stretches.push({name,from:i,to:i,enter:exact(t),leave:exact(seen[end][0])})
    }
    stretches.forEach(({name,from,to,enter,leave},n)=>{
      const file=files.get(name)
      if(!file || leave<=enter) return
      // A little more on both sides: at the edge of the model there is no other tile to take over.
      const [c,r]=name.split(',').map(Number), near=i=>{const [x,z]=pose(seen[i][1]);return Math.max(Math.abs(x-c*TILE),Math.abs(z-r*TILE))<HALF+OVER[kind===6?1:0]}
      const [first,final]=room(stretches,n,end,name=>files.has(name))
      let i=from, j=to
      while(i>first && near(i-1)) i--
      while(j<final && near(j+1)) j++
      i=Math.max(0,i-1);j=Math.min(end,j+1)
      const begin=exact(seen[i][0]), stop=seen[j][0]
      if(stop-begin>PERIOD) throw Error('A journey stays longer on a tile than the timetable is long')
      let a=0, b=points.length-1
      while(a+1<points.length && points[a+1][0]<=begin-start) a++
      while(b>0 && points[b-1][0]>=stop-start) b--
      const used=points.slice(a,b+1), reach=kind===6?4:3, base=Math.max(0,seen[i][1]-reach), top=Math.min(line.length,seen[j][1]+reach)
      const shape=thin(line.part(base,top)), key=shape.map(q=>q.map(v=>v.toFixed(2))).join()
      if(!file.known.has(key)){file.known.set(key,file.lines.length);file.lines.push(shape)}
      const ramp=track.ramps[0], turn=t=>((t%PERIOD)+PERIOD)%PERIOD
      file.runs.push({kind,seed,start:turn(begin),long:stop-begin+.001,enter:turn(enter),leave:turn(leave),line:file.known.get(key),keys:used.map(([t,s,v,state])=>[t+start-begin,s-base,v,state]),
        base,flip:track.flip?-1:1,ramp:ramp?ramp[1]-base:0,way:ramp?ramp[0]:0})
    })
  }
  let size=0
  for(const {at,traffic} of tiles){
    const {runs,lines}=files.get(at.join()), lights=posts.filter(p=>tileOf(p.x,p.z).join()===at.join()), data=[PERIOD,...at,runs.length,lights.length,0,0,0]
    // First the table of journeys, then the signals, the lines and the keys.
    let next=8+runs.length*14+lights.length*5
    const starts=lines.map(l=>{const k=next;next+=l.length*2;return k})
    for(const r of runs){data.push(r.kind,r.seed,r.start,r.long,r.enter,r.leave,starts[r.line],lines[r.line].length,next,r.keys.length,r.base,r.flip,r.ramp,r.way);next+=r.keys.length*4}
    for(const p of lights) data.push(p.x,p.z,p.u,p.v,3+p.phase+(p.shift??0)/100)
    for(const l of lines) data.push(...l.flat())
    for(const r of runs) data.push(...r.keys.flat())
    if(data.length!==next || data.some(v=>!Number.isFinite(v))) throw Error('Broken timetable for tile '+at)
    writeFileSync(new URL('../'+traffic,import.meta.url),new Uint8Array(new Float32Array(data).buffer))
    size+=data.length*4
    console.log(traffic,runs.length,'journeys',lines.length,'lines',Math.round(data.length*4/1024),'KB')
  }
  return size
}
