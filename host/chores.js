// Work for the graphics card that is spread over the frames, so that none of them takes long.
import {gl,plain,paper,show} from './gpu.js'

// Bytes that may go to the graphics card in one frame.
const LOAD=3e6

// request asks for a frame.
export function createChores(crew,request){
  const chores=[]
  // Runs a piece of work in one of the next frames. weight is the number of bytes it moves.
  const chore=(weight,run)=>new Promise((yes,no)=>{chores.push({weight,run,yes,no});request()})
  function work(){
    for(let done=0;chores.length && (!done || done+chores[0].weight<=LOAD);){
      const {weight,run,yes,no}=chores.shift()
      done+=weight
      try{yes(run())}catch(err){no(err)}
    }
  }
  async function deliver(mesh){
    const buffer=gl.createBuffer(), step=LOAD/4
    for(let from=0;from<mesh.length || !from;from+=step) await chore(Math.min(step,mesh.length-from)*4,()=>{
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
      if(!from) gl.bufferData(gl.ARRAY_BUFFER,mesh.byteLength,gl.STATIC_DRAW)
      gl.bufferSubData(gl.ARRAY_BUFFER,from*4,mesh,from,Math.min(step,mesh.length-from))
    })
    return {buffer,vao:plain(buffer)}
  }
  // Puts a picture on the graphics card, halved a number of times.
  async function develop(unit,file,halved=0){
    const {width,height,data}=await crew.photo(file,halved), rows=Math.max(1,Math.floor(LOAD/2/width/4))
    let made
    for(let from=0;from<height;from+=rows){
      const count=Math.min(rows,height-from), piece=data.subarray(from*width*4,(from+count)*width*4)
      await chore(piece.length,()=>{
        made??=paper(unit,width,height)
        show(unit,made)
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,from,width,count,gl.RGBA,gl.UNSIGNED_BYTE,piece)
        if(from+count===height) gl.generateMipmap(gl.TEXTURE_2D)
        gl.activeTexture(gl.TEXTURE0)
      })
    }
    return made
  }
  return {chore,work,deliver,develop,waiting:()=>chores.length>0}
}
