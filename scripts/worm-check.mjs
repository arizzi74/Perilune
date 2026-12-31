// Steered flight, full-resolution depth compositing and after-action
// recovery. Use --touch, --webgl, --clean, --controls or --reduced.
import {pilot} from './browser.mjs'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const option=name=>process.argv.includes('--'+name)
const touch=option('touch'),render=!option('controls'),clean=option('clean'),still=option('reduced')
const gpu=render&&!option('webgl')&&process.env.TEST_ENGINE!=='webkit'
const width=+(process.env.WIDTH||(touch?390:1280)),height=+(process.env.HEIGHT||(touch?844:720))
const ship=process.env.SHIP||'ornithopter',renderer=gpu?'webgpu':'webgl'
const folder=process.env.OUT||[renderer,ship,touch?'mobile':'wide',clean?'clean':'pilot',still?'still':'motion'].join('-')
const dir='regatta/worm/'+folder
const ages=(process.env.AGES||'1,5,7.3,9.3,12.4,15.2,17.4,18.75,19.5,20,20.7,21.5,22.2,23.5,25.2,27.7,29.3,30.8').split(',').map(Number)
process.env.SILENT='1'
process.env.OPTICS=gpu?'ultra':'cinema'
await mkdir('checks/'+dir,{recursive:true})
const {p,errors,browser,base,shot}=await pilot({width,height,local:true,quality:touch?'low':'high',touch})
const click=selector=>p.locator(selector).filter({visible:true}).first()[touch?'tap':'click']()
async function draw(label,visual=render){
 const result=await p.evaluate(async({gpu,visual})=>{
  controls.imperium.update(true);hud.update(true)
  const o=view.optics,frame=()=>view.draw(flight,0)
  const start=o.frames
  if(visual){
   if(gpu)for(let i=0;i<80;i++){
    await o.warm(frame,180000)
    if(o.frames>start&&o.native&&!o.waitingForFrame)break
    await new Promise(resolve=>setTimeout(resolve,35))
   }
   frame()
   if(gpu&&(!o.native||o.frames<=start||o.waitingForFrame))throw Error(JSON.stringify(o.diagnostics))
   if(!gpu&&o.native)throw Error('Expected WebGL')
   await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))
  }
  const bad=[...document.querySelectorAll('#imperium-port button,#imp-guidance')].filter(el=>{
   const rect=el.getBoundingClientRect()
   return el.clientWidth&&(rect.left<-.5||rect.right>innerWidth+.5||rect.bottom>innerHeight+.15||el.scrollWidth>el.clientWidth+3)
  }).map(el=>el.id||el.className)
  const port=flight.port,h=port?.hunt
  return {phase:port?.status,age:h?.age,mode:view.rig.mode,id:flight.s.vehicle,landed:port?.landed,bad}
 },{gpu,visual})
 if(visual){
  await shot(dir+'/'+label)
  const path='checks/'+dir+'/'+label+'.png'
  const channels=await sharp(path).removeAlpha().stats()
  const avg=channels.channels.slice(0,3).reduce((s,c)=>s+c.mean/3,0)
  console.log(label,result.phase,'mean',avg.toFixed(2),result.bad)
  assert.ok(avg>2)
 }else console.log(label,result)
 if(!option('inspect'))assert.deepEqual(result.bad,[])
 return result
}
try{
 p.setDefaultTimeout(180000)
 if(still)await p.emulateMedia({reducedMotion:'reduce'})
 await p.addInitScript(()=>{const raf=requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await p.goto(base+'?journey=wormsign&renderer='+renderer,{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'))
 await p.evaluate(()=>document.fonts.ready)
 await p.evaluate(async({ship,clean,light})=>{
  if(ship!=='ornithopter'||light!=='day'){
   const {stageWormsign}=await import('/space/src/imperium/approach.ts')
   if(!stageWormsign(flight,ship,light))throw Error('stage')
  }
  flight.paused=false
  if(clean&&!hud.clean)hud.toggle()
  if(clean)document.getElementById('restore').style.visibility='hidden'
 },{ship,clean,light:process.env.LIGHT||'day'})
 const advance=to=>p.evaluate(to=>{
  const h=flight.port?.hunt
  if(!h)throw Error('No hunt')
  for(let n=0;n<1500&&h.age<to-1e-6;n++)controls.frame(Math.min(.1,to-h.age))
  if(h.age<to-1e-4)throw Error('Hunt stopped at '+h.age)
 },to)
 for(const t of ages){
  await advance(t)
  const report=await draw('t'+String(Math.round(t*100)).padStart(4,'0'))
  assert.equal(report.id,ship)
  assert.ok(Math.abs(report.age-t)<.001)
 }
 if(!option('inspect')){
  if(clean)await p.evaluate(()=>hud.toggle())
  await advance(31)
  const summary=await p.evaluate(()=>[flight.s.destroyed,flight.paused,controls.panels.name])
  assert.deepEqual(summary,['Swallowed by a sandworm',true,'ended'])
  if(render)await shot(dir+'/loss')
  await click('[data-action="sand-return/call"]')
  await advance(12)
  await draw('replay',false)
  await click('#imp-hold')
  await p.evaluate(()=>{for(let n=0;n<60;n++)controls.frame(.1)})
  assert.equal(await p.evaluate(()=>!flight.s.destroyed&&!flight.port.hunt&&!flight.port.landed&&flight.d.height>22),true)
  await draw('escape')
  await p.evaluate(()=>controls.action('journey/wormsign'))
  await advance(31)
  await click('[data-action="sand-return"]')
  assert.equal(await p.evaluate(()=>flight.port?.canHunt&&!flight.port.hunt),true)
  await draw('quiet')
  await click('#imp-noise')
  await advance(4.5)
  await draw('make-noise',false)
 }
 assert.deepEqual(errors,[])
 console.log('Wormsign passed',renderer,ship,dir)
}finally{await browser.close()}
