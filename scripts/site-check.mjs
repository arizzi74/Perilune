// Run against a full build mounted in any static directory.
// TEST_BASE=http://127.0.0.1:8080/perilune/ node scripts/site-check.mjs
// TEST_ENGINE=webkit exercises touch instead of the Chromium mouse.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {pilot} from './browser.mjs'

const base=new URL(process.env.TEST_BASE||'http://127.0.0.1:8080/perilune/')
assert.ok(base.pathname.endsWith('/'))
const play=new URL('play/',base).href
const touch=process.env.TEST_ENGINE==='webkit'
// Playwright injects an inline stylesheet for WebKit screenshots. Keep
// its real content policy active, and take optional captures in Chromium.
const saved=touch?undefined:process.env.SITE_SHOTS
if(saved)await mkdir(saved,{recursive:true})
const viewport=touch?{width:390,height:844}:{width:1440,height:900}
const browser=touch?(await pilot({...viewport,touch})).browser:await chromium.launch({
 headless:true,executablePath:process.env.CHROMIUM||[chromium.executablePath(),
  process.env.HOME+'/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome'].find(path=>existsSync(path)),
 args:['--disable-gpu','--disable-dev-shm-usage'],
 env:Object.fromEntries(['HOME','PATH','TMPDIR','LANG','XDG_RUNTIME_DIR','LD_LIBRARY_PATH'].filter(key=>process.env[key]).map(key=>[key,process.env[key]]))
})
try{
 const page=await browser.newPage({viewport,hasTouch:touch,isMobile:touch,reducedMotion:'reduce'})
 const issues=[],external=[],media=[]
 page.setDefaultTimeout(75000)
 page.on('pageerror',error=>issues.push(error.message))
 page.on('console',message=>{if(message.type()==='error')issues.push(message.text().slice(0,200))})
 page.on('request',req=>{
  const url=new URL(req.url())
  if(url.origin!==base.origin)external.push(url.origin)
  if(/\.(mp4|vtt)$/.test(url.pathname))media.push(url.pathname)
  if(/\/(?:api|assets|maps)\//.test(url.pathname))issues.push('Early game request '+url.pathname)
 })
 page.on('response',res=>{if(res.status()>=400)issues.push(res.status()+' '+res.url())})
 const click=locator=>locator[touch?'tap':'click']()
 const shot=async(name,fullPage=false)=>{if(saved)await page.screenshot({path:saved+'/'+name+'.png',caret:'initial',fullPage})}
 const visit=await page.goto(base.href,{waitUntil:'domcontentloaded'})
 assert.equal(visit.status(),200)
 const controls=page.locator('.thumbnails button')
 const count=await controls.count()
 assert.equal(count,4)
 assert.equal(await page.getByRole('link',{name:'Play Perilune',exact:true}).count(),2)
 for(const link of await page.getByRole('link',{name:'Play Perilune',exact:true}).all())assert.equal(await link.evaluate(el=>el.href),play)
 const dawn=page.getByRole('region',{name:'A second sun.',exact:true})
 for(const [name,id] of [['Play from the Moon','odyssey'],['The swarm','swarm'],['Ignition','nova']]){
  const link=dawn.getByRole('link',{name,exact:true})
  assert.equal(await link.count(),1,name)
  assert.equal(await link.evaluate(el=>el.href),play+'?journey='+id)
 }
 assert.deepEqual(media,[],'Loading the reduced-motion page should not fetch films')
 console.log(browser.browserType().name(),browser.version(),'Play links and reduced-motion startup passed')
 await page.evaluate(async()=>{
  for(const image of document.images)if(image.getAttribute('src'))image.loading='eager'
  await document.fonts.ready
  await Promise.all([...document.images].filter(i=>i.getAttribute('src')).map(i=>i.decode()))
 })
 const sizes=touch?[[320,568],[360,800],[430,932],[568,320],[667,375],[844,390],[896,414],[768,1024],[390,844]]:
  [[2560,1080],[1920,1080],[1366,768],[1024,768],[820,1180],[768,1024],[720,900],[568,320],[844,390],[390,844],[375,667],[320,568],[1440,900]]
 for(const [width,height] of sizes){
  await page.setViewportSize({width,height})
  const result=await page.evaluate(()=>{
   const box=el=>el.getBoundingClientRect()
   const button=box(document.querySelector('.intro .cta')),watch=box(document.querySelector('.watch'))
   const headline=box(document.querySelector('h1')),hero=box(document.querySelector('#overview'))
   const outside=[...document.querySelectorAll('h1,h2,.brand,.lead,.scene-controls,a,button,summary')].filter(el=>el.offsetWidth&&
    !el.classList.contains('skip')&&(box(el).left < -1||box(el).right>innerWidth+1||box(el).bottom>document.body.scrollHeight+3))
   return {pageWidth:document.documentElement.scrollWidth,bottom:Math.ceil(button.bottom),height:hero.height,
    gap:watch.left-button.right,top:headline.top,clipped:outside.map(el=>el.outerHTML.slice(0,80))}
  })
  console.log(width+'×'+height,result.bottom+'px to primary button, '+result.height+'px full scene')
  assert.equal(result.pageWidth,width)
  assert.ok(result.bottom<=height && result.gap>0 && result.top>42,JSON.stringify(result))
  assert.deepEqual(result.clipped,[])
  if([1440,390,320,568,844,768,2560].includes(width))await shot('size-'+width+'x'+height)
 }
 await shot('page',true)
 if(touch){
  await click(page.locator('#nav-toggle'))
  assert.ok(await page.locator('#nav').isVisible())
  await click(page.locator('#nav a[href="#overview"]'))
  await page.locator('#nav').waitFor({state:'hidden'})
 }
 for(let i=1;i<=count;i++){
  const n=i%count
  await click(controls.nth(n))
  await page.waitForFunction(n=>document.querySelectorAll('.thumbnails button')[n].getAttribute('aria-pressed')==='true',n)
  assert.equal(await page.locator('#scene-link').evaluate(a=>a.href),play+await controls.nth(n).getAttribute('data-href'))
  await shot('scene-'+n)
 }
 await controls.first().focus()
 await page.keyboard.press('ArrowLeft')
 await page.waitForFunction(()=>document.querySelector('.thumbnails button:last-child').getAttribute('aria-pressed')==='true')
 await page.keyboard.press('ArrowRight')
 await page.waitForFunction(()=>document.querySelector('.thumbnails button:first-child').getAttribute('aria-pressed')==='true')
 console.log('All scene changes and keyboard navigation passed')
 for(let i=1;i<=4;i++){
  await click(page.locator('.routes summary').nth(i%4))
  const expanded=page.locator('.routes details[open]')
  assert.equal(await expanded.count(),1)
  const flight=await expanded.locator('a').evaluate(a=>a.href)
  assert.ok(flight.startsWith(play+'?'))
  assert.equal(await page.locator('.route-preview').evaluate(a=>a.href),flight)
  assert.equal(await page.locator('.route-preview img.visible').count(),1)
 }
 await click(page.locator('.gallery a').first())
 const dialog=page.locator('#viewer')
 assert.ok(await dialog.isVisible())
 for(let i=0;i<10;i++){
  const card=page.locator('.gallery a').nth(i)
  await page.locator('#media img').evaluate(img=>img.decode())
  assert.equal(await page.locator('#media img').evaluate(img=>img.src),await card.evaluate(a=>a.href))
  assert.equal(await page.locator('#viewer-fly').evaluate(a=>a.href),play+await card.getAttribute('data-fly'))
  if(i===2)await shot('gallery')
  if(touch)await click(page.locator('#next'))
  else await page.keyboard.press('ArrowRight')
 }
 await page.keyboard.press('ArrowLeft')
 assert.equal(await page.locator('#viewer-title').textContent(),'A sea of universes')
 await page.keyboard.press('Escape')
 await dialog.waitFor({state:'hidden'})
 assert.equal(await page.evaluate(()=>document.activeElement===document.querySelector('.gallery a')),true)
 console.log('Routes, photo viewer, deep links, wrapping, Escape and focus restoration passed')
 const playable=await page.evaluate(()=>Boolean(document.createElement('video').canPlayType('video/mp4')))
 if(playable){
  for(const [name,time] of Object.entries({trailer:13.5,wormsign:31,liftoff:36,beyond:42,spacetime:20})){
   const tile=page.locator('[data-film="'+name+'"]')
   await click(tile)
   const video=page.locator('#media video')
   await video.waitFor()
   await page.waitForFunction(()=>document.querySelector('#media video')?.currentTime>.08||!document.querySelector('#media-error').hidden)
   const data=await video.evaluate(v=>({duration:v.duration,width:v.videoWidth,error:v.error?.message,tracks:v.textTracks.length}))
   assert.ok(!data.error&&Math.abs(data.duration-time)<.12 && data.width>=800&&data.tracks===1,JSON.stringify(data))
   await video.evaluate(v=>{v.textTracks[0].mode='showing';v.currentTime=v.duration*.67})
   await page.waitForFunction(()=>{
    const v=document.querySelector('#media video')
    return v && v.textTracks[0].cues?.length>0 && !v.seeking && v.currentTime>v.duration*.65
   })
   if(name==='trailer')await shot('trailer')
   await click(page.locator('#close'))
   await page.locator('#media video').waitFor({state:'detached'})
   console.log(name,data.width,'playback, captions, seeking and close passed')
  }
  await page.evaluate(()=>window.scrollTo(0,0))
  await page.locator('#motion').waitFor()
  await click(page.locator('#motion'))
  await page.waitForFunction(()=>document.querySelector('#orbit-loop').currentTime>.06)
  await click(page.locator('#motion'))
  assert.equal(await page.locator('#orbit-loop').evaluate(v=>v.paused&&v.muted),true)
  console.log('Manual playback and pausing of silent background passed')
  if(!touch){
   const loop=page.locator('#orbit-loop')
   const playing=()=>page.waitForFunction(()=>{
    const v=document.querySelector('#orbit-loop')
    return v.classList.contains('playing')&&!v.paused&&v.readyState>=2
   })
   const paused=()=>page.waitForFunction(()=>document.querySelector('#orbit-loop').paused)
   await page.emulateMedia({reducedMotion:'no-preference'})
   await playing()
   assert.deepEqual(await loop.evaluate(v=>[v.duration,v.videoWidth,v.videoHeight,v.muted,v.loop]),[8,1600,900,true,true])
   await page.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:'instant'}))
   await paused()
   await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
   await playing()
   await click(controls.nth(1))
   await paused()
   await click(controls.first())
   await playing()
   await click(page.locator('.watch'))
   await paused()
   await page.keyboard.press('Escape')
   await playing()
   await page.emulateMedia({reducedMotion:'reduce'})
   await paused()
   console.log('Orbit loop pauses off screen, in other scenes, in the viewer and with reduced motion')
   // A new visit with Save-Data must not request the background video.
   await page.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{saveData:true}}))
   await page.emulateMedia({reducedMotion:'no-preference'})
   await page.reload({waitUntil:'domcontentloaded'})
   await page.waitForFunction(()=>!document.querySelector('#motion').hidden)
   assert.equal(await loop.evaluate(v=>v.paused && !v.getAttribute('src')),true)
   console.log('Data saver holds the still until explicit play')
  }
 }else console.log('System has no H.264 decoder. The still is available.')
 assert.deepEqual(external,[])
 assert.deepEqual(issues,[])
 console.log('PASS',base.href)
}finally{await browser.close()}
