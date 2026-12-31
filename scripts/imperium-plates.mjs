// Photograph original landmarks in the flight renderer. The camera visits
// each local chart without a vehicle, with its normal simulation clock.
import {pilot} from './browser.mjs'
import sharp from 'sharp'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const requested=process.argv.slice(2)
const plate={
 palace:[-977,880,880,0,292,-879,36,14],
 ruins:[411,74,554,24,110,-587,36,18],
 enfeil:[384,87,587,-55,58,-425,31,9],
 arrakis:[-420,184,1210,68,227,-740,34,23.5],
 ix:[352,159,925,-45,208,-687,38,19.1],
 vernii:[-43,133,-68,61,97,-838,45,2.1],
 'vernii-lift':[0,0,0,0,0,0,54,8.94],
 caladan:[-638,87,918,-42,179,-742,35,27.2],
 giedi:[-239,324,1550,231,231,-573,39,8.4],
 salusa:[440,178,931,12,190,-510,39,13],
 kaitain:[-524,181,728,68,198,-576,39,32],
 tleilax:[237,64,664,-34,175,-680,36,19],
 richese:[-453,230,874,0,180,-586,39,22],
 wallach:[417,169,877,-80,208,-707,36,20],
 junction:[462,154,827,-70,240,-793,39,11],
 corrin:[-441,132,1008,0,254,-692,38,19],
 chapterhouse:[-96,197,492,0,151,-751,31,9.45],
 rossak:[172,134,428,-73,271,-863,39,22.34],
 poritrin:[533,164,309,-31,163,-768,37,18.75],
 ginaz:[366,111,817,-113,144,-637,37,16],
 buzzell:[-412,107,921,0,141,-649,37,21],
 lankiveil:[197,79,567,-11,106,-623,34,32],
 ecaz:[-143,478,745,-12,336,-695,40,12],
 hagal:[195,303,457,-38,220,-615,42,19],
 ven:[-56,289,635,-36,262,-691,42,13],
 arvon:[365,302,443,42,270,-890,46,15],
 krelln:[342,284,839,65,215,-673,40,17],
 tupile:[-100,206,405,0,212,-616,42,27]
}
const width=Number(process.env.W||1584),height=Number(process.env.H||890)
const native=process.env.GL!=='1',dir=process.env.OUT||'public/imperium'
if(native)process.env.OPTICS='ultra'
const {p,browser,base,errors}=await pilot({width,height,local:true,quality:'high'})
p.setDefaultTimeout(360000)
p.on('console',m=>{if(m.type()==='warning')console.warn(m.text().slice(-460))})
await mkdir(dir,{recursive:true})
try{
 await p.addInitScript(()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 for(const id of requested)assert.ok(Object.hasOwn(plate,id),'Unknown site '+id)
 const order=requested.length?[...new Set(requested)]:Object.keys(plate)
 const first=order[0]
 const start=first==='palace'||first==='ruins'?'arrakis&district='+first:first.startsWith('vernii')?'ix&vernii=city':first
 await p.goto(base+'?imperium='+start+'&descent=1&renderer='+(native?'webgpu':'webgl'),{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view&&!document.getElementById('boot'),null,{polling:100})
 console.log('Ready',width,height,native?'WebGPU':'WebGL')
 for(const id of order){
  const pose=plate[id]
  const shot=await p.evaluate(async ({id,pose,native})=>{
   const {stagePort,stageVernii}=await import('/space/src/imperium/approach.ts')
   const {orient,v}=await import('/space/src/sim/math.ts')
   const [x,y,z,lookX,lookY,lookZ,lens,when]=pose
   const f=flight,rig=view.rig,cam=rig.camera,o=view.optics
   const city=id.startsWith('vernii'),ride=id==='vernii-lift'
   if(city)stageVernii(f,'ixian',!ride)
   else if(id==='palace'||id==='ruins')stagePort(f,'arrakis','ornithopter','day',id)
   else stagePort(f,id)
   const pilot=f.port
   if(!city)pilot.p.set(x+pilot.district.x,y,z)
   if(ride)pilot.lift.step(when)
   pilot.elapsed=when
   f.e.at(f.time+when);pilot.write(f.s,f.e);pilot.measure(f)
   delete rig.update
   if(ride){
    rig.change('orbit');rig.trackingApproach=true
   }else{
    rig.change('target')
    rig.update=()=>{
     if(city)cam.position.set(x,y-pilot.p.y,z).applyQuaternion(pilot.frame)
     else cam.position.setScalar(0)
     cam.quaternion.copy(pilot.frame).multiply(orient(v(lookX-x,lookY-y,lookZ-z),v(0,1)))
     cam.fov=lens;cam.near=.3;cam.far=79000
     cam.updateProjectionMatrix();cam.updateMatrixWorld()
    }
   }
   const frame=()=>view.draw(f,0)
   if(native){
    if(city||!o.native||!o.extra.draw.surfaces.includes('imperial-ground'))await o.warm(frame,240000)
    if(!o.native)throw Error('Missing native renderer '+JSON.stringify(o.diagnostics))
   }
   frame()
   if(native&&o.waitingForFrame){await o.warm(frame,180000);frame()}
   if(native&&(!o.native||o.waitingForFrame))throw Error('Waiting for '+id)
   return {src:o.output.toDataURL('image/png').split(',')[1],native:o.native}
  },{id,pose,native})
  const bytes=Buffer.from(shot.src,'base64')
  assert.equal(shot.native,native)
  assert.ok(bytes.length>8000,id+' blank')
  const pic=sharp(bytes),stats=await pic.stats()
  assert.ok(stats.channels[1].mean>10&&stats.channels[1].stdev>6,id+' has no detail')
  if(process.env.KEEP)await writeFile(dir+'/'+id+'.png',bytes)
  await pic.webp({quality:91,effort:5}).toFile(dir+'/'+id+'.webp')
  console.log(id,bytes.length,'mean',stats.channels[1].mean.toFixed(2))
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
