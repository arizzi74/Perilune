// Public smoke test for the three playable links. Chrome runs WebGL by
// default. OPTICS=ultra exercises the WebGPU handoff on capable browsers.
import assert from 'node:assert/strict'
import {pilot} from './browser.mjs'

const native=process.env.OPTICS==='ultra',touch=process.argv.includes('--touch')
process.env.SILENT='1'
const {p,browser,base,errors}=await pilot({width:touch?412:960,height:touch?820:540,touch,quality:'low'})
const release=new URL(base),outside=[]
p.on('request',req=>{
 const url=new URL(req.url())
 if(url.protocol.startsWith('http')&&(url.origin!==release.origin||!url.pathname.startsWith(release.pathname)))
  outside.push(url.origin+url.pathname)
})
p.setDefaultTimeout(280000)
try{
 for(const link of ['journey=moonbase','site=moonbase','journey=viper']){
  const page=await p.goto(base+'?'+link+'&renderer='+(native?'webgpu':'webgl'),{waitUntil:'domcontentloaded'})
  assert.equal(page.status(),200)
  await p.waitForSelector('#boot',{state:'detached'})
  assert.equal(await p.evaluate(()=>typeof window.flight),'undefined','Development hooks in a release')
  if(native)await p.locator('#optical-image[data-renderer="webgpu"]').waitFor({state:'visible'})
  const location=p.locator('#location-name')
  if(link==='journey=moonbase'){
   assert.equal(await location.textContent(),'Selene · Pad 10B')
   await p.locator('#stop-ap').waitFor()
   assert.equal(await p.locator('#route-label').textContent(),'Disengage')
  }else if(link==='site=moonbase'){
   assert.equal(await location.textContent(),'Selene Terminal')
   assert.equal(await p.locator('#attitude-mode').textContent(),'Landed')
  }else{
   assert.equal(await location.textContent(),'Earth orbit')
   const tools=p.locator('#carrier-tools')
   await tools.waitFor()
   await tools[touch?'tap':'click']()
   await p.locator('.pod-controls').waitFor()
   assert.match(await p.locator('.pod-controls').textContent(),/Galactica|Viper/)
  }
  console.log(link,await location.textContent(),native?'WebGPU':'WebGL',touch?'touch':'desktop')
 }
 assert.deepEqual(outside,[])
 assert.deepEqual(errors,[])
}finally{await browser.close()}
