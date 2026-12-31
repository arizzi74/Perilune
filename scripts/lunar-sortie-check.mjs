import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

// Local dev only. Set MOBILE=1 for touch or JUMP=1 to test the quick route.
const mobile=process.env.MOBILE==='1',shots=process.env.SHOTS==='1'
const {browser,p,base,errors}=await pilot({width:mobile?390:1100,height:mobile?844:680,local:true,touch:mobile,quality:'low'})
try{
 if(shots)await mkdir('checks/eva',{recursive:true})
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.goto(base+'?sortie=1',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100,timeout:240000})
 await p.evaluate(async()=>{
  await document.fonts.ready
  window.ops=controls.exp.stations
  window.paint=()=>{controls.hud.update(true);ops.next=0;ops.tick()}
  window.finish=()=>{
   for(let i=0;i<7500&&(flight.ap||flight.s.sortie?.transfer||flight.s.station?.assist);i++)flight.advance(.157)
   paint()
  }
  paint()
 })
 const click=async(cmd,panel=false)=>{
  const button=p.locator((panel?'#station-console':'#station-strip')+' [data-station="'+cmd+'"]').last()
  if(mobile)await button.tap({timeout:120000})
  else await button.click({timeout:120000})
  await p.evaluate(()=>paint())
 }
 const fly=()=>p.evaluate(()=>finish())
 const sample=async(name,draw=true)=>{
  if(draw)await p.evaluate(()=>{paint();view.draw(flight,1/30)})
  if(shots)await p.screenshot({path:'checks/eva/'+(mobile?'phone-':'desktop-')+'sortie-'+name+'.png'})
  console.log('Checked',name)
 }
 const state=()=>p.evaluate(()=>({m:flight.s.sortie,st:flight.s.station,vehicle:flight.s.vehicle,landed:flight.s.onGround,ap:flight.ap,error:flight.s.destroyed}))
 assert.equal((await state()).m.phase,'stack')
 await sample('joined')
 await click('release')
 assert.equal((await state()).vehicle,'eagle')
 await click('land')
 await fly()
 assert.ok((await state()).landed)
 await sample('surface',shots)
 await click('stage')
 assert.ok((await state()).ap)
 if(shots){
  await p.evaluate(()=>{for(let i=0;i<18;i++)flight.advance(.16)})
  await sample('separation')
 }
 await fly()
 assert.equal((await state()).landed,false)
 await click('lunar')
 await sample('plan',false)
 await click(process.env.JUMP?'jump':'phase',true)
 await fly()
 assert.equal((await state()).st?.id,'csm')
 await sample('rendezvous',shots)
 await p.evaluate(()=>view.rig.update(flight,.017))
 await click('camera')
 assert.ok(await p.evaluate(()=>view.rig.portScope&&!document.querySelector('#port-camera').hidden))
 await sample('port',shots)
 await click('assist');await click('speed')
 await fly()
 assert.ok((await state()).st.docked)
 assert.ok(await p.evaluate(()=>!view.rig.portScope&&document.querySelector('#port-camera').hidden))
 await sample('docked')
 await click('crew')
 assert.equal((await state()).vehicle,'apollo')
 assert.equal((await state()).m.phase,'complete')
 assert.deepEqual(errors,[])
 console.log('Lunar sortie passed',mobile?'touch':'desktop')
}finally{await browser.close()}
