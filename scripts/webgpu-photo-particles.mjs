// Dev-server integration check. A powered pass through Saturn's A ring
// exercises both particle projections in the very same 4K exposure.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

process.env.SILENT='1'
process.env.OPTICS='ultra'
const target='checks/webgpu/photos'
await mkdir(target,{recursive:true})
const {p,browser,base,errors}=await pilot({width:800,height:450,quality:'high',local:!process.env.TEST_BASE})
const log=(...args)=>console.log(new Date().toISOString().slice(11,19),...args)
try{
 p.setDefaultTimeout(360000)
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame
  window.requestAnimationFrame=f=>f.name==='animate'?0:raf(f)
 })
 log('Opening Saturn')
 await p.goto(base+'?renderer=webgpu&start=saturn&vehicle=pl01',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:200})
 const phase=await p.evaluate(async()=>{
  const {slot}=await import('/space/src/sim/warp.ts')
  const {instruments}=await import('/space/src/sim/telemetry.ts')
  const {radialFrame,ringPole}=await import('/space/src/expedition/environment/ice.ts')
  const f=flight,g=view
  const p=slot('saturn',65000e3,f.e,f.time,0)
  f.s.place('saturn',p.p,p.u,p.q)
  f.d=instruments(f.s,f.e)
  f.paused=false
  g.rig.change('chase')
  g.rig.update(f,1)
  g.cameraEffect=cam=>{
   const {radial,east}=radialFrame(f.s.p)
   cam.position.copy(radial).multiplyScalar(36).addScaledVector(east,-21).addScaledVector(ringPole,9)
   cam.up.copy(ringPole)
   cam.lookAt(ringPole.clone().multiplyScalar(4).addScaledVector(east,-5))
   cam.updateMatrixWorld()
  }
  await g.optics.warm(()=>g.draw(f,0),200000)
  if(!g.optics.native)throw Error('Missing native Saturn')
  const gpu=g.optics.extra
  f.setThrottle(.88)
  for(let n=0;n<6;n++){
   f.advance(.05);g.draw(f,.05)
   await gpu.device.queue.onSubmittedWorkDone()
  }
  return {rings:gpu.draw.rings.active,wake:gpu.draw.wake.active,packets:gpu.draw.wake.serial,burn:f.s.burn}
 })
 log('Active emitters',phase)
 assert.ok(phase.rings&&phase.wake&&phase.packets>0)
 const [info,bytes]=await p.evaluate(async()=>{
  const g=view,o=g.optics,n=o.extra,draw=n.draw
  const frame=()=>g.draw(flight,0)
  const before=flight.time,serial=draw.wake.serial
  const offsets={rings:[],wake:[]}
  for(const name of Object.keys(offsets)){
   const effect=draw[name],original=effect.draw
   effect.draw=function(pass,samples,exposure){
    if(exposure)offsets[name].push(exposure.offset.join(','))
    return original.call(this,pass,samples,exposure)
   }
  }
  // Standalone capture. The Studio panel is closed and its own UI
  // correctly revokes captures that arrive after leaving the panel.
  const {Capture}=await import('/space/src/expedition/director/capture.ts')
  let failure
  const cap=new Capture(g,()=>{},reason=>{failure=reason})
  await cap.still(frame,3840,'Saturn')
  const file=cap.result?.file
  if(!file)throw Error(failure||'Missing Saturn photo')
  const data=await new Promise((resolve,reject)=>{
   const reader=new FileReader()
   reader.onload=()=>resolve(reader.result.split(',')[1])
   reader.onerror=reject;reader.readAsDataURL(file)
  })
  const info={offsets,seconds:flight.time-before,spawned:draw.wake.serial-serial,still:!!n.film.photo,native:o.native}
  cap.clear()
  await o.warm(frame,190000)
  if(!o.native||o.output.width!==800||o.output.height!==450)throw Error('Missing display restoration')
  return [info,data]
 })
 log('Frozen exposure',info)
 assert.equal(info.still,false)
 assert.ok(info.native)
 assert.equal(info.seconds,0)
 assert.equal(info.spawned,0)
 assert.equal(new Set(info.offsets.rings).size,8)
 assert.equal(info.offsets.rings.length,8)
 assert.deepEqual(info.offsets.rings,info.offsets.wake)
 const image=Buffer.from(bytes,'base64')
 const meta=await sharp(image).metadata()
 assert.deepEqual([meta.width,meta.height],[3840,2160])
 const path=target+'/saturn-rings.png'
 await writeFile(path,image)
 assert.deepEqual(errors,[])
 log('Saved',path)
}finally{await browser.close()}
