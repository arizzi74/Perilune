// PL-01 ignition and guided entry over Earth. Run with Vite on port 5178.
// node scripts/lesson-burn.mjs preview      640×360 framing samples
// node scripts/lesson-burn.mjs              1280×720 silent H.264
// RESUME=1 node scripts/lesson-burn.mjs     continue an interrupted take
import {studio} from './studio.mjs'
import {encodeCapture} from './encode-capture.mjs'
import {mkdir,writeFile,rename,stat} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
import {existsSync} from 'node:fs'
import {homedir} from 'node:os'
import {fileURLToPath} from 'node:url'

const local=homedir()+'/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux-arm64/chrome-headless-shell'
if(!process.env.CHROMIUM&&existsSync(local))process.env.CHROMIUM=local
process.env.SILENT='1'
const root=fileURLToPath(new URL('../checks/environment/burn/movie/',import.meta.url))
const preview=process.argv.includes('preview'),resolution=process.env.FULL||!preview?1280:640
const width=resolution,height=width*9/16,fps=24,total=132,cut=88
const folder=root+(preview?'preview':'frames')
const jobs=process.env.FRAMES?.split(',').map(Number)||(preview?[0,22,44,68,85,86,87,88,110,126,131]:Array.from({length:total},(_,i)=>i))
await mkdir(folder,{recursive:true})
const {p,browser,errors}=await studio({width,height,quality:'high'})
const log=[],t=Date.now()
try{
 const initial=await p.evaluate(async ({fps,total,cut})=>{
  const [math,{startBurn},{initialOrder}]=await Promise.all([import('/space/src/sim/math.ts'),import('/space/src/sim/burn.ts'),import('/space/src/expedition/burn/inputs.ts')])
  const {Q,RAD,orient,v,up,right}=math
  const {flight:f,view:g}=window
  f.reset('earth','pl01')
  const cmd=initialOrder(f,'entry')
  const message=startBurn(f,cmd)
  if(message)throw Error(message)
  const plan=f.guidance.burnPlan
  f.pending={mode:'entry',target:'earth',km:f.d.b.orbit/1000,vehicle:'pl01'}
  g.optics.mode='cinema';g.quality='high';g.rig.change('chase')
  g.maps.focus('earth','high')
  await g.maps.prepareClouds()
  const tick=1/fps
  let at=0,k=0
  g.cameraEffect=cam=>{
   const coast=k>=cut
   const x=coast?(k-cut)/(total-cut-1):k/(cut-1)
   const {s,d}=f
   const lerp=(a,b)=>a+(b-a)*x
   const az=coast?lerp(.74,.62):lerp(1.38,.88)
   const elev=coast?lerp(-.355,-.425):lerp(-.325,-.395)
   const fov=coast?lerp(62,55):lerp(37,43)
   const roll=coast?lerp(.07,.22):lerp(-.26,-.09)
   const px=coast?lerp(.705,.72):lerp(.423,.362)
   const py=coast?lerp(.368,.428):lerp(.41,.44)
   const dist=coast?lerp(75,90):lerp(57,27)
   const hw=Math.tan(fov*RAD*.5)
   const F=v(Math.sin(az)*Math.cos(elev),Math.sin(elev),-Math.cos(az)*Math.cos(elev)).applyQuaternion(s.q)
   const q=orient(F,d.n).multiply(new Q().setFromAxisAngle(v(0,0,1),roll))
   const offset=F.clone().addScaledVector(right(q),hw*16/9*(2*px-1)).addScaledVector(up(q),hw*(1-2*py)).multiplyScalar(-dist)
   cam.position.copy(offset)
   cam.quaternion.copy(q);cam.near=.15;cam.far=350000
   cam.fov=fov;cam.updateProjectionMatrix();cam.updateMatrixWorld()
  }
  window.frame=(index,write)=>{
   k=index
   // Start just before ignition. At frame 88 cut from the close engine
   // view to a wider angle over the terminator. The intervening coast is
   // advanced continuously at the entry controller's chosen time rate.
   const n=k<cut?114+k:269+k-cut
   if(n<at)throw Error('Reverse time')
   while(at<n){f.advance(tick);at++}
   if(f.s.destroyed||f.jump||plan.phase==='failed')throw Error('Invalid flight')
   const metadata={index:k,step:at,epoch:f.time,throttle:f.s.burn,propellant:f.s.prop,phase:plan.phase,ignition:plan.ignition,cutoff:plan.cutoff,
    stage:f.guidance?.stage,altitude:f.d.alt,solarElevation:Math.asin(f.s.relative(f.e,'sun').normalize().dot(f.d.n))/RAD}
   if(!write)return {metadata}
   g.draw(f,tick)
   const png=g.canvas.toDataURL('image/png').split(',')[1],gl=g.renderer.getContext()
   if(gl.isContextLost()||gl.getError())throw Error('WebGL failure')
   return {metadata,png}
  }
  return {cmd,width:g.canvas.width,height:g.canvas.height}
 },{fps,total,cut})
 console.log('Recording',new Date().toISOString(),initial)
 assert.deepEqual(initial.cmd,{delay:60,along:-135,radial:0,normal:0})
 assert.deepEqual([initial.width,initial.height],[width,height])
 // Avoid an abrupt resolution change at the beginning of a shot.
 await p.waitForFunction(()=>['earth','clouds','ocean'].every(key=>window.view.maps.values[key].value.image.width>=4096))
 for(const k of jobs){
  const filename=folder+'/'+String(k).padStart(4,'0')+'.png'
  const exists=!preview&&process.env.RESUME&&(await stat(filename).catch(()=>null))?.size>30000
  const {metadata,png}=await p.evaluate(([i,save])=>window.frame(i,save),[k,!exists])
  assert.deepEqual(errors,[])
  log.push(metadata)
  if(!exists){
   const image=Buffer.from(png,'base64')
   assert.equal(image.readUInt32BE(16),width)
   assert.equal(image.readUInt32BE(20),height)
   await writeFile(filename+'.partial',image)
   await rename(filename+'.partial',filename)
  }
  if(preview||k%8===0||k===cut||k===total-1){
   console.log(k,'at',metadata.epoch.toFixed(5),metadata.phase,metadata.throttle.toFixed(2),Math.round((Date.now()-t)/100)/10+' s')
   await writeFile(folder+'/times.json',JSON.stringify(log,null,2))
  }
 }
 if(!preview&&jobs.length===total){
  assert.equal(log.at(-1).ignition,60)
  assert.ok(Math.abs(log.at(-1).cutoff-65.56245963879)<1e-5)
  assert.equal(log.findIndex(frame=>frame.throttle>0),20)
  assert.equal(log.findIndex(frame=>frame.phase==='complete'),86)
  assert.ok(log.at(-1).stage==='interface')
 }
}finally{await browser.close()}
if(!preview&&jobs.length===total){
 await encodeCapture({width,height,folder,total,fps,video:root+'ignition.mp4'})
}
