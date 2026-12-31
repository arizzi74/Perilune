import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'

// Use the real PL-01, camera, inputs, and moving carrier. The paused render
// loop lets the test reproduce exactly the same ship-relative geometry.
const mobile=!!process.env.MOBILE
const width=+(process.env.W||(mobile?390:1280)),height=+(process.env.H||(mobile?844:760))
const {browser,p,base,errors,shot}=await pilot({width,height,touch:mobile,local:true,quality:'low'})
const hit=async selector=>{
 const el=p.locator(selector).filter({visible:true}).first()
 if(mobile)await el.tap()
 else await el.click()
}
const save=async label=>{
 await p.evaluate(()=>{
  hud.update(true)
  document.querySelector('#toast').hidden=true
  view.draw(flight,.01)
 })
 await shot('dock-'+width+'-'+label)
}
const action=a=>hit('[data-action="'+a+'"]')
const check=async (guide,enabled=guide)=>{
 const s=await p.evaluate(()=>[hud.dockingMode,hud.translationMode,document.querySelector('#attitude-mode').textContent,
  document.querySelector('#ball').parentElement.dataset.action,document.querySelector('#rolls button').dataset.hold])
 assert.equal(s[0],guide)
 assert.equal(s[1],enabled)
 assert.equal(s[2]==='Docking',guide)
 assert.equal(s[3],guide?'craft':'attitude')
 assert.equal(s[4],enabled?'KeyU':'KeyQ')
}
try{
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.emulateMedia({reducedMotion:'reduce'})
 await p.goto(base+'?vehicle=galactica&start=moon',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 await p.evaluate(async()=>{
  const {portPosition}=await import('/space/src/sim/carrier.ts')
  const {v}=await import('/space/src/sim/math.ts')
  const f=flight
  controls.action('deploy-lander')
  window.berth=(a,b,c,x,y,z)=>{
   const carrier=f.carrier
   f.s.p.copy(portPosition(carrier)).add(v(a,b,c).applyQuaternion(carrier.q))
   f.s.u.copy(carrier.u).add(v(x,y,z).applyQuaternion(carrier.q))
   f.advance(.00001)
   hud.update(true)
   document.querySelector('#toast').hidden=true
  }
  berth(135.4,45.5,26.7,-.73,-.24,-.1)
  view.draw(f,1)
  await document.fonts.ready
 })
 await check(false)
 await hit('#carrier-tools');await action('dock-guide');await check(true)
 await save('approach')
 const reading=await p.evaluate(()=>['#carrier-label','#speed-label','#speed','#alt-label','#alt','#alt-unit'].map(id=>document.querySelector(id).textContent))
 assert.match(reading[0],/^Closing /)
 assert.equal(reading[1],'Relative speed')
 assert.equal(reading[2],Math.hypot(.73,.24,.1).toFixed(2))
 assert.equal(reading[3],'Pod range')
 assert.ok(Math.abs(+reading[4]-Math.hypot(135.4,45.5,26.7))<.1)
 assert.equal(reading[5],'m')
 const fuel=await p.evaluate(()=>flight.s.prop)
 if(mobile){
  const button=await p.locator('#rolls [data-hold="KeyU"]').boundingBox()
  await p.mouse.move(button.x+button.width*.5,button.y+button.height*.5);await p.mouse.down()
 }else await p.keyboard.down('u')
 const state=await p.evaluate(()=>{controls.frame(.045);return [flight.translation.z,flight.s.prop]})
 if(mobile)await p.mouse.up()
 else await p.keyboard.up('u')
 assert.ok(state[0]===-1&&state[1]<fuel)
 await p.evaluate(()=>{controls.frame(.03);berth(46,0,42,-14,0,0)})
 assert.match(await p.locator('#carrier-label').textContent(),/^Hull risk · /)
 await p.evaluate(()=>berth(30,0,0,.2,0,0))
 await save('capturable')
 assert.equal(await p.locator('#carrier-label').textContent(),'Ready to board')
 await hit('.nav-globe');await action('dock-guide');await check(false)
 await p.evaluate(()=>controls.action('translate'))
 await p.evaluate(()=>document.querySelector('#toast').hidden=true)
 await hit('#carrier-tools');await action('dock-guide');await check(true)
 await hit('#attitude');await action('recover-lander');await check(false,true)
 assert.equal(await p.evaluate(()=>flight.s.vehicle),'galactica')
 await p.evaluate(()=>{
  controls.action('translate')
  controls.action('deploy-lander');controls.action('dock-guide')
  flight.navigate('land','moon');controls.frame(.01);hud.update(true)
 })
 await check(false)
 assert.deepEqual(errors,[])
 console.log('Verified docking instruments, RCS input and propellant, boarding and control restoration at '+width+'×'+height)
}finally{await browser.close()}
