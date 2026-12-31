import {pilot} from './browser.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const mobile=process.env.MOBILE==='1'
const output='passes/'+(mobile?'phone':'desktop')
mkdirSync('checks/passes',{recursive:true})
const {p,errors,browser,base,shot}=await pilot({width:mobile?390:1314,height:mobile?844:818,touch:mobile,local:true,quality:'low'})
const tap=s=>p.locator(s).first()[mobile?'tap':'click']({timeout:30000})
const send=async msg=>p.evaluate(async msg=>{
 await controls.computer.type(msg)
 return controls.computer.log.at(-1)?.content||''
},msg)
try{
 await p.addInitScript(()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await p.goto(base+'?start=io&vehicle=starship&pass=aurora',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 await p.evaluate(()=>{hud.update(true);controls.map.draw(true)})
 await p.evaluate(()=>document.fonts.ready)
 await shot(output+'-review')
 assert.match(await p.locator('#map-detail b').textContent(),/Aurora/)
 assert.ok(await p.locator('#map-go').isEnabled())
 const delta=await p.evaluate(()=>{
  const a=controls.map.spot.p
  for(let i=0;i<110;i++)flight.advance(.1)
  controls.map.draw(true)
  return [a.distanceTo(controls.map.spot.p),flight.s.primary,flight.jump]
 })
 assert.ok(delta[0]>25&&delta[1]==='io'&&!delta[2])
 await tap('#map-cancel')
 await p.evaluate(()=>{controls.action('flight');controls.action('expedition/lab')})
 await p.locator('[data-ex="go/earth-pass/aurora"]').scrollIntoViewIfNeeded()
 await shot(output+'-lab')
 await tap('[data-ex="go/earth-pass/sunrise"]')
 assert.match(await p.locator('#map-detail b').textContent(),/sunrise/)
 assert.ok(await p.locator('#map-go').isEnabled())
 await tap('#map-cancel')
 await p.evaluate(()=>{controls.action('flight');controls.action('computer')})
 assert.match(await send('Show me the northern lights'),/Aurora/)
 assert.equal(await p.evaluate(()=>!!flight.jump),false)
 assert.ok(await p.locator('#map-go').isEnabled())
 const fuel=await p.evaluate(()=>flight.s.prop)
 await tap('#map-go')
 const result=await p.evaluate(()=>{
  const engaged=!!flight.jump
  for(let n=0;n<100&&flight.jump;n++)flight.advance(.1)
  hud.update(true)
  return [engaged,!!flight.jump,flight.s.primary,flight.s.vehicle,flight.s.prop,hud.map,flight.d.alt]
 })
 console.log('Arrival after review',result)
 assert.deepEqual(result.slice(0,6),[true,false,'earth','starship',fuel,false])
 assert.ok(result[6]>385000&&result[6]<450000)
 await p.evaluate(()=>controls.action('settings'))
 if(await p.locator('#optics').count()){
  await p.selectOption('#optics','cinema')
  await tap('#optical-meter summary')
  await p.selectOption('#exposure','-0.5')
  await tap('[data-action="metering"]')
  await tap('[data-action="glow"]')
  const s=await p.evaluate(()=>JSON.parse(localStorage.getItem('perilune.settings')))
  assert.ok(s.optics==='cinema'&&s.ev===-.5&&!s.metering&&!s.glow)
  await shot(output+'-optics')
  for(const [width,height] of [[320,568],[568,320],[412,860],[1440,900]]){
   await p.setViewportSize({width,height})
   await p.locator('#optical-meter').scrollIntoViewIfNeeded()
   assert.ok(await p.evaluate(()=>['#panel','#optical-meter'].every(id=>{
    const a=document.querySelector(id)
    return a.scrollWidth<=a.clientWidth+2
   })))
  }
  await p.selectOption('#optics','standard')
  assert.ok(!await p.locator('#optical-meter').isVisible())
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
