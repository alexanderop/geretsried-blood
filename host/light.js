// Light of lamps and shade of walls on the ground: a fine field for every tile with detail, a coarse one for the whole map.
import {TILE,HALF} from './names.js'
import {GLOW,LIGHT} from './mason.js'
import {gl,show,raster} from './gpu.js'

// bounds are the edges of the whole map.
export function createLight([west,north,east,south]){
  const glowWide=(east-west)/TILE*GLOW.cells, glowDeep=(south-north)/TILE*GLOW.cells, glow=new Uint8Array(glowWide*glowDeep*2)
  const glowing=raster('glow',gl.RG8,gl.RG,glowWide,glowDeep,glow)
  // Adds the light of one tile to the coarse picture of the whole map.
  function brighten(tile,light){
    const side=GLOW.cells+2*GLOW.rim, left=(tile.x-HALF-west)/TILE*GLOW.cells-GLOW.rim, top=(tile.z-HALF-north)/TILE*GLOW.cells-GLOW.rim
    const from=Math.max(0,left), to=Math.min(glowWide,left+side), first=Math.max(0,top), last=Math.min(glowDeep,top+side), patch=new Uint8Array((to-from)*(last-first)*2)
    let n=0
    for(let j=first;j<last;j++) for(let i=from;i<to;i++) for(let c=0;c<2;c++){
      const k=(j*glowWide+i)*2+c
      patch[n++]=glow[k]=Math.max(glow[k],light[((j-top)*side+i-left)*2+c])
    }
    show('glow',glowing)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1)
    gl.texSubImage2D(gl.TEXTURE_2D,0,from,first,to-from,last-first,gl.RG,gl.UNSIGNED_BYTE,patch)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,4)
    gl.activeTexture(gl.TEXTURE0)
  }
  // Lamps, trees and walls beside a border also count on the other side: both fields get the brighter value where they overlap.
  const side=LIGHT.cells+2*LIGHT.rim
  function blend(a,b){
    const dx=(b.at[0]-a.at[0])*LIGHT.cells, dz=(b.at[1]-a.at[1])*LIGHT.cells, one=a.near.light, two=b.near.light
    for(let j=Math.max(0,dz);j<Math.min(side,side+dz);j++) for(let i=Math.max(0,dx)*2;i<Math.min(side,side+dx)*2;i++){
      const k=j*side*2+i, m=(j-dz)*side*2+i-dx*2
      if(one[k]>two[m]) two[m]=one[k];else one[k]=two[m]
    }
  }
  function shine(version){
    if(version.field) gl.deleteTexture(version.field)
    version.field=raster('field',gl.RG8,gl.RG,side,side,version.light)
  }
  return {brighten,blend,shine}
}
