// A short look at one district in a browser: node tools/look.mjs [column,row]
// Starts the page from its sources at both tested widths, flies to a place there and uses a few controls. smoke.mjs tests everything else.
// The page gets the tiles of the district and the centre, where it always starts, and files of the district from .cache/ if there are any.
import {chromium} from '@playwright/test'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {fileURLToPath} from 'node:url'
import {readPlaces} from '../host/find.js'
import {around,places} from './area.mjs'

const root=new URL('../',import.meta.url), name=process.argv[2]??'0,0', {crop}=places(name), folder=new URL('.cache/quick/',root)
const town=JSON.parse(readFileSync(new URL('tiles.json',root))), area=around(town,name), tiles=[town[0],...area.filter(t=>t!==town[0])], {tile:SIZE}=JSON.parse(readFileSync(new URL('names.json',root)))
// The place nearest to the middle of the district.
const [x,z]=name.split(',').map(v=>v*SIZE), far=({view})=>Math.hypot(view[0]-x,view[1]-z)
const goal=readPlaces(JSON.parse(readFileSync(new URL('places.json',root)))).filter(e=>e.group==='places').reduce((a,b)=>far(b)<far(a)?b:a)
const types={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',svg:'image/svg+xml',wasm:'application/wasm',webp:'image/webp',jpg:'image/jpeg'}
const server=createServer((ask,reply)=>{
  const path=decodeURIComponent(new URL(ask.url,'http://x').pathname).slice(1)||'index.html', own=new URL(path,crop), file=existsSync(own)?own:new URL(path,root)
  if(path.includes('..') || !existsSync(file)){reply.writeHead(path==='favicon.ico'?204:404).end();return}
  reply.writeHead(200,{'content-type':types[path.split('.').pop()]??'application/octet-stream'}).end(path==='tiles.json'?JSON.stringify(tiles):readFileSync(file))
})
await new Promise(done=>server.listen(0,'127.0.0.1',done))
const browser=await chromium.launch({args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']})
// How much the brightness of the model varies: next to nothing on an empty or black page.
const contrast=(page,shot)=>page.evaluate(async data=>{
  const image=await createImageBitmap(await (await fetch('data:image/png;base64,'+data)).blob()), side=64, sheet=new OffscreenCanvas(side,side).getContext('2d')
  sheet.drawImage(image,0,0,side,side)
  const p=sheet.getImageData(0,0,side,side).data, light=Array.from({length:side*side},(_,k)=>p[k*4]+p[k*4+1]+p[k*4+2]), mean=light.reduce((a,b)=>a+b)/light.length
  return Math.sqrt(light.reduce((sum,v)=>sum+(v-mean)**2,0)/light.length)/3
},shot.toString('base64'))
async function visit(width){
  const page=await browser.newPage({viewport:{width,height:width===390?844:900},deviceScaleFactor:width===390?2:1,reducedMotion:'reduce'}), errors=[]
  const calm=()=>assert.deepEqual(errors,[],`The page has errors at ${width} px`), until=(what,test,arg)=>page.waitForFunction(test,arg,{timeout:15000}).catch(()=>{calm();throw Error(`${what} at ${width} px within 15 s`)})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,400))})
  page.on('response',r=>{if(r.status()>=400) errors.push('missing: '+r.url())})
  await page.goto(`http://127.0.0.1:${server.address().port}/${goal.link}`)
  await until('The page did not start',()=>/triangles/.test(document.querySelector('#stats').textContent) || document.querySelector('#error').textContent)
  assert.equal(await page.locator('#error').textContent(),'')
  const whole=()=>until('The tiles did not arrive',()=>document.body.dataset.loading==='0' && document.body.dataset.tiles)
  await whole()
  const canvas=page.locator('canvas'), first=await canvas.screenshot(), file=fileURLToPath(new URL(`look-${name}-${width}.png`,folder))
  await page.screenshot({path:file})
  const varied=await contrast(page,first)
  assert.ok(varied>8,`The picture is empty at ${width} px, see ${file}`)
  // By the search to another place, then closer, then play.
  await page.locator('#search').click()
  await page.getByRole('combobox').fill('Rathaus Geretsried')
  await page.getByRole('option').first().click()
  await until('The search did not lead to the Rathaus',()=>location.hash==='#place=rathaus-geretsried')
  await whole()
  const there=await canvas.screenshot()
  if(goal.link!=='#place=rathaus-geretsried') assert.ok(!first.equals(there),'The search should move the camera')
  await page.mouse.move(width/2,400)
  await page.mouse.wheel(0,-400)
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
  calm()
  assert.ok(!there.equals(await canvas.screenshot()),`Scrolling should zoom at ${width} px`)
  await page.getByRole('button',{name:'Play animation',exact:true}).click()
  await page.getByRole('button',{name:'Pause animation',exact:true}).waitFor({timeout:3000})
  calm()
  return `  ${width} px, ${goal.name}: ${file}`
}
try{
  mkdirSync(folder,{recursive:true})
  console.log((await Promise.all([1440,390].map(visit))).join('\n'))
}finally{
  await browser.close()
  server.close()
}
