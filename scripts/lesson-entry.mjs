// PL-01 Earth entry, from the actual 420 km parking orbit. Uses Chromium,
// Vite on port 5178, ffmpeg and ffprobe. Run from the project root.
// node scripts/lesson-entry.mjs preview
// RESUME=1 node scripts/lesson-entry.mjs
// TAKES="streak peak" restricts either operation to named shots.
// RESUME skips complete takes, replaying the full physics timeline.
// Only the simulator's canvas is captured. No sound or interface layers.
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import {studio} from './studio.mjs'
import {encodeCapture} from './encode-capture.mjs'
const width=1280,height=720,fps=24,root=path.resolve('checks/surface/probe/movie')
// Start is an index on the continuous 24 Hz playback clock. Camera keys
// give heading, elevation, range, rise, side shift, FOV, roll and lead.
const shots={
 entry:{at:706,length:48,ev:.6,a:[60,14,54,0,0,46,-7,-1],b:[77,11,45,0,0,44,-4,-1]},
 streak:{at:942,length:72,ev:-.55,a:[136,14,61,0,0,40,9,-7],b:[112,10,49,0,0,42,4,-7]},
 peak:{at:1114,length:60,ev:-.55,a:[68,8,35,0,0,44,-7,-3],b:[51,-2,32,0,0,43,-4,-3]},
 open:{at:1754,length:48,ev:1.15,a:[44,6,109,29,0,50,0,0],b:[53,13,121,32,0,50,0,0]},
 float:{at:2088,length:72,ev:1.2,a:[101,22,134,31,1,44,0,0],b:[114,30,129,34,1,44,0,0]},
 splash:{at:2485,length:72,ev:1.15,a:[-37,10,42,-1.6,-1.7,45,0,0],b:[-22,7,37,-1.9,-1.6,45,0,0]}
}
const picks={entry:24,peak:30,float:36,splash:62}
const requested=process.env.TAKES?.trim().split(/\s+/)??Object.keys(shots)
for(const name of requested)assert.ok(Object.hasOwn(shots,name),'Unknown shot '+name)
const takes=Object.keys(shots).filter(name=>requested.includes(name))
const preview=process.argv.includes('preview'),quick=process.argv.includes('quick')
await fs.mkdir(path.join(root,'stills'),{recursive:true})
process.env.SILENT='1'
const quality=process.env.QUALITY||'auto'
const {browser,p,errors}=await studio({width,height,quality})
p.setDefaultTimeout(155000)
try{
 await p.evaluate(async ({shots,fps,quality})=>{
  const {startBurn}=await import('/space/src/sim/burn.ts')
  const {initialOrder}=await import('/space/src/expedition/burn/inputs.ts')
  const {v,tangent,cross,orient,RAD}=await import('/space/src/sim/math.ts')
  const {view,flight:f}=window,dt=1/fps
  view.quality=quality;view.tilesAllowed=false
  view.optics.mode='cinema';view.optics.glow=true;view.optics.metering=true
  f.reset('earth','pl01')
  const order=initialOrder(f,'entry')
  if(order.delay!==60||order.along!==-135||order.normal||order.radial)throw Error('Incorrect tutorial burn')
  const why=startBurn(f,order)
  if(why)throw Error(why)
  f.pending={mode:'entry',target:'earth',km:420,vehicle:'pl01'}
  const plan=f.guidance.burnPlan
  view.rig.change('chase')
  view.maps.focus('earth',view.quality)
  // This route finishes over the open Pacific. Let the flight decide
  // whether to request any terrain, as it does for the practice links.
  await view.maps.prepareClouds()
  let mode=0,index=-1,pose,shotName
  const checkpoints={}
  window.readEntry=()=>({
   order,checkpoints,optics:view.optics.status,quality:view.quality,
   hottest:f.record.hottest&&{mission:f.record.start+f.record.hottest.t,flux:f.record.hottest.heat},
   heaviest:f.record.heaviest&&{mission:f.record.start+f.record.heaviest.t,load:f.record.heaviest.load}
  })
  const state=()=>({
   index,mission:f.elapsed,clock:f.clock,altitude:f.d.alt,clearance:f.d.height,airspeed:f.d.airspeed,
   heat:f.s.heat,load:f.s.load,canopy:f.s.chuteStage,spread:f.s.chute,thrust:f.s.burn,water:f.d.water,
   rate:f.actualRate,stage:f.guidance?.stage??f.result,contact:f.s.onGround
  })
  const advance=()=>{
   // At the normal 25× descent rate the fabric fills in a handful of
   // frames. Use the same 5× control available on the flight deck.
   if(!mode&&f.d.height<3650){f.setRate(5);mode=1}
   if(mode===1&&f.d.height<2540){f.setTimeAuto();mode=2}
   f.advance(dt);++index
   if(f.s.destroyed||f.d.id!=='earth')throw Error('Flight lost '+f.s.destroyed)
   if(!checkpoints.cutoff&&plan.phase==='complete'){
    if(f.guidance?.mode!=='entry'||f.pending||Math.abs(plan.delivered-135)>.001)throw Error('Handoff failed')
    checkpoints.cutoff={...state(),ignition:plan.ignition,cutoff:plan.cutoff,delivered:plan.delivered}
   }
   if(!checkpoints.interface&&f.d.alt<125e3)checkpoints.interface=state()
   if(!checkpoints.peak||f.s.heat>checkpoints.peak.heat)checkpoints.peak=state()
   if(!checkpoints.drogues&&f.s.chuteStage===1)checkpoints.drogues=state()
   if(!checkpoints.mains&&f.s.chuteStage===2)checkpoints.mains=state()
   if(!checkpoints.landing&&f.guidance?.stage==='touchdown')checkpoints.landing=state()
   if(!checkpoints.contact&&f.s.onGround){
    if(f.result!=='Ocean splashdown'||f.lastContact>1)throw Error('Expected ocean splashdown')
    checkpoints.contact={...state(),contactSpeed:f.lastContact}
   }
   view.sky.weather.update(f,view.sky.weatherRate)
   if(f.d.height<30000){
    view.ground.update(f,view.maps.tileFiltering);view.plume.update(f)
    if(f.s.chuteStage)view.ship.recovery.update(f)
   }
  }
  // Ship-relative movie camera. Angles in degrees, range and offsets
  // in metres. Earth entry uses the horizontal velocity as its azimuth
  // reference. Parachute and splashdown shots use the local east axis.
  view.cameraEffect=cam=>{
   const [az,elev,range,up,pan,fov,roll,along]=pose
   const {d}=f,axis=d.alt>30e3?tangent(d.flow,d.n):d.east
   const flat=axis.clone().multiplyScalar(Math.cos(az*RAD)).addScaledVector(cross(axis,d.n),Math.sin(az*RAD))
   const dir=flat.multiplyScalar(Math.cos(elev*RAD)).addScaledVector(d.n,-Math.sin(elev*RAD))
   const right=cross(dir,d.n).normalize()
   cam.position.copy(dir).multiplyScalar(-range).addScaledVector(d.n,up).addScaledVector(right,pan).addScaledVector(axis,along)
   cam.quaternion.copy(orient(dir,d.n));cam.rotateZ(roll*RAD)
   cam.fov=fov;cam.near=.12;cam.far=230000
   cam.updateProjectionMatrix();cam.updateMatrixWorld()
  }
  window.frameEntry=({name,k,draw})=>{
   const shot=shots[name],target=shot.at+k
   if(target<index)throw Error('Capture order must be monotonic')
   while(index<target)advance()
   // The final camera comes to rest with the floating lander.
   const u=name==='splash'?1-(1-Math.min(1,k/39))**2:k/(shot.length-1)
   pose=shot.a.map((x,i)=>x+(shot.b[i]-x)*u)
   view.optics.ev=shot.ev
   if(!draw)return {state:state()}
   if(shotName!==name&&view.optics.film)view.optics.film.start=-1
   shotName=name
   view.draw(f,dt)
   const canvas=view.canvas,gl=view.renderer.getContext()
   if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('WebGL capture failed')
   return {image:canvas.toDataURL('image/png').split(',')[1],w:canvas.width,h:canvas.height,state:state()}
  }
 },{shots,fps,quality})
 await p.waitForFunction(()=>['earth','clouds','ocean'].every(k=>view.maps.values[k].value.image?.width>=2048))
 console.log('Prepared',await p.evaluate(()=>window.readEntry()))
 const start=Date.now(),manifest={width,height,fps,codec:'H.264',silent:true,
  engine:process.env.TEST_ENGINE||'chromium',
  units:'Mission seconds since PL-01 Earth orbit start, SI measurements. Local frame indices count from zero.',
  shots:{},flight:{}}
 for(const name of takes){
  const shot=shots[name],count=shot.length
  const folder=path.join(root,preview?'samples':name+'-frames')
  await fs.mkdir(folder,{recursive:true})
  const timeline=[]
  const fileAt=k=>path.join(folder,(preview?name+'-':'')+String(k).padStart(4,'0')+'.png')
  // Re-render a partially completed take from the start to preserve its
  // camera metering history exactly across an interrupted recording.
  const recorded=process.env.RESUME==='1'&&!preview&&(await Promise.all(
   Array.from({length:count},(_,i)=>fs.stat(fileAt(i)).then(s=>s.size>0,()=>false)))).every(Boolean)
  for(let k=0;k<count;k++){
   if(preview&&!(quick?[Math.floor(count/2)]:[0,Math.floor(count/2),count-1]).includes(k))continue
   const file=fileAt(k)
   const r=await p.evaluate(args=>window.frameEntry(args),{name,k,draw:!recorded})
   assert.deepEqual(errors,[])
   timeline.push(r.state)
   if(!recorded){
    assert.deepEqual([r.w,r.h],[width,height])
    const image=Buffer.from(r.image,'base64')
    if(preview||k%24===0){
     const {channels}=await sharp(image).resize(180,102).stats()
     assert.ok(channels.slice(0,3).some(c=>c.stdev>3&&c.mean<245),name+' frame '+k)
    }
    await fs.writeFile(file+'.part',image);await fs.rename(file+'.part',file)
   }
   if(preview||k%12===0||k===count-1)console.log(name,k,'of',count,r.state.mission.toFixed(2),r.state.stage,Math.round(r.state.clearance),Math.round(r.state.heat),Math.round((Date.now()-start)/100)/10+'s')
  }
  manifest.shots[name]={file:name+'.mp4',duration:count/fps,frames:count,first:timeline[0],last:timeline.at(-1)}
  if(!preview){
   await fs.writeFile(path.join(folder,'timeline.json'),JSON.stringify(timeline,null,1))
   if(Object.hasOwn(picks,name)){
    const still='stills/'+name+'.png'
    await fs.copyFile(fileAt(picks[name]),path.join(root,still))
    manifest.shots[name].still={frame:picks[name],file:still}
   }
  }
  manifest.flight=await p.evaluate(()=>window.readEntry())
  for(const [event,data] of Object.entries(manifest.flight.checkpoints)){
   const local=data.index-shot.at
   if(local>=0&&local<count)manifest.shots[name][event]={frame:local,time:local/fps,mission:data.mission}
  }
  if(!preview&&name==='splash'){
   const i=timeline.findIndex(x=>x.contact)
   assert.ok(i>0&&count-i>=fps&&timeline.slice(i).every(x=>x.contact&&x.water&&x.airspeed<.01))
   assert.equal(await p.evaluate(()=>view.ground.requested),false,'Pacific approach requested rock textures')
  }
  if(!preview)await encodeCapture({width,height,fps,total:count,folder,video:path.join(root,name+'.mp4')})
  await fs.writeFile(path.join(root,preview?'preview.json':'manifest.json'),JSON.stringify(manifest,null,1))
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
