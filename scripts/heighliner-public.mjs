// Exercise a real flight through public UI only, without test hooks, clock
// overrides, server commands or any voice permission. A local Vite target is
// available with --local. WEBGL=1 selects WebGL 2 and MOBILE=1 taps controls.
// --film hands a paused WebGPU movie frame to the keyboard pilot.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

const mobile=process.env.MOBILE==='1',gl=process.env.WEBGL==='1'
const full=process.argv.includes('--full'),entry=process.argv.includes('--routes')
const film=process.argv.includes('--film')
if(film&&(mobile||gl||entry||full))throw new Error('Use --film on its own for a keyboard takeover')
const renderer=gl?'webgl':'webgpu'
const width=mobile?390:film?860:1056,height=mobile?844:film?540:640
const label=renderer+'-'+(mobile?'phone':film?'film':'desktop')
const folder='checks/hx/public/'+label
process.env.OPTICS=gl?'cinema':'ultra'
process.env.SILENT='1'
await mkdir(folder,{recursive:true})
const {p,browser,base,errors}=await pilot({width,height,local:process.argv.includes('--local'),touch:mobile,quality:'low'})
const since=Date.now(),log=(...a)=>console.log(Math.round((Date.now()-since)/1000)+'s',...a)
const press=async selector=>{
 const el=p.locator(selector).filter({visible:true}).first()
 await el.waitFor()
 if(mobile)await el.tap({force:true})
 else await el.click({force:true})
}
const text=selector=>p.locator(selector).textContent()
const expect=async(selector,words)=>p.waitForFunction(([selector,words])=>document.querySelector(selector)?.textContent===words,[selector,words],{polling:100})
const snap=async file=>{
 const data=await p.screenshot({path:folder+'/'+file+'.png',animations:'disabled',timeout:270000})
 const {channels}=await sharp(data).extract({left:Math.floor(width*.39),top:Math.floor(height*.39),width:Math.floor(width*.22),height:Math.floor(height*.22)}).stats()
 assert.ok(channels.slice(0,3).some(c=>c.mean>5&&c.stdev>6),'Missing scene '+file)
}
const native=p.locator('#optical-image[data-renderer="webgpu"]')
const verify=async()=>{
 if(!gl)await native.waitFor()
 assert.equal(await native.isVisible(),!gl)
 assert.equal(await p.locator('#display-error').isVisible(),false)
}
p.setDefaultTimeout(360000)
p.setDefaultNavigationTimeout(360000)
const faults=[]
p.on('request',req=>{
 if(/\/api\/(command|voice\/(login|start))/.test(req.url()))faults.push('Unexpected request to voice service')
})
p.on('console',m=>{if(/validation error|INVALID_OPERATION|webgpu fallback|shader error/i.test(m.text()))faults.push(m.text().slice(-300))})
try{
 const url=new URL(base)
 url.search=new URLSearchParams({start:'earth',renderer,vehicle:'asterion',heighliner:entry?'routes':'saturn',
  ...entry?{}:{linerAt:full?'.35':'.989',linerView:full?'forward':'aft'}})
 const filmURL=new URL('/space/tour.html?lesson=heighliners',base)
 const response=await p.goto(film?filmURL.href:url.href,{waitUntil:'domcontentloaded'})
 assert.equal(response.status(),200)
 if(film){
  await press('.play')
  await p.waitForFunction(()=>document.querySelector('video').currentTime>0)
  // The last frame on the departure side is 216 m from the seam.
  await p.locator('video').evaluate(video=>{video.pause();video.currentTime=8.97})
  await p.waitForFunction(()=>!document.querySelector('video').seeking&&
   new URL(document.querySelector('.action').href).searchParams.get('linerAt')==='0.5')
  await Promise.all([p.waitForURL(/heighliner=saturn/),press('.action')])
  log('Paused the film at 8.97 s and selected Pilot Asterion')
 }
 await p.locator('#boot').waitFor({state:'detached'})
 log(label,'ready')
 if(entry){
  await p.locator('.hx-routes[open]').waitFor()
  await press('.hx-choice:has(input[value="mars"])')
  assert.match(await text('#hx-notice'),/Saturn and Jupiter/)
  await press('[data-hx-action="link"]')
  await p.locator('#hx-beacon').waitFor()
  assert.match(await text('#hx-range'),/Mars/)
  await press('#hxRoutes')
  assert.equal(await text('.hx-schematic figcaption'),'Connected · 24 km')
  await press('.hx-choice:has(input[value="saturn"])')
  await press('[data-hx-action="approach"]')
 }
 await p.locator('#hx-flight').waitFor()
 await expect('#hx-from','Earth');await expect('#hx-to','Saturn')
 await expect('#hx-helm-text','Autopilot')
 assert.match(await text('#hx-motion'),/^0\.00 km\/s/)
 await verify()
 await snap('held')
 log('Held approach',await text('#hx-motion'))
 if(entry){
  await press('#hx-outside')
  await expect('#hx-aft-text','Other end')
  await press('#hx-aft')
  await press('#hx-outside')
  await press('#hx-cockpit')
  assert.equal(await p.locator('#hx-cockpit').getAttribute('aria-pressed'),'true')
  await snap('cockpit')
  await press('#hx-cockpit')
  await press('#hx-guide')
  await expect('#hx-helm-text','Take control')
  await press('#hx-guide')
  await expect('#hx-helm-text','Autopilot')
  log('Linked, staged, switched cameras, engaged and disengaged guidance')
 }else if(film){
  await expect('#location-name','Earth orbit')
  assert.match(await text('#hx-motion'),/22\.2 km left/)
  await p.keyboard.down('Space')
  try{await expect('#location-name','Saturn orbit')}finally{await p.keyboard.up('Space')}
  await p.keyboard.press('x')
  await expect('#hx-progress','Hold Space to fly')
  await verify()
  await snap('manual')
  log('Crossed into Saturn orbit on manual thrust',await text('#hx-motion'))
 }else{
  if(mobile)await press('#hx-guide')
  else await p.keyboard.press('.')
  await expect('#hx-helm-text','Fly back')
  await expect('#hx-progress','Saturn orbit')
  await verify()
  await press('#hx-aft')
  await snap('arrival')
  log('Reached Saturn in continuous flight',await text('#hx-motion'))
  await press('#hx-guide')
  await expect('#hx-helm-text','Take control')
  await expect('#hx-from','Saturn');await expect('#hx-to','Earth')
  log('Same passage reversed')
 }
 await press('#hx-leave')
 await p.locator('#hx-flight').waitFor({state:'hidden'})
 await p.locator('#hxRoutes').waitFor()
 await verify()
 assert.deepEqual(errors,[])
 assert.deepEqual(faults,[])
 log('Free flight and renderer checks passed')
}finally{await browser.close()}
