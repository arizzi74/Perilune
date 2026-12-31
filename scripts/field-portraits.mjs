// Dev-server still photography. WIDTH=3840 uses the full WebGPU Studio
// sampling path. All lighting, lenses and models are those used in flight.
import {pilot} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
process.env.OPTICS='ultra'
process.env.SILENT='1'
const width=Number(process.env.WIDTH)||960,height=width*9/16,dir=process.env.QA_DIR||'checks/portraits-'+width
const selected=process.argv.slice(2)
const scenes=['asterion','enterprise','impulse','bubble','warp','bridge','survey','aurora',
 'warp-max','bubble-max','warp-helm','bubble-helm']
await mkdir(dir,{recursive:true})
const {p,browser,base,errors}=await pilot({width:960,height:540,quality:'high',local:true})
try{
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.goto(base+'?renderer=webgpu&quality=high&vehicle=enterprise',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100,timeout:240000})
 for(const name of (selected.length?selected:scenes)){
  assert.ok(scenes.includes(name))
  console.log('Starting',name,width,height)
  const data=await p.evaluate(async ({name,width,height})=>{
   const {deepPreset}=await import('/space/src/expedition/deep/model.ts')
   const {startDeep}=await import('/space/src/expedition/deep/flight.ts')
   const {flight:f,view:w}=window,r=w.rig,o=w.optics
   const max=name.endsWith('-max')||name.endsWith('-helm')
   const first=name==='bridge'||name==='survey'||name.endsWith('-helm')
   const id=['asterion','bubble','survey'].includes(name)||name.startsWith('bubble-')?'asterion':name==='aurora'?'aurora':'enterprise'
   f.reset(name==='asterion'?'saturn':'earth',id)
   if(name==='survey'||name==='bridge')startDeep(f,deepPreset(name==='survey'?'andromeda':'whirlpool'))
   if(name==='aurora')startDeep(f,deepPreset('andromeda'))
   if(name==='asterion'||name==='bubble'||name==='warp')f.setDrive(1)
   if(name==='enterprise'||name==='impulse')f.setDrive(0)
   if(max)f.setDrive(8)
   if(!['bridge','survey'].includes(name))f.setThrottle(name==='enterprise'?.67:1)
   for(let i=0;i<13;i++)f.advance(.12)
   if(max&&f.s.fieldSpeed!==299792458e6)throw Error('Did not reach maximum cruise')
   r.update(f,0)
   r.change(first?'cockpit':'chase')
   r.update(f,.5)
   r.pitch=r.first?.12:0;r.yaw=0;r.zoom=1
   w.cameraEffect=undefined
   if(!first){
    const pose={
     asterion:[-1.6,.93,-1.7,-.21,.69],enterprise:[1.1,1.31,-1.77,.165,.586],
     warp:[-1.8,.87,2.1,-.114,.717],bubble:[-1.67,.67,-1.72,-.16,.71],
     'warp-max':[-1.88,1.05,1.4,-.17,.73],'bubble-max':[1.48,.61,-1.84,.20,.72],
     impulse:[-1.38,.67,1.23,.12,.559],aurora:[-1.15,.85,1.64,.15,.525]
    }[name]
    w.cameraEffect=cam=>{
     const [x,y,z,roll,span]=pose
     const aim=f.s.p.clone().set(0,0,0)
     const distance=f.s.spec.length*span/Math.tan(cam.fov*Math.PI/360)
     cam.position.set(x,y,z).setLength(distance).applyQuaternion(f.s.q)
     cam.up.set(0,1,0).applyQuaternion(f.s.q)
     cam.lookAt(aim)
     cam.rotateZ(roll);cam.near=.066*distance
     cam.updateProjectionMatrix();cam.updateMatrixWorld()
    }
   }
   const frame=()=>{
    w.size(width,height,1);r.camera.aspect=width/height
    o.photograph=width>=1920
    try{w.draw(f,.45)}finally{o.photograph=false}
   }
   await o.warm(frame,240000)
   if(!o.native||o.holdingFrame)throw Error('Missing native image '+o.status)
   const png=o.output.toDataURL('image/png').split(',')[1]
   await o.extra.device.queue.onSubmittedWorkDone()
   return png
  },{name,width,height})
  const png=Buffer.from(data,'base64')
  const stat=await sharp(png).metadata()
  assert.deepEqual([stat.width,stat.height],[width,height])
  await writeFile(dir+'/'+name+'.png',png)
  console.log(name,png.length,'bytes')
  await p.evaluate(()=>{view.optics.releasePhoto()})
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
