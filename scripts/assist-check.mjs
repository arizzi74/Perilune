import {pilot} from './browser.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const mobile=process.env.MOBILE==='1'
const {p,errors,browser,base,shot}=await pilot({width:mobile?390:1240,height:mobile?844:834,touch:mobile,local:true,quality:'low'})
mkdirSync('checks/assist',{recursive:true})
const send=async order=>p.evaluate(async msg=>{
 const computer=window.controls.computer
 await computer.type(msg)
 return computer.log.at(-1)?.content||''
},order)
const trigger=key=>p.locator('[data-as="'+key+'"]:visible').first().click()
const draw=async (duration=0)=>p.evaluate(duration=>{
 const a=window.controls.exp.assist
 a.frame(duration)
},duration)
const record=async name=>shot('assist/'+(mobile?'phone-':'')+name)
const verify=async()=>assert.deepEqual(await p.evaluate(()=>Array.from(document.querySelectorAll('#flyby button')).filter(e=>{
 const r=e.getBoundingClientRect()
 return r.width>0&&(r.x<0||r.right>innerWidth+1||e.scrollWidth>e.clientWidth+2||e.closest('.running')&&(r.y<0||r.bottom>innerHeight+1))
}).map(x=>x.dataset.as)),[])
try{
 await p.addInitScript(()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await p.goto(base+'?start=earth',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 console.log('ready')
 const start=await p.evaluate(()=>flight.snapshot())
 await p.evaluate(()=>{hud.update(true);controls.action('computer')})
 assert.match(await send('When is the next eclipse?'),/Jupiter/)
 assert.match(await send('Journal note: Keep my old trajectory'),/Note added/)
 await record('computer')
 assert.match(await send('Plan a Jupiter gravity assist without warp'),/Jupiter/)
 await p.waitForFunction(()=>controls.exp.assist.course||controls.exp.assist.unavailable)
 await record('plan');await verify()
 await trigger('leading')
 await p.locator('[data-as-input="speed"]').fill('11.5')
 assert.ok((await p.locator('[data-measure="energy"]').textContent()).startsWith('−'))
 await trigger('cruise');await record('earth');await verify()
 for(const [width,height] of [[320,568],[568,320],[844,390]]){
  await p.setViewportSize({width,height})
  await verify()
 }
 await p.setViewportSize({width:mobile?390:1240,height:mobile?844:834})
 assert.deepEqual(await p.evaluate(()=>flight.snapshot()),start)
 await trigger('fly')
 await draw(.06)
 console.log('running')
 await verify();await record('burn')
 for(const key of ['coast','incoming','swing','outgoing']){
  await trigger(key);await draw(.01)
  await record(key)
  console.log(key,await p.evaluate(()=>[flight.d.id,flight.d.alt,flight.elapsed,flight.jump]))
 }
 await trigger('swing');await draw(.02)
 for(const [width,height] of [[320,568],[568,320],[844,390]]){
  await p.setViewportSize({width,height});await verify()
 }
 await p.setViewportSize({width:mobile?390:1240,height:mobile?844:834})
 await trigger('pause');await trigger('save')
 const actual=await p.evaluate(()=>flight.snapshot())
 await trigger('close')
 assert.deepEqual(await p.evaluate(()=>flight.snapshot()),actual)
 assert.ok(await p.evaluate(()=>flight.d.id==='jupiter'&&flight.d.alt>90e6&&flight.d.alt<100e6&&flight.s.prop>2200&&flight.s.prop<2300&&!flight.jump&&!flight.ap))
 console.log('Manual handoff preserved departure, position, fuel, motion and ephemeris')
 assert.match(await send('Jupiter slingshot'),/planner/)
 await trigger('fly')
 await draw(.01);await record('live')
 await trigger('plot')
 const arrival=await p.evaluate(()=>{
  const a=controls.exp.assist,prop=flight.s.prop
  for(let i=0;i<320&&!a.ended;i++)a.frame(.12)
  return [a.ended,flight.s.prop-prop,flight.d.vr,flight.elapsed,flight.s.destroyed]
 })
 console.log('exit',arrival)
 assert.ok(arrival[0]&&arrival[1]===0&&arrival[2]>0&&!arrival[4])
 assert.deepEqual(errors,[])
}finally{await browser.close()}
