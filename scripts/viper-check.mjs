import assert from 'node:assert/strict'
import {pilot} from './browser.mjs'

const {browser,p,base,errors}=await pilot({local:true,touch:true,width:410,height:800,quality:'low'})
const pod=p.locator('#carrier-tools')
const podLabel=p.locator('#carrier-label')
const button=name=>p.getByRole('button',{name,exact:true})
const launch=button('Launch Viper Mark VIIb')
const returnToCarrier=button('Return to Galactica')
const recover=button('Recover aboard Galactica')

// Let the real flight simulation propagate without waiting for rendered frames.
const advanceUntil=phase=>p.evaluate(phase=>{
 const f=window.flight
 const pending=phase==='catapult'?()=>f.viperLaunchProgress!==undefined:()=>f.viperReturning
 for(let i=0;i<4800&&pending()&&!f.s.destroyed;i++)f.advance(.025)
 window.hud.update(true)
 return {
  pending:pending(),destroyed:f.s.destroyed,fuel:f.s.prop,gear:f.s.gear,
  canRecover:f.canRecoverViper,recoveryUnavailable:f.viperRecoveryUnavailable
 }
},phase)

try{
 p.setDefaultTimeout(60000)
 await p.emulateMedia({reducedMotion:'reduce'})
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame=callback=>callback.name==='animate'?0:raf(callback)
 })
 await p.goto(base+'?vehicle=galactica&start=earth&renderer=webgl',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100,timeout:90000})

 assert.equal(await podLabel.textContent(),'Flight pod')
 await pod.tap()
 await launch.tap()
 assert.match(await podLabel.textContent(),/^Launch · T−/)
 assert.deepEqual(await p.evaluate(()=>[window.flight.s.vehicle,window.flight.carrier?.vehicle]),['viper','galactica'])

 await pod.tap()
 assert.match(await p.locator('.pod-controls').textContent(),/Hold for rail release/)
 assert.equal(await returnToCarrier.count(),0)
 await button('Close').tap()
 const released=await advanceUntil('catapult')
 assert.equal(released.pending,false,'Viper clears the launch rail')
 assert.equal(released.destroyed,'')

 await pod.tap()
 assert.equal(await recover.count(),0)
 await returnToCarrier.tap()
 assert.match(await podLabel.textContent(),/^Recovering · /)
 const approach=await advanceUntil('recovery')
 assert.equal(approach.pending,false,'Recovery assist finishes its approach')
 assert.equal(approach.destroyed,'')
 assert.ok(approach.canRecover,approach.recoveryUnavailable)
 assert.ok(approach.gear>.99&&approach.fuel<released.fuel,'Assist extends the skids and uses propellant')
 assert.equal(await podLabel.textContent(),'Ready to recover')
 const radar=p.locator('#approach')
 assert.equal(await radar.isVisible(),true)
 assert.match(await radar.textContent(),/Recovery radar.*Pod range.*Rel\. speed0\.0[01] m\/s.*SkidsDown/)

 await pod.tap()
 await recover.tap()
 assert.deepEqual(await p.evaluate(()=>{
  const f=window.flight
  return [f.s.vehicle,!!f.carrier,f.hasBerthedViper]
 }),['galactica',false,true])
 assert.equal(await radar.isVisible(),false)
 assert.equal(await podLabel.textContent(),'Flight pod')

 await pod.tap()
 assert.equal(await button('Deploy PL-01').isEnabled(),true)
 await launch.tap()
 assert.match(await podLabel.textContent(),/^Launch · T−/)
 const relaunched=await advanceUntil('catapult')
 assert.equal(relaunched.pending,false,'Relaunched Viper clears the rail')
 assert.equal(relaunched.destroyed,'')
 assert.equal(relaunched.fuel,approach.fuel,'Relaunch preserves the recovered Viper’s propellant')
 assert.deepEqual(errors,[])
 console.log('Verified Viper launch, assisted return, capture and relaunch via the Galactica flight pod at 410×800.')
}finally{await browser.close()}
