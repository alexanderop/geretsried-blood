// Rectangles on the page that may be turned: x and y of the middle, half the width and height, and an angle.

export const boxOf=({left,top,width,height})=>({x:left+width/2,y:top+height/2,w:width/2,h:height/2,a:0})
const reach=(box,x,y)=>box.w*Math.abs(Math.cos(box.a)*x+Math.sin(box.a)*y)+box.h*Math.abs(Math.cos(box.a)*y-Math.sin(box.a)*x)
// Two rectangles are apart if one of their four sides has all of the other beyond it. gap is the free space they need.
export function overlap(one,two,gap=0){
  const dx=two.x-one.x, dy=two.y-one.y
  if(dx*dx+dy*dy>(one.w+one.h+two.w+two.h+gap)**2) return false
  for(const a of [one.a,one.a+Math.PI/2,two.a,two.a+Math.PI/2]){
    const x=Math.cos(a), y=Math.sin(a)
    if(Math.abs(dx*x+dy*y)>=reach(one,x,y)+reach(two,x,y)+gap) return false
  }
  return true
}
export const within=(box,width,height,edge)=>{
  const x=reach(box,1,0)+edge, y=reach(box,0,1)+edge
  return box.x>=x && box.x<=width-x && box.y>=y && box.y<=height-y
}
