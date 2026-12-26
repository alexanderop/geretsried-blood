// Decides which tiles have their detail, and fetches what is missing. A failed download is tried again later;
// until then the tile keeps the version it has, at worst the bare ground.
import {TILE} from './names.js'
import {load} from './load.js'
import {DETAIL,MOST,metres,distanceTo} from './levels.js'

// Downloads at the same time: tiles in detail, distant versions.
const NEAR=2, FAR=8
// Seconds until the first further attempt, and at most.
const PAUSE=[2,30]

// kept holds the files that have arrived already, so that another attempt only fetches the rest.
const gather=(names,signal,kept)=>Promise.all(names.map(async name=>kept[name]??=await load(name,true,signal)))
export const fetchNear=(tile,signal,kept)=>gather([tile.data,tile.traffic,tile.photo,tile.ground,...tile.signs?[tile.signs]:[]],signal,kept)
const fetchFar=(tile,signal,kept)=>gather([tile.far,tile.distant],signal,kept)

export function createStream({world,files,camera,request}){
  const {tiles}=world, jobs=tiles.map((tile,i)=>({tile,files:files[i],near:{tries:0,again:0,kept:{}},far:{tries:0,again:0,kept:{},tried:false},rank:0,here:0}))
  let settled, changed=()=>{}
  const all=new Promise(done=>{settled=done})
  // Runs one download. part is the near or far half of a job.
  function run(part,get,raise,job){
    const stop=part.stop=new AbortController
    return get(job.files,stop.signal,part.kept).then(files=>raise(job.tile,files,stop.signal)).then(()=>{part.tries=0;part.kept={}},err=>{
      if(stop.signal.aborted) return
      // As long as something arrives, the connection is worth another attempt soon.
      const got=Object.keys(part.kept).length
      if(got>(part.got ?? 0)) part.tries=0
      part.got=got
      const wait=Math.min(PAUSE[1],PAUSE[0]*2**part.tries++)*1000
      part.again=performance.now()+wait
      setTimeout(request,wait+20)
      console.warn('Map tile '+job.tile.at+' is tried again in '+wait/1000+' s.',err.message)
    }).finally(()=>{
      if(part.stop===stop) part.stop=null
      part.tried=true
      if(jobs.every(j=>j.tile.far || j.far.tried)) settled()
      changed()
      request()
    })
  }
  const near=(job,early)=>run(job.near,early?()=>early:fetchNear,world.raiseNear,job)
  const due=part=>!part.stop && part.again<=performance.now()
  // Distant versions are fetched once open is set.
  let open=false, missing=0
  // Chooses again what is needed. Runs once per frame. quiet leaves it at the first tile.
  function attend(quiet){
    const eye=[camera.eyeX,camera.eyeY,camera.eyeZ], flying=camera.flying>0, goal=flying?camera.goal():eye, [reach,limit]=metres(DETAIL)
    // During a flight only the place where it ends counts: what lies between is passed too quickly.
    for(const job of jobs){
      const {tile}=job, there=distanceTo(goal,tile,TILE/2)
      job.here=distanceTo(eye,tile,TILE/2)
      job.there=there
      job.rank=there*(flying || tile.seen?1:1.5)
      tile.away=Math.min(job.here,there)
    }
    const order=[...jobs].sort((a,b)=>a.rank-b.rank), wanted=new Set(order.filter(job=>job.there<reach && !(quiet && job!==jobs[0])).slice(0,MOST.tiles))
    order.forEach((job,i)=>{job.tile.finest=i<MOST.photos})
    const have=jobs.filter(job=>job.tile.near)
    let room=MOST.tiles+MOST.spare-have.length
    for(const job of have.sort((a,b)=>b.tile.away-a.tile.away)) if(!wanted.has(job) && (job.tile.away>limit || room<1)){world.clear(job.tile);room++}
    for(const job of jobs) if(job.near.stop && !wanted.has(job)){
      job.near.stop.abort()
      Object.assign(job.near,{stop:null,kept:{}})
    }
    let busy=jobs.filter(job=>job.near.stop).length
    for(const job of order) if(wanted.has(job) && busy<NEAR && busy<room && !job.tile.near && !job.tile.leaving && due(job.near)){near(job);busy++}
    if(open){
      let count=jobs.filter(job=>job.far.stop).length
      for(const job of order) if(count<FAR && !job.tile.far && due(job.far)){run(job.far,fetchFar,world.raiseFar,job);count++}
    }
    missing=[...wanted].filter(job=>!job.tile.near).length+jobs.filter(job=>!job.tile.far).length
  }
  // For outside checks: how many tiles have their detail, and how much is still to come for this view.
  function report(){
    const {dataset}=document.body, now={detail:tiles.filter(t=>t.near).length,loading:missing+(world.tuning()?1:0)}
    for(const [name,count] of Object.entries(now)) if(dataset[name]!==String(count)) dataset[name]=count
  }
  addEventListener('online',()=>{
    for(const {near,far} of jobs) near.again=far.again=0
    request()
  })
  return {attend,report,all,first(early,kept){
    jobs[0].near.kept=kept
    return near(jobs[0],early)
  },watch(call){changed=call;call()},open(){open=true;request()},count:()=>tiles.filter(t=>t.far || t.near).length}
}
