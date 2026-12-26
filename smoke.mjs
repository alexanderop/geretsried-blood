import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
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
}finally{await browser.close()}
