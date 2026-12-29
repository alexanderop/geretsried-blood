// The site from its sources, for work on it: node tools/serve.mjs [port], or pnpm dev.
// The browser asks for every file again, so that it never mixes an old module with a new page. python3 -m http.server allowed that, and
// it refused connections when the page asked for all its modules at once.
import {createServer} from 'node:http'
import {createReadStream} from 'node:fs'
import {stat} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join,normalize} from 'node:path'
const root=fileURLToPath(new URL('../',import.meta.url)), port=Number(process.argv[2]??14583)
const types={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',svg:'image/svg+xml',wasm:'application/wasm',webp:'image/webp',jpg:'image/jpeg'}
createServer(async(ask,reply)=>{
  try{
    const path=normalize(decodeURIComponent(new URL(ask.url,'http://x').pathname)).replace(/\/$/,'/index.html'), file=join(root,path), found=await stat(file)
    if(!found.isFile() || path.includes('/.')) throw Error('not a file of the site')
    const mark=`"${found.size}-${found.mtimeMs}"`, head={'cache-control':'no-cache',etag:mark}
    if(ask.headers['if-none-match']===mark){reply.writeHead(304,head).end();return}
    reply.writeHead(200,{...head,'content-type':types[path.split('.').pop()]??'application/octet-stream','content-length':found.size})
    if(ask.method==='HEAD') reply.end()
    else createReadStream(file).pipe(reply)
  }catch{reply.writeHead(404).end()}
}).listen(port,'127.0.0.1',()=>console.log(`http://127.0.0.1:${port}/`))
