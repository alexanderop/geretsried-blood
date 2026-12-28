// The street network: lanes with a direction, and the turns between them. Streets, one-way rules,
// speed limits, signs and turn restrictions come from OpenStreetMap (geretsried-roads.json), widths
// from the drawn streets, and the lanes of the B11 junction from geretsried-lanes.json.
import {Line,WIDE,bend,shifted,rounded,far,clamp} from './geometry.mjs'
import {json,local,onMap,street,outside,solid,posts,dodged,aisles,busways} from './survey.mjs'

export const CAR=[2.08,.88], AXLES=1.3
const RANKS={motorway:6,trunk:6,primary:6,secondary:5,tertiary:4,unclassified:2.5,residential:2,living_street:1,service:.5}
const LIMITS={6:70,5:50,4:50,2.5:50,2:30,1:7}
// The kerbs of the bays for buses there.
export const kerbs=json('src/data/towns/geretsried-lanes.json').bays.map(points=>new Line(points))
const hand=json('src/data/towns/geretsried-lanes.json')

// Is a point in the part that is traced by hand?
export const inZone=([x,z])=>{
  let inside=false
  const ring=hand.zone
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i], [c,d]=ring[j]
    if(b>z!==d>z && x<(c-a)*(z-b)/(d-b)+a) inside=!inside
  }
  return inside
}
// Parts of a line on which a test holds, sampled every metre.
function pieces(line,test,least){
  const parts=[], steps=Math.ceil(line.length)
  let from=null
  for(let k=0;k<=steps;k++){
    const s=line.length*k/steps, yes=test(line.at(s))
    if(yes && from===null) from=s
    if(from!==null && (!yes || k===steps)){const to=yes?s:s-line.length/steps;if(to-from>least) parts.push([from,to]);from=null}
  }
  return parts
}

// A main road is driven at full speed, so its corners are as wide as the lane allows.
const bends=s=>s.rank>=6 && !s.ring?WIDE:14, slightly=(a,b)=>a.rank>=6 && b.rank>=6?[80,40,20,14,9,6]:[14,9,6,20]

export function network(){
  const town=json('src/data/towns/geretsried-roads.json'), closed=['private','no','permit','delivery','customers']
  // ---- Streets between junctions ----
  const ways=[...town.ways,...aisles,...busways].filter(w=>RANKS[w.highway.replace('_link','')] && ![w.access,w.motor_vehicle,w.vehicle].some(v=>closed.includes(v)) && w.tunnel===undefined
    && w.points.some(p=>onMap(...local(p),60))).map(w=>{
    const back=w.oneway==='-1', turn=list=>back?[...list].reverse():list
    const rank=RANKS[w.highway.replace('_link','')]-(w.highway.endsWith('_link')?.5:0)+(w.highway==='residential' && Number(w.maxspeed)>=50?.5:0)
    return {id:w.osm,rank,lot:w.lot,once:back || ['yes','true','1'].includes(w.oneway) || w.junction==='roundabout',ring:w.junction==='roundabout',
      speed:(Number(w.maxspeed)||LIMITS[Math.ceil(rank)] || 30)/3.6*.92,nodes:turn(w.nodes),points:turn(w.points).map(local)}
  })
  const degree=new Map
  for(const w of ways) w.nodes.forEach((n,i)=>degree.set(n,(degree.get(n)??0)+(i && i<w.nodes.length-1?2:1)))
  let streets=[]
  for(const w of ways) for(let i=0,from=0;i<w.nodes.length;i++) if(i && (degree.get(w.nodes[i])!==2 || i===w.nodes.length-1)){
    streets.push({...w,first:w.id,last:w.id,nodes:w.nodes.slice(from,i+1),points:w.points.slice(from,i+1),speeds:Array(i-from+1).fill(w.speed)})
    from=i
  }
  // Two streets that only continue each other become one.
  const flip=s=>({...s,first:s.last,last:s.first,nodes:[...s.nodes].reverse(),points:[...s.points].reverse(),speeds:[...s.speeds].reverse()})
  for(let again=true;again;){
    again=false
    const ends=new Map
    for(const s of streets) for(const n of [s.nodes[0],s.nodes.at(-1)]) ends.set(n,[...ends.get(n)??[],s])
    for(const [n,list] of ends){
      if(degree.get(n)!==2 || list.length!==2 || list[0]===list[1]) continue
      let [a,b]=list
      if(a.once!==b.once || a.rank!==b.rank || a.ring!==b.ring) continue
      if(a.once){if(a.nodes.at(-1)!==n) [a,b]=[b,a];if(a.nodes.at(-1)!==n || b.nodes[0]!==n) continue}
      else{if(a.nodes.at(-1)!==n) a=flip(a);if(b.nodes[0]!==n) b=flip(b)}
      const one={...a,last:b.last,nodes:[...a.nodes,...b.nodes.slice(1)],points:[...a.points,...b.points.slice(1)],speeds:[...a.speeds,...b.speeds.slice(1)]}
      streets=[...streets.filter(s=>!list.includes(s)),one]
      again=true
      break
    }
  }
  // ---- Lanes ----
  const lanes=[], starts=new Map, arrivals=new Map
  const put=(map,key,lane)=>map.set(key,[...map.get(key)??[],lane])
  function add(lane){
    lane.id=lanes.length
    lanes.push(lane)
    if(lane.from) put(starts,lane.from,lane)
    if(lane.to) put(arrivals,lane.to,lane)
    return lane
  }
  // Where a car on this line would touch something, as positions along it.
  const blocked=line=>{
    const list=[]
    for(let s=0;s<=line.length;s+=.8) if(solid.hit([...line.pose(s,AXLES),...CAR],0,.12)) list.push(s)
    return list
  }
  // Where a street splits into one carriageway per direction, both begin at the same mapped point. The cars there
  // keep to the right as before.
  const meeting=new Map
  for(const s of streets) for(const n of [s.nodes[0],s.nodes.at(-1)]) meeting.set(n,[...meeting.get(n)??[],s])
  const splits=(s,end)=>{
    const n=s.nodes.at(end), others=(meeting.get(n)??[]).filter(o=>o!==s)
    return s.once && !s.ring && others.length===2 && others.some(o=>!o.once) && others.some(o=>o.once && !o.ring && o.nodes.at(-1-end)===n)
  }
  function aside(line,first,last){
    if(!first && !last) return line
    const points=[], n=Math.ceil(line.length/1.5)
    for(let k=0;k<=n;k++){
      const s=line.length*k/n, [x,z]=line.at(s), [u,v]=line.way(s), near=Math.max(0,first?1-s/10:0,last?1-(line.length-s)/10:0), d=1.5*near*near*(3-2*near)
      points.push([x-v*d,z+u*d])
    }
    return new Line(points)
  }
  let links=0
  for(const s of streets){
    // The drawn street is the reference, so that nobody drives beside it.
    const halves=[]
    const points=s.points.map((p,i)=>{
      const [gap,on]=street(...p), q=s.points[Math.min(i+1,s.points.length-1)], o=s.points[Math.max(0,i-1)]
      halves.push(Math.min(...[[p,q],[p,o]].filter(([a,b])=>a!==b).map(([a,b])=>street((a[0]+b[0])/2,(a[1]+b[1])/2)[2]||9)))
      return gap<1.6?on:p
    })
    if(!s.once && Math.min(...halves)<1.9) continue
    const link=links++, middle=new Line(points)
    for(const [from,to] of pieces(middle,p=>onMap(...p,14),25<middle.length?25:.5)){
      const whole=[from<.5,to>middle.length-.5], pick=middle.part(from,to)
      const near=pick.map(p=>{let k=0;points.forEach((q,j)=>{if(far(p,q)<far(p,points[k])) k=j});return k})
      const pair=[]
      for(const way of s.once?[1]:[1,-1]){
        const line=way>0?pick:[...pick].reverse(), at=way>0?near:[...near].reverse()
        let best=null
        for(const wish of s.once?[0]:[9,1.3,1.12,1]){
          const track=aside(new Line(shifted(line,at.map(k=>s.once?0:Math.min(wish,1.75,Math.max(1,halves[k]/2))),bends(s))),whole[0] && splits(s,0),whole[1] && splits(s,-1))
          const hits=blocked(track)
          if(!best || hits.length<best.hits.length) best={track,hits}
          if(!hits.length) break
        }
        // Oncoming traffic then has to wait its turn, which the timetable takes care of.
        if(best.hits.length){const track=dodged(best.track,[...CAR],AXLES,.16,3.2,0), hits=blocked(track);if(hits.length<best.hits.length) best={track,hits}}
        const {track,hits}=best, speedAt=t=>s.speeds[at[clamp(Math.round(t*(at.length-1)),0,at.length-1)]]
        const nodes=way>0?[s.nodes[0],s.nodes.at(-1)]:[s.nodes.at(-1),s.nodes[0]], ends=way>0?whole:[whole[1],whole[0]]
        // Inside the zone the lanes of the hand-made junction take over.
        const open=pieces(track,p=>!inZone(p),Math.min(12,track.length*.6)), cut=open.length!==1 || open[0][1]-open[0][0]<track.length-1.5
        for(const [a,b] of cut?open:[[0,track.length]]){
          const lane=add({link,rank:s.rank,lot:s.lot,ring:s.ring,half:halves[at[0]],line:new Line(track.part(a,b)),speed:p=>speedAt((a+p)/track.length),hits:hits.filter(h=>h>=a && h<=b).map(h=>h-a),
            from:a<1.5 && ends[0]?nodes[0]:null,to:b>track.length-1.5 && ends[1]?nodes[1]:null,way:way>0?[s.first,s.last]:[s.last,s.first]})
          lane.entry=a<1.5 && !ends[0];lane.exit=b>track.length-1.5 && !ends[1]
          lane.joins=b<track.length-1.5;lane.leaves=a>1.5
          pair.push([lane,way,a,b,track.length])
        }
      }
      for(const [lane,way,a,b,l] of pair) lane.twin=pair.find(([,w,c,d])=>w!==way && Math.abs(l-d-a)<14 && Math.abs(l-c-b)<14)?.[0]
    }
  }
  // ---- The hand-made junction ----
  for(const h of hand.lanes){
    const line=new Line(rounded(h.points,9))
    const lane=add({link:links++,name:h.name,rank:h.rank??6,half:1.7,line,speed:p=>h.ramp && (h.ramp<0?p<-h.ramp:p>line.length-h.ramp-4)?Math.min(5,h.speed):h.speed,hits:[],hand:true,way:[],ramp:h.ramp,
      signal:h.signal===undefined?null:{group:h.signal,at:line.nearest(h.line)[1]},gives:(h.gives??[]).map(p=>line.nearest(p)[1]),share:h.share,
      entry:h.ramp<0,exit:h.ramp>0})
    lane.leaves=!lane.entry;lane.joins=!lane.exit
  }
  // A street that ends just before the edge of the map leads on over it.
  const over=(p,u)=>{for(let d=0;d<20;d+=2) if(!onMap(p[0]+u[0]*d,p[1]+u[1]*d)) return [p[0]+u[0]*(d+6),p[1]+u[1]*(d+6)];return null}
  for(const lane of lanes){
    if(lane.hand) continue
    const {line}=lane, only=(map,key)=>(map.get(key)??[]).every(l=>l===lane || l===lane.twin), [u,v]=line.way(0)
    if(lane.to && only(starts,lane.to)){const p=over(line.at(line.length),line.way(line.length));if(p){lane.line=new Line([...line.points,p]);lane.exit=true}}
    if(lane.from && only(arrivals,lane.from)){const p=over(line.at(0),[-u,-v]);if(p){lane.line=new Line([p,...lane.line.points]);lane.entry=true;lane.hits=lane.hits.map(h=>h+far(p,line.points[0]))}}
  }
  const joins=lanes.filter(l=>l.joins), leaves=lanes.filter(l=>l.leaves)
  for(const a of joins) for(const b of leaves){
    if(!a.hand && !b.hand) continue
    const p=a.line.at(a.line.length), q=b.line.at(0), u=a.line.way(a.line.length), v=b.line.way(0), ahead=(q[0]-p[0])*u[0]+(q[1]-p[1])*u[1], side=Math.abs((q[0]-p[0])*u[1]-(q[1]-p[1])*u[0])
    if(u[0]*v[0]+u[1]*v[1]<.75 || ahead<-3 || ahead>16 || side>3.2) continue
    ;(a.next??=[]).push(b)
    ;(b.before??=[]).push(a)
  }
  // ---- Rules at the end of each lane ----
  const signs=new Map(town.signs.map(s=>[s.osm,s])), signed=new Map
  for(const w of ways) w.nodes.forEach((n,i)=>{const s=signs.get(n);if(s && s.kind!=='traffic_signals') signed.set(n,{...s,p:street(...w.points[i])[0]<1.6?street(...w.points[i])[1]:w.points[i]})})
  for(const lane of lanes){
    if(lane.hand) continue
    const l=lane.line.length
    for(const s of signed.values()){
      const [gap,at]=lane.line.nearest(s.p)
      if(gap<2.6 && at>l-28 && at>l*.5 && lane.to) lane.sign=s.kind
    }
    for(const p of posts){
      const [gap,at]=lane.line.nearest([p.x,p.z]), u=lane.line.way(at), q=lane.line.at(at)
      const right=(p.x-q[0])*-u[1]+(p.z-q[1])*u[0]
      if(gap<6 && right>0 && u[0]*p.u+u[1]*p.v<-.8 && at>1 && at<l-.5 && at>l-36) lane.signal={group:3+p.phase,at,post:p}
    }
  }
  const banned=(a,b)=>{
    for(const {rule,from,via,to} of town.bans){
      if(via!==a.to || from!==a.way[1]) continue
      if(rule.startsWith('no_') && to===b.way[0]) return true
      if(rule.startsWith('only_') && to!==b.way[0]) return true
    }
    return false
  }
  const follow=a=>a.next??(a.to?(starts.get(a.to)??[]).filter(b=>b!==a.twin && b.link!==a.link && !banned(a,b)):[])
  // ---- Turns ----
  const cache=new Map
  // between lists lanes too short to have a shape of their own.
  function turn(a,b,between=[]){
    const key=[a.id,...between.map(l=>l.id),b.id].join()
    if(!cache.has(key)) cache.set(key,shape(a,b))
    return cache.get(key)
  }
  // How far the wheels leave the carriageway, summed up along a line.
  const astray=line=>{
    let sum=0
    for(let s=0;s<=line.length;s+=.6){
      const [x,z,u,v]=line.pose(s,AXLES)
      let most=0
      for(const c of [-1.3,1.3]) for(const d of [-.75,.75])most=Math.max(most,outside(x+u*c-v*d,z+v*c+u*d))
      if(most>.12) sum+=most
    }
    return sum
  }
  function shape(a,b){
    const la=a.line.length, lb=b.line.length, most=[a.leaves||a.entry?la-1:la*.49,b.joins||b.exit?lb-1:lb*.49]
    const u=a.line.way(la), v=b.line.way(0), p=a.line.at(la), q=b.line.at(0), cross=u[0]*v[1]-u[1]*v[0], dot=u[0]*v[0]+u[1]*v[1], angle=Math.atan2(cross,dot), slight=Math.abs(angle)<.22
    let best=null
    // swing: how far a driver pulls out to the left before and after a tight right turn.
    const consider=(radius,before,after)=>{
      let ta, tb, points
      if(slight) ta=tb=radius*.5
      else{
        // From where both lanes would meet, back by the length of a tangent.
        const x=q[0]+v[1]*after-p[0]-u[1]*before, z=q[1]-v[0]*after-p[1]+u[0]*before, along=(x*v[1]-z*v[0])/cross, past=(x*u[1]-z*u[0])/cross, t=radius*Math.tan(Math.min(Math.abs(angle),2.7)/2)
        ta=t-along;tb=t+past
      }
      const run=[before?5+before*2:0,after?5+after*2:0]
      if(before && ta+run[0]>most[0] || after && tb+run[1]>most[1]) return
      if(before || after){
        const from=[p[0]+u[1]*before-u[0]*ta,p[1]-u[0]*before-u[1]*ta], to=[q[0]+v[1]*after+v[0]*tb,q[1]-v[0]*after+v[1]*tb]
        ta+=run[0];tb+=run[1]
        ta=clamp(ta,.1,most[0]);tb=clamp(tb,.1,most[1])
        points=[...before?bend(a.line.at(la-ta),a.line.way(la-ta-.01),from,u).slice(0,-1):[],...bend(before?from:a.line.at(la-ta),u,after?to:b.line.at(tb),v),...after?bend(to,v,b.line.at(tb),b.line.way(tb+.01)).slice(1):[]]
      }else{
        ta=clamp(ta,.1,most[0]);tb=clamp(tb,.1,most[1])
        points=bend(a.line.at(la-ta),a.line.way(la-ta-.01),b.line.at(tb),b.line.way(tb+.01))
      }
      const test=new Line([...a.line.part(Math.max(0,la-ta-3),la-ta).slice(0,-1),...points,...b.line.part(tb,Math.min(lb,tb+3)).slice(1)])
      let hits=0
      if(!a.hand || !b.hand) for(let s=0;s<=test.length;s+=.5) if(solid.hit([...test.pose(s,AXLES),...CAR],0,.05)) hits++
      const cost=hits*50+(a.hand || b.hand?0:astray(test)*4)+(before+after)*.4
      if(!best || cost<best.cost-.05) best={ta,tb,points,hits,angle,cost}
    }
    for(const radius of slight?slightly(a,b):angle>0?[4.6,3.9,3.3,5.4,6.5,9,12]:[7.5,6.4,5.4,9,4.6,12]){consider(radius,0,0);if(best.cost<.3) return best}
    if(angle>.5) for(const radius of [4.2,3.4,5.2]) for(const [before,after] of [[0,.8],[.6,.8],[.6,1.6],[0,1.6],[1.2,1.6],[1.2,2.4],[0,2.4]]) consider(radius,before,after)
    // Too tight to drive without crossing the pavement.
    if(best.cost>8 && Math.abs(angle)>.5) best.hits||=1
    return best
  }
  function rule(a,b,angle){
    const left=angle<-.5, others=a.hand||a.joins?[]:(arrivals.get(a.to)??[]).filter(l=>l!==a && l.link!==a.link), signal=a.signal
    const wide=Math.max(0,...(a.hand?[]:[...others,...starts.get(a.to)??[]]).filter(l=>l.link!==a.link && Math.abs(l.line.way(l.from===a.to?0:l.line.length)[0]*a.line.way(a.line.length)[0]+l.line.way(l.from===a.to?0:l.line.length)[1]*a.line.way(a.line.length)[1])<.8).map(l=>l.half))
    const at=signal?signal.at:a.line.length-Math.max(1,wide+.9)
    const top=Math.max(0,...others.map(l=>l.rank)), u=a.line.way(a.line.length)
    // Oncoming traffic on a street of the same rank matters only to those who turn left.
    const same=others.some(l=>{const v=l.line.way(l.line.length);return l.rank===a.rank && u[0]*v[0]+u[1]*v[1]>-.8})
    const kind=a.sign==='stop'?'stop':a.sign==='give_way' || top>a.rank || (others.some(l=>l.ring) && !a.ring)?'yield':!others.length?'free':same && !a.ring?'equal':'free'
    return {at,kind,left,group:signal?.group??null,post:signal?.post}
  }
  // One way through the network as a single line, with the places where a car may have to wait.
  // begin is where on the first lane it starts.
  function track(route,begin=0){
    const points=[], spots=[], limits=[], ramps=[]
    let long=0, blocked=0
    const push=list=>{for(const p of list){if(points.length) long+=far(points.at(-1),p);points.push(p)}}
    for(let i=0;i<route.length;){
      const a=route[i]
      let k=i+1
      while(k<route.length-1 && route[k].line.length<9 && !route[k].hand && !route[k].joins && !route[k].leaves) k++
      const b=route[k], link=b && turn(a,b,route.slice(i+1,k)), end=b?a.line.length-link.ta:a.line.length
      if(end<begin-.5) return null
      const zero=long-begin
      blocked+=a.hits.filter(h=>h>=begin && h<=end).length+(link?.hits??0)
      if(end>begin+.05) push(a.line.part(begin,end))
      limits.push([zero+begin,s=>a.speed(s-zero)])
      for(const g of a.gives??[]) if(g>begin && g<end) spots.push({at:g,kind:'yield',left:false,group:null,line:zero+g})
      if(a.hand && a.signal) spots.push({at:a.signal.at,kind:'free',left:false,group:a.signal.group,line:zero+a.signal.at})
      if(a.ramp) ramps.push(a.ramp<0?[-1,zero-a.ramp]:[1,zero+a.line.length-a.ramp])
      if(b){
        const r=b.drive?{at:a.line.length-link.ta-1,kind:'free',left:link.angle<0,group:null}:rule(a,route[i+1],link.angle)
        if(!a.hand) spots.push({...r,line:zero+r.at,lane:a})
        push(link.points.slice(1))
        begin=link.tb
      }
      i=k
    }
    return {line:new Line(points),spots:spots.filter(s=>s.line>5).sort((a,b)=>a.line-b.line),limits,ramps,blocked}
  }
  // A turn from a lane into a drive, see homes.mjs.
  const enter=(lane,drive,at,points,angle)=>cache.set([lane.id,drive.id].join(),{ta:lane.line.length-at,tb:0,points,hits:0,angle})
  return {lanes,follow,turn,track,enter}
}
