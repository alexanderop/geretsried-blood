// The sights: a list with a picture of each, for whoever does not know what to look for. sights.json holds the choice, tools/sights.mjs takes the pictures.
import {SIGHTS} from './assets.js'
import {load} from './load.js'

const pictureOf=id=>`sights/${id}.webp`
// The list fills the lower part of a narrow page, see style.css.
const covers=()=>matchMedia('(max-width:850px)').matches

// search knows where everything is and flies there.
export function createSights({search}){
  const button=document.getElementById('sights'), box=document.getElementById('gallery'), list=document.getElementById('shown'), empty=document.getElementById('unseen')
  let loading=null, cards=[]
  function card([id,name,fact],entry){
    const el=document.createElement('button'), image=document.createElement('img'), title=document.createElement('b'), note=document.createElement('span')
    image.alt=''
    title.textContent=name
    note.textContent=fact
    el.append(image,title,note)
    el.onclick=()=>{
      search.choose(entry)
      // A phone has no room for both the list and the place.
      if(covers()) close(true)
      mark()
    }
    // Without its picture a card still works.
    load(pictureOf(id),true).then(bytes=>{image.src=URL.createObjectURL(new Blob([bytes],{type:'image/webp'}))}).catch(err=>console.warn(err.message))
    cards.push({el,entry})
    return el
  }
  function group([title,sights],k){
    const known=sights.map(sight=>[sight,search.entries().find(entry=>entry.link==='#place='+sight[0])]).filter(([,entry])=>entry)
    // The single file only has the centre.
    if(!known.length) return []
    const part=document.createElement('section'), head=document.createElement('h2'), grid=document.createElement('div')
    Object.assign(head,{id:'sights-'+k,textContent:title})
    part.setAttribute('aria-labelledby',head.id)
    grid.append(...known.map(([sight,entry])=>card(sight,entry)))
    part.append(head,grid)
    return [part]
  }
  // Nothing is loaded before someone opens the list. After a failure the next opening tries again.
  const get=()=>loading??=Promise.all([load(SIGHTS),search.get()]).then(([text])=>{
    if(!search.entries()) throw Error('The list of places is missing.')
    list.replaceChildren(...JSON.parse(text).flatMap(group))
    empty.textContent=''
    mark()
  }).catch(err=>{loading=null;empty.textContent='The sights did not load. Close and open the list to try again.';console.warn(err.message)})
  function mark(){for(const {el,entry} of cards) el.setAttribute('aria-current',String(entry===search.marked() || entry.link===location.hash))}
  function open(){
    search.close()
    box.hidden=false
    button.setAttribute('aria-expanded','true')
    if(!cards.length) empty.textContent='Loading the sights …'
    get()
    mark()
    document.getElementById('leave').focus({preventScroll:true})
  }
  function close(back){
    if(box.hidden) return
    box.hidden=true
    button.setAttribute('aria-expanded','false')
    if(back) button.focus({preventScroll:true})
  }
  button.onclick=()=>box.hidden?open():close(true)
  document.getElementById('leave').onclick=()=>close(true)
  document.getElementById('search').addEventListener('click',()=>close())
  box.onkeydown=ev=>{if(ev.key==='Escape'){ev.preventDefault();close(true)}}
}
