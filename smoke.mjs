import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extent} from './host/extent.js'
// Waits until everything for the present view is there (see report() in host/stream.js).
const arrived=(page,timeout=30000)=>page.waitForFunction(()=>document.body.dataset.loading==='0',null,{timeout})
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
 await arrived(page)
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
 await arrived(page)
 assert.ok(await page.getByRole('button',{name:'Play animation'}).isVisible())
 const still=await shot()
 await page.waitForTimeout(500)
 assert.ok(still.equals(await shot()),'Reduced motion should start without movement')
 await press('Rathaus')
 await page.waitForTimeout(300)
 await arrived(page)
 const there=await shot()
 await page.waitForTimeout(500)
 assert.ok(there.equals(await shot()),'Reduced motion should jump instead of fly')
 assert.ok(!there.equals(still))
 assert.equal(errors.length,0)
 await page.close()
}
// The search works without a mouse, by touch and without a network, and only offers what the file contains.
const index=async name=>JSON.parse(await readFile(new URL('./'+name,import.meta.url)))
const everywhere=await index('places.json'), central=await index('places.centre.json')
// The label of a result stands on its target, which a flight brings to the middle of the picture.
const landed=async(page,name,byLink=false)=>{
 await page.waitForFunction(()=>{
  const at=new DOMMatrix(getComputedStyle(document.querySelector('#label')).transform)
  return !document.querySelector('#label').hidden && Math.abs(at.e-innerWidth/2)<3 && Math.abs(at.f-innerHeight/2)<3
 },null,{timeout:8000})
 assert.equal(await page.locator('#label b').textContent(),name)
 if(!byLink) assert.equal(await page.evaluate(()=>document.activeElement.tagName),'CANVAS','After a flight the keys belong to the model again')
}
for(const width of [1440,390]){
 const phone=width===390, height=phone?844:900
 const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:phone?2:1,hasTouch:phone,isMobile:phone,reducedMotion:'reduce'}), page=await context.newPage(), errors=[]
 page.on('pageerror',e=>errors.push(e))
 await page.goto(file)
 await page.waitForFunction(()=>/triangles/.test(document.querySelector('#stats').textContent),null,{timeout:20000})
 await context.setOffline(true)
 await arrived(page)
 const field=page.getByRole('combobox'), options=page.getByRole('option'), open=page.locator('#search'), strip=()=>page.screenshot({clip:{x:0,y:height-370,width,height:200}})
 const active=()=>page.evaluate(()=>document.getElementById(document.activeElement.getAttribute('aria-activedescendant'))?.textContent)
 // Keyboard: open, browse, move, leave, come back.
 const still=await strip()
 await open.press('Enter')
 assert.ok(await field.evaluate(el=>el===document.activeElement),'Opening the search should start typing')
 await page.getByRole('group',{name:'Districts'}).getByRole('option',{name:'Gartenberg'}).waitFor()
 await page.keyboard.press('ArrowDown')
 assert.match(await active(),/Gartenberg/)
 await page.keyboard.press('ArrowDown')
 assert.doesNotMatch(await active(),/^Gartenberg/)
 await page.keyboard.type('wasd+-')
 for(const key of ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown']) await page.keyboard.press(key)
 await page.waitForTimeout(400)
 assert.equal(await options.count(),0)
 assert.match(await page.locator('#nothing').textContent(),/Nothing on this map/)
 assert.match(await page.locator('#status').textContent(),/Nothing on this map/)
 await page.keyboard.press('Enter')
 assert.ok(await field.isVisible(),'Enter without a result does nothing')
 assert.equal(await field.getAttribute('aria-expanded'),'false')
 assert.ok(still.equals(await strip()),'Typing must not move the model')
 await page.keyboard.press('Escape')
 assert.ok(await field.isHidden())
 assert.ok(await open.evaluate(el=>el===document.activeElement),'Escape should return to the button')
 // Only what is in the file.
 const outside=everywhere.places.find(p=>!central.places.some(q=>q[2]===p[2]) && !central.places.some(q=>q[0]===p[0]))
 await open.press('Enter')
 if(outside){
  await field.fill(outside[0])
  assert.equal(await options.filter({hasText:outside[1]}).count(),0,`${outside[0]} is not in the single file`)
 }
 // By keyboard to a street.
 await field.fill('egerlandstr')
 assert.match(await active(),/^Egerlandstraße/)
 assert.match(await page.locator('#status').textContent(),/\d+ results/)
 await page.screenshot({path:'/tmp/isar-search-'+width+'.png'})
 await page.keyboard.press('Enter')
 await landed(page,'Egerlandstraße')
 assert.ok(await field.isHidden())
 assert.ok(!still.equals(await strip()),'Reduced motion should jump to the street')
 assert.equal(await page.evaluate(()=>location.hash),'#street=egerlandstrasse')
 // By touch or mouse to a place.
 const tap=target=>phone?target.tap():target.click()
 await tap(open)
 await field.fill('edeka')
 const box=await page.locator('#finder').boundingBox(), row=await options.first().boundingBox()
 assert.ok(box.x>=0 && box.x+box.width<=width && box.y>=0)
 assert.ok(row.height>=44)
 if(phone){
  await field.fill('a')
  const full=await page.locator('#finder').boundingBox()
  assert.ok(full.y+full.height<height-390,'The keyboard of a phone must not hide the results')
  for(const one of ['#query','#close']) assert.ok((await page.locator(one).boundingBox()).height>=44)
  await field.fill('edeka')
 }
 await tap(options.first())
 await landed(page,'Edeka')
 if(phone){const {width:w,height:h}=await open.boundingBox();assert.ok(w>=44 && h>=44)}
 await page.screenshot({path:'/tmp/isar-found-'+width+'.png'})
 // The buttons leave the result, and a link leads back to it.
 await page.getByRole('button',{name:'Rathaus',exact:true}).click()
 assert.equal(await page.evaluate(()=>location.hash),'')
 assert.ok(await page.locator('#label').isHidden())
 await page.goto(file+'#place=edeka')
 await page.reload()
 await landed(page,'Edeka',true)
 await page.goto(file+'#place=nowhere')
 await page.reload()
 await page.waitForFunction(()=>/triangles/.test(document.querySelector('#stats').textContent),null,{timeout:20000})
 assert.equal(errors.length,0)
 await context.close()
 console.log('Search',width)
}
// Names do not blink while the camera moves steadily: whoever goes stays away for a moment.
{
 const page=await browser.newPage({viewport:{width:1440,height:900}})
 await page.goto(file)
 await page.waitForSelector('.name',{state:'attached'})
 await page.waitForTimeout(1500)
 await page.evaluate(()=>{
  const gone=new Map, text=el=>el.getAttribute('aria-label') ?? el.textContent
  window.blinks=[]
  new MutationObserver(list=>{for(const {addedNodes,removedNodes} of list){
   for(const el of removedNodes) gone.set(text(el),performance.now())
   for(const el of addedNodes) if(performance.now()-gone.get(text(el))<600) window.blinks.push(text(el))
  }}).observe(document.querySelector('#names'),{childList:true})
 })
 await page.mouse.move(700,470)
 for(let i=0;i<50;i++){await page.mouse.wheel(0,-25);await page.waitForTimeout(80)}
 assert.deepEqual(await page.evaluate(()=>window.blinks),[],'Names blink while zooming')
 // At rest the names of the last view are all there again.
 await page.waitForTimeout(1500)
 assert.ok(await page.locator('.name:not(.gone)').count()>0)
 await page.close()
}
// The names on the model: which ones at which distance, none on another or below the buttons, the card and the switch.
async function checkNames(page,at,width){
 await page.waitForTimeout(500)
 const {found,crossed}=await page.evaluate(()=>{
  // Turned names are compared by their real corners.
  const corners=el=>{
   const [part]=[...el.querySelectorAll('b')].filter(b=>b.offsetWidth), {a,b,c,d,e,f}=new DOMMatrix(getComputedStyle(el).transform)
   if(!part) return []
   const own=new DOMMatrix(getComputedStyle(part).transform), l=part.offsetLeft+own.e, t=part.offsetTop+own.f, w=part.offsetWidth, h=part.offsetHeight
   return [[l+4,t+4],[l+w-4,t+4],[l+w-4,t+h-4],[l+4,t+h-4]].map(([x,y])=>[a*x+c*y+e,b*x+d*y+f])
  }
  const square=r=>[[r.left,r.top],[r.right,r.top],[r.right,r.bottom],[r.left,r.bottom]]
  const apart=(p,q)=>[p,q].some(shape=>shape.some(([x,y],i)=>{
   const [u,v]=shape[(i+1)%4], side=all=>all.map(([s,t])=>(s-x)*(v-y)-(t-y)*(u-x)), [one,two]=[side(p),side(q)]
   return Math.max(...one)<=Math.min(...two)+.5 || Math.max(...two)<=Math.min(...one)+.5
  }))
  const names=[...document.querySelectorAll('.name:not(.gone)')]
  const shapes=[...names.map(el=>[el.textContent,corners(el)]),...names.filter(el=>el.querySelector('svg')).map(el=>[null,square(el.querySelector('svg').getBoundingClientRect())]),
   ...[...document.querySelectorAll('header,aside,.views,nav,footer')].map(el=>[el.tagName,square(el.getBoundingClientRect())])].filter(([,shape])=>shape.length)
  const crossed=[]
  shapes.forEach(([a,p],i)=>shapes.slice(i+1).forEach(([b,q])=>{if((a??b)!==null && !(/^[A-Z]+$/.test(a) && /^[A-Z]+$/.test(b)) && !apart(p,q)) crossed.push([a,b])}))
  return {crossed,found:names.map(el=>({name:el.querySelector('b').textContent,classes:[...el.classList]}))}
 })
 assert.deepEqual(crossed,[],'Names overlap at '+at)
 assert.ok(found.length<=(width<700?15:40),`${found.length} names at ${at}`)
 console.log('Names',width,at,found.length)
 return {names:found.map(one=>one.name),has:kind=>found.some(one=>one.classes.includes(kind))}
}
async function visitNames(page,width){
 const fly=view=>page.locator(`[data-view="${view}"]`).click(), out=async times=>{for(let i=0;i<times;i++){await page.mouse.move(width/2,450);await page.mouse.wheel(0,250);await page.waitForTimeout(60)}}
 const far=await checkNames(page,'overview',width)
 for(const name of ['Gartenberg','Buchberg','Isar','B11']) assert.ok(far.names.includes(name),name+' is missing in the overview')
 assert.ok(!far.has('place') && !far.has('street'),'The overview shows only the largest names')
 await fly(5)
 await out(5)
 await arrived(page)
 const middle=await checkNames(page,'streets',width)
 assert.ok(middle.has('street') && middle.names.includes('Karl-Lederer-Platz') && middle.names.includes('Rathaus Geretsried') && !middle.has('district'))
 await fly(6)
 await arrived(page)
 const near=await checkNames(page,'market',width)
 assert.ok(near.has('close') && near.has('shop') && !near.has('district'))
 // A click opens the card, Escape and a click elsewhere close it. Dragging from a name moves the model.
 const card=page.locator('#card'), spot=async()=>{const {x,y}=await page.locator('.place.food:not(.gone) svg').first().boundingBox();return [x+11,y+11]}
 const [x,y]=await spot()
 await page.mouse.click(x,y)
 assert.match(await card.innerText(),/\n/)
 await page.keyboard.press('Escape')
 assert.ok(await card.isHidden())
 await page.mouse.click(x,y)
 assert.ok(await card.isVisible())
 await page.screenshot({path:'/tmp/isar-card-'+width+'.png'})
 await page.mouse.click(width/2,640)
 assert.ok(await card.isHidden())
 await page.mouse.move(x,y)
 await page.mouse.down()
 await page.mouse.move(x+40,y+30,{steps:4})
 await page.mouse.up()
 assert.ok(await card.isHidden(),'A drag must not open the card')
 await page.waitForTimeout(300)
 const [u,v]=await spot()
 assert.ok(Math.hypot(u-x,v-y)>15,'Dragging on a name should move the model')
 // The keyboard goes from name to name.
 const focused=()=>page.evaluate(()=>document.activeElement.ariaLabel)
 await page.locator('.place[tabindex="0"]').focus()
 const first=await focused()
 await page.keyboard.press('ArrowRight')
 assert.notEqual(await focused(),first)
 await page.keyboard.press('Enter')
 assert.ok(await card.isVisible())
 await page.keyboard.press('Escape')
 const toggle=page.getByRole('button',{name:'Show names'})
 await toggle.click()
 await page.waitForTimeout(400)
 assert.equal(await page.locator('.name').count(),0)
 assert.equal(await toggle.getAttribute('aria-pressed'),'false')
 await toggle.click()
 await checkNames(page,'market again',width)
}
// The same second always looks the same, however the page got there, and another second has other weather. Reduced motion
// holds the clock at the second that host.js starts with.
async function checkWeather(visit,all){
 const at=async second=>{
  const page=await visit(1440,{reducedMotion:'reduce'},page=>page.route('**/host.js',async route=>{
   const whole=await readFile(new URL('./host.js',import.meta.url),'utf8'), body=whole.replace('last=0, time=0,',`last=0, time=${second},`)
   assert.notEqual(body,whole,'host.js should start its clock where this test expects it')
   await route.fulfill({contentType:'text/javascript',body})
  }))
  await all(page)
  await page.addStyleTag({content:'#names,header,aside,nav,footer,.hint,.views,body:before{display:none!important}'})
  await arrived(page)
  await page.waitForTimeout(400)
  const whole=await page.screenshot({path:`/tmp/isar-weather-${second}.png`})
  await page.evaluate(()=>document.querySelectorAll('.views button')[1].click())
  await page.waitForTimeout(400)
  await arrived(page)
  await page.waitForTimeout(400)
  const near=await page.screenshot({path:`/tmp/isar-weather-near-${second}.png`})
  await page.waitForTimeout(500)
  assert.ok(near.equals(await page.screenshot()),'With reduced motion the weather should stand still')
  assert.equal(page.errors.length,0)
  await page.close()
  return [whole,near]
 }
 const [first,again,later]=[await at(100),await at(100),await at(108)]
 for(const [k,where] of ['The overview','The Rathaus'].entries()){
  assert.ok(first[k].equals(again[k]),where+' should look the same at the same second')
  assert.ok(!first[k].equals(later[k]),where+' should show the wind eight seconds later')
 }
 console.log('Weather: the same second looks the same, near and far')
}
// The website shows the whole map and loads detail where the camera is.
if(!process.argv[2]){
 const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',jpg:'image/jpeg',webp:'image/webp'}, asked=[]
 const server=createServer(async(ask,reply)=>{
  const path=new URL(ask.url,'http://x').pathname.replace(/\/$/,'/index.html')
  try{
   const body=await readFile(new URL('.'+path,import.meta.url))
   asked.push([path,body.length])
   reply.writeHead(200,{'content-type':types[path.split('.').pop()]??'application/octet-stream'}).end(body)
  }catch{reply.writeHead(404).end()}
 })
 await new Promise(done=>server.listen(0,'127.0.0.1',done))
 const site=`http://127.0.0.1:${server.address().port}/`, tiles=JSON.parse(await readFile(new URL('./tiles.json',import.meta.url)))
 const [west,north,east,south]=extent(tiles), detailed=new Set(tiles.slice(1).flatMap(t=>[t.data,t.photo,t.ground,t.traffic,t.signs]).filter(Boolean).map(n=>'/'+n))
 const data=(page,name)=>page.evaluate(name=>Number(document.body.dataset[name]),name)
 const all=page=>page.waitForFunction(()=>document.body.dataset.tiles,null,{timeout:60000})
 async function visit(width,options={},prepare){
  const page=await browser.newPage({viewport:{width,height:width===390?844:900},deviceScaleFactor:width===390?2:1,...options})
  page.errors=[]
  page.on('pageerror',e=>page.errors.push(e))
  await prepare?.(page)
  await page.goto(site)
  return page
 }
 // Brightness of a grid of points on the picture without its buttons.
 const points=async page=>{
  await page.addStyleTag({content:'#names,header,aside,nav,footer,.hint,.views,body:before{display:none!important}'})
  const picture=(await page.screenshot()).toString('base64')
  return page.evaluate(async picture=>{
   const image=new Image
   image.src='data:image/png;base64,'+picture
   await image.decode()
   const flat=Object.assign(document.createElement('canvas'),{width:120,height:120}).getContext('2d')
   flat.drawImage(image,0,0,120,120)
   const {data}=flat.getImageData(0,0,120,120)
   return Array.from({length:14400},(_,i)=>data[i*4]*.3+data[i*4+1]*.6+data[i*4+2]*.1)
  },picture)
 }
 // The hall around the model is darker than any ground. Where the full model is, ground must show.
 const holes=(seen,full)=>full.filter((bright,i)=>bright>70 && seen[i]<42).length/full.filter(bright=>bright>70).length
 try{
  for(const width of [1440,390]){
   asked.length=0
   const page=await visit(width)
   await all(page)
   assert.equal(await data(page,'tiles'),tiles.length)
   assert.ok((await page.locator('header p').textContent()).endsWith(`${east-west} × ${south-north} m`))
   await page.waitForTimeout(4200)
   await page.screenshot({path:'/tmp/isar-tiles-'+width+'.png'})
   const bytes=asked.reduce((sum,[,size])=>sum+size,0)
   console.log('All tiles',width,await page.locator('#fps').textContent(),'FPS, first view',(bytes/1e6).toFixed(1),'MB')
   assert.deepEqual(asked.filter(([path])=>detailed.has(path)),[],'The first view needs only the centre in detail')
   assert.ok(bytes<7.5e6+tiles.length*60e3,'The first view has become too large')
   // Distant tiles are drawn with less detail (see host/levels.js), and get it back up close.
   const triangles=async()=>Number((await page.locator('#stats').textContent()).replace(/\D/g,''))
   const far=await triangles()
   assert.ok(far<200000+15000*tiles.length,`The overview draws ${far} triangles`)
   // Fly into the eastern tile with nothing of it loaded, and watch how long the frames take.
   await page.evaluate(()=>{
    window.slowest=0
    let last=0
    const watch=now=>{if(last) window.slowest=Math.max(window.slowest,now-last);last=now;requestAnimationFrame(watch)}
    requestAnimationFrame(watch)
   })
   await page.mouse.dblclick(width*.64,width===390?452:560)
   await page.waitForTimeout(3000)
   await page.mouse.dblclick(width*.5,width===390?452:500)
   await page.waitForTimeout(3000)
   await arrived(page)
   const slowest=await page.evaluate(()=>window.slowest)
   assert.ok(slowest<120,`A frame of the flight took ${slowest} ms`)
   assert.ok(await data(page,'detail')>1)
   await page.screenshot({path:'/tmp/isar-east-'+width+'.png'})
   console.log('East',width,await page.locator('#fps').textContent(),'FPS, slowest frame',Math.round(slowest),'ms')
   await page.getByRole('button',{name:'Rathaus',exact:true}).click()
   await page.waitForTimeout(4200)
   await arrived(page)
   assert.ok(await triangles()>far*2,'Detail should return close up')
   // A long flight to the far side of the map, by the search.
   const corner=[...everywhere.places].sort((a,b)=>Math.hypot(b[3],b[4])-Math.hypot(a[3],a[4]))[0]
   await page.locator('#search').click()
   await page.getByRole('combobox').fill(corner[0])
   await page.getByRole('option').filter({hasText:corner[1]}).first().waitFor()
   await page.evaluate(()=>{window.slowest=0;window.drawn=0;const count=()=>{drawn++;requestAnimationFrame(count)};requestAnimationFrame(count)})
   const start=Date.now()
   await page.getByRole('option').filter({hasText:corner[1]}).first().click()
   await landed(page,corner[0])
   const lasted=(Date.now()-start)/1000, [frames,worst]=await page.evaluate(()=>[drawn,window.slowest])
   console.log('Search',width,corner[0],'in',lasted.toFixed(1),'s,',Math.round(frames/lasted),'FPS, slowest frame',Math.round(worst),'ms')
   assert.ok(lasted>1 && lasted<7,'A long flight should take a few seconds')
   assert.ok(worst<120,`A frame of the flight took ${worst} ms`)
   await arrived(page)
   assert.ok(await triangles()>far,'The place should have its detail')
   await page.screenshot({path:'/tmp/isar-far-'+width+'.png'})
   // Far away the detail is taken from memory again.
   await page.getByRole('button',{name:'Overview',exact:true}).click()
   await page.waitForTimeout(5200)
   assert.equal(await data(page,'detail'),0,'The overview should not keep detail in memory')
   assert.equal(page.errors.length,0)
   await page.close()
  }

  for(const width of [1440,390]){
   const page=await visit(width,{reducedMotion:'reduce'})
   await all(page)
   await visitNames(page,width)
   assert.equal(page.errors.length,0)
   await page.close()
  }

  // What the model looks like when everything arrives. Reduced motion holds the picture still.
  const calm={reducedMotion:'reduce'}
  const good=await visit(1440,calm)
  await all(good)
  await arrived(good)
  const overview=await points(good)
  await good.evaluate(()=>document.querySelectorAll('.views button')[1].click())
  await good.waitForTimeout(300)
  await arrived(good)
  const hall=await points(good)
  await good.close()

  await checkWeather(visit,all)

  // Without any tile the ground is there all the same. Later attempts fill it in, also while the animation is paused.
  let down=true
  const poor=await visit(1440,calm,page=>page.route('**/tiles/**',route=>down?route.abort():route.continue()))
  await all(poor)
  assert.equal(await data(poor,'tiles'),1,'Only the centre has arrived')
  assert.ok((await poor.locator('header p').textContent()).endsWith(`${east-west} × ${south-north} m`))
  assert.equal(await poor.locator('#error').textContent(),'')
  await poor.waitForTimeout(500)
  const bare=holes(await points(poor),overview)
  assert.ok(bare<.01,`${Math.round(bare*100)} % of the model is missing without its tiles`)
  down=false
  await poor.waitForFunction(count=>Number(document.body.dataset.tiles)===count,tiles.length,{timeout:30000})
  await arrived(poor)
  const late=(await points(poor)).reduce((sum,v,i)=>sum+Math.abs(v-overview[i]),0)/overview.length
  assert.ok(late<3,'After the connection is back the model should be complete')
  assert.equal(poor.errors.length,0)
  await poor.close()

  // A slow connection, where every download breaks off the first time: straight to the Rathaus, which is not there yet.
  const met=new Set
  const slow=await visit(1440,calm,page=>page.route(/tiles\/|district|aerial|ground\.webp|traffic\.bin/,async route=>{
   const url=route.request().url(), broken=!met.has(url)
   met.add(url)
   await new Promise(done=>setTimeout(done,700))
   await (broken?route.abort():route.continue()).catch(()=>{})
  }))
  await slow.waitForFunction(()=>/triangles/.test(document.querySelector('#stats').textContent),null,{timeout:30000})
  await slow.evaluate(()=>document.querySelectorAll('.views button')[1].click())
  for(let i=0;i<4;i++){
   await slow.waitForTimeout(500)
   const share=holes(await points(slow),hall)
   assert.ok(share<.03,`${Math.round(share*100)} % of the view is missing on a slow connection`)
  }
  await arrived(slow,90000)
  const end=(await points(slow)).reduce((sum,v,i)=>sum+Math.abs(v-hall[i]),0)/hall.length
  assert.ok(end<3,'A slow connection should end up with the same picture')
  assert.equal(slow.errors.length,0)
  await slow.close()
  console.log('Slow and broken downloads leave no hole')
 }finally{server.close()}
}
}finally{await browser.close()}
