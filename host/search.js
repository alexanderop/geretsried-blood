// The search: a text field with a list of results, links to them, and the label that shows where one is.
import {SEARCH} from './assets.js'
import {load} from './load.js'
import {canvas} from './gpu.js'
import {readPlaces,find,browse} from './find.js'

// Results in the list, and seconds the label stays after the landing.
const MOST_RESULTS=20, STAY=6
const pick=id=>document.getElementById(id)

// fly takes an entry of the list.
export function createSearch({fly,camera,calm}){
  const button=pick('search'), box=pick('finder'), field=pick('query'), list=pick('found'), empty=pick('nothing'), status=pick('status'), label=pick('label')
  let entries=null, loading=null, shown=[], active=-1, marked=null, timer=0
  // After a failure the next key or link tries again.
  const get=()=>loading??=load(SEARCH).then(text=>{entries=readPlaces(JSON.parse(text))}).catch(err=>{loading=null;console.warn('The list of places is missing.',err.message)})

  function item(entry){
    const option=document.createElement('div'), name=document.createElement('b'), note=document.createElement('span')
    Object.assign(option,{role:'option',id:'result-'+shown.length})
    option.setAttribute('aria-selected','false')
    name.textContent=entry.name
    note.textContent=entry.note
    option.append(name,note)
    option.onclick=()=>choose(entry)
    shown.push({entry,option})
    return option
  }
  function mark(index){
    shown[active]?.option.setAttribute('aria-selected','false')
    active=index
    const option=shown[active]?.option
    if(!option){field.removeAttribute('aria-activedescendant');return}
    option.setAttribute('aria-selected','true')
    option.scrollIntoView({block:'nearest'})
    field.setAttribute('aria-activedescendant',option.id)
  }
  function update(){
    if(box.hidden) return
    mark(-1)
    shown=[]
    const text=field.value.trim(), found=text && entries?find(entries,text):[]
    if(!entries) list.replaceChildren()
    else if(text) list.replaceChildren(...found.slice(0,MOST_RESULTS).map(item))
    else list.replaceChildren(...browse(entries).map(([title,members],k)=>{
      const group=document.createElement('div'), head=document.createElement('h2')
      Object.assign(head,{id:'group-'+k,textContent:title})
      group.role='group'
      group.setAttribute('aria-labelledby',head.id)
      group.append(head,...members.map(item))
      return group
    }))
    list.scrollTop=0
    list.hidden=!shown.length
    field.setAttribute('aria-expanded',String(shown.length>0))
    empty.textContent=!entries?(loading?'Loading the list …':'The list did not load. Type to try again.'):text && !found.length?`Nothing on this map is called “${text}”.`:''
    status.textContent=empty.textContent || (found.length>MOST_RESULTS?`${found.length} results, the best ${MOST_RESULTS} are shown`:shown.length===1?'1 result':shown.length+' results')
    if(text && shown.length) mark(0)
  }
  function refresh(){
    if(!entries){get().then(update)}
    update()
  }
  // The keyboard of a phone covers the page without changing its size.
  function fit(){
    const {height,offsetTop}=visualViewport
    box.style.setProperty('--seen',height+'px')
    box.style.setProperty('--shift',offsetTop+'px')
  }
  function open(){
    box.hidden=false
    button.setAttribute('aria-expanded','true')
    field.value=''
    fit()
    field.focus()
    refresh()
  }
  // back is where the keyboard goes on. Without it the focus is already elsewhere.
  function close(back){
    if(box.hidden) return
    box.hidden=true
    button.setAttribute('aria-expanded','false')
    field.setAttribute('aria-expanded','false')
    status.textContent=''
    back?.focus({preventScroll:true})
  }
  function choose(entry){
    close(canvas)
    history.replaceState(null,'',entry.link)
    visit(entry)
  }
  function visit(entry){
    fly(entry)
    clearTimeout(timer)
    timer=0
    marked={x:camera.goalX,y:camera.goalY,z:camera.goalZ,entry}
    label.querySelector('b').textContent=entry.name
    label.querySelector('span').textContent=entry.note
    label.className=''
    label.hidden=false
    status.textContent=`${calm?'At':'Flying to'} ${entry.name}, ${entry.note}`
  }
  function forget(){
    clearTimeout(timer)
    marked=null
    label.hidden=true
  }
  button.onclick=()=>box.hidden?open():close(button)
  pick('close').onclick=()=>close(button)
  field.oninput=refresh
  // A click in the list must not take the focus from the field.
  list.onmousedown=ev=>ev.preventDefault()
  box.onkeydown=ev=>{
    if(ev.isComposing) return
    if(ev.key==='Escape'){ev.preventDefault();close(button);return}
    if(ev.target!==field) return
    const step={ArrowDown:1,ArrowUp:-1}[ev.key]
    if(step && shown.length){ev.preventDefault();mark(active<0 && step<0?shown.length-1:(active+step+shown.length)%shown.length)}
    if(ev.key==='Enter'){ev.preventDefault();const {entry}=shown[active] ?? {};if(entry) choose(entry)}
  }
  box.addEventListener('focusout',ev=>{if(ev.relatedTarget && ev.relatedTarget!==button && !box.contains(ev.relatedTarget)) close()})
  document.addEventListener('pointerdown',ev=>{if(!box.contains(ev.target) && !button.contains(ev.target)) close()})
  visualViewport.addEventListener('resize',fit)
  visualViewport.addEventListener('scroll',fit)
  const ours=link=>/^#(district|street|place)=/.test(link)
  return {
    // marked is the result whose label is on the model.
    visit,choose,get,close:()=>close(),entries:()=>entries,marked:()=>marked?.entry ?? null,
    // The entry a link points to, if the map has it.
    async linked(link){
      if(!ours(link)) return null
      await get()
      return entries?.find(entry=>entry.link===link) ?? null
    },
    // For flights to somewhere else.
    leave(){
      forget()
      if(ours(location.hash)) history.replaceState(null,'',location.pathname+location.search)
    },
    // Keeps the label on its place, once per frame.
    step(){
      if(!marked) return
      const m=camera.view, {x,y,z}=marked, w=m[3]*x+m[7]*y+m[11]*z+m[15]
      const across=(m[0]*x+m[4]*y+m[8]*z+m[12])/w, up=(m[1]*x+m[5]*y+m[9]*z+m[13])/w
      label.style.visibility=w>0 && Math.abs(across)<1 && Math.abs(up)<1?'':'hidden'
      label.style.transform=`translate(${((across+1)/2*innerWidth).toFixed(1)}px,${((1-up)/2*innerHeight).toFixed(1)}px)`
      if(camera.flying>0 || timer) return
      timer=setTimeout(()=>{label.className='gone';timer=setTimeout(forget,calm?0:500)},STAY*1000)
    }
  }
}
