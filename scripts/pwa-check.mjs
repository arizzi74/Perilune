// npm run build && node scripts/pwa-check.mjs [dist-directory]
// Set PERILUNE_BASE=/perilune-lab/ for both commands to verify a Pages
// subdirectory, or PERILUNE_BASE=/ for the site root. A --base ./ build
// accepts PERILUNE_MOUNT=/any/folder/ when testing. OPTICS=ultra checks
// the native WebGPU path in the second command. Append --odyssey to
// also start at the lunar monolith and follow its reply without a network.
// Append --sorties to launch the fighter and lander from a cold offline link.
// Exercise the real production package on loopback. The server has no
// credentials or backend. Two subsequent releases are simulated in memory.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import {existsSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {resolve,join,extname} from 'node:path'
import {fileURLToPath} from 'node:url'
import sharp from 'sharp'
import {chromium} from 'playwright'
import {startupLimit,versionedWorker} from './pwa-build.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const dir=resolve(process.argv[2]||join(root,'dist'))
const read=name=>readFile(join(dir,name))
const worker=(await read('sw.js')).toString()
const template=await readFile(join(root,'public/sw.js'),'utf8')
const release=JSON.parse(worker.match(/^const release=(.+)$/m)?.[1]??'null')
assert.ok(release?.id,'Build the production worker first')
const {id,...pack}=release
const scope=pack.scope==='./'?(process.env.PERILUNE_MOUNT||'/Perilune/'):pack.scope
assert.match(scope,/^\/(?:[A-Za-z0-9._~-]+\/)*$/)
if(process.env.PERILUNE_BASE)assert.equal(pack.scope,process.env.PERILUNE_BASE)
const prefix='perilune:'+scope+':'
assert.ok(worker===versionedWorker(template,pack),'Rebuild the production worker after source changes')
const integrity=data=>'sha256-'+createHash('sha256').update(data).digest('base64')
const startup=new Map(pack.files)
assert.equal(startup.size,pack.files.length)
assert.ok(startup.has('maps/portraits.bin'),'Missing offline target portraits')
let total=0
for(const [file,expected] of startup){
 assert.match(file,/^(index\.html|manifest\.webmanifest|mark\.svg|posters\/1\.webp|(?:maps|assets|icons)\/[\w.-]+)$/)
 assert.doesNotMatch(file,/\.\.|\.(mp[34]|pdf|webm|wav|vtt)$/i)
 const body=await read(file)
 assert.equal(integrity(body),expected,file)
 total+=body.length
}
assert.equal(total,pack.bytes)
assert.ok(total<=startupLimit)
const manifest=JSON.parse(await read('manifest.webmanifest'))
const site='https://owner.github.io'+scope
for(const key of ['scope','start_url'])assert.equal(new URL(manifest[key],site).href,site)
const identity=manifest.id===undefined?new URL(manifest.start_url,site):new URL(manifest.id,new URL(site).origin)
assert.equal(identity.href,site)
assert.equal(manifest.display,'standalone')
for(const purpose of ['any','maskable'])for(const width of [192,512]){
 const icon=manifest.icons.find(icon=>icon.sizes===width+'x'+width&&icon.purpose===purpose)
 assert.ok(icon&&startup.has(icon.src))
 const info=await sharp(await read(icon.src)).metadata()
 assert.deepEqual([info.width,info.height,info.format],[width,width,'png'])
}
const head=(await read('index.html')).toString()
for(const file of ['manifest.webmanifest','icons/apple-touch-icon.png','tour.html','pilot-guide.pdf','expedition.mp4']){
 assert.ok(head.includes('href="'+pack.scope+file+'"'),file+' must resolve against Vite base '+pack.scope)
}
// A portable source archive can omit the operator's deployment files.
const config=join(root,'deploy/perilune-headers.conf')
const policy=existsSync(config)?
 (await readFile(config,'utf8')).match(/Content-Security-Policy "([^"]+)"/)?.[1]:
 "default-src 'self'; manifest-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; "+
 "img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' https://api.openai.com;"
assert.match(policy,/manifest-src 'self'/)
assert.match(policy,/connect-src 'self' https:\/\/api\.openai\.com;/)
console.log('Package',id,(total/1048576).toFixed(2)+' MiB',startup.size,'files')

// Keep this origin entirely separate from any live Perilune instance.
const nextHtml='<title>Second release</title><p>Second release</p>'
const next={...pack,bytes:pack.bytes-Buffer.byteLength(head)+Buffer.byteLength(nextHtml),
 files:pack.files.map(([file,hash])=>[file,file==='index.html'?integrity(nextHtml):hash])}
const candidate=versionedWorker(template,next)
const broken=versionedWorker(template+'\n// Broken fixture',next)
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2',
 '.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml'}
let edition=1,requestCount=0,offline=false
const server=createServer(async(req,res)=>{
 if(offline){req.socket.destroy();return}
 const page=(data,type='text/plain',status=200)=>{
  res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff',
   'Content-Security-Policy':policy})
  res.end(data)
 }
 const path=new URL(req.url,'http://127.0.0.1').pathname
 if(path==='/favicon.ico')return page('','image/x-icon',204)
 if(path==='/control'||path===scope+'probe')return page('<title>Control</title>','text/html')
 if(!path.startsWith(scope))return page('outside','text/plain',404)
 const file=path.slice(scope.length)||'index.html'
 if(file==='sw.js')return page(edition===1?worker:edition===2?candidate:broken,types['.js'])
 if(file==='index.html'&&edition===2)return page(nextHtml,types['.html'])
 if(file.startsWith('api/')){
  requestCount++
  return page('{"authenticated":false}','application/json')
 }
 if(!/^[a-zA-Z0-9._/-]+$/.test(file)||file.includes('..')||file.startsWith('/'))return page('blocked','text/plain',404)
 try{page(await read(file),types[extname(file)]||'application/octet-stream')}
 catch{page('absent','text/plain',404)}
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const origin='http://127.0.0.1:'+server.address().port
const base=origin+scope
const native=process.env.OPTICS==='ultra'
const renderer=native?'webgpu':'webgl'
const canvas=native?'#optical-image[data-renderer=webgpu]':'#space'
const executablePath=process.env.CHROMIUM||[chromium.executablePath(),
 process.env.HOME+'/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome'].find(path=>existsSync(path))
const args=['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader',
 '--disable-dev-shm-usage','--ignore-gpu-blocklist']
if(native)args.push('--enable-unsafe-webgpu','--enable-features=Vulkan,WebGPUService','--use-vulkan=swiftshader')
let context
try{
 // Ephemeral private contexts disable Chromium's installability checks.
 // Use a clean, temporary profile which Playwright removes on close.
 context=await chromium.launchPersistentContext('',{headless:true,executablePath,args,viewport:{width:640,height:420},
  env:Object.fromEntries(['HOME','PATH','TMPDIR','LANG','XDG_RUNTIME_DIR','LD_LIBRARY_PATH'].filter(key=>process.env[key])
   .map(key=>[key,process.env[key]]))})
 let remote=false
 await context.route('https://**/*',route=>{remote=true;return route.abort()})
 const control=await context.newPage()
 await control.goto(origin+'/control')
 await control.evaluate(()=>caches.open('another-application').then(()=>{}))
 const p=await context.newPage()
 p.setDefaultTimeout(120000)
 // Chromium can wait for outstanding GPU work to finish when unloading
 // a native scene. Slow software Vulkan builds may have several frames
 // in flight even after the initial page has become interactive.
 if(native)p.setDefaultNavigationTimeout(360000)
 const settings=async()=>{
  await p.keyboard.press('Escape')
  const status=p.locator('#install-status')
  await status.waitFor({timeout:10000})
  await p.waitForFunction(()=>document.querySelector('#install-status')?.textContent==='Offline start ready',
   null,{timeout:15000})
 }
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 const launch=async(restore=false)=>{
  const res=await p.goto(base+'?renderer='+renderer+'&quality=low'+(restore?'&continue=1':''),{waitUntil:'domcontentloaded'})
  assert.equal(res.status(),200)
  await p.waitForSelector('#boot',{state:'detached'})
  assert.equal(await p.locator('#display-error').count(),0)
  // On a software GPU the game can already be flying on WebGL while
  // the native pipeline finishes compiling. Require an actual WebGPU
  // frame in the native run, even when it takes longer than startup.
  await p.locator(canvas).waitFor({state:'visible',timeout:native?180000:15000})
  const [src,width,height]=await p.locator('#target-img').evaluate(async image=>{
   await image.decode()
   return [image.currentSrc,image.naturalWidth,image.naturalHeight]
  })
  assert.equal(src,base+'thumbs/moon.webp')
  assert.ok(width>0&&height>0,'Missing Moon portrait on '+(restore?'offline restore':'online startup'))
  return res
 }
 await launch()
 assert.equal(requestCount,0,'Flight startup should not contact a backend')
 console.log(scope,renderer,'online flight startup passed')
 await p.evaluate(()=>Promise.race([navigator.serviceWorker.ready.then(()=>true),
  new Promise((_,reject)=>setTimeout(()=>reject(Error('Missing active worker')),30000))]))
 const client=await context.newCDPSession(p)
 const details=await client.send('Page.getAppManifest')
 assert.equal(details.url,base+'manifest.webmanifest')
 assert.deepEqual(details.errors.filter(e=>e.critical),[])
 const metadata=await p.evaluate(async()=>{
  const url=document.querySelector('link[rel=manifest]').href
  const {icons}=await (await fetch(url)).json()
  const sizes=[...icons.map(({src,sizes})=>[new URL(src,url).href,parseInt(sizes)]),
   [document.querySelector('link[rel=apple-touch-icon]').href,180],[document.querySelector('link[rel=icon]').href,32]]
  for(const [src,size] of sizes){
   const image=new Image()
   image.src=src
   await image.decode()
   if(image.naturalWidth!==size||image.naturalHeight!==size)throw Error('Invalid launcher image '+src)
  }
  const meta=name=>document.querySelector('meta[name="'+name+'"]')?.content
  return [meta('theme-color'),meta('apple-mobile-web-app-title'),meta('apple-mobile-web-app-capable')]
 })
 assert.deepEqual(metadata,[manifest.theme_color,manifest.short_name,'yes'])
 const install=await client.send('Page.getInstallabilityErrors')
 assert.deepEqual(install.installabilityErrors,[])
 console.log('Chromium installability passed')

 // Exercise the gesture path without installing software on this host.
 await settings()
 await p.evaluate(()=>{
  const choice=Promise.resolve({outcome:'dismissed'})
  const event=Object.assign(new Event('beforeinstallprompt',{cancelable:true}),{
   prompt(){window.prompts=(window.prompts||0)+1;return choice},userChoice:choice
  })
  if(window.dispatchEvent(event))throw Error('Prompt was not deferred')
 })
 // Cover pointer and keyboard activation. A real Enter gesture also
 // avoids waiting for two stable animation frames on software Vulkan.
 const activate=async selector=>{
  const control=p.locator(selector)
  await control.waitFor({state:'visible'})
  if(native)await control.press('Enter')
  else await control.click()
 }
 await activate('#app-install > summary')
 await activate('[data-action="install-app"]')
 assert.equal(await p.evaluate(()=>window.prompts),1)
 assert.equal(await p.locator('[data-action="install-app"]').count(),0)
 assert.match(await p.locator('#install-result').textContent(),/cancelled/i)
 console.log('Deferred install gesture and single-use prompt passed')
 await p.keyboard.press('Escape')
 await activate('#location')
 await activate('#panel [data-action="roam-save"]')
 const checkpoint=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('perilune.free-roam.1')||'{}').stops?.[0]?.atUtc)
 const saved=await checkpoint()
 assert.ok(Number.isSafeInteger(saved),'Save this stop must create a local checkpoint')

 const list=()=>control.evaluate(()=>caches.keys())
 const contents=()=>control.evaluate(async prefix=>{
  const name=(await caches.keys()).find(key=>key.startsWith(prefix))
  const requests=await (await caches.open(name)).keys()
  return requests.map(req=>req.url)
 },prefix)
 assert.deepEqual((await contents()).sort(),[...startup.keys()].map(file=>base+file).sort())
 await p.goto(base+'probe')
 assert.equal(await p.evaluate(()=>navigator.serviceWorker.controller?.scriptURL),base+'sw.js')
 const check=async(path,options,fromWorker)=>{
  const [response]=await Promise.all([
   p.waitForResponse(r=>r.url()===base+path),
   p.evaluate(([url,options])=>fetch(url,options).then(r=>r.text()),[base+path,options])
  ])
  assert.equal(response.fromServiceWorker(),fromWorker,path)
 }
 const before=requestCount
 await check('api/session',{},false)
 await check('api/login',{method:'POST'},false)
 assert.equal(requestCount,before+2)
 await check('mark.svg',{headers:{authorization:'Bearer fixture'}},false)
 await check('mark.svg',{headers:{range:'bytes=0-8'}},false)
 await check('mark.svg?session=fixture',{},false)
 await check('mark.svg',{},true)
 await check('thumbs/moon.webp',{},false)
 assert.deepEqual((await contents()).sort(),[...startup.keys()].map(file=>base+file).sort())
 console.log('API, sign-in, authorization, range and query bypass passed')

 // Clear ordinary HTTP storage to prove the game can boot on Cache
 // Storage alone. Optional higher-resolution maps can fail offline.
 await client.send('Network.clearBrowserCache')
 offline=true
 await context.setOffline(true)
 assert.ok((await launch(true)).fromServiceWorker())
 assert.equal(await checkpoint(),saved)
 assert.equal(await p.locator('#program-info').textContent(),'Time stopped')
 // Exercise the image-only fallback across the Solar System, stellar
 // destinations and the Imperium. Plain fetch bypasses it (checked above).
 await p.evaluate(async()=>{
  await Promise.all(['earth','jupiter','proximab','cygnus','arrakis'].map(async id=>{
   const image=new Image()
   image.src='thumbs/'+id+'.webp'
   try{await image.decode()}
   catch{throw Error('Could not decode offline portrait '+image.src)}
   if(!image.naturalWidth||!image.naturalHeight)throw Error('Empty offline portrait '+image.src)
  }))
 })
 if(process.argv.includes('--sorties')){
  for(const [journey,indicator] of [['moonbase','#stop-ap'],['viper','#carrier-tools']]){
   const link=base+'?journey='+journey+'&renderer='+renderer+'&quality=low'
   const response=await p.goto(link,{waitUntil:'domcontentloaded'})
   assert.equal(response.status(),200)
   assert.ok(response.fromServiceWorker())
   await p.waitForSelector('#boot',{state:'detached'})
   await p.locator(indicator).waitFor()
   await p.locator(canvas).waitFor({state:'visible',timeout:native?240000:30000})
   assert.equal(await p.locator('#display-error').count(),0)
   if(journey==='moonbase')assert.equal(await p.locator('#location-name').textContent(),'Selene · Pad 10B')
   console.log('Offline flight passed',journey,renderer)
  }
 }
 if(process.argv.includes('--odyssey')){
  // Stay offline, with only the install package available. The monolith,
  // flight logic and Jovian materials must survive a cold chapter link.
  const link=base+'?journey=odyssey&renderer='+renderer+'&quality=low'
  const response=await p.goto(link,{waitUntil:'domcontentloaded'})
  assert.equal(response.status(),200)
  assert.ok(response.fromServiceWorker())
  await p.waitForSelector('#boot',{state:'detached'})
  const picture=()=>p.locator(canvas).waitFor({state:'visible',timeout:native?240000:30000})
  const chapter=key=>p.locator('#odyssey[data-chapter="'+key+'"]').waitFor({timeout:native?360000:120000})
  const act=key=>activate('#odyssey button[data-action="odyssey/'+key+'"]')
  await chapter('landing')
  await picture()
  console.log('Offline lunar landing',renderer)
  await act('pulse')
  // An overloaded software adapter can spend many wall-clock seconds
  // on a single frame, while the simulator caps each tick at 0.5 s.
  await p.locator('#odyssey:is([data-chapter=listening],[data-chapter=signal])').waitFor()
  console.log('Offline transmission started')
  await chapter('signal')
  await act('follow')
  await chapter('swarm')
  await picture()
  await act('free')
  await p.locator('#odyssey').waitFor({state:'hidden'})
  assert.equal(await p.locator('#display-error').count(),0)
  assert.equal(requestCount,before+2)
  console.log('Offline lunar signal and transfer to Jupiter passed',renderer)
 }
 await settings()
 offline=false
 await context.setOffline(false)
 assert.deepEqual(errors,[])
 console.log('Offline flight startup, saved flight restoration and target portraits passed')

 // Fail integrity intentionally on an incomplete release. The active
 // package must still serve the current flight, with no partial cache.
 const update=()=>p.evaluate(async()=>{
  const reg=await navigator.serviceWorker.ready
  await reg.update()
  const worker=reg.installing
  if(!worker)return reg.waiting?.state
  return new Promise(resolve=>{
   const check=()=>{if(['installed','redundant'].includes(worker.state))resolve(worker.state)}
   worker.addEventListener('statechange',check)
   check()
  })
 })
 const original=prefix+id
 edition=3
 assert.equal(await update(),'redundant')
 assert.deepEqual((await list()).sort(),['another-application',original])
 edition=2
 assert.equal(await update(),'installed')
 console.log('Verified candidate is waiting')
 await p.waitForFunction(()=>document.querySelector('#install-status')?.textContent==='Update available',
  null,{timeout:15000})
 assert.ok(await p.locator(canvas).isVisible(),'The waiting upgrade interrupted flight')
 assert.equal((await list()).length,3)
 await p.goto(base)
 assert.equal(await p.title(),'Second release','Online navigation must see fresh HTML')
 await p.close()
 await control.evaluate(async previous=>{
  for(let i=0;i<300;i++){
   const keys=await caches.keys()
   if(!keys.includes(previous)&&keys.length===2)return
   await new Promise(resolve=>setTimeout(resolve,100))
  }
  throw Error('Stale cache after closing the final flight window')
 },original)
 assert.ok(!(await list()).includes(original))
 assert.ok((await list()).includes('another-application'))
 offline=true
 await context.setOffline(true)
 const fresh=await context.newPage()
 const loaded=await fresh.goto(base)
 assert.ok(loaded.fromServiceWorker())
 assert.equal(await fresh.title(),'Second release')
 assert.equal(remote,false,'The static game must boot without third-party calls')
 console.log('Failed upgrade rollback, deferred activation, fresh navigation and offline update passed')
}finally{
 await context?.close()
 server.closeAllConnections()
 server.close()
}
