import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

// Local dev only. Step the real controls and simulation, rendering just the
// selected frames. MOBILE=1 uses touch and SHOTS=1 saves visual checks.
const mobile=process.env.MOBILE==='1',shots=process.env.SHOTS==='1'
const {browser,p,base,errors}=await pilot({width:mobile?390:1100,height:mobile?844:680,local:true,touch:mobile,quality:'low'})
const url=base+'?start=earth&vehicle=galactica&eva=1'
try{
 if(shots)await mkdir('checks/eva',{recursive:true})
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.goto(url,{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100,timeout:240000})
 await p.evaluate(async()=>{
  await document.fonts.ready
  const {controls,flight:f,view}=window,ev=controls.eva
  window.stepEva=seconds=>{
   // Keep the entire dynamics and UI tick, deferring only the WebGL draws.
   const draw=view.draw
   try{
    view.draw=()=>{}
    for(let i=0;i<Math.round(30*seconds);i++)ev.frame(1/30)
   }finally{view.draw=draw}
  }
  window.evaState=()=>({active:ev.active,mode:ev.mode,open:ev.lock.open,pressure:ev.lock.pressure,
   suit:ev.suit.p.toArray(),velocity:ev.suit.speed,air:ev.oxygen,fuel:ev.suit.propellant,clock:f.clock,
   distance:ev.suit.distance,ship:f.s.vehicle,room:ev.walk.p.toArray(),target:ev.walk.destination,
   prompt:document.querySelector('.eva-use b').textContent,task:ev.task,goal:ev.goal})
  window.services=await import('/space/src/expedition/survival.ts')
  window.sites=await import('/space/src/expedition/sites.ts')
 })
 const step=seconds=>p.evaluate(seconds=>stepEva(seconds),seconds)
 const state=()=>p.evaluate(()=>evaState())
 const action=async id=>{
  const button=p.locator('#eva [data-eva="'+id+'"]').first()
  if(mobile)await button.tap({timeout:8000})
  else await button.click({timeout:8000})
 }
 const use=()=>mobile?action('use'):p.keyboard.press('KeyE')
 const verify=async(mode,message)=>{
  const s=await state()
  assert.equal(s.mode,mode,message+' '+JSON.stringify(s))
 }
 const sample=async name=>{
  if(shots||name==='bridge'||name==='pl01'||name==='walk'){
   await p.evaluate(()=>controls.eva.frame(1/30))
   if(shots)await p.screenshot({path:'checks/eva/'+(mobile?'touch-':'desktop-')+name+'.png'})
  }
  if(process.env.TRACE)console.log(name,await state())
 }
 await verify('deck','Bridge activation')
 await sample('bridge')
 await use();await step(2.6);await sample('corridor')
 await step(7);await verify('deck','Arrival in hangar')
 assert.equal((await state()).prompt,'Deploy PL-01')
 await sample('hangar')
 await action('routes');await action('route/airlock');await step(14)
 await verify('airlock','Arrival in airlock')
 await sample('airlock')
 await use();await step(1.7)
 assert.ok((await state()).pressure>0&&(await state()).pressure<1)
 await step(2.6)
 assert.equal((await state()).open,true)
 await sample('opening')
 await use();await step(1);await verify('space','Carrier EVA')
 await sample('pod')
 await use();await step(6)
 assert.ok((await state()).distance<3.75)
 await use();await step(4);await verify('airlock','Return and repressurize')
 await action('back')
 await verify('flight','Flight controls restored')

 await p.evaluate(()=>{
  flight.reset('earth','pl01')
  services.configure(flight.s,true);services.emergency(flight,'hull')
  controls.action('spacewalk')
 })
 await use();await step(4);await use();await step(.4)
 await verify('space','Lander EVA')
 await sample('pl01')
 await use();await step(12)
 const repair=await state()
 assert.equal(repair.prompt,'Repair system',JSON.stringify(repair))
 await use();await step(5)
 assert.equal(await p.evaluate(()=>services.damage(flight).length),0)
 assert.equal(await p.evaluate(()=>services.survival(flight).parts),3)
 await use();await step(6)
 if((await state()).mode==='space'){await use();await step(4)}
 await verify('flight','Lander boarding')

 await p.evaluate(()=>{
  sites.placeSite(flight,'mars','starship')
  controls.action('eva')
 })
 await use();await step(4);await use()
 await verify('surface','Starship surface EVA')
 await sample('walk')
 if(mobile){
  const touch=await p.context().newCDPSession(p),r=await p.locator('#eva-stick').boundingBox()
  const x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2)
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
  await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-33}]})
  await step(2)
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await touch.detach()
 }else{
  await p.keyboard.down('KeyW');await step(3);await p.keyboard.up('KeyW')
 }
 await step(1)
 const moved=await state()
 assert.ok(moved.distance>5&&moved.air<1,JSON.stringify(moved))
 await p.keyboard.press('KeyF');await step(1);await sample('lookback')
 await use();await step(8)
 if((await state()).mode==='surface'){await use();await step(4)}
 await verify('flight','Return to landing craft')
 assert.deepEqual(errors,[])
 console.log('EVA and interior checks passed',mobile?'touch':'desktop')
}finally{await browser.close()}
