// Exercise the portal, the actual EVA controls, walking, survey instruments,
// driving and reboarding on local Vite. SHOTS=1 captures three helmet views.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {pilot} from './browser.mjs'

const shots=process.env.SHOTS==='1'
const encounter=process.argv.includes('--thumper')
const vernii=process.argv.includes('--vernii')
const city=vernii&&process.argv.includes('--city')
const native=process.env.OPTICS==='ultra'
const touch=process.argv.includes('--touch')
const dir='checks/dune/canon/eva-'+(native?'gpu':'gl')+(touch?'-mobile':'')
if(shots)await mkdir(dir,{recursive:true})
process.env.SILENT='1'
const {p,browser,base,errors}=await pilot({width:touch?390:960,height:touch?844:540,touch,local:true,quality:'low'})
p.setDefaultTimeout(300000)
const click=selector=>touch?p.locator(selector).tap():p.locator(selector).click()
const use=()=>click('[data-eva=use]')
const step=(seconds,stop=false)=>p.evaluate(([time,stop])=>advance(time,stop),[seconds,stop])
const ride=async(bottom=true)=>{
 const deck=await p.evaluate(()=>{
  const {port}=flight
  const concealed=['#imp-walk','#imp-vernii'].every(id=>document.querySelector(id).hidden)
  const moving=port.lift?.moving
  flight.paused=false
  for(let i=0;i<100&&port.lift?.moving;i++)flight.advance(.5)
  view.rig.update(flight,0)
  controls.imperium.update(true);hud.update(true)
  return {moving,concealed,depth:port.depth,landed:flight.s.onGround}
 })
 assert.deepEqual(deck,{moving:true,concealed:true,depth:bottom?960:0,landed:true})
 assert.ok(await p.locator('#imp-walk').isVisible())
 assert.match(await p.locator('#imp-vernii').textContent(),bottom?/Return to surface/:/Descend to Vernii/)
}
const snap=async name=>{
 if(!shots)return
 const drawn=await p.evaluate(async native=>{
  const draw=()=>view.draw(flight,0,controls.eva)
  const o=view.optics
  if(native)await o.warm(draw,200000)
  draw()
  if(native&&o.waitingForFrame){await o.warm(draw,200000);draw()}
  return {native:o.native,pad:!!view.landing,group:view.ground.group.visible,
   soil:view.ground.ground.visible,mode:controls.eva.mode}
 },native)
 assert.deepEqual(drawn,{native,pad:true,group:true,soil:false,mode:'surface'})
 await p.screenshot({path:dir+'/'+name+'.png',animations:'disabled'})
 console.log('Captured',name)
}
try{
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.routeWebSocket(/^ws:\/\/127\.0\.0\.1:5178/,()=>{})
 const start=vernii?'ix&vehicle=ixian&vernii='+(city?'city':'1'):'arrakis&district=palace&descent=1&vehicle=ornithopter'
 await p.goto(base+'?imperium='+start+'&renderer='+(native?'webgpu':'webgl'),
  {waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 await p.evaluate(async()=>{
  const {stagePort}=await import('/space/src/imperium/approach.ts')
  const {eva}=controls
  window.advance=(time,stop=false)=>{
   const draw=view.draw
   try{
    view.draw=f=>{
     if(eva.active&&f.s.onGround)view.ground.update(f)
    }
    for(let i=0;i<time*20&&eva.active&&(!stop||eva.guided);i++)eva.frame(.05)
   }finally{view.draw=draw}
  }
  window.touchdown=(id,ship,site)=>{
   if(id)stagePort(flight,id,ship,'day',site)
   flight.paused=false
   flight.port.guide()
   for(let i=0;i<360&&!flight.s.onGround;i++)flight.advance(.5)
   view.rig.update(flight,0)
   controls.imperium.update(true);hud.update(true)
   return flight.s.onGround
  }
 })
 for(const [id,ship,site] of vernii?[['ix','ixian']]:[[undefined],['ix','ixian'],['giedi','lighter'],['caladan','lighter'],['ven','ornithopter']]){
  if(city)assert.ok(await p.evaluate(()=>flight.port.lift.bottom))
  else if(vernii)await ride()
  else assert.ok(await p.evaluate(args=>touchdown(...args),[id,ship,site]))
  console.log('Touchdown',id??'New Arrakeen')
  await click('#imp-walk')
  await use();await step(4);await use();await step(.4)
  assert.equal(await p.evaluate(()=>controls.eva.mode),'surface')
  if(vernii)assert.ok(await p.evaluate(()=>view.ground.survey.underground))
  await p.waitForFunction(()=>view.ground.group.getObjectByName(flight.port.world.artifact)!==undefined)
  if(!id&&!encounter)await snap('01-exit')
  for(const key of ['specimen','lookout','beacon']){
   await click('[data-eva=routes]')
   await click('[data-eva="route/'+key+'"]')
   await use()
   await step(120,true)
   await step(1)
   const result=await p.evaluate(()=>{
    const e=controls.eva,d=e.destination()
    return {goal:e.goal,range:e.suit.p.distanceTo(d.point),reach:d.reach,msg:e.msg,pos:e.suit.p.toArray()}
   })
   assert.equal(result.goal,key)
   assert.ok(result.range<=result.reach,JSON.stringify(result))
   if(!id&&key==='specimen'){
    const age=()=>p.evaluate(()=>flight.port.thumperAge)
    assert.equal(await age(),-1,'Walking to the case must not trigger the encounter')
    if(encounter){
     const command='#eva-thumper'
     assert.equal(await p.locator(command+' b').textContent(),'Start thumper')
     await click(command)
     await step(.25)
     assert.ok(Math.abs(await age()-.25)<.001)
     await snap('04-thump')
     await step(.75)
     await snap('05-rewind')
     assert.equal(await p.locator(command+' b').textContent(),'Watch the sands')
     await click(command)
     await step(14)
     assert.ok(Math.abs(await age()-15)<.001,'Turning should not restart the encounter')
     assert.ok(await p.evaluate(()=>controls.eva.look.direction.z>.94&&controls.eva.look.direction.y>.19))
     await snap('06-crossing')
     await step(9.25)
     assert.equal(await age(),-1)
     await p.emulateMedia({reducedMotion:'reduce'})
     await p.waitForFunction(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
     await p.evaluate(()=>controls.eva.look.set(0))
     await p.keyboard.press('t')
     assert.equal(await age(),0,'The exhibit can be activated again')
     await step(.25)
     assert.equal(await p.evaluate(()=>controls.eva.look.direction.z),-1,'No automatic turn on activation')
     assert.equal(await p.locator(command+' b').textContent(),'Watch the sands')
     await click(command)
     assert.ok(await p.evaluate(()=>controls.eva.look.direction.z>.94&&controls.eva.look.direction.y>.19))
     assert.ok(Math.abs(await age()-.25)<.001,'Static viewing does not replay the lure')
     await p.emulateMedia({reducedMotion:'no-preference'})
    }else await snap('02-specimen')
   }
   if(vernii&&key!=='specimen'){
    assert.equal(await p.locator('.eva-use b').textContent(),key==='lookout'?'View machine works':'Read depth')
    if(key==='beacon')await snap('08-lift-console')
   }
   await use();await step(.15)
   assert.equal(await p.evaluate(()=>controls.eva.goal),'home')
   if(vernii&&key==='lookout'){
    await step(1.2)
    assert.ok(await p.evaluate(()=>controls.eva.look.direction.z<-.96&&controls.eva.look.direction.y>.04))
    await snap('07-machine-works')
   }
   if(vernii&&key==='beacon')assert.match(await p.evaluate(()=>controls.eva.msg),/960 m/)
  }
  const platform=['caladan','ven'].includes(id)
  const button=p.locator('[data-eva=vehicle]')
  assert.equal(await button.isVisible(),!platform)
  if(!platform){
   await click('[data-eva=vehicle]')
   await click('[data-eva="route/ride-rover"]')
   assert.equal(await p.evaluate(()=>controls.eva.transport.active),true)
   await p.keyboard.down('w');await step(2);await p.keyboard.up('w')
   assert.ok(await p.evaluate(()=>controls.eva.transport.speed>0))
   if(!id&&!encounter)await snap('03-rover')
   await use();await step(.2)
  }
  await use();await step(160)
  const aboard=await p.evaluate(()=>({mode:controls.eva.mode,landed:flight.s.onGround,kit:!!view.ground.survey,detail:controls.eva.msg}))
  assert.equal(aboard.mode,'flight',JSON.stringify(aboard))
  assert.ok(aboard.landed&&!aboard.kit)
  if(vernii){
   await click('#imp-vernii');await ride(false)
   await click('#imp-vernii');await ride()
  }
  if(process.argv.includes('--single'))break
 }
 assert.deepEqual(errors,[])
 console.log('Passed')
}finally{await browser.close()}
