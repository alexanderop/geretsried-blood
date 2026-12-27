// Baked figures of people (see tools/people.py), each in a fine and a coarse version.
import {POSE_COUNT} from './names.js'
import {gl,show,store,layout,batch} from './gpu.js'

// The same figure with far fewer triangles: corners within a hand's width become one.
function coarser(rest,order){
  const first=new Map, corner=i=>{
    const key=[0,1,2].map(k=>Math.round(rest[i*4+k]/110)).join()
    if(!first.has(key)) first.set(key,i)
    return first.get(key)
  }
  const kept=[]
  for(let i=0;i<order.length;i+=3){
    const [a,b,c]=[0,1,2].map(k=>corner(order[i+k]))
    if(a!==b && b!==c && c!==a) kept.push(a,b,c)
  }
  return new Uint16Array(kept)
}
// The file holds a static rest pose per figure, followed by its poses, which become one texture.
export function readFigures(file){
  const header=new DataView(file), people=[], poseRows=[], widest=4096, poseCount=POSE_COUNT
  for(let i=0,at=4,first=0;i<header.getUint32(0,true);i++){
    const vertices=header.getUint32(at,true), indices=header.getUint32(at+4,true)
    at+=8
    const corners=new Int16Array(file,at,vertices*4), rest=store(corners); at+=vertices*8
    const order=new Uint16Array(file,at,indices); at+=indices*2+(indices%2)*2
    people.push([order,coarser(corners,order)].map(list=>Object.assign(batch(()=>{
      layout(rest,[[0,4,gl.SHORT,0,0]])
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,list,gl.STATIC_DRAW)
    },vertices),{indices:list.length,first})))
    poseRows.push([first,vertices,new Int16Array(file,at,vertices*4*poseCount)])
    at+=vertices*8*poseCount
    first+=poseCount
  }
  show('poses',gl.createTexture())
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16I,widest,poseRows.length*poseCount)
  for(const [first,vertices,poses] of poseRows) gl.texSubImage2D(gl.TEXTURE_2D,0,0,first,vertices,poseCount,gl.RGBA_INTEGER,gl.SHORT,poses)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
  gl.activeTexture(gl.TEXTURE0)
  return people
}
