// Inspect the same DOM and pixels a pilot sees. No simulator hooks, time
// overrides, private service requests or voice credentials are needed.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

const mobile=process.env.MOBILE==='1'
const gl=process.env.WEBGL==='1'||process.env.TEST_ENGINE==='webkit'
const renderer=gl?'webgl':'webgpu',city=process.argv.includes('--city')
const width=mobile?390:1016,height=mobile?844:615
const id=renderer+'-'+(mobile?'phone':'desktop')+(city?'-city':'-atlas')
const folder='checks/imperium/public/'+id
await mkdir(folder,{recursive:true})
process.env.OPTICS=gl?'cinema':'ultra'
process.env.SILENT='1'
const {p,browser,base,errors}=await pilot({width,height,touch:mobile,local:process.argv.includes('--local'),quality:'low'})
p.setDefaultTimeout(360000)
p.setDefaultNavigationTimeout(360000)
const native=p.locator('#optical-image[data-renderer="webgpu"]')
const press=async selector=>{
 const el=p.locator(selector).filter({visible:true}).first()
 await el.waitFor()
 if(mobile)await el.tap()
 else await el.click()
}
const words=async(selector,content)=>p.waitForFunction(([selector,content])=>document.querySelector(selector)?.textContent===content,[selector,content],{polling:100})
const capture=async name=>{
 if(!gl)await native.waitFor()
 assert.equal(await native.isVisible(),!gl)
 assert.equal(await p.locator('#display-error').isVisible(),false)
 const data=await p.screenshot({path:folder+'/'+name+'.png',animations:'disabled'})
 const box=await sharp(data).extract({left:Math.round(width*.21),top:Math.round(height*.30),width:Math.round(width*.58),height:Math.round(height*.36)}).png().toBuffer()
 const {channels}=await sharp(box).stats()
 assert.ok(channels.slice(0,3).some(c=>c.mean>5&&c.stdev>6),'Empty scene at '+name)
}
const issues=[]
p.on('request',r=>{if(/\/api\/(command|voice\/(login|start))/.test(r.url()))issues.push('Voice request')})
p.on('console',m=>{if(/validation error|INVALID_OPERATION|webgpu fallback|shader error/i.test(m.text()))issues.push(m.text().slice(-300))})
try{
 const url=new URL(base)
 url.search=new URLSearchParams(city
  ?{renderer,imperium:'ix',vernii:'city',vehicle:'ixian',camera:'flyby'}
  :{renderer,imperium:'all',world:'ix'})
 const response=await p.goto(url.href,{waitUntil:'domcontentloaded'})
 assert.equal(response.status(),200)
 await p.locator('#boot').waitFor({state:'detached'})
 console.log(id,'ready')
 if(city){
  await words('#imp-phase','Vernii')
  await words('#imp-site','Machine works')
  assert.equal(await p.locator('#imp-local strong').textContent(),'Ix')
  await p.locator('#imp-walk').waitFor()
  await capture('machine-works')
  await press('#imp-vernii')
  await words('#imp-phase','Ascending')
  assert.ok(!await p.locator('#imp-walk').isVisible())
  console.log('Vernii, underground lighting, airlock and departure interlock passed')
 }else{
  await p.locator('.imp-story h2').waitFor()
  await press('[data-imperial="level/city"]')
  await words('#imp-descent span','Ride lift')
  await p.locator('.imp-hero img[src*="vernii"]').first().evaluate(img=>img.decode())
  await capture('freight-lift')
  if(mobile)await press('[data-imperial="show-list"]')
  await words('#imp-count','240 / 240')
  await p.selectOption('#imp-scope','landmarks')
  await words('#imp-count','24 / 240')
  await p.selectOption('#imp-scope','filmed')
  await words('#imp-count','8 / 240')
  await p.fill('#imp-query','Arrakis')
  await press('#imp-choice-arrakis')
  await press('[data-imperial="district/palace"]')
  await press('[data-imperial="ship/ornithopter"]')
  await p.locator('.imp-hero img[src*="palace"]').first().evaluate(img=>img.decode())
  await press('#imp-descent')
  await words('#imp-local strong','Arrakis')
  await words('#imp-phase','Approach fix')
  await words('#imp-site','New Arrakeen')
  await press('#imp-track')
  await p.locator('#imp-track[aria-pressed="true"]').waitFor()
  await capture('new-arrakeen')
  if(mobile)await press('#imp-land')
  else await p.keyboard.press('Period')
  await words('#imp-phase','Glide slope')
  await press('#imp-land')
  await words('#imp-phase','Hover')
  console.log('Atlas filters, Vernii and New Arrakeen portraits, local approach, Flyby, guidance and manual takeover passed')
 }
 assert.deepEqual(issues,[])
 assert.deepEqual(errors,[])
}finally{await browser.close()}
