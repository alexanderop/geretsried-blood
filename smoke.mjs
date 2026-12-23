import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
const browser=await chromium.launch({args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']})
try {
for(const width of [1440,390]){
 const page=await browser.newPage({viewport:{width,height:width===390?844:900},deviceScaleFactor:width===390?2:1})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e);console.error(e)})
 page.on('console',m=>{if(m.type()!=='log') console.log(m.text().slice(0,320))})
 await page.goto(process.argv[2] ?? new URL('./Geretsried.html',import.meta.url).href)
 await page.waitForTimeout(2400)
 console.log(await page.locator('body').innerText())
 await page.screenshot({path:'/tmp/isar-'+width+'.png'})
 await page.getByRole('button',{name:'Pause animation'}).click()
 await page.getByText('Night',{exact:true}).click()
 await page.mouse.move(width/2,420)
 for(let i=0;i<9;i++) await page.mouse.wheel(0,-100)
 await page.waitForTimeout(300)
 await page.screenshot({path:'/tmp/isar-night-'+width+'.png'})
 await page.getByText('Day',{exact:true}).click()
 await page.getByRole('button',{name:'Reset view'}).click()
 await page.waitForTimeout(150)
 await page.screenshot({path:'/tmp/isar-day-'+width+'.png'})
 for(const [name,file] of [['Rathaus','hall'],['Grüner Markt','market']]){
   await page.getByRole('button',{name,exact:true}).click()
   await page.waitForTimeout(200)
   await page.screenshot({path:'/tmp/isar-'+file+'-'+width+'.png'})
 }
 await page.getByText('Night',{exact:true}).click()
 await page.waitForTimeout(180)
 await page.screenshot({path:'/tmp/isar-fair-'+width+'.png'})
 await page.getByRole('button',{name:'Play animation'}).click()
 await page.getByRole('button',{name:'Rathaus',exact:true}).click()
 await page.waitForTimeout(1700)
 await page.screenshot({path:'/tmp/isar-flight-'+width+'.png'})
 assert.equal(await page.locator('#error').textContent(),'')
 assert.ok(Number(await page.locator('#fps').textContent())>0)
 assert.equal(errors.length,0)
 assert.match(await page.locator('#stats').innerText(),/triangles/)
 await page.close()
}
}finally{await browser.close()}
