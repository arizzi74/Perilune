import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

// Local dev only. Set MOBILE=1 for touch control and SHOTS=1 for review.
const mobile=process.env.MOBILE==='1',shots=process.env.SHOTS==='1'
const review=process.env.REVIEW==='1'
const {browser,p,base,errors}=await pilot({width:mobile?390:review?1440:1100,height:mobile?844:review?900:680,
 local:true,touch:mobile,quality:review?'high':'low'})
try{
 if(shots)await mkdir('checks/eva',{recursive:true})
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.goto(base+'?start=earth&vehicle=galactica&survival=1',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100,timeout:240000})
 await p.evaluate(async()=>{
  await document.fonts.ready
  const {controls:c,flight:f,view}=window,ev=c.eva
  window.ops=c.exp.stations
  window.paint=()=>{c.hud.update(true);ops.next=0;ops.tick()}
  window.services=await import('/space/src/expedition/survival.ts')
  window.step=seconds=>{
   const draw=view.draw
   try{
    view.draw=()=>{}
    for(let i=0;i<Math.round(30*seconds);i++){
     if(ev.active)ev.frame(1/30)
     else f.advance(1/30)
    }
   }finally{view.draw=draw}
   paint()
  }
  window.drill=()=>{
   services.configure(f.s,true)
   services.emergency(f,'engine')
   services.emergency(f,'power')
   f.s.services.battery=0
   c.action('rescue')
   paint()
  }
  drill()
 })
 const tick=seconds=>p.evaluate(s=>step(s),seconds)
 const sample=async(name,draw=true)=>{
  if(draw)await p.evaluate(()=>{paint();if(controls.eva.active)controls.eva.frame(1/30);else view.draw(flight,1/30)})
  if(shots)await p.screenshot({path:'checks/eva/'+(mobile?'phone-':'desktop-')+'rescue-'+name+'.png'})
  console.log('Checked',name)
 }
 const click=async(cmd,panel=false)=>{
  const button=p.locator((panel?'#station-console':'#station-strip')+' [data-station="'+cmd+'"]').last()
  if(mobile)await button.tap({timeout:60000})
  else await button.click({timeout:60000})
  await p.evaluate(()=>paint())
 }
 const use=()=>mobile?p.locator('#eva [data-eva="use"]').first().tap({timeout:9000}):p.keyboard.press('KeyE')
 const state=()=>p.evaluate(()=>({mode:controls.eva.mode,active:controls.eva.active,task:controls.eva.goal,
  current:flight.s.vehicle,history:flight.s.rescued,session:flight.s.rescue,crew:flight.s.services?.crew,battery:flight.s.services?.battery,
  prompt:document.querySelector('.eva-use b')?.textContent,error:flight.s.destroyed}))
 await sample('brief',false)
 await click('rescue-call',true)
 assert.equal((await state()).session?.crew,12)
 await sample('formation')
 await click('rescue-dock')
 await tick(16)
 assert.equal((await state()).session?.status,'closing')
 await tick(19)
 assert.equal((await state()).session?.status,'latched')
 await sample('capture')
 await click('rescue')
 await sample('transfer',false)
 await click('rescue-board',true)
 await tick(4)
 const finished=await state()
 assert.equal(finished.current,'dragon')
 assert.equal(finished.history?.crew,12)
 assert.equal(finished.crew,6)
 assert.ok(finished.battery>0)
 await sample('release')
 await p.evaluate(id=>{flight.reset('earth',id);drill()},process.env.CRAFT||'starship')
 await click('rescue-call',true)
 await sample('single',shots)
 await click('rescue-eva')
 assert.equal((await state()).mode,'airlock')
 await use();await tick(4.5);await use();await tick(.6)
 const space=await state()
 assert.equal(space.mode,'space')
 assert.equal(space.task,'rescue')
 await sample('outside')
 await use();await tick(13)
 const transfer=await state()
 assert.equal(transfer.prompt,'Board Dragon',JSON.stringify(transfer))
 await sample('board')
 await use();await tick(2)
 assert.equal((await state()).current,'dragon')
 assert.ok((await state()).history?.eva)
 await sample('away',shots)
 assert.deepEqual(errors,[])
 console.log('Rescue drill passed',mobile?'touch':'desktop')
}finally{await browser.close()}
