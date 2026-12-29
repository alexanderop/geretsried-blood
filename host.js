// Starts the model and runs its frame loop. The parts are in host/.
import {SHADERS,PICTURES,ENGINE,TILES,FIGURES,HEIGHTS} from './host/assets.js'
import {load} from './host/load.js'
import {gl,createPrograms,picture,survey} from './host/gpu.js'
import {startEngine} from './host/engine.js'
import {extent} from './host/extent.js'
import {hire} from './host/crew.js'
import {createWorld} from './host/world.js'
import {createStream,fetchNear} from './host/stream.js'
import {createRenderer} from './host/renderer.js'
import {createControls} from './host/controls.js'
import {$,createPanel} from './host/panel.js'
import {createSearch} from './host/search.js'
import {createSights} from './host/sights.js'
import {createLabels} from './host/labels.js'

async function start(){
  if(!gl) throw Error('This model requires WebGL 2.')
  const kept={}, atlas=load(TILES).then(JSON.parse), centre=atlas.then(tiles=>fetchNear(tiles[0],null,kept))
  // Whoever needs it deals with a failure.
  centre.catch(()=>{})
  const [tiles,wasm,figures,heights,...sources]=await Promise.all([atlas,load(ENGINE,true),load(FIGURES,true),load(HEIGHTS,true),...SHADERS.map(name=>load(name))])
  const module=await WebAssembly.compile(wasm), bounds=extent(tiles), alone=tiles.length===1
  const [engine,crew]=await Promise.all([startEngine(module,heights),hire(module,heights,alone)]), {camera}=engine
  const programs=createPrograms(Object.fromEntries(SHADERS.map((name,i)=>[name,sources[i]])))
  for(const entry of PICTURES) await picture(...entry)
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches
  const world=createWorld({engine,crew,programs,figures,terrain:survey(heights),manifest:tiles,bounds,request,calm})
  await world.lay()
  const stream=createStream({world,files:tiles,camera,request})
  const renderer=createRenderer(programs,world,camera), {aspect}=renderer

  let last=0, time=0, pending=0, ready=false, arriving=true
  // Where a link leads.
  let aim=null
  // Frames since sample, and how sharp the picture is drawn.
  let frames=0, sample=0, sharpness=1, slow=0, steady=0, restored=0
  function request(){if(ready) pending ||= requestAnimationFrame(render);else setTimeout(world.work)}
  function look(action,x=0,y=0,dt=0){
    camera.look(aspect(),dt,action,x,y,scene.mode)
    request()
  }
  function touch(kind,x,y,u=0,v=0){
    camera.touch(aspect(),kind,x,y,u,v,scene.mode)
    request()
  }
  // goal is a camera action or a result of the search. Reduced motion jumps there.
  function fly(goal){
    controls.stop()
    if(goal.seconds!==undefined){time=goal.seconds;panel.day()}
    if(goal.view) camera.visit(aspect(),...goal.view)
    else{search.leave();look(goal,calm?1:0)}
    if(calm) look(4,1);else request()
  }
  const flying=()=>camera.flying>0
  const controls=createControls({look,touch,request,aspect,calm})
  const panel=createPanel({fly,request,restart(){frames=0;sample=performance.now()},calm}), {scene}=panel
  const search=createSearch({fly,camera,calm}), labels=createLabels({camera,search,request,calm})
  createSights({search})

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
    search.step()
    labels.step()
    // As long as nobody moves the camera, the first view is content with the centre.
    stream.attend(arriving && !aim && camera.idle>0)
    const busy=world.update(step)
    stream.report()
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
    if(scene.running || scene.fade>0 || controls.busy() || flying() || busy) request()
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
  aim=panel.placeOf(location.hash) ?? await search.linked(location.hash)
  // The first picture shows the centre in detail. Without an answer for some seconds it starts with the bare ground.
  await Promise.race([stream.first(centre,kept),new Promise(done=>setTimeout(done,4000))])
  ready=true
  window.onresize=resize
  resize()
  engine.limit(tiles.slice(0,1))
  look(0)
  engine.limit(tiles)
  const head=goal=>goal.view && goal.seconds===undefined?search.visit(goal):fly(goal)
  if(aim) head(aim)
  onhashchange=async()=>{
    const goal=panel.placeOf(location.hash) ?? await search.linked(location.hash)
    if(goal) head(goal)
  }
  panel.play(scene.running)
  search.get().then(request)

  // The rest of the map comes in small versions, those near the centre first.
  stream.open()
  await stream.all
  // Nobody has touched the camera yet: step back to show the larger model.
  if(!alone && !aim && camera.idle>0){panel.overview();if(!calm) camera.idle=1}
  arriving=false
  const [left,top,right,bottom]=bounds
  panel.size(right-left,bottom-top)
  // Outside checks wait for this number: the tiles on screen, once each of them has been tried.
  stream.watch(()=>{document.body.dataset.tiles=stream.count()})
}
start().catch(err=>{$('#error').textContent=err.message;console.error(err)})
