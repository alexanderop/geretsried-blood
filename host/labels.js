// The names on the model: puts together what choice.js offers and layer.js draws, and opens the card of a place.
import {canvas} from './gpu.js'
import {mostNames} from './levels.js'
import {boxOf,overlap,within} from './boxes.js'
import {prepare,createRuler,createChoice} from './choice.js'
import {createLayer} from './layer.js'
import {createCard} from './card.js'

// Free space around a name and at the edge of the page.
const GAP=3, EDGE=6
// Parts of the page that no name may lie under.
const BUSY='header,aside,.views,nav,.hint,footer,#finder,#gallery,#label div'

// Clicks and taps. Names let the pointer through to the model, so that they can be dragged and double-clicked like it.
function listen({layer,card,press}){
  let from=null
  function under(ev){
    const room=ev.pointerType==='touch'?11:2, finger={x:ev.clientX,y:ev.clientY,w:room,h:room,a:0}, away=({box})=>Math.hypot(box.x-finger.x,box.y-finger.y)
    return layer.places().filter(label=>overlap(finger,label.box)).sort((a,b)=>away(a)-away(b))[0]
  }
  canvas.addEventListener('pointerdown',ev=>{from=[ev.clientX,ev.clientY]})
  canvas.addEventListener('pointermove',ev=>{if(!ev.buttons && ev.pointerType==='mouse') canvas.style.cursor=under(ev)?'pointer':''})
  canvas.addEventListener('click',ev=>{
    // The end of a drag is no click, and the second click of two flies closer.
    if(!from || Math.hypot(ev.clientX-from[0],ev.clientY-from[1])>6) return
    const label=ev.detail<2?under(ev):null
    if(label) press(label)
    else card.close()
  })
  document.addEventListener('pointerdown',ev=>{if(ev.target!==canvas && !ev.target.closest('#card')) card.close()})
  document.addEventListener('keydown',ev=>{if(ev.key==='Escape') card.close()})
}

export function createLabels({camera,search,request,calm}){
  const toggle=document.getElementById('naming'), busy=document.querySelectorAll(BUSY), last=new Float32Array(16)
  let labels=null, on=true, stale=true, houses=0
  const refresh=()=>{stale=true;request()}
  const press=label=>{
    if(card.entry===label.entry) card.close()
    else card.open(label.entry)
    refresh()
  }
  const choice=createChoice(camera,createRuler()), {lens,project}=choice, card=createCard(), layer=createLayer({lens,project,press,refresh,calm})
  const opened=()=>card.entry && layer.places().find(label=>label.entry===card.entry)
  function choose(parts){
    const taken=[...parts], kept=new Set, most=mostNames(), now=performance.now()
    for(const {label,spots} of on?choice.candidates(labels,layer.focused ?? opened(),search.marked()):[]){
      if(kept.size===most) break
      if(label.again>now) continue
      const spot=spots.find(({box})=>within(box,lens.width,lens.height,EDGE) && !taken.some(other=>overlap(box,other,GAP)))
      if(!spot) continue
      taken.push(spot.box)
      kept.add(label)
      layer.show(label,spot)
    }
    layer.keep(kept)
  }
  listen({layer,card,press})
  toggle.onclick=()=>{
    on=!on
    toggle.setAttribute('aria-pressed',String(on))
    refresh()
  }
  const watch=new MutationObserver(refresh)
  for(const id of ['finder','gallery','label']) watch.observe(document.getElementById(id),{attributeFilter:['hidden']})
  addEventListener('resize',refresh)
  return {
    // Once per frame. Nothing happens as long as the camera and the houses around it stay the same.
    step(){
      const entries=search.entries()
      if(!entries) return
      labels ??= entries.map(entry=>prepare(entry,camera.altitude))
      if(!stale && houses===camera.houses && camera.view.every((v,i)=>v===last[i])) return
      stale=false
      houses=camera.houses
      last.set(camera.view)
      const parts=[...busy].map(el=>boxOf(el.getBoundingClientRect())).filter(box=>box.w)
      choose(parts)
      if(!card.entry) return
      const label=opened()
      if(label) card.move(...project(label.spot.at).slice(0,2),parts)
      else card.close()
    }
  }
}
