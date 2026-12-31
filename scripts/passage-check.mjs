// Follow the playable High passage checklist without resetting the ship.
// The development server exposes the clock for stepping between captures.
// Run node scripts/passage-check.mjs [--touch] [--webgl] [--controls].
import {pilot} from './browser.mjs'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const touch=process.argv.includes('--touch')
const render=!process.argv.includes('--controls')
const gpu=render&&!process.argv.includes('--webgl')&&process.env.TEST_ENGINE!=='webkit'
const width=touch?390:1280,height=touch?844:720
const renderer=gpu?'webgpu':'webgl'
const dir='regatta/'+(process.env.TEST_ENGINE||'chromium')+'-'+(render?renderer:'controls')+(touch?'-phone':'-desk')
process.env.SILENT='1'
process.env.OPTICS=gpu?'ultra':'cinema'
await mkdir('checks/'+dir,{recursive:true})
const {p,errors,browser,base,shot}=await pilot({width,height,local:true,quality:touch?'low':'high',touch})
const click=selector=>p.locator(selector).filter({visible:true}).first()[touch?'tap':'click']()
const goal=async()=>{
 await click('#view-switch [data-action=expedition]')
 await click('[data-ex="next-objective"]')
}
const run=to=>p.evaluate(to=>{
 const f=flight,tracker=controls.exp.missions
 const target=()=>{
  const r=f.guidance?.rendezvous
  switch(to){
   case 'close':return r?.leg==='close'&&r.range<84000
   case 'near':return r?.leg==='close'&&r.range<32300
   case 'inside':return f.liners.pilot&&f.liners.pilot.p.z<5000
   case 'outbound':return f.liners.pilot&&f.liners.pilot.p.z<-14700
   case 'wings':return f.port&&f.port.range<1800
   default:return !f.ap
  }
 }
 for(let n=0;n<12000&&!target()&&f.ap;n++){
  f.advance(.14)
  view.rig.update(f,.14)
  tracker.tick()
 }
 controls.exp.tick(.01)
 controls.heighliner.update(true)
 controls.imperium.update(true)
 view.rig.update(f,0)
 hud.update(true)
 if(!target())throw Error('Missing phase '+to+' '+tracker.status()+' '+f.events[0]?.text)
 return {steps:tracker.run.data.stamps.length,active:tracker.active,status:tracker.run.status,prop:f.s.prop,body:f.s.primary,ship:f.s.vehicle,id:f.startCount}
},to)
async function image(label,convoy=false){
 if(!render)return
 const report=await p.evaluate(async({gpu,label})=>{
  const o=view.optics,frame=()=>view.draw(flight,0)
  const first=o.frames
  if(gpu){
   for(let i=0;i<80;i++){
    await o.warm(frame,180000)
    if(o.frames>first&&o.native&&!o.waitingForFrame)break
    await new Promise(resolve=>setTimeout(resolve,35))
   }
  }else frame()
  await new Promise(resolve=>setTimeout(resolve,290))
  frame()
  if(gpu&&(!o.native||o.frames<=first||o.waitingForFrame))throw Error(label+' '+JSON.stringify(o.diagnostics))
  if(!gpu&&o.native)throw Error('Expected WebGL')
  const rows=view.liner?.traffic.group.children.filter(g=>g.visible).map(g=>g.name)??[]
  const over=[...document.querySelectorAll('#command,#target,#hx-flight,.hx-helm,.hx-readings,#flight-program,#hx-beacon')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+3).map(el=>el.id||el.className)
  return {rows,over,phase:flight.phase,view:view.rig.mode,body:flight.s.primary}
 },{gpu,label})
 await shot(dir+'/'+label)
 const channels=await sharp('checks/'+dir+'/'+label+'.png').removeAlpha().stats()
 const avg=channels.channels.slice(0,3).reduce((s,c)=>s+c.mean/3,0)
 console.log(label,report.body,report.phase,report.view,'mean',avg.toFixed(2),'convoy layers',report.rows.length,'overflow',report.over)
 assert.ok(avg>2)
 if(convoy)assert.ok(report.rows.some(name=>name.startsWith('Imperial freight')),label+' convoy missing')
 assert.deepEqual(report.over,[])
}
try{
 p.setDefaultTimeout(180000)
 await p.addInitScript(()=>{const raf=requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await p.goto(base+'?mission=passage&renderer='+renderer,{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'))
 await p.evaluate(()=>document.fonts.ready)
 await shot(dir+'/brief')
 await click('[data-ex="begin/passage"]')
 const start=await run('ready')
 assert.equal(start.ship,'ornithopter')
 assert.equal(start.body,'caladan')
 assert.equal(start.steps,0)
 console.log('ready',start)
 await goal()
 assert.equal(await p.locator('#gate-host').inputValue(),'caladan')
 assert.equal(await p.locator('#gate-exit').inputValue(),'arrakis')
 await p.locator('#forecast b').first().waitFor()
 await click('[data-action="engage"]')
 await run('close')
 await image('approach',true)
 await run('near')
 await image('near',true)
 const hold=await run('hold')
 assert.equal(hold.steps,1)
 assert.ok(hold.prop<start.prop)
 console.log('hold',hold)
 await image('hold',true)
 await goal()
 await run('inside')
 await image('inside',true)
 await run('outbound')
 await image('outbound',true)
 const arrived=await run('arrived')
 assert.equal(arrived.body,'arrakis')
 assert.equal(arrived.steps,2)
 assert.equal(arrived.prop,hold.prop)
 console.log('arrived',arrived)
 await image('arrived',true)
 await goal()
 await run('wings')
 await image('wings')
 const end=await run('end')
 await image('landed')
 assert.ok(end.prop>0&&end.prop<arrived.prop)
 assert.equal(end.steps,4)
 assert.equal(end.status,'complete')
 assert.equal(end.id,start.id)
 assert.equal(end.ship,start.ship)
 assert.equal(end.body,'arrakis')
 await click('#view-switch [data-action=expedition]')
 await shot(dir+'/record')
 assert.equal(await p.locator('.ms-done').count(),4)
 assert.deepEqual(errors.filter(e=>!e.includes('Load request cancelled')),[])
 console.log('High passage complete',end)
}finally{await browser.close()}

