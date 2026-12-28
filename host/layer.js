// The names as elements of the page. They fade in and out and follow their point on the model.
import {canvas} from './gpu.js'
import {NAMES} from './levels.js'
import {drawIcon} from './icons.js'

// Milliseconds, the same as in style.css.
const FADE_OUT=250
// A name that had to go stays away this long. Otherwise it would blink where there is just enough room for it.
const AWAY=1000

function build({entry,style}){
  const place=style==='place', el=document.createElement(place?'button':'div'), name=document.createElement('b')
  name.textContent=entry.name
  el.append(name)
  if(place){
    const kind=document.createElement('small')
    kind.textContent=entry.kind
    el.prepend(drawIcon(entry))
    el.append(kind)
    el.tabIndex=-1
    el.setAttribute('aria-label',[entry.name,entry.note].join(', '))
  }
  return el
}
const move=({el},x,y,a)=>{el.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`+(a?` rotate(${a.toFixed(4)}rad)`:'')}

// press is called with the label of a place, refresh when the choice has to be made again.
export function createLayer({lens,project,press,refresh,calm}){
  const layer=document.getElementById('names'), shown=new Set, leaving=new Set
  // The name that the keyboard is on.
  let focused=null, waiting=0
  const places=()=>[...shown].filter(label=>label.style==='place')
  function look({style,entry},{form='',close,behind}){
    const quiet=style==='district' && lens.size<NAMES.QUIET
    return ['name',style,style==='place'?entry.more.kind:'',form,close?'close':'',behind?'behind':'',quiet?'quiet':''].filter(Boolean).join(' ')
  }
  function show(label,spot){
    label.spot=spot
    label.box=spot.box
    if(!label.el){
      const el=label.el=build(label)
      el.onfocus=()=>{focused=label;refresh()}
      el.onblur=()=>{if(focused===label) focused=null}
      el.onclick=()=>press(label)
      layer.append(el)
    }
    clearTimeout(label.timer)
    leaving.delete(label)
    shown.add(label)
    const classes=look(label,spot), [x,y]=spot.form?project(spot.at):[spot.box.x,spot.box.y]
    if(label.el.className!==classes) label.el.className=classes
    move(label,x,y,spot.box.a)
  }
  function hide(label){
    shown.delete(label)
    leaving.add(label)
    label.last=label.spot
    label.spot=null
    // Without motion the camera jumps, and nothing can blink.
    if(!calm){
      label.again=performance.now()+AWAY
      clearTimeout(waiting)
      waiting=setTimeout(refresh,AWAY+20)
    }
    if(label===focused){focused=null;canvas.focus({preventScroll:true})}
    label.el.classList.add('gone')
    label.el.tabIndex=-1
    label.timer=setTimeout(()=>{leaving.delete(label);label.el.remove();label.el=null},calm?0:FADE_OUT)
  }
  layer.onkeydown=ev=>{
    const step={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[ev.key]
    if(!step || !focused) return
    ev.preventDefault()
    const row=places().sort((a,b)=>a.box.x-b.box.x)
    row[(row.indexOf(focused)+step+row.length)%row.length].el.focus({preventScroll:true})
  }
  return {
    shown,places,show,
    get focused(){return focused},
    // Everything that is not in this set goes.
    keep(kept){
      for(const label of shown) if(!kept.has(label)) hide(label)
      // While they fade out they stay on their place.
      for(const label of leaving){
        const at=project(label.last.at)
        if(at) move(label,at[0],at[1],label.last.box.a)
      }
      // One name can be reached with Tab, the arrow keys lead to the others.
      const row=places(), stop=focused ?? row.find(label=>label.el.tabIndex===0) ?? row[0]
      for(const label of row) label.el.tabIndex=label===stop?0:-1
    }
  }
}
