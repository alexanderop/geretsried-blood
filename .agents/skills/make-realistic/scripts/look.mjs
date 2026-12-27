// Screenshots of the model: node look.mjs FOLDER VIEWS [WIDTH] [HASH] [MODE]
// VIEWS is JSON, a list of [name, second or -1, x, z, height, heading, pitch, distance]. A view of only a name shows what HASH
// leads to, for example #place=penny. MODE is 0 day, 1 dusk, 2 night; use -1 as the second with it, a moment brings its own light.
import {chromium} from '@playwright/test'
import {createServer} from 'node:http'
import {mkdirSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
const root=new URL('../../../../',import.meta.url), [folder,views,width='1440',hash='',mode='0']=process.argv.slice(2)
if(!views){console.error('node look.mjs FOLDER VIEWS [WIDTH] [HASH] [MODE]');process.exit(1)}
mkdirSync(folder,{recursive:true})
const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',jpg:'image/jpeg',webp:'image/webp'}
// A way to the camera that the page itself does not offer.
const hook='const search=createSearch', source=await readFile(new URL('host.js',root),'utf8')
if(!source.includes(hook)) throw Error('host.js has changed: look.mjs needs the line that begins with '+hook)
const host=source.replace(hook,'window.visit=(seconds,...view)=>{fly(seconds<0?{view}:{seconds,view});request()};'+hook)
const server=createServer(async(ask,reply)=>{
  const path=new URL(ask.url,'http://x').pathname.slice(1)||'index.html'
  try{
    const body=path==='host.js'?host:await readFile(new URL(path,root))
    reply.writeHead(200,{'content-type':types[path.split('.').pop()]??'application/octet-stream'}).end(body)
  }catch{reply.writeHead(404).end()}
})
await new Promise(done=>server.listen(0,'127.0.0.1',done))
const browser=await chromium.launch({args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']})
try{
  const page=await browser.newPage({viewport:{width:+width,height:+width<600?844:900},reducedMotion:'reduce'}), list=JSON.parse(views)
  page.on('pageerror',error=>{console.error(error);process.exitCode=1})
  // Far from the centre nothing is loaded before the first flight, so the page starts there.
  await page.goto(`http://127.0.0.1:${server.address().port}/${hash||'#place=rathaus-geretsried'}`)
  await page.waitForFunction(()=>document.body.dataset.tiles || document.querySelector('#error').textContent)
  const fault=await page.locator('#error').textContent()
  if(fault) throw Error(fault)
  const settled=async()=>{
    await page.waitForTimeout(500)
    await page.waitForFunction(()=>document.body.dataset.loading==='0',null,{timeout:60000})
    await page.waitForTimeout(700)
  }
  await settled()
  if(mode!=='0') await page.click(`[data-mode="${mode}"]`)
  for(const [name,...view] of list){
    if(view.length) await page.evaluate(at=>window.visit(...at),view)
    await settled()
    await page.screenshot({path:`${folder}/${name}.png`})
    console.log(`${folder}/${name}.png`)
  }
}finally{server.close();await browser.close()}
