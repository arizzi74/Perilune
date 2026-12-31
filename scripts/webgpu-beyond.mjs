// Dev-server end-to-end flight. Stop the RAF driver only. Use actual pilot
// inputs, simulation steps, WebGPU pipelines and readback images.
import {strict as assert} from 'node:assert'
import {mkdir,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

process.env.SILENT='1'
const webgl=process.argv.includes('--webgl')
const renderer=webgl?'webgl':'webgpu'
process.env.OPTICS=webgl?'standard':'ultra'
const phone=process.argv.includes('--phone')
const folder='checks/'+renderer+'/beyond/'+(phone?'phone':'flight')
await mkdir(folder,{recursive:true})
const {p,browser,base,errors}=await pilot({width:phone?390:768,height:phone?844:464,touch:phone,quality:'high',local:!process.env.TEST_BASE})
const log=(...a)=>console.log(new Date().toISOString().slice(11,19),...a)
const press=async(key,kind='by')=>{
 const button=p.locator('[data-'+kind+'="'+key+'"]:visible').first()
 await button.waitFor({timeout:15000})
 await button.scrollIntoViewIfNeeded()
 if(phone)await button.tap({timeout:15000})
 else await button.click({timeout:15000})
}
const deck=async key=>{
 await press(key,'deck')
 await step(0)
}
const state=()=>p.evaluate(()=>{
 const f=flight,d=f.s.deep,b=controls.exp.beyond
 return {atlas:b.shown,selected:b.selection.id,planet:b.planet,side:b.side,coordinates:b.selection.eye,
  where:d?.id??f.d.id,eye:d?.eye,jump:f.jump?.duration,ship:f.s.vehicle,passed:!!d?.passed,
  fuel:f.s.prop,assist:f.ap,destroyed:f.s.destroyed,rate:f.s.u.length(),mode:view.rig.mode}
})
async function step(operation){
 await p.evaluate(op=>{
  const b=controls.exp.beyond
  const advance=dt=>{flight.advance(dt);b.deck.tick()}
  if(op==='midfold'){
   for(let n=0;n<40&&flight.jump&&!flight.jump.crossed;n++)advance(.1)
   if(!flight.jump?.crossed)throw Error('Missing fold crossing')
  }else if(op==='arrive'){
   for(let n=0;n<120&&flight.jump;n++)advance(.1)
   if(flight.jump)throw Error('Jump stalled')
  }else if(op==='fly'){
   for(let n=0;n<360&&flight.ap;n++)advance(.1)
  }else{
   for(let s=op;s>1e-6;s-=.1)advance(Math.min(s,.1))
  }
  b.deck.tick()
  hud.update(true)
 },operation)
 return state()
}
async function photograph(id,showUI=false){
 log('Rendering',id)
 const [report,bytes]=await p.evaluate(async webgl=>{
  const b=controls.exp.beyond,o=view.optics
  const draw=()=>{
   if(b.shown){b.preview.paint=true;b.frame(.01)}
   else view.draw(flight,.01)
  }
  if(webgl){
   draw()
   const gl=view.renderer.getContext()
   if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL draw failed')
   return [{status:o.status,labels:['webgl2'],api:window.testAPI},o.output.toDataURL('image/png').split(',')[1]]
  }
  if(!o.ultraReady)throw Error('WebGPU initialization failed')
  await o.warm(draw,240000)
  if(!o.native||o.holdingFrame)throw Error('Incomplete frame '+o.status)
  const data=o.output.toDataURL('image/png').split(',')[1]
  await o.extra.device.queue.onSubmittedWorkDone()
  return [{status:o.status,labels:o.extra.draw.surfaces,api:window.testAPI},data]
 },webgl)
 assert.ok(report.api.includes(webgl?'webgl2':'webgpu'))
 const file=Buffer.from(bytes,'base64')
 const channels=(await sharp(file).stats()).channels.slice(0,3)
 assert.ok(channels.some(c=>c.max>55&&c.stdev>1),id+' was empty')
 await writeFile(folder+'/'+id+'.png',file)
 if(showUI)await p.screenshot({path:folder+'/'+id+'-ui.png',animations:'disabled'})
 log(id,report.labels.join(', '),channels.map(c=>c.mean.toFixed(2)))
 return report
}
try{
 p.setDefaultTimeout(300000)
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame,proto=HTMLCanvasElement.prototype,original=proto.getContext
  window.requestAnimationFrame=f=>f.name==='animate'?0:raf(f)
  window.testAPI=[]
  proto.getContext=function(name,...args){
   const context=original.call(this,name,...args)
   if(context&&['webgl','webgl2','webgpu'].includes(name))window.testAPI.push(name)
   return context
  }
 })
 await p.goto(base+'?vehicle=aurora&renderer='+renderer+'&deep=midpoint&beyond=andromeda',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot')&&window.controls?.exp?.beyond?.shown,null,{polling:200})
 const origin=await state()
 assert.equal(origin.where,'midpoint')
 assert.equal(origin.selected,'andromeda')
 const gallery=await photograph('galaxy',true)
 if(!webgl)assert.ok(gallery.labels.includes('deep-galaxy'))
 const rect=await p.locator('.by-stage').boundingBox(),x=rect.x+.46*rect.width,y=rect.y+.48*rect.height
 await p.mouse.move(x,y);await p.mouse.down()
 await p.mouse.move(x+rect.width*.19,y+rect.height*.12,{steps:4})
 await p.mouse.up()
 const rotated=await state()
 assert.equal(rotated.side,'custom')
 assert.notDeepEqual(rotated.coordinates,origin.coordinates)
 await press('map')
 await p.evaluate(()=>controls.exp.beyond.frame(.01))
 await press('random')
 const random=await state()
 assert.equal(random.selected,'point')
 assert.deepEqual(random.eye,origin.eye)
 let position
 for(const [name,value] of [['ra','332.4123'],['dec','-48.9164'],['range','96543211.8']]){
  const el=p.locator('#by-form input[name='+name+']')
  await el.fill(value);await el.blur()
  position=await state()
 }
 assert.ok(Math.abs(Math.hypot(...position.coordinates)-96543211.8)<.001)
 await p.evaluate(()=>controls.exp.beyond.frame(.01))
 await p.screenshot({path:folder+'/coordinates.png',animations:'disabled'})
 await press('warp/9.9')
 await press('jump')
 assert.equal((await state()).jump,2.45)
 const arrived=await step('arrive')
 assert.equal(arrived.where,'point')
 assert.deepEqual(arrived.eye,position.coordinates)
 assert.equal(arrived.ship,'aurora')
 await photograph('free-drift',true)
 await deck('scope')
 assert.equal((await state()).mode,'target')
 await deck('gain')
 await deck('scope')
 await deck('chart')
 await press('visit/choir')
 await press('warp/5')
 await press('jump')
 assert.equal((await state()).jump,5.8)
 await step('midfold')
 await photograph('choir-crossing')
 assert.equal((await step('arrive')).where,'choir')
 await deck('signal')
 await step(3.35)
 await photograph('response',true)
 await step(12.5)
 await deck('passage')
 const through=await step('arrive')
 assert.equal(through.where,'gate')
 assert.ok(through.assist)
 const welcome=await step('fly')
 assert.ok(welcome.passed&&!welcome.assist&&!welcome.destroyed)
 assert.ok(welcome.fuel<through.fuel&&Math.abs(welcome.rate-121)<.1)
 await photograph('outbound',true)
 await deck('board')
 const lyra=await step(.01)
 assert.equal(lyra.ship,'lyra')
 assert.equal(lyra.where,'resonator')
 await photograph('invitation',true)
 await deck('chart')
 await press('visit/andromeda')
 await press('system')
 assert.equal((await state()).planet,'mw900000000001w2')
 await photograph('globe',true)
 await press('jump')
 const pelagos=await step('arrive')
 assert.equal(pelagos.where,'mw900000000001w2')
 assert.equal(pelagos.ship,'lyra')
 await photograph('pelagos',true)
 await p.evaluate(()=>controls.action('beyond'))
 await press('earth')
 assert.equal((await step('arrive')).where,'earth')
 const earth=await photograph('earth',true)
 if(!webgl)assert.ok(!earth.labels.includes('deep-field')&&earth.labels.includes('earth'))
 assert.deepEqual(errors,[])
 log('Beyond round trip, assisted flight, intergalactic insertion and Earth return passed')
}finally{await browser.close()}
