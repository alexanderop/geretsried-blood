// Where along a street or river its name fits on the page.

// Metres between the points at which a name may stand.
const EVERY=20
// Points along the lines from places.json with their height. altitude gives the height of the ground.
export const pointsAlong=(lines,altitude)=>lines.map(flat=>{
  const points=[]
  for(let i=0;i+3<flat.length;i+=2){
    const [ax,az,bx,bz]=flat.slice(i,i+4), n=Math.max(1,Math.round(Math.hypot(bx-ax,bz-az)/EVERY))
    for(let k=i?1:0;k<=n;k++){const x=ax+(bx-ax)*k/n, z=az+(bz-az)*k/n;points.push([x,altitude(x,z)+.5,z])}
  }
  return points
})
// From point i along the line until half the name is covered. seen are the points on the page, null behind the camera.
function walk(seen,i,step,half){
  let [x,y]=seen[i], gone=0
  for(let k=i+step;seen[k];k+=step){
    const [u,v]=seen[k], d=Math.hypot(u-x,v-y)
    if(gone+d>=half) return [x+(u-x)*(half-gone)/d,y+(v-y)*(half-gone)/d,half]
    gone+=d
    x=u
    y=v
  }
  return [x,y,gone]
}
// Places for a name of this length on one line, as {i,x,y,a,cost}. A name may be somewhat longer than its street.
// loose allows for the bends of a river.
export function fits(seen,length,width,height,loose){
  const found=[]
  for(let i=0;i<seen.length;i++){
    if(!seen[i]) continue
    const [x,y]=seen[i]
    if(x<0 || y<0 || x>width || y>height) continue
    const [ax,ay,before]=walk(seen,i,-1,length/2), [bx,by,after]=walk(seen,i,1,length/2)
    if(before+after<length*.7) continue
    const chord=Math.hypot(bx-ax,by-ay), bend=Math.abs((bx-ax)*(y-ay)-(by-ay)*(x-ax))/Math.max(1,chord)
    // Not where the street turns away under its name.
    if(bend>(loose?16:9) || chord<(before+after)*(loose?.7:.9)) continue
    found.push({i,x,y,a:Math.atan((by-ay)/(bx-ax || 1e-6)),cost:bend*8+(length-before-after)+Math.hypot(x-width/2,y-height/2)*.25})
  }
  return found
}
// Turned so that it can be read. Close to upright it keeps the side it had, otherwise it would flip back and forth.
export const upright=(a,old)=>old!==undefined && Math.abs(a)>1.49 && Math.abs(old)>1.3 && a*old<0?a-Math.sign(a)*Math.PI:a
