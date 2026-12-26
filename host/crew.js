// Hands building work to a worker, or does it here where there is none.
import {startMason} from './mason.js'
import {pixels} from './photo.js'

// alone keeps everything on this thread: the single file has one tile and no second script to start.
export async function hire(module,heights,alone){
  const jobs=['ground','tile','far','roofs'], here=async()=>{
    const mason=await startMason(module,heights)
    return {photo:pixels,...Object.fromEntries(jobs.map(job=>[job,async(...args)=>mason[job](...args)]))}
  }
  if(alone) return here()
  try{
    const worker=new Worker(new URL('host/worker.js',document.baseURI),{type:'module'}), open=new Map
    let last=0
    const fail=()=>{for(const {no} of open.values()) no(Error('The worker has stopped'));open.clear()}
    const ask=(...message)=>new Promise((yes,no)=>{open.set(++last,{yes,no});worker.postMessage([last,...message])})
    worker.onerror=fail
    worker.onmessage=({data:[id,result,error]})=>{
      const {yes,no}=open.get(id) ?? {}
      open.delete(id)
      if(error) no?.(Error(error))
      else yes?.(result)
    }
    await ask('start',module,heights)
    return Object.fromEntries(['photo',...jobs].map(job=>[job,(...args)=>ask(job,...args)]))
  }catch(err){
    console.warn('Tiles are built without a worker.',err)
    return here()
  }
}
