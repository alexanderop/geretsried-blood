// How sharp the photo and the ground map of a tile are.
import {gl} from './gpu.js'
import {metres} from './levels.js'

// How often each of them is halved. The finest are only used close by, where they can be seen. old is what it has now.
export function photoLevel(tile,old=[9,9]){
  const within=(size,less)=>tile.away<metres([size,size])[0]*(old[0]<=less?1.3:1.1), crisp=tile.away<metres([.2,.2])[0]*(old[1]?1.1:1.4)
  const photo=tile.finest && within(.4,0)?0:within(.8,1)?1:2
  return [photo,crisp && !photo?0:Math.max(1,photo)]
}
// Exchanges them one at a time.
export function createFocus(camera,develop,request){
  let focusing=false
  function focus(tile){
    const version=tile.near
    if(focusing || !version || version.busy || camera.flying>0) return
    const wanted=photoLevel(tile,version.shrunk), k=wanted.findIndex((v,i)=>v!==version.shrunk[i])
    if(k<0) return
    version.busy=focusing=true
    const name=['photo','ground'][k]
    // After a failure the tile stays busy and keeps the picture it has.
    develop(['ortho','cover'][k],version.files[k],wanted[k]).then(made=>{
      if(version.gone){gl.deleteTexture(made);return}
      gl.deleteTexture(version[name])
      version[name]=made
      version.shrunk[k]=wanted[k]
      version.busy=false
    },err=>console.warn('A photo of map tile '+tile.at+' stays as it is.',err)).finally(()=>{focusing=false;request()})
  }
  return {focus,focusing:()=>focusing}
}
