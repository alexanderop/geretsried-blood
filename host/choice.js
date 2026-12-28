// Decides which names the model shows at this distance, and where each could stand. survey/labels.py ranks them.
import {canvas} from './gpu.js'
import {FOCAL,NAMES,STAYS,LANDMARK,MINOR_RANK} from './levels.js'
import {pointsAlong,fits,upright} from './lines.js'

// Font size, weight and space between letters by style, the same as in style.css. Then half the height of a line.
const LETTERS={district:[14,650,3,10],water:[13,500,1.5,9],shield:[12,700,0,10],main:[13,600,.2,9],street:[12,500,.1,8],place:[12,600,0,8]}
// Half an icon, and the longest name in points.
const ICON=11, LONGEST=220

const letteringOf=({group,name,more})=>group==='places'?'place':group==='districts'?(more.lines?'water':'district'):name==='B11'?'shield':more.rank>=LANDMARK?'main':'street'

// What a label needs to know about its entry. Lines and points get the height of the ground once.
export function prepare(entry,altitude){
  const {more,view}=entry, style=letteringOf(entry), [x,z,h]=more.at ?? view
  return {entry,style,rank:more.rank ?? 0,at:[x,altitude(x,z)+h,z],lines:more.lines?pointsAlong(more.lines,altitude):null,
    // Shown at present: its element, the point it stands on and its rectangle.
    el:null,spot:null,box:null,timer:0,
    // When it may come back after it had to go.
    again:0}
}
export function createRuler(){
  const pen=document.createElement('canvas').getContext('2d'), {fontFamily}=getComputedStyle(document.body), known=new Map
  return (text,style)=>{
    const key=style+text
    if(!known.has(key)){
      const [size,weight,space]=LETTERS[style]
      pen.font=`${weight} ${size}px ${fontFamily}`
      known.set(key,Math.ceil(pen.measureText(style==='district'?text.toUpperCase():text).width+space*text.length)+1)
    }
    return known.get(key)
  }
}

// Decides what is shown. lens has the camera, the size of the page and what a point of it covers.
export function createChoice(camera,ruler){
  const lens={width:0,height:0,scale:1,size:0,seen:null}
  function focus(){
    Object.assign(lens,{width:innerWidth,height:innerHeight,scale:2/FOCAL/canvas.clientHeight})
    lens.size=camera.distance*lens.scale
  }
  // Where a point is on the page, and how far away. null behind the camera.
  function project([x,y,z]){
    const m=camera.view, w=m[3]*x+m[7]*y+m[11]*z+m[15]
    return w<1?null:[((m[0]*x+m[4]*y+m[8]*z+m[12])/w+1)/2*lens.width,(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/w)/2*lens.height,w]
  }
  // Is one point of the page at this distance small enough for the name?
  function due(label,away){
    const limit=label.rank>=LANDMARK?NAMES.MAIN:label.rank<MINOR_RANK && !label.lines?NAMES.MINOR:NAMES.ALL
    return away*lens.scale<limit*(label.spot?STAYS:1)
  }
  function lineSpots(label){
    const {style,lines,entry,spot}=label, wide=ruler(entry.name,style)+(style==='shield'?14:0), everywhere=style==='water' || style==='shield', h=LETTERS[style][3], found=[]
    lines.forEach((points,line)=>{
      const seen=points.map(point=>{const at=project(point);return at && (everywhere || due(label,at[2]))?at:null})
      for(const fit of fits(seen,style==='shield'?20:wide,lens.width,lens.height,style==='water')){
        const kept=spot && spot.line===line && spot.i===fit.i
        found.push({line,i:fit.i,at:points[fit.i],away:seen[fit.i][2],cost:kept?-1e4:fit.cost,box:{x:fit.x,y:fit.y,w:wide/2,h,a:style==='shield'?0:upright(fit.a,spot?.box.a)}})
      }
    })
    // Some of the best, but not all in one spot, where another name may stand. And not on the roof of a house in front of the street.
    const some=[]
    for(const one of found.sort((a,b)=>a.cost-b.cost)) if(some.length<12 && !some.some(({box})=>Math.hypot(box.x-one.box.x,box.y-one.box.y)<16)) some.push(one)
    return some.filter(({at,away})=>away*lens.scale>NAMES.ALL || !camera.covered(...at))
  }
  function districtSpots(label){
    const at=project(label.at)
    if(!at || lens.size<(label.spot?NAMES.DISTRICTS/STAYS:NAMES.DISTRICTS)) return []
    return [{at:label.at,away:at[2],box:{x:at[0],y:at[1],w:ruler(label.entry.name,'district')/2,h:LETTERS.district[3],a:0}}]
  }
  // Can the visitor read the sign of the shop itself?
  function signed({entry:{more},at,spot},away){
    return more.sign!==undefined && away*lens.scale<NAMES.SIGN*(spot?.form==='icon'?STAYS:1) && Math.sin(more.sign)*(camera.eyeX-at[0])+Math.cos(more.sign)*(camera.eyeZ-at[2])>away*.35
  }
  // A place has its icon at the point and its name to the right or left. Without room for the name, and behind a house, the icon stays alone.
  function placeSpots(label){
    const {entry,at,spot}=label, seen=project(at)
    if(!seen) return []
    const [x,y,away]=seen
    if(x<0 || y<0 || x>lens.width || y>lens.height || !due(label,away)) return []
    const close=away*lens.scale<NAMES.KIND*(spot?.close?STAYS:1), behind=camera.covered(...at), base={at,away,behind,close:false}
    const icon={...base,form:'icon',box:{x,y,w:ICON,h:ICON,a:0}}
    if(behind || entry.more.plain || (entry.kind==='Bus stop' && !close) || signed(label,away)) return [icon]
    const second=close && entry.kind!==entry.name, text=Math.min(LONGEST,Math.max(ruler(entry.name,'place'),second?ruler(entry.kind,'street'):0)), w=ICON+(text+5)/2, h=second?16:ICON
    const sides=['right','left'].map(form=>({...base,form,close:second,box:{x:x+(form==='right'?1:-1)*(w-ICON),y,w,h,a:0}}))
    return [...spot?.form==='left'?sides.reverse():sides,icon]
  }
  // All labels with their possible spots, the most important ones first. first is always at the top, hidden never shown.
  function candidates(labels,first,hidden){
    focus()
    const list=[]
    for(const label of labels){
      if(label.entry===hidden) continue
      const spots=label.lines?lineSpots(label):label.style==='district'?districtSpots(label):placeSpots(label)
      if(!spots.length) continue
      const [{away,behind}]=spots
      // What is shown stays rather than what would be new. Things in the distance and behind houses matter less.
      const worth=label.rank+(label.style==='district'?200:label.style==='water'?150:0)+(label===first?1000:0)+(label.spot?12:0)-(behind?15:0)-Math.max(0,Math.min(20,(away/camera.distance-1)*12))
      list.push({label,spots,worth})
    }
    return list.sort((a,b)=>b.worth-a.worth)
  }
  return {lens,project,candidates}
}
