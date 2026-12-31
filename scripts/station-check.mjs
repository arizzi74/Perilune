import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

// Local dev only. Keep the actual controls and physics, draw selected frames.
const mobile=process.env.MOBILE==='1',shots=process.env.SHOTS==='1'
const {browser,p,base,errors}=await pilot({width:mobile?390:1100,height:mobile?844:680,local:true,touch:mobile,quality:'low'})
try{
 if(shots)await mkdir('checks/eva',{recursive:true})
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.goto(base+'?station=iss&vehicle='+(process.env.CRAFT||'pl01'),{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100,timeout:240000})
 await p.evaluate(async()=>{
  await document.fonts.ready
  window.ops=controls.exp.stations
  window.relativePort=(await import('/space/src/expedition/fleet/orbit.ts')).relativePort
  window.runTo=limit=>{
   const s=flight.s,t=s.station
   for(let i=0;i<420&&!t.docked&&relativePort(s,t).gap>limit;i++)controls.frame(.079)
   ops.scope.next=0;stepStation()
  }
  window.stepStation=()=>{
   controls.hud.update(true);ops.next=0;ops.tick()
  }
  window.drawStation=()=>{stepStation();view.draw(flight,1/30)}
  stepStation()
 })
 const click=async(cmd,source='station-console')=>{
  const button=p.locator('#'+source+' [data-station="'+cmd+'"]').last()
  if(mobile)await button.tap({timeout:120000})
  else await button.click({timeout:120000})
  await p.evaluate(()=>stepStation())
 }
 const strip=cmd=>click(cmd,'station-strip')
 const sample=async(name,draw=true)=>{
  if(draw)await p.evaluate(()=>drawStation())
  if(shots)await p.screenshot({path:'checks/eva/'+(mobile?'phone-':'desktop-')+'ops-'+name+'.png'})
 }
 const state=()=>p.evaluate(()=>({...flight.s.station,vehicle:flight.s.vehicle,open:ops.opened}))
 const fits=async()=>{
  const overlapping=await p.evaluate(()=>{
   const fail=[]
   for(const el of document.querySelectorAll('#station-strip button')){
    const r=el.getBoundingClientRect()
    if(!r.width)continue
    for(const k of [.14,.5,.88]){
     const over=document.elementFromPoint(r.left+k*r.width,r.top+r.height*.5)
     if(!el.contains(over))fail.push([el.textContent,over?.outerHTML.slice(0,100)])
    }
   }
   return fail
  })
  assert.deepEqual(overlapping,[])
 }
 assert.equal((await state()).id,'iss')
 await sample('approach');await fits()
 await strip('camera')
 assert.ok(await p.evaluate(()=>view.rig.portScope&&!document.querySelector('#port-camera').hidden))
 await sample('camera',shots);await fits()
 await strip('camera')
 assert.ok(await p.evaluate(()=>!view.rig.portScope&&document.querySelector('#port-camera').hidden))
 await strip('active')
 assert.ok((await state()).open)
 await click('select');await sample('stations',false)
 await click('start/gateway')
 await p.evaluate(()=>view.rig.update(flight,.017))
 await strip('camera')
 await strip('assist');await fits()
 assert.ok((await state()).assist)
 await strip('speed')
 await p.evaluate(()=>runTo(9))
 await sample('inbound',shots)
 await p.evaluate(()=>runTo(.9))
 await sample('latch',shots)
 assert.ok(await p.evaluate(()=>view.rig.portScope&&document.querySelector('#port-camera').classList.contains('aligned')))
 await p.evaluate(()=>{
  for(let i=0;i<400&&!flight.s.station.docked;i++)controls.frame(.2)
  stepStation()
 })
 assert.ok((await state()).docked)
 assert.ok(await p.evaluate(()=>!view.rig.portScope&&document.querySelector('#port-camera').hidden))
 await sample('docked',shots);await fits()
 await strip('active')
 await sample('services',false)
 for(const job of ['fuel','deliver','repair','assemble'])await click(job)
 assert.ok((await state()).assembled)
 await p.evaluate(()=>{for(let i=0;i<10;i++)controls.frame(.35);stepStation()})
 await sample('assembled',shots)
 await strip('undock')
 assert.equal((await state()).docked,false)
 if(mobile)for(const [width,height] of [[320,568],[360,740],[768,1024],[568,320],[667,375],[844,390],[915,412]]){
  await p.setViewportSize({width,height})
  await p.evaluate(()=>stepStation());await fits()
 }
 assert.deepEqual(errors,[])
 console.log('Station controls passed',mobile?'touch':'desktop')
}finally{await browser.close()}
