// The thread that builds tiles, see crew.js.
import {startMason} from './mason.js'
import {pixels} from './photo.js'

let mason
onmessage=async({data:[id,job,...args]})=>{
  try{
    if(job==='start') mason=await startMason(...args)
    const result=job==='start'?true:job==='photo'?await pixels(...args):mason[job](...args)
    const lists=Array.isArray(result)?result:result.buffer?[result]:Object.values(result)
    postMessage([id,result],lists.filter(l=>ArrayBuffer.isView(l)).map(l=>l.buffer))
  }catch(err){postMessage([id,null,err.message])}
}
