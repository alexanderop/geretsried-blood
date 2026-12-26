import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {TILE} from './host/names.js'
import {extent} from './host/extent.js'
const browser=await chromium.launch({args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']})
const file=process.argv[2] ?? new URL('./Geretsried.html',import.meta.url).href
try {
for(const width of [1440,390]){
 const height=width===390?844:900
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:width===390?2:1})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e);console.error(e)})
 page.on('console',m=>{if(m.type()!=='log') console.log(m.text().slice(0,320))})
 const canvas=page.locator('canvas'), shot=()=>canvas.screenshot()
 const press=name=>page.getByRole('button',{name,exact:true}).click()
 const save=name=>page.screenshot({path:'/tmp/isar-'+name+'-'+width+'.png'})
 await page.goto(file)
 await page.waitForFunction(()=>/triangles/.test(document.querySelector('#stats').textContent),null,{timeout:20000})
 await page.waitForTimeout(2600)
 assert.equal(await page.locator('#error').textContent(),'')
 assert.ok(Number(await page.locator('#fps').textContent())>0)
 console.log('Overview',width,await page.locator('#fps').textContent(),'FPS')
 await save('model')
 // Flights land on their subject and stay animated.
 for(const [name,id] of [['Rathaus','hall'],['Grüner Markt','market'],['B11','junction']]){
   await press(name)
   await page.waitForTimeout(3200)
   await save(id)
   console.log(name,width,await page.locator('#fps').textContent(),'FPS')
 }
 const moving=await shot()
 await page.waitForTimeout(600)
 assert.ok(!moving.equals(await shot()),'Traffic should move while playing')
 await press('Pause animation')
 await page.waitForTimeout(400)
 const held=await shot()
 await page.waitForTimeout(600)
 assert.ok(held.equals(await shot()),'The model should hold still while paused')
 // Every way of moving the camera works while paused.
 const x=width/2, y=height*.52
 const changes=async (label,act)=>{
   const before=await shot()
   await act()
   await page.waitForTimeout(700)
   assert.ok(!before.equals(await shot()),label)
 }
 await page.mouse.move(x,y)
 await changes('Scrolling should zoom',()=>page.mouse.wheel(0,-240))
 await changes('Dragging should move the model',async()=>{await page.mouse.down();await page.mouse.move(x+70,y+30,{steps:4});await page.mouse.up()})
 await changes('Right-drag should turn the model',async()=>{await page.mouse.down({button:'right'});await page.mouse.move(x-40,y,{steps:4});await page.mouse.up({button:'right'})})
 await changes('Arrow keys should turn the model',()=>canvas.press('ArrowRight',{delay:200}))
 await changes('W should move the model',()=>canvas.press('w',{delay:200}))
 await changes('Plus should zoom',()=>canvas.press('+'))
 await changes('Double-click should fly closer',()=>page.mouse.dblclick(x,y))
 for(let i=0;i<14;i++){await page.mouse.wheel(0,-300);await page.waitForTimeout(60)}
 await page.waitForTimeout(700)
 await save('close')
 // Lighting fades, by hand and in the day and night cycle.
 await press('Night')
 await page.waitForTimeout(3300)
 await press('B11')
 await page.waitForTimeout(3000)
 await save('night')
 assert.equal(await page.getByRole('button',{name:'Night',exact:true}).getAttribute('aria-pressed'),'true')
 await press('Cycle day and night')
 await page.waitForTimeout(900)
 assert.equal(await page.getByRole('button',{name:'Day',exact:true}).getAttribute('aria-pressed'),'true')
 assert.ok(await page.getByRole('button',{name:'Pause animation'}).isVisible(),'The cycle should start the animation')
 await press('Dusk')
 assert.equal(await page.getByRole('button',{name:'Cycle day and night'}).getAttribute('aria-pressed'),'false')
 await press('Reset view')
 await page.waitForTimeout(3600)
 await save('dusk')
 // Reduced motion: starts paused and flights jump straight to the place.
 await page.emulateMedia({reducedMotion:'reduce'})
 await page.goto(file+'#market')
 await page.reload()
 await page.waitForFunction(()=>/triangles/.test(document.querySelector('#stats').textContent),null,{timeout:20000})
 await page.waitForTimeout(500)
 assert.ok(await page.getByRole('button',{name:'Play animation'}).isVisible())
 const still=await shot()
 await page.waitForTimeout(500)
 assert.ok(still.equals(await shot()),'Reduced motion should start without movement')
 await press('Rathaus')
 await page.waitForTimeout(300)
 const there=await shot()
 await page.waitForTimeout(500)
 assert.ok(there.equals(await shot()),'Reduced motion should jump instead of fly')
 assert.ok(!there.equals(still))
 assert.equal(errors.length,0)
 await page.close()
}
// The website adds the outer map tiles that the single file leaves out.
if(!process.argv[2]){
 const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',jpg:'image/jpeg',webp:'image/webp'}
 const server=createServer(async(ask,reply)=>{
  const path=new URL(ask.url,'http://x').pathname.replace(/\/$/,'/index.html')
  try{
   const body=await readFile(new URL('.'+path,import.meta.url))
   reply.writeHead(200,{'content-type':types[path.split('.').pop()]??'application/octet-stream'}).end(body)
  }catch{reply.writeHead(404).end()}
 })
 await new Promise(done=>server.listen(0,'127.0.0.1',done))
 const site=`http://127.0.0.1:${server.address().port}/`, tiles=JSON.parse(await readFile(new URL('./tiles.json',import.meta.url)))
 const [west,north,east,south]=extent(tiles)
 try{
  for(const width of [1440,390]){
   const page=await browser.newPage({viewport:{width,height:width===390?844:900},deviceScaleFactor:width===390?2:1}), errors=[]
   page.on('pageerror',e=>errors.push(e))
   await page.goto(site)
   await page.waitForFunction(()=>document.body.dataset.tiles,null,{timeout:30000})
   assert.equal(await page.evaluate(()=>document.body.dataset.tiles),String(tiles.length))
   assert.ok((await page.locator('header p').textContent()).endsWith(`${east-west} × ${south-north} m`))
   await page.waitForTimeout(4200)
   await page.screenshot({path:'/tmp/isar-tiles-'+width+'.png'})
   console.log('All tiles',width,await page.locator('#fps').textContent(),'FPS')
   // Distant tiles are drawn with less detail (see host/levels.js), and get it back up close.
   const triangles=async()=>Number((await page.locator('#stats').textContent()).replace(/\D/g,''))
   const far=await triangles()
   assert.ok(far<300000*tiles.length,`The overview draws ${far} triangles`)
   // Fly into the eastern tile.
   await page.mouse.dblclick(width*.64,width===390?452:560)
   await page.waitForTimeout(3000)
   await page.screenshot({path:'/tmp/isar-east-'+width+'.png'})
   console.log('East',width,await page.locator('#fps').textContent(),'FPS')
   await page.getByRole('button',{name:'Rathaus',exact:true}).click()
   await page.waitForTimeout(4200)
   assert.ok(await triangles()>far*2,'Detail should return close up')
   assert.equal(errors.length,0)
   await page.close()
  }
  // A tile that fails to load leaves the centre intact.
  const page=await browser.newPage(), errors=[]
  page.on('pageerror',e=>errors.push(e))
  await page.route('**/tiles/*.bin',route=>route.abort())
  await page.goto(site)
  await page.waitForFunction(()=>document.body.dataset.tiles==='1',null,{timeout:30000})
  assert.ok((await page.locator('header p').textContent()).endsWith(`${TILE} × ${TILE} m`))
  assert.equal(await page.locator('#error').textContent(),'')
  assert.equal(errors.length,0)
  await page.close()
 }finally{server.close()}
}
}finally{await browser.close()}
