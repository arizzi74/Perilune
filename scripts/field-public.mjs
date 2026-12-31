// Exercise a normal production flight. No development globals, synthetic
// time stepping or authenticated services are used. Set TEST_BASE to stage.
// Add --deep-only after the ship name to repeat just the high-speed check
// or --departure to test a cold departure from a maximum-drive bookmark.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {pilot} from './browser.mjs'
import {driveMarks} from '../src/shared/drive-ranges.mjs'

const mobile=!!process.env.MOBILE,gl=!!process.env.WEBGL
const id=process.argv[2]||(mobile?'asterion':'enterprise')
const deepOnly=process.argv.includes('--deep-only')
const departure=process.argv.includes('--departure')
assert.ok(['asterion','enterprise'].includes(id))
const output=process.env.QA_DIR||'checks/field-public'
await mkdir(output,{recursive:true})
process.env.OPTICS=gl?'cinema':'ultra'
process.env.SILENT='1'
const {p,browser,context,base,errors}=await pilot({width:mobile?390:980,height:mobile?844:560,quality:'low',touch:mobile})
const url=new URL(base)
url.searchParams.set('vehicle',id)
url.searchParams.set('renderer',gl?'cinema':'webgpu')
url.searchParams.set('quality','low')
p.setDefaultTimeout(240000)
const label=selector=>p.locator(selector).textContent()
const click=(selector,options)=>{
 const target=p.locator(selector).filter({visible:true}).first()
 // The software renderer can delay Playwright's frame-based stability check.
 return mobile?target.tap({...options,force:true}):target.click({...options,force:true})
}
const waitFor=(selector,pattern)=>p.waitForFunction(([s,re])=>new RegExp(re).test(document.querySelector(s)?.textContent||''),[selector,pattern],{polling:100})
const capture=phase=>p.screenshot({path:output+'/'+id+'-'+phase+'.png',animations:'disabled'})
const native=()=>p.locator('#optical-image[data-renderer="webgpu"]')
const checkRenderer=async()=>{
 if(!gl)await native().waitFor()
 assert.equal(await native().isVisible(),!gl)
}
async function openDrive(deep=false){
 await click(deep?'#deep-deck [data-deck=drive]':'#carrier-tools')
 await p.locator('.drive-console').waitFor()
 assert.equal(await p.locator('.drive-range button').count(),driveMarks.length-1)
}
async function selectRange(level){
 const preset=level?`.drive-range [data-action="drive/${level}"]`:'#drive-local'
 await click(preset)
 await p.locator(preset+'[aria-pressed=true]').waitFor()
 assert.equal(await label('#power-text'),'0%','Selecting a preset cuts power')
}
async function checkHold(reading,unit,idle,phase){
 const touch=mobile&&process.env.TEST_ENGINE!=='webkit'?await context.newCDPSession(p):null
 if(mobile){
  const area=await p.locator('#touch-thrust button').boundingBox()
  assert.ok(area)
  const point={x:area.x+area.width/2,y:area.y+area.height/2}
  if(touch)await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
  else{await p.mouse.move(point.x,point.y);await p.mouse.down()}
 }else{
  // Return keyboard focus to flight after closing the propulsion panel.
  await click('#space')
  await p.keyboard.down('Space')
 }
 try{
  await waitFor('#speed-label','^Field speed$')
  await waitFor('#speed',reading)
  assert.equal(await label('#speed-unit'),unit)
  assert.match(await label('#power-text'),/^100%/)
  if(phase==='maximum'){
   await waitFor('#alt-label','^Field distance$')
   const first=await label('#alt')
   await p.waitForFunction(old=>document.querySelector('#alt')?.textContent!==old,first,{polling:100})
   assert.match(await label('#alt-unit'),/^(?:km|AU|ly)$/)
  }
  await capture(phase)
 }finally{
  if(touch){await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await touch.detach()}
  else if(mobile)await p.mouse.up()
  else await p.keyboard.up('Space')
 }
 await waitFor('#speed-label',idle)
 if(phase==='maximum')assert.equal(await label('#alt-label'),'Distance from Sun')
 assert.equal(await label('#power-text'),'0%')
}
async function start(){
 const r=await p.goto(url.href,{waitUntil:'domcontentloaded'})
 assert.equal(r.status(),200)
 await p.locator('#boot').waitFor({state:'detached'})
 await checkRenderer()
 return r.url()
}
async function exercise(){
 if(departure){
  url.searchParams.set('drive','max')
  const earth=await start()
  assert.equal(await label('#location-name'),'Earth orbit')
  assert.match(await label('#carrier-label'),/1,000,000 c/)
  assert.equal(await label('#power-text'),'0%')
  await capture('ready')
  await checkHold('^1M$','c','^Solar speed$','maximum')
  await checkRenderer()
  console.log(earth,'Maximum drive starts cold. Departure and release OK.')
  return
 }
 if(!deepOnly){
  const earth=await start()
  assert.equal(await label('#location-name'),'Earth orbit')
  assert.match(await label('#carrier-label'),id==='enterprise'?/Impulse/:/Alcubierre/)
  console.log(earth,await label('#carrier-label'))
  await openDrive()
  await selectRange(1)
  await click('.drive-console [data-action=close]')
  await checkHold('^25(\\.0+)?$','km/s','^Orbital speed$','cruise')
  console.log(await label('#carrier-label'),'25 km/s hold and release OK')
  await click('#course-buttons [data-action=warp]')
  await waitFor('#location-name','Jump in progress')
  await waitFor('#location-name','Moon orbit')
  await capture('moon')
  await checkRenderer()
  console.log(await label('#location-name'),'point-to-point jump OK')
 }

 // A public intergalactic bookmark provides enough clearance to reach
 // maximum field speed without running into the proximity governor.
 url.searchParams.set('deep','void')
 await start()
 assert.equal(await label('#location-name'),'Intergalactic void')
 for(const level of [...driveMarks.keys()].slice(1).concat(0,driveMarks.length-1)){
  await click('#throttle',{position:{x:32,y:14}})
  await waitFor('#power-text','^[1-9]')
  await openDrive(true)
  await selectRange(level)
  if(level===driveMarks.length-1){
   assert.equal(await label('.drive-trip strong'),'1 ly in 31.6 s')
   await p.locator('#toast').waitFor({state:'hidden'})
   await capture('preset')
  }
  await click('.drive-console [data-action=close]')
 }
 await checkHold('^1M$','c','^Drift speed$','maximum')
 await checkRenderer()
 console.log('All field ranges cut power. 1,000,000 c hold and release OK.',gl?'WebGL 2':'WebGPU',mobile?'mobile':'desktop')
}
try{
 await exercise()
 assert.deepEqual(errors,[])
}finally{await browser.close()}
