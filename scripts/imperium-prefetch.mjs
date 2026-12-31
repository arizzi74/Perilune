// Vite exposes the active flight and view to development checks.
import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'
const {p,browser,base,errors}=await pilot({width:750,height:445,local:true,quality:'low'})
p.setDefaultTimeout(155000)
try{
 await p.addInitScript(()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await p.goto(base+'?renderer=webgl&imperium=all&world=ix',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view&&!document.querySelector('#boot'),null,{polling:100})
 // A rapid change of selection cannot race an earlier worker response.
 await p.evaluate(()=>{controls.imperium.pick('caladan',false);controls.imperium.pick('arrakis',false)})
 await p.selectOption('#imp-light','dawn')
 await p.waitForFunction(()=>view.ports.ready==='arrakis'||view.ports.failed,null,{polling:125})
 const target=await p.evaluate(()=>view.ports.ready)
 assert.equal(target,'arrakis')
 await p.click('#imp-descent')
 const result=await p.evaluate(()=>{
  const t=performance.now()
  view.draw(flight,0)
  const elapsed=performance.now()-t
  return {elapsed,districts:view.landing.sites.map(s=>[s.district,!!s.prepared]),light:flight.port.lighting}
 })
 assert.equal(result.light,'dawn')
 assert.deepEqual(result.districts,[['shield',true],['palace',true],['ruins',true]])
 console.log('Prepared terrain, site and draw submission in',result.elapsed.toFixed(1),'ms')
 const cold=await p.evaluate(async()=>{
  const {stagePort}=await import('/space/src/imperium/approach.ts')
  stagePort(flight,'arrakis','ornithopter','day')
  const t=performance.now();view.draw(flight,0)
  return {ms:performance.now()-t,warm:view.landing.sites.some(s=>s.prepared)}
 })
 assert.equal(cold.warm,false)
 console.log('Direct terrain, site and draw submission in',cold.ms.toFixed(1),'ms')
 // Elevators are a second job. A departing craft releases its city,
 // and a landing interrupted before the reply must never revive one.
 await p.evaluate(async()=>{
  const {stagePort}=await import('/space/src/imperium/approach.ts')
  stagePort(flight,'ix','ixian','day')
  view.draw(flight,0)
  const {shaft}=view.landing
  const eye=view.rig.camera.position
  shaft.update(undefined,0,eye,true,1,426)
  if(!shaft.builder)throw Error('Missing Vernii job')
  shaft.update(undefined,1,eye,true,1,622)
  if(shaft.builder)throw Error('Orphaned Vernii job')
  flight.port.guide()
  for(let n=0;n<200&&!flight.port.landed;n++)flight.advance(.25)
  if(!flight.port.landed)throw Error('Missed Ix deck')
  view.draw(flight,0)
 })
 await p.waitForFunction(()=>view.landing.shaft.hall||view.landing.shaft.failed,null,{polling:100})
 const trip=await p.evaluate(()=>{
  const {shaft}=view.landing,port=flight.port
  const built=shaft.hall
  if(!built?.prepared||built.group.visible)throw Error('Vault was not prepared offscreen')
  if(!port.useLift())throw Error('Could not descend')
  const t=performance.now()
  shaft.update(port.lift,0,view.rig.camera.position,true,1,port.p.y,true)
  const start=performance.now()-t
  for(let i=0;i<164;i++)flight.advance(.25)
  view.draw(flight,0)
  if(shaft.hall!==built||!built.group.visible||!view.landing.occludesSky)throw Error('Vernii did not open')
  if(!port.useLift())throw Error('Could not return')
  for(let i=0;i<164;i++)flight.advance(.25)
  view.draw(flight,0)
  if(built.group.visible||view.landing.occludesSky||shaft.hall!==built)throw Error('Return did not restore the surface')
  shaft.update(undefined,84,view.rig.camera.position,true,1,150)
  if(shaft.hall||shaft.builder||built.group.parent)throw Error('City retained after departure')
  return start
 })
 console.log('Prepared Vernii and verified both locks, cancellation and release. First lift update',trip.toFixed(2),'ms')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
