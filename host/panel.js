// Buttons, readouts and what they switch: lighting, playback and flights.
import {SHUTTLE_START} from './names.js'
import {coarse} from './gpu.js'

export const $=selector=>document.querySelector(selector)
// Camera actions in engine/camera.blood that a link can point to.
const PLACES={'#rathaus':5,'#market':6,'#junction':11}, OVERVIEW=7

// Optional links to a moment in the simulation. Seconds followed by the
// existing visit camera coordinates. Leave pause and reduced motion alone.
const MOMENTS={
  '#life=wedding':[30,18.86,18.04,1.1,1.04,.32,16],
  '#life=music':[12,24.09,8.93,1.05,1.77,.32,12],
  '#life=reader':[9,14.92,24.19,.95,1.38,.26,10],
  '#life=dog':[13,39.12,-2.14,.86,1.13,.37,15],
  '#life=bakery':[33,96.81,-25.63,1,-2.46,.44,13],
  '#life=shuttle':[SHUTTLE_START,69.9,118.7,1,-1.88,.62,34],
  '#life=cycling':[1,131.5,-139,1,-.47,.78,13],
  '#life=family':[302,63.9,-21.5,1,-1,.46,15],
  '#life=shopping':[186,1742,1904.5,1.5,-1.9,.38,25],
  '#life=flats':[2.5,1777.2,1820.2,1.2,2.62,.5,15],
  '#life=playground':[3,1769.6,1800.4,1,1.62,.32,15],
  '#life=cafe':[320,65.48,-12.94,1,-2.36,.51,12]
}
function destination(link){
  const cue=MOMENTS[link]
  if(!cue) return PLACES[link]
  const [seconds,...view]=cue
  view[5]*=Math.max(1,Math.min(1.34,.62*innerHeight/innerWidth))
  return {seconds,view}
}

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
    scene,play,placeOf:destination,day(){cycle(false);setMode(0)},
    overview:()=>fly(OVERVIEW),
    // The day and night cycle changes the lighting every 26 seconds.
    step(seconds){if(cycling && scene.running && (since+=seconds)>26) setMode((scene.mode+1)%3)},
    fps(value){$('#fps').textContent=scene.running?value:'–'},
    triangles(count){$('#stats').textContent=count.toLocaleString('en-US')+' triangles'},
    size(wide,deep){$('header p').textContent=`Model of the town centre · ${wide} × ${deep} m`}
  }
}
