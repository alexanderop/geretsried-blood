// Buttons, readouts and what they switch: lighting, playback and flights.
import {coarse} from './gpu.js'

export const $=selector=>document.querySelector(selector)
// Camera actions in engine/camera.blood that a link can point to.
const PLACES={'#rathaus':5,'#market':6,'#junction':11}, OVERVIEW=7

// fly takes a camera action. restart is called when playback starts or stops.
export function createPanel({fly,request,restart,calm}){
  // former lighting fades out over a few seconds, like the hall lights going down.
  const scene={mode:0,former:0,fade:0,running:!calm}
  let cycling=false, since=0
  const modes=document.querySelectorAll('[data-mode]')
  function setMode(next){
    since=0
    if(next===scene.mode) return
    scene.former=scene.mode
    scene.mode=next
    scene.fade=calm?0:1
    document.body.dataset.mode=next
    for(const el of modes) el.setAttribute('aria-pressed',String(Number(el.dataset.mode)===next))
    request()
  }
  function cycle(on){
    cycling=on
    since=on?99:0
    $('#cycle').setAttribute('aria-pressed',String(on))
    if(on && !scene.running) play(true)
    request()
  }
  function play(on){
    const b=$('#play')
    scene.running=on
    b.title=on?'Pause animation':'Play animation'
    b.setAttribute('aria-label',b.title)
    b.querySelector('path').setAttribute('d',on?'M8 5v14M16 5v14':'M6 4l13 8L6 20Z')
    if(!on) $('#fps').textContent='–'
    restart()
    request()
  }
  for(const b of modes) b.onclick=()=>{cycle(false);setMode(Number(b.dataset.mode))}
  $('#cycle').onclick=()=>cycle(!cycling)
  $('#play').onclick=()=>play(!scene.running)
  for(const button of document.querySelectorAll('[data-view]')) button.onclick=()=>fly(Number(button.dataset.view))
  $('#reset').onclick=()=>fly(OVERVIEW)
  $('.hint').textContent=coarse?'Drag to move · Pinch to zoom · Twist to turn':'Scroll to zoom · Drag to move · Right-drag to turn · Double-click to fly closer'
  return {
    scene,play,place:PLACES[location.hash],
    overview:()=>fly(OVERVIEW),
    // The day and night cycle changes the lighting every 26 seconds.
    step(seconds){if(cycling && scene.running && (since+=seconds)>26) setMode((scene.mode+1)%3)},
    fps(value){$('#fps').textContent=scene.running?value:'–'},
    triangles(count){$('#stats').textContent=count.toLocaleString('en-US')+' triangles'},
    loaded(tiles,wide,deep){
      $('header p').textContent=`Model of the town centre · ${wide} × ${deep} m`
      document.body.dataset.tiles=tiles
    }
  }
}
