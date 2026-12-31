// Dev-server regression. Save a Studio photo at a desktop 16:10 aspect,
// which exceeds the animation budget before the shorter edge reaches 2400.
import {strict as assert} from 'node:assert'
import {mkdir} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

process.env.SILENT='1'
process.env.OPTICS='ultra'
const target='checks/webgpu/photos'
await mkdir(target,{recursive:true})
const {p,browser,base,errors}=await pilot({width:960,height:600,quality:'high',local:!process.env.TEST_BASE})
const log=(...a)=>console.log(new Date().toISOString().slice(11,19),...a)
const deep=process.argv[2]||'andromeda'
const vehicle=process.argv[3]||'aurora'
const subject=encodeURIComponent(vehicle)+'-'+encodeURIComponent(deep)
try{
 p.setDefaultTimeout(360000)
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame,proto=HTMLCanvasElement.prototype,original=proto.getContext
  window.requestAnimationFrame=f=>f.name==='animate'?0:raf(f)
  window.testContexts=[]
  proto.getContext=function(id,...args){
   const context=original.call(this,id,...args)
   if(context&&['webgl','webgl2','webgpu'].includes(id))window.testContexts.push(id)
   return context
  }
 })
 log('Opening Studio',vehicle,deep)
 await p.goto(base+'?renderer=webgpu&deep='+encodeURIComponent(deep)+'&vehicle='+encodeURIComponent(vehicle),{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:200})
 const requested=await p.evaluate(async()=>{
  const studio=controls.exp.studio
  studio.open(false)
  const click=name=>document.querySelector('[data-film="'+name+'"]').click()
  click('deep-vista')
  click('size')
  const draw=()=>{studio.dirty=true;studio.frame(0)}
  await view.optics.warm(draw,190000)
  if(!view.optics.native)throw Error('Studio did not start in WebGPU')
  await view.optics.extra.device.queue.onSubmittedWorkDone()
  const toBlob=HTMLCanvasElement.prototype.toBlob
  HTMLCanvasElement.prototype.toBlob=function(cb,...args){
   window.lastExport={width:this.width,height:this.height,canvas:this.id,status:view.optics.status,submitted:!view.optics.holdingFrame,
    integrating:!!view.optics.extra?.film.photo,sky:[view.optics.extra?.film.sky.width,view.optics.extra?.film.sky.height],contexts:window.testContexts.slice()}
   return toBlob.call(this,cb,...args)
  }
  window.testContexts.length=0
  return document.querySelector('[data-film=size]').title
 })
 log(requested)
 assert.match(requested,/3840 × 2400/)
 await p.screenshot({path:target+'/'+subject+'-framing.png'})
 await p.locator('[data-film=photo]').click()
 await p.waitForFunction(()=>!controls.exp.studio.capture.busy,null,{polling:400})
 const result=await p.evaluate(()=>({frame:window.lastExport,label:document.querySelector('#film-spec').textContent,
  released:!view.optics.extra?.film.photo&&!view.optics.extra?.film.textures.length,
  fault:document.querySelector('#film-message').textContent,restored:[view.optics.canvas.width,view.optics.canvas.height]}))
 log(result)
 assert.ok(result.frame,'No photo saved')
 assert.ok(result.released,'Large photo attachments survived export')
 assert.equal(result.frame.canvas,'optical-image')
 assert.deepEqual(result.frame.sky,[3840,2400])
 assert.ok(result.frame.submitted)
 assert.ok(result.frame.integrating,'Large desktop still missed the subpixel exposure pass')
 assert.ok(!result.frame.contexts.some(c=>/^webgl/.test(c)))
 assert.deepEqual(result.restored,[960,600])
 assert.match(result.label,/3840 × 2400/)
 const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#film-download').click()])
 const path=target+'/'+subject+'.png'
 await download.saveAs(path)
 const {width,height,format}=await sharp(path).metadata()
 assert.deepEqual([width,height,format],[3840,2400,'png'])
 const {channels}=await sharp(path).stats()
 assert.ok(channels.slice(0,3).every(c=>c.max>120&&c.stdev>3))
 await p.evaluate(async()=>{
  const studio=controls.exp.studio
  studio.close()
  await view.optics.warm(()=>view.draw(flight,0),200000)
  if(!view.optics.native||view.optics.output.width!==960||view.optics.output.height!==600)throw Error('Failed to restore native viewport')
 })
 assert.deepEqual(errors,[])
 log('Saved',path)
}finally{await browser.close()}
