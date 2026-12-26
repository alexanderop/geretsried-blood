// bundle.mjs swaps this file for one that reads the embedded copies.
const PATIENCE=20000

// Fails when nothing arrives for a while, so that a dead connection can be tried again.
export async function load(path,binary=false,signal){
  const stop=new AbortController, quit=()=>stop.abort(signal.reason)
  let timer
  const wait=()=>{clearTimeout(timer);timer=setTimeout(()=>stop.abort(Error(path+' does not arrive')),PATIENCE)}
  signal?.throwIfAborted()
  signal?.addEventListener('abort',quit)
  wait()
  try{
    const response=await fetch(path,{signal:stop.signal})
    if(!response.ok) throw Error(path+' '+response.status)
    const reader=response.body.getReader(), parts=[]
    for(let part;!(part=await reader.read()).done;){parts.push(part.value);wait()}
    const file=new Blob(parts)
    return binary?await file.arrayBuffer():await file.text()
  }finally{
    clearTimeout(timer)
    signal?.removeEventListener('abort',quit)
  }
}
