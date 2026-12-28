// The card with what is known about a place: kind, address and opening hours.
import {readHours} from './hours.js'
import {boxOf,overlap} from './boxes.js'

export function createCard(){
  const card=document.getElementById('card'), status=document.getElementById('status')
  let size=[0,0], entry=null
  const line=(tag,text,parent=card)=>{
    const el=document.createElement(tag)
    el.textContent=text
    parent.append(el)
    return el
  }
  function close(){
    entry=null
    card.hidden=true
  }
  return {
    close,
    get entry(){return entry},
    open(next){
      entry=next
      card.replaceChildren()
      card.setAttribute('aria-label',next.name)
      line('b',next.name)
      // The note is the kind and the address. A place that is called like its kind only has the address.
      const parts=next.note.split(' · ')
      for(const part of parts) line('span',part)
      const hours=next.more.hours?readHours(next.more.hours):[]
      if(hours.length){
        const list=line('dl','')
        for(const [days,times] of hours){line('dt',days,list);line('dd',times,list)}
      }
      card.hidden=false
      size=[card.offsetWidth,card.offsetHeight]
      status.textContent=[next.name,...parts,...hours.map(row=>row.join(' '))].join(', ')
    },
    // Above the point, below or beside it: where the page has room and none of its parts, given as boxes, is in the way.
    move(x,y,parts){
      const [w,h]=size, inside=(v,most)=>Math.max(10,Math.min(most-10,v))
      const sides=[[x-w/2,y-h-20],[x-w/2,y+20],[x+20,y-h/2],[x-w-20,y-h/2]].map(([left,top])=>[inside(left,innerWidth-w),inside(top,innerHeight-h)])
      const free=([left,top])=>{const box=boxOf({left,top,width:w,height:h});return !parts.some(part=>overlap(box,part,4)) && !overlap(box,{x,y,w:8,h:8,a:0})}
      const [left,top]=sides.find(free) ?? sides[0]
      card.style.transform=`translate(${left.toFixed(1)}px,${top.toFixed(1)}px)`
    }
  }
}
