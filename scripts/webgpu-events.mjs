import { strict as assert } from 'node:assert'
import { mkdirSync,writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { pilot } from './browser.mjs'

process.env.OPTICS='ultra'
process.env.SILENT='1'
const output='checks/native-compiler'
mkdirSync(output,{recursive:true})
const scenes=process.argv.slice(2)
if(!scenes.length)scenes.push('orion','eclipse','flare','67p')
const {p,browser,base,errors}=await pilot({local:!process.env.TEST_BASE,width:480,height:320,quality:'low'})
try{
 await p.addInitScript(()=>{
  window.contextRequests=[]
  const getContext=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(...args){
   if(['webgpu','webgl','webgl2','experimental-webgl'].includes(args[0])){
    window.contextRequests.push({type:args[0],canvas:this.id||this.className})
   }
   return getContext.apply(this,args)
  }
  const raf=window.requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.goto(base+'?renderer=webgpu&start=earth',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&window.view.optics.ultraReady,null,{timeout:180000,polling:150})
 for(const id of scenes){
  await p.evaluate(id=>{
   document.querySelector('.ev-frame .instrument-image')?.style.setProperty('display','none')
   controls.action('events/'+id)
  },id)
  await p.waitForFunction(id=>{
   const events=controls.events
   if(window.contextRequests.some(request=>request.type!=='webgpu'))return true
   events.frame(.018)
   const image=document.querySelector('.ev-frame .instrument-image')
   return events.selected?.id===id&&image?.dataset.renderer==='webgpu'&&image.style.display==='block'&&
    (id!=='67p'||!!events.stage?.encounters?.nucleus)
  },id,{timeout:80000,polling:140})
  const result=await p.evaluate(()=>{
   const events=controls.events
   events.dirty=true
   events.frame(.018)
   const image=document.querySelector('.ev-frame .instrument-image')
   return {id:events.selected?.id,alignment:!!events.selected?.alignment,
    native:events.stage?.renderer.native,visible:image?.dataset.renderer==='webgpu'&&image.style.display==='block',
    comet:!!events.stage?.encounters?.nucleus,contexts:window.contextRequests,png:image?.toDataURL()}
  })
  assert.deepEqual(result.contexts.filter(request=>request.type!=='webgpu'),[],id+' used WebGL')
  assert.equal(result.id,id)
  assert.ok(result.visible&&result.native,id+' did not display the WebGPU instrument')
  if(id==='eclipse'||id==='occultation')assert.ok(result.alignment)
  if(id==='67p')assert.ok(result.comet)
  const data=Buffer.from(result.png.split(',')[1],'base64')
  const {channels}=await sharp(data).stats()
  assert.ok(channels.slice(0,3).some(c=>c.stdev>3),id+' was visually empty')
  if(['orion','eclipse','67p'].includes(id))writeFileSync(output+'/event-'+id+'.png',data)
  console.log(id,channels.slice(0,3).map(c=>c.mean.toFixed(1)),'native')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
