// Starts the model and runs its frame loop. The parts are in host/.
import {TILE} from './host/names.js'
import {SHADERS,PICTURES,ENGINE,TILES,CENTRE,FIGURES,HEIGHTS} from './host/assets.js'
import {load} from './host/load.js'
import {gl,createPrograms,picture,survey} from './host/gpu.js'
import {startEngine} from './host/engine.js'
import {extent} from './host/extent.js'
import {createWorld} from './host/world.js'
import {createRenderer} from './host/renderer.js'
import {createControls} from './host/controls.js'
import {$,createPanel} from './host/panel.js'

async function start(){
  if(!gl) throw Error('This model requires WebGL 2.')
  const [wasm,atlas,centre,figures,heights,...sources]=await Promise.all([
    load(ENGINE,true),load(TILES),load(CENTRE,true),load(FIGURES,true),load(HEIGHTS,true),...SHADERS.map(name=>load(name))
  ])
  // The first tile is the centre, the others follow once it is on screen.
  const tiles=JSON.parse(atlas), [west,north,east,south]=extent(tiles)
  const engine=await startEngine(wasm,heights,(east-west)*(south-north)/TILE**2), {camera}=engine
  const programs=createPrograms(Object.fromEntries(SHADERS.map((name,i)=>[name,sources[i]])))
  for(const entry of PICTURES) await picture(...entry)
  const world=createWorld(engine,programs,figures,survey(heights),request)
  await world.raise(tiles[0],centre)
  const renderer=createRenderer(programs,world,camera), {aspect}=renderer

  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches
  let last=0, time=0, pending=0
  // Frames since sample, and how sharp the picture is drawn.
  let frames=0, sample=0, sharpness=1, slow=0, steady=0, restored=0
  function request(){pending ||= requestAnimationFrame(render)}
  function look(action,x=0,y=0,dt=0){
    camera.look(aspect(),dt,action,x,y,scene.mode)
    request()
  }
  function touch(kind,x,y,u=0,v=0){
    camera.touch(aspect(),kind,x,y,u,v,scene.mode)
    request()
  }
  const fly=action=>{controls.stop();look(action,calm?1:0);if(calm) look(4,1)}
  const flying=()=>camera.flying>0
  const controls=createControls({look,touch,request,aspect,calm})
  const panel=createPanel({fly,request,restart(){frames=0;sample=performance.now()},calm}), {scene}=panel

  function resize(){
    renderer.resize(sharpness)
    request()
  }
  function render(now){
    // Camera calls below must not queue a second frame.
    pending=-1
    const step=last?Math.min(.05,(now-last)/1000):0
    last=now
    if(scene.running) time+=step
    panel.step(step)
    controls.step(step)
    look(4,calm?1:0,0,scene.running||flying()?Math.max(step,flying()?.001:0):0)
    world.update(time)
    const moment={time,running:scene.running}
    if(scene.fade>0){
      scene.fade=Math.max(0,scene.fade-step/2.8)
      camera.look(aspect(),0,3,0,0,scene.former)
      renderer.photograph(scene.former,1,moment)
      camera.look(aspect(),0,3,0,0,scene.mode)
    }
    renderer.photograph(scene.mode,0,moment)
    renderer.develop(scene)
    if(!frames) panel.triangles(renderer.triangles())
    frames++
    if(now-sample>=1000) measure(now)
    pending=0
    if(scene.running || scene.fade>0 || controls.busy() || flying()) request()
    else last=0
  }
  function measure(now){
    const fps=Math.round(frames*1000/(now-sample)), {running}=scene
    panel.fps(fps)
    // Slower devices get a coarser picture instead of a jerky one.
    slow=running && now-sample<2000 && fps<45?slow+1:0
    if(slow>2 && sharpness>.75){sharpness*=.87;slow=0;resize()}
    // Back to full sharpness after a calm stretch, at most twice so it cannot flicker.
    steady=running && fps>57?steady+1:0
    if(steady>8 && sharpness<1 && restored<2){sharpness=1;restored++;steady=0;resize()}
    sample=now
    frames=0
  }
  window.onresize=resize
  resize()
  look(0)
  if(panel.place) fly(panel.place)
  panel.play(scene.running)

  for(const tile of tiles.slice(1)){
    // Without its data a tile is left out and the model ends where it did before.
    try{await world.raise(tile)}catch(err){console.warn('Map tile '+tile.at+' is missing.',err);continue}
    // Nobody has touched the camera yet: step back to show the larger model.
    if(!panel.place && camera.idle>0){panel.overview();if(!calm) camera.idle=1}
    request()
  }
  const [left,top,right,bottom]=extent(world.tiles)
  panel.loaded(world.tiles.length,right-left,bottom-top)
}
start().catch(err=>{$('#error').textContent=err.message;console.error(err)})
