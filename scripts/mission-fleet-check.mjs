import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

// Local dev only. Exercise the same native selector, preview controls and
// launch path as a pilot. MOBILE=1 taps and SHOTS=1 records review frames.
const mobile=process.env.MOBILE==='1',shots=process.env.SHOTS==='1'
const {browser,p,base,errors}=await pilot({width:mobile?390:1152,height:mobile?844:718,local:true,touch:mobile,quality:'low'})
try{
 if(shots)await mkdir('checks/eva',{recursive:true})
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.goto(base+'?hangar=1&vehicle=pl01',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100,timeout:240000})
 await p.evaluate(()=>document.fonts.ready)
 const click=async cmd=>{
  const button=p.locator('#panel [data-action="'+cmd+'"]').first()
  if(mobile)await button.tap({timeout:60000})
  else await button.click({timeout:60000})
 }
 const select=p.locator('#fleet-select')
 const vehicles=await p.evaluate(async()=>Array.from((await import('/space/src/sim/vehicles.ts')).vehicleIds))
 const options=await select.locator('option').evaluateAll(nodes=>nodes.map(option=>option.value))
 assert.deepEqual(options.slice().sort(),vehicles.slice().sort())
 const ids=process.argv.length>2?process.argv.slice(2):vehicles
 for(const id of ids){
  await select.selectOption(id,{timeout:60000})
  assert.equal(await select.inputValue(),id)
  assert.equal(await p.evaluate(()=>view.hangar.vehicle),id)
  if(['eagle','pl01','starship'].includes(id))await click('inspect-gear')
  if(['asterion','enterprise'].includes(id)){
   await click('test-fold')
   await click('test-engine')
   assert.equal(await p.locator('#hangar-stage [data-action="test-fold"]').getAttribute('aria-pressed'),'false')
   await click('test-fold')
   assert.equal(await p.locator('#hangar-stage [data-action="test-engine"]').getAttribute('aria-pressed'),'false')
  }else if(['lyra','aurora'].includes(id))await click('test-fold')
  if(['nuclear','apollo','shuttle'].includes(id))await click('test-engine')
  const info=await p.evaluate(async id=>{
   const bay=view.hangar,f=bay.flight
   if(bay.legs)f.s.gear=1
   if(bay.testCoils)bay.coils=1
   if(bay.testing)bay.throttle=.48
   const cards=[...document.querySelectorAll('.fleet-options img')]
   await Promise.all(cards.map(x=>x.decode()))
   const result=['#panel','.bay-manifest','.fleet-options','#hangar-stage','.bay-tools','.fleet-index'].flatMap(sel=>[...document.querySelectorAll(sel)].filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+2).map(el=>sel))
   view.inspect(performance.now()+120)
   return {id:f.s.vehicle,overflow:result}
  },id)
  assert.equal(info.id,id)
  assert.deepEqual(info.overflow,[])
  if(shots)await p.screenshot({path:'checks/eva/'+(mobile?'phone-':'desktop-')+'bay-'+id+'.png'})
  console.log('Checked',id)
 }
 await click('start/earth')
 const launched=await p.evaluate(()=>{
  flight.setThrottle(.4);controls.frame(.1)
  view.draw(flight,.1)
  return [flight.s.vehicle,flight.s.burn]
 })
 assert.equal(launched[0],ids.at(-1))
 assert.ok(launched[1]>0)
 assert.deepEqual(errors,[])
 console.log('Vehicle previews passed',mobile?'touch':'desktop')
}finally{await browser.close()}
