// Takes the pictures of the sights in sights.json: node tools/sights.mjs [id ...], after sh build.sh. Without an id it takes all of them.
// Each shows the middle of the view that the search leads to, 320 by 200 pixels, or all of it where sights.json says whole.
import {chromium} from '@playwright/test'
import {createServer} from 'node:http'
import {readFile,writeFile} from 'node:fs/promises'
const root=new URL('../',import.meta.url), read=name=>readFile(new URL(name,root)), given=process.argv.slice(2)
const all=JSON.parse(await read('sights.json')).flatMap(([,sights])=>sights), ids=all.map(([id])=>id), wanted=given.length?given:ids
const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',jpg:'image/jpeg',webp:'image/webp'}
const server=createServer(async(ask,reply)=>{
  const path=new URL(ask.url,'http://x').pathname.slice(1)||'index.html'
  try{const body=await read(path);reply.writeHead(200,{'content-type':types[path.split('.').pop()]??'application/octet-stream'}).end(body)}catch{reply.writeHead(404).end()}
})
await new Promise(done=>server.listen(0,'127.0.0.1',done))
const browser=await chromium.launch({args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']}), site=`http://127.0.0.1:${server.address().port}/`
try{
  // The page is a little larger than the picture, whose edges are cut away.
  const page=await browser.newPage({viewport:{width:1120,height:700},reducedMotion:'reduce'})
  for(const id of wanted){
    if(!ids.includes(id)) throw Error(`${id} is not in sights.json`)
    // A new address each time, so that the page starts at the place.
    await page.goto(`${site}?${id}#place=${id}`)
    await page.addStyleTag({content:'body>:not(canvas),body:before{display:none!important}'})
    await page.waitForFunction(()=>document.body.dataset.tiles && document.body.dataset.loading==='0',null,{timeout:60000})
    await page.waitForTimeout(900)
    const shot=(await page.locator('canvas').screenshot()).toString('base64')
    const small=await page.evaluate(async ([shot,edge])=>{
      const image=await createImageBitmap(await (await fetch('data:image/png;base64,'+shot)).blob()), sheet=new OffscreenCanvas(320,200), pen=sheet.getContext('2d')
      pen.imageSmoothingQuality='high'
      pen.drawImage(image,edge*8,edge*5,1120-edge*16,700-edge*10,0,0,320,200)
      const bytes=new Uint8Array(await (await sheet.convertToBlob({type:'image/webp',quality:.8})).arrayBuffer())
      return btoa(String.fromCharCode(...bytes))
    },[shot,all.find(sight=>sight[0]===id)[3]?0:20])
    await writeFile(new URL(`sights/${id}.webp`,root),Buffer.from(small,'base64'))
    console.log(`sights/${id}.webp ${Math.round(small.length*.75/1024)} KB`)
  }
}finally{await browser.close();server.close()}
