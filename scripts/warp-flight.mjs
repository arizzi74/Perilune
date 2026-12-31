// Run against the local Vite application. Single stepping the actual UI
// makes the brief two-sky handoff repeatable on software adapters too.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'
const phone=!!process.env.MOBILE,gl=!!process.env.WEBGL
const width=Number(process.env.WIDTH)||(phone?390:980)
const height=Number(process.env.HEIGHT)||(phone?844:590)
const dir=process.env.QA_DIR||'checks/field-'+(phone?'phone-':'')+(gl?'gl':'gpu')
await mkdir(dir,{recursive:true})
process.env.OPTICS=gl?'cinema':'ultra'
process.env.SILENT='1'
const {p,browser,base,errors}=await pilot({width,height,local:true,quality:'high',touch:phone})
async function step(t){
 return p.evaluate(t=>{
  const f=flight
  for(let n=t;n>.000001;n-=.1)f.advance(Math.min(.1,n))
  hud.update(true)
  controls.exp.beyond.deck.tick()
  return {ship:f.s.vehicle,field:f.s.fieldSpeed,level:f.s.fieldLevel,active:f.s.burn,stage:f.jump?.stage,frac:f.jump?.fraction,body:f.s.primary,prop:f.s.prop,dead:f.s.destroyed}
 },t)
}
async function capture(name,ui=false){
 console.log('Rendering',name)
 const {image,api,power,field}=await p.evaluate(async gl=>{
  const o=view.optics,paint=()=>view.draw(flight,.133)
  if(gl){
   paint()
   const ctx=view.renderer.getContext()
   if(ctx.getError()!==ctx.NO_ERROR)throw Error('WebGL draw failed')
  }else{
   if(!o.ultraReady)throw Error('WebGPU initialization failed')
   await o.warm(paint,240000)
   if(!o.native||o.holdingFrame)throw Error('Incomplete frame '+o.status)
  }
  const image=o.output.toDataURL('image/png').split(',')[1]
  if(!gl)await o.extra.device.queue.onSubmittedWorkDone()
  return {image,api:o.status,power:flight.s.burn,field:flight.s.fieldSpeed}
 },gl)
 const png=Buffer.from(image,'base64')
 const channels=(await sharp(png).stats()).channels.slice(0,3)
 assert.ok(channels.some(c=>c.max>95&&c.stdev>6),'Empty frame')
 await writeFile(dir+'/'+name+'.png',png)
 if(name.endsWith('-junction')){
  // The field's central glint lights all four corners when the radius
  // resets. A non-finite profile used to leave a moving black cutout.
  const sample=await sharp(png).resize(64,64,{fit:'fill'}).removeAlpha().raw().toBuffer()
  for(const x of [0,63])for(const y of [0,63]){
   assert.ok(sample[3*(x+64*y)+2]>8,`${name} has a black corner at ${x},${y}`)
  }
 }
 if(ui)await p.screenshot({path:dir+'/'+name+'-ui.png',animations:'disabled'})
 console.log(api,'power',power,'field',field,'mean',channels.map(c=>c.mean.toFixed(2)))
}
const click=sel=>p.locator(sel).filter({visible:true}).first().click()
try{
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.emulateMedia({reducedMotion:process.env.REDUCED?'reduce':'no-preference'})
 await p.goto(base+'?vehicle=asterion&renderer='+(gl?'cinema':'webgpu'),{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100,timeout:240000})
 await p.evaluate(async()=>document.fonts.ready)
 for(const id of ['asterion','enterprise']){
  if(id==='enterprise')await p.evaluate(()=>{
   flight.reset('earth','enterprise');view.rig.change('chase');view.rig.reset?.()
  })
  const before=await step(0)
  assert.equal(before.ship,id)
  assert.equal(before.level,id==='asterion'?1:0)
  assert.equal(before.dead,'')
  if(id==='enterprise'){
   await p.keyboard.down('Space')
   const burn=await step(.6)
   assert.ok(burn.active>0&&burn.field===0&&burn.prop<before.prop,'Impulse burn failed')
   await capture('impulse',true)
   await p.keyboard.up('Space');await step(.1)
  }
  await click('#carrier-tools')
  await p.locator('.drive-console').waitFor()
  await p.screenshot({path:dir+'/'+id+'-panel.png',animations:'disabled'})
  await click('.drive-console [data-action="drive/1"]')
  await click('.drive-console [data-action="close"]')
  const ready=await step(.1)
  assert.equal(ready.level,1)
  if(phone){
   const area=await p.locator('#touch-thrust button').boundingBox()
   await p.mouse.move(area.x+area.width/2,area.y+area.height/2);await p.mouse.down()
  }else await p.keyboard.down('Space')
  const active=await step(1.1)
  assert.equal(active.field,25000,'The local field should translate at 25 km/s')
  assert.equal(active.prop,ready.prop,'No impulse fuel consumed')
  await capture(id+'-cruise',true)
  if(phone)await p.mouse.up()
  else await p.keyboard.up('Space')
  const stopped=await step(.1)
  assert.equal(stopped.field,0)
  await click('#course-buttons [data-action="warp"]')
  const jump=await p.evaluate(()=>({prism:flight.jump?.prism,duration:flight.jump?.duration}))
  assert.equal(jump.prism,id==='asterion'?3:4)
  let t=0
  for(const phase of [.397,.555,.692,1]){
   const at=await step((phase-t)*jump.duration+(phase===1?.01:0))
   t=phase
   assert.equal(at.body,phase<.554?'earth':'moon')
   assert.equal(at.dead,'')
   if(phase!==1)await capture(id+(phase<.554?'-jump':phase===.555?'-junction':'-arrival'),phase<.554)
  }
  if(!process.env.QUICK)await capture(id+'-orbit',true)
 }
 assert.deepEqual(errors,[])
 console.log('Both ships completed a powered transit and Earth to Moon jump')
}finally{await browser.close()}
