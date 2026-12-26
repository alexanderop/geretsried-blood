// Mouse, touch and keyboard on the canvas.
import {canvas} from './gpu.js'

const MOVES={KeyW:[0,1],KeyS:[0,-1],KeyA:[-1,0],KeyD:[1,0]}, TURNS={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}

// look turns the camera, touch works on points of the ground, request asks for a frame.
export function createControls({look,touch,request,aspect,calm}){
  // Zoom and keys carry on for a moment instead of jumping.
  const zoom={left:0,x:0,y:0}, held=new Set, pointers=new Map
  const ndc=(x,y)=>{
    const r=canvas.getBoundingClientRect()
    return [(x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2]
  }
  canvas.oncontextmenu=ev=>ev.preventDefault()
  canvas.onpointerdown=ev=>{
    canvas.setPointerCapture(ev.pointerId)
    pointers.set(ev.pointerId,ev)
    zoom.left=0
  }
  canvas.onlostpointercapture=ev=>pointers.delete(ev.pointerId)
  canvas.onpointermove=ev=>{
    const old=pointers.get(ev.pointerId)
    if(!old) return
    pointers.set(ev.pointerId,ev)
    const other=[...pointers.values()].find(p=>p.pointerId!==ev.pointerId)
    const h=canvas.clientHeight
    if(other){
      // Two fingers: pinch to zoom, twist to turn, slide up or down to tilt.
      const from=[old.clientX-other.clientX,old.clientY-other.clientY], to=[ev.clientX-other.clientX,ev.clientY-other.clientY]
      const middle=ndc((ev.clientX+other.clientX)/2,(ev.clientY+other.clientY)/2)
      const twist=Math.atan2(from[0]*to[1]-from[1]*to[0],from[0]*to[0]+from[1]*to[1])
      look(1,twist/3.4,(ev.clientY-old.clientY)/h*.5)
      touch(1,...middle,Math.max(1,Math.hypot(...from))/Math.max(1,Math.hypot(...to)))
      return
    }
    // Drag holds the ground under the pointer. Right button or Shift turns the model.
    if(ev.shiftKey || ev.buttons&2) look(1,(ev.clientX-old.clientX)/h,(ev.clientY-old.clientY)/h)
    else touch(0,...ndc(old.clientX,old.clientY),...ndc(ev.clientX,ev.clientY))
  }
  canvas.onwheel=ev=>{
    ev.preventDefault()
    const lines=ev.deltaMode===1?16:1
    ;[zoom.x,zoom.y]=ndc(ev.clientX,ev.clientY)
    // A pinch on a trackpad arrives as a wheel with Ctrl and small steps.
    zoom.left+=Math.max(-.5,Math.min(.5,ev.deltaY*lines*(ev.ctrlKey?.012:.0022)))
    request()
  }
  canvas.ondblclick=ev=>touch(2,...ndc(ev.clientX,ev.clientY))
  canvas.onkeydown=ev=>{
    if(ev.metaKey||ev.ctrlKey||ev.altKey) return
    if(MOVES[ev.code]||TURNS[ev.code]){ev.preventDefault();held.add(ev.code);request()}
    if('+=-'.includes(ev.key)){ev.preventDefault();zoom.x=zoom.y=0;zoom.left+=ev.key==='-'?.35:-.35;request()}
  }
  onkeyup=ev=>held.delete(ev.code)
  onblur=()=>held.clear()
  return {
    busy:()=>zoom.left!==0 || held.size>0,
    stop(){zoom.left=0},
    // Applies what is still under way, once per frame.
    step(seconds){
      if(Math.abs(zoom.left)>.0004){
        const part=calm?zoom.left:zoom.left*Math.min(1,seconds*11)
        zoom.left-=part
        touch(1,zoom.x,zoom.y,Math.exp(part))
      }else zoom.left=0
      for(const code of held){
        const go=MOVES[code], turn=TURNS[code]
        if(go) touch(0,0,0,-go[0]*seconds*.9/aspect(),-go[1]*seconds*.9)
        if(turn) look(1,-turn[0]*seconds*.45,turn[1]*seconds*.35)
      }
    }
  }
}
