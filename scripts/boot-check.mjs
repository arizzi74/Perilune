import {pilot} from './browser.mjs'
import {mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'

const local=process.env.LOCAL==='1',apple=process.env.TEST_ENGINE==='webkit'
const {p,errors,browser,base,shot}=await pilot({width:390,height:844,touch:true,local,quality:'low'})
const path='boot/'+(local?'dev':process.env.TEST_BASE?'stage':'public')+'-'+(apple?'apple':'chrome')
mkdirSync('checks/boot',{recursive:true})
const now=Date.now(),log=(...a)=>console.log(Math.round((Date.now()-now)/100)/10+' s',...a)
const files={}
const warnings=[]
const media=[]
try{
 const route=local?'**/space/src/main.ts*':new URL('assets/index-*.js',base).href
 p.on('request',r=>{
  const name=new URL(r.url()).pathname
  if(name.endsWith('.mp4')||name.endsWith('.pdf')||name.includes('/voice/')||name.endsWith('/basins.webp'))media.push(name)
  if(/\/maps\/(coast\.bin|etopo\.gz|lola\.bin)$/.test(name))files[name]=(files[name]||0)+1
 })
 p.on('console',m=>{if(m.type()==='warning'&&m.text().includes('preload'))warnings.push(m.text())})
 // Release the application entry point explicitly. WebKit also blocks fonts.ready
 // on an outstanding module request, which would deadlock this first-paint test.
 await p.route(route,r=>r.fulfill({contentType:'application/javascript',
  body:'window.runBoot=()=>import('+JSON.stringify(r.request().url()+(r.request().url().includes('?')?'&':'?')+'resume')+')'}),{times:1})
 await p.goto(base+'?expedition=home',{waitUntil:'domcontentloaded',timeout:120000})
 await p.waitForFunction(()=>typeof window.runBoot==='function')
 await p.locator('#boot h1').waitFor()
 await p.evaluate(async()=>{await Promise.all([...document.querySelectorAll('#boot img')].map(img=>img.decode()));await document.fonts.ready})
 for(const [w,h] of [[320,568],[390,844],[844,390],[1344,874]]){
  await p.setViewportSize({width:w,height:h})
  const result=await p.evaluate(()=>{
   const frames=['#boot h1','#progress','#boot-phase'].map(s=>document.querySelector(s).getBoundingClientRect())
   return {ok:frames.every(r=>r.x>=0&&r.right<=innerWidth+.01&&r.bottom<=innerHeight+.01&&r.y>=0&&r.height>0),
    status:document.querySelector('#boot-phase').innerText,hrefs:[...document.querySelectorAll('.slow a')].map(a=>new URL(a.href).pathname)}
  })
  assert.ok(result.ok)
  assert.equal(result.status,'Loading simulator')
  assert.deepEqual(result.hrefs.slice(1),['tour.html','pilot-guide.pdf'].map(file=>new URL(file,base).pathname))
  if(w!==320)await shot(path+'-'+w)
 }
 log('Startup HTML visible ahead of module execution')
 assert.equal(Object.keys(files).length,3,'Flight map downloads must start before app initialization')
 await p.setViewportSize({width:390,height:844})
 await p.evaluate(()=>{window.runBoot()})
 await p.locator('#boot').waitFor({state:'detached',timeout:120000})
 assert.equal(await p.locator('.ms-sign').isVisible(),true)
 assert.deepEqual(media,[])
 assert.equal(Object.keys(files).length,3)
 for(const [file,count] of Object.entries(files))assert.equal(count,1,'Duplicate terrain request '+file)
 log('Terrain requests',files)
 for(const w of warnings)log(w.slice(0,125))
 const nojs=await browser.newPage({javaScriptEnabled:false,viewport:{width:375,height:667},isMobile:true})
 await nojs.goto(base)
 const message=nojs.locator('#boot noscript p').first()
 assert.ok(await message.isVisible())
 assert.match(await message.innerText(),/Enable JavaScript.*WebGL 2 to fly/)
 assert.equal(await nojs.locator('noscript a').count(),2)
 await nojs.screenshot({path:'checks/'+path+'-nojs.png'})
 await nojs.close()
 const lost=await browser.newPage({viewport:{width:390,height:844},isMobile:true})
 await lost.addInitScript(()=>{const ctx=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...args){if(t==='webgl2')return null;return ctx.call(this,t,...args)}})
 await lost.goto(base,{waitUntil:'domcontentloaded'})
 await lost.locator('#display-error').waitFor({timeout:60000})
 assert.match(await lost.locator('#display-error').innerText(),/WebGL 2 is unavailable/)
 assert.ok(await lost.locator('#display-error button').isVisible())
 assert.equal(await lost.locator('#display-error a').first().evaluate(a=>a.href),new URL('tour.html',base).href)
 await lost.screenshot({path:'checks/'+path+'-no-webgl.png'})
 assert.deepEqual(errors,[])
 log('PASS first paint, four viewport sizes, no JavaScript and no WebGL fallback')
}finally{await browser.close()}
