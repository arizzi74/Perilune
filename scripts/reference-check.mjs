import {chromium,webkit} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const apple=process.env.TEST_ENGINE==='webkit'
const candidates=apple?[process.env.WEBKIT,webkit.executablePath(),process.env.HOME+'/.cache/ms-playwright/webkit-2359/pw_run.sh']:[process.env.CHROMIUM,chromium.executablePath(),process.env.HOME+'/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome']
const browser=await (apple?webkit:chromium).launch({headless:true,executablePath:candidates.find(x=>x&&existsSync(x)),...(apple?{}:{args:['--disable-gpu','--no-sandbox']})})
try{
 mkdirSync('checks/reference',{recursive:true})
 const p=await browser.newPage()
 const errors=[]
 p.on('pageerror',err=>errors.push(err.message))
 p.on('requestfailed',r=>errors.push(r.url()))
 const url=process.env.TEST_BASE?process.env.TEST_BASE.replace(/\/?$/,'/')+'sources.html':pathToFileURL(resolve('public/sources.html')).href
 await p.goto(url)
 await p.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())))
 const test=await p.evaluate(()=>{
  const items=[...document.querySelectorAll('a[href]')],anchors=[...document.querySelectorAll('[id]')].map(e=>e.id)
  const target=a=>new URL(a.getAttribute('href'),location.href)
  const local=items.filter(a=>a.origin===location.origin)
  const files=local.filter(a=>a.pathname!==location.pathname).map(a=>target(a).pathname)
  const missing=local.map(target).filter(u=>u.pathname===location.pathname&&u.hash&&!anchors.includes(u.hash.slice(1)))
  const tally=items.filter(a=>a.href.startsWith('https://')).length
  return {files:[...new Set(files)],missing:missing.map(m=>m.hash),title:document.title,anchors:anchors.length,unique:new Set(anchors).size,images:document.images.length,tally}
 })
 assert.equal(test.unique,test.anchors)
 assert.deepEqual(test.missing,[])
 assert.ok(test.images>=10&&test.tally>=100)
 if(url.startsWith('file:'))for(const path of test.files){
  // The interactive tour is a separate Vite HTML entry point.
  const file=decodeURI(path)
  assert.ok(existsSync(file)||(file===resolve('public/tour.html')&&existsSync('tour.html')),path)
 }
 console.log(test.title,test.anchors,'anchors',test.images,'images',test.tally,'HTTPS links')
 for(const [width,height] of [[320,568],[390,844],[844,390],[900,1110],[1440,940]]){
  await p.setViewportSize({width,height})
  const max=await p.evaluate(()=>document.documentElement.scrollWidth)
  assert.ok(max<=width,'Overflow at '+width+' by '+(max-width))
  if([390,1440].includes(width))await p.screenshot({path:'checks/reference/'+(apple?'apple-':'')+width+'.png'})
 }
 for(const anchor of ['assist','light','kerr','missions','director','surface','galaxy','spectroscopy']){
  await p.locator('.toc a[href="#'+anchor+'"]').click({timeout:30000})
  const pos=(await p.locator('#'+anchor).boundingBox()).y
  assert.ok(pos>=-1&&pos<170,'Bad target '+anchor+' '+pos)
  await p.locator('.top-link').click()
 }
 assert.deepEqual(errors,[])
 console.log('PASS flight reference layout and local links')
}finally{await browser.close()}
