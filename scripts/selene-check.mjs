// Run against the local Vite server. Drive the real controls and integrator,
// drawing only when the game needs to refresh its interface.
import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'

const touch=process.argv.includes('--touch')
const {p,browser,base,errors}=await pilot({width:touch?390:1240,height:touch?844:740,local:true,touch,quality:'low'})
const press=selector=>p.locator(selector).filter({visible:true}).first()[touch?'tap':'click']()
const action=name=>press('[data-action="'+name+'"]')
const settle=async()=>{
 const state=await p.evaluate(()=>{
  const f=window.flight,stages=new Set()
  for(let i=0;i<8000&&f.ap&&!f.s.destroyed;i++){
   stages.add(f.guidance?.stage)
   f.advance(.05)
  }
  window.hud.update(true)
  return [f.s.destroyed,f.s.onGround,f.ap,f.lastContact,Array.from(stages)]
 })
 assert.deepEqual(state.slice(0,3),['',true,false])
 assert.ok(state[3]>.65&&state[3]<1.05,'Soft contact under guidance')
 assert.equal(await p.locator('#location-name').textContent(),'Selene Terminal')
 return state[4]
}
try{
 p.setDefaultTimeout(75000)
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.goto(base+'?journey=moonbase&renderer=webgl',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100,timeout:180000})
 assert.equal(await p.locator('#location-name').textContent(),'Selene · Pad 10B')
 assert.equal(await p.locator('#route-label').textContent(),'Disengage')
 if(!touch){
  await p.keyboard.press('KeyC')
  assert.equal(await p.evaluate(()=>window.view.rig.mode),'cockpit')
 }
 await press('#stop-ap')
 assert.equal(await p.evaluate(()=>window.flight.ap),false)
 await p.evaluate(()=>window.controls.action('scenario'))
 await p.locator('#fleet-select').selectOption('starship')
 await action('journey/moonbase')
 assert.equal(await p.evaluate(()=>window.flight.s.vehicle),'starship')
 assert.ok((await settle()).includes('touchdown'))
 await p.evaluate(()=>window.controls.action('hangar'))
 await p.locator('#fleet-select').selectOption('selene')
 assert.equal(await p.locator('.bay-heading h3').textContent(),'Selene capsule')
 await action('journey/moonbase')
 assert.ok(await p.evaluate(()=>window.flight.seleneLander))
 assert.ok((await settle()).includes('touchdown'))
 await p.evaluate(()=>{
  const f=window.flight
  f.reset('moon','pl01')
  window.hud.update(true)
  window.controls.panels.show('route','moon')
 })
 await action('land-selene')
 assert.deepEqual(await settle(),['coast','deorbit','brake','powered','touchdown'])
 await p.keyboard.press('Digit3')
 const outside=await p.evaluate(()=>{
  const {controls,view}=window,ev=controls.eva
  const draw=view.draw
  try{
   view.draw=()=>{}
   const cycle=seconds=>{
    ev.command('use')
    for(let i=0;i<30*seconds;i++)ev.frame(1/30)
   }
   cycle(5);cycle(2)
   return [ev.mode,ev.suit.p.toArray().every(Number.isFinite)]
  }finally{view.draw=draw}
 })
 assert.deepEqual(outside,['surface',true])
 assert.deepEqual(errors,[])
 console.log('Selene Terminal · manual takeover, flight picker, guided descent from orbit, touchdown and EVA passed.',touch?'Touch':'Desktop')
}finally{await browser.close()}
