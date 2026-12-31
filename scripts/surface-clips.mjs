// Fixed-step surface footage. Run from the project root with local Vite on 5178.
// node scripts/surface-clips.mjs preview
// RESUME=1 node scripts/surface-clips.mjs
// To render a subset, pass e.g. TAKES="io ocean".
// Only the simulator framebuffer is recorded. No interface, audio or overlays.
import {studio} from './studio.mjs'
import {encodeCapture} from './encode-capture.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const width=1280,height=720,fps=24,root='checks/surface/clips'
const preview=process.argv.includes('preview')
const scenes={
 enceladus:{site:'enceladus',kind:'rover',lead:7.25,seconds:5},
 io:{site:'io',lead:0,seconds:5},
 ocean:{site:'ocean',kind:'boat',lead:3.25,seconds:5},
 fissure:{site:'europa',kind:'fissure',lead:3.75,seconds:5},
 methane:{site:'mare',kind:'boat',lead:7,seconds:3}
}
const requested=process.env.TAKES?.trim().split(/\s+/)??Object.keys(scenes)
for(const name of requested)assert.ok(Object.hasOwn(scenes,name),'Unknown shot '+name)
await fs.mkdir(root,{recursive:true})
process.env.SILENT='1'
const {browser,p,errors}=await studio({width,height,quality:'high'})
p.setDefaultTimeout(155000)
try{
 await p.evaluate(async fps=>{
  const {placeSite}=await import('/space/src/expedition/sites.ts')
  const {orient,v}=await import('/space/src/sim/math.ts')
  const {Look}=await import('/space/src/expedition/eva/motion.ts')
  const {SurfaceVehicle}=await import('/space/src/expedition/surface/vehicle.ts')
  const {view,flight:f}=window,g=view.ground
  const rider=new SurfaceVehicle(g,f),suit=v(),look=new Look(),dt=1/fps
  view.tilesAllowed=false
  await view.maps.prepareClouds()
  window.openTake=({name,site,kind,lead,seconds})=>{
   rider.exit(suit)
   g.observer=undefined
   if(!placeSite(f,site,'pl01'))throw Error('Missing site '+site)
   f.paused=false;f.setRate(1);f.clock=5.3
   view.rig.update(f,dt)
   view.maps.focus(f.d.id,view.quality)
   g.update(f,view.maps.tileFiltering)
   if(kind){
    suit.copy(g.group.position).negate().applyQuaternion(g.group.quaternion.clone().invert())
    suit.x+=8.55;suit.z-=1.75
    suit.y=g.surfaceHeight(suit.x,suit.z)+1.67
    g.observer=suit
    if(!rider.deploy(kind,suit))throw Error('Cannot deploy '+kind+' at '+site)
   }
   const input={forward:kind==='fissure'?0:1,vertical:0,right:0,boost:true,brake:false}
   const last=seconds*fps-1
   let frame=-lead*fps-1
   const blend=k=>k*(.85+.15*k*(3-2*k))
   const step=()=>{
    ++frame
    const u=blend(Math.max(0,frame/last))
    if(name==='io')f.s.throttle=frame<14?0:.165
    // Let the lander clear the left of the frame, then ease up by the ice ledge.
    if(name==='enceladus')input.forward=frame<0?1:.82
    if(name==='ocean')input.right=frame<0?0:-.16*Math.sin(u*Math.PI)
    if(name==='methane')input.right=frame<0?0:-.068*Math.sin(u*Math.PI)
    f.advance(dt)
    if(name==='enceladus')look.set(.44+.22*u,.232-.023*u)
    else if(name==='ocean')look.set(.39+.52*u,.04-.12*u)
    else if(name==='methane')look.set(2.31-.04*u,.244-.056*u)
    else if(name==='fissure')look.set(.066-.115*u,-.025+.052*u)
    else look.set(0,0)
    if(kind){
     rider.drive(dt,input,look)
     if(!rider.active)throw Error('Unexpected vehicle exit')
    }
    view.rig.update(f,dt)
    if(frame>=0)view.sky.weather.update(f,view.sky.weatherRate)
    g.update(f,view.maps.tileFiltering)
    view.plume.update(f)
   }
   const eye={interior:false,overlay(){},camera(cam){
    if(kind){rider.camera(cam);return}
    const k=blend(Math.max(0,frame/last))
    // A ground-frame tracking camera follows the PL-01. The ignition, climb,
    // exhaust, terrain and all celestial motion use the live flight model.
    const [az,pitch,range,offset,fov]=[25.5-7*k,1.25+1.12*k,42+18*k,2.1+3.1*k,50]
    const b=az*Math.PI/180,t=pitch*Math.PI/180
    const dir=v(Math.cos(b)*Math.cos(t),-Math.sin(t),-Math.sin(b)*Math.cos(t))
    const side=v(Math.sin(b),0,Math.cos(b))
    cam.position.copy(dir).multiplyScalar(-range).addScaledVector(side,offset).applyQuaternion(g.group.quaternion)
    cam.quaternion.copy(g.group.quaternion).multiply(orient(dir,v(0,1,0)))
    cam.fov=fov;cam.near=.12;cam.far=230000
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
   }}
   window.exposeSurface=(target,write)=>{
    while(frame<target)step()
   if(!write)return
    view.draw(f,dt,eye)
    const canvas=view.canvas,gl=view.renderer.getContext()
    if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('WebGL capture failed')
    return {image:canvas.toDataURL('image/png').split(',')[1],w:canvas.width,h:canvas.height,
     state:kind?rider.info:f.d.height.toFixed(2)+' m · '+Math.round(100*f.s.burn)+'%'}
   }
   return [site,f.d.id,g.weatherLabel]
  }
 },fps)
 for(const name of requested){
  const scene=scenes[name],count=scene.seconds*fps
  console.log('Preparing',name,await p.evaluate(params=>window.openTake(params),{name,...scene}))
  await p.waitForFunction(()=>view.maps.high.has(flight.s.primary)&&
   (!view.ground.requested||['lunar','stone'].every(key=>view.ground.uniform[key].value.image?.complete)))
  const folder=path.join(root,name+(preview?'-samples':'-frames'))
  await fs.mkdir(folder,{recursive:true})
  const start=Date.now(),fileAt=k=>path.join(folder,String(k).padStart(4,'0')+'.png')
  const recorded=k=>fs.stat(fileAt(k)).then(s=>s.size>0,()=>false)
  for(let k=0;k<count;k++){
   if(preview&&k%Math.floor(count/4)!==0&&k!==count-1)continue
   const file=fileAt(k)
   const write=preview||!process.env.RESUME||!await recorded(k)
   const warm=!write&&k+1<count&&!await recorded(k+1)
   const shot=await p.evaluate(([k,draw])=>window.exposeSurface(k,draw),[k,write||warm])
   assert.deepEqual(errors,[])
   if(write){
    assert.deepEqual([shot.w,shot.h],[width,height])
    const image=Buffer.from(shot.image,'base64')
    if(preview||k%24===0){
     const {channels}=await sharp(image).resize(180,102).stats()
     assert.ok(channels.slice(0,3).some(c=>c.stdev>3&&c.mean<245),name+' frame '+k)
    }
    await fs.writeFile(file+'.part',image)
    await fs.rename(file+'.part',file)
   }
   if(k===0||k===count-1)await fs.copyFile(file,path.join(root,name+(k===0?'-start':'-end')+'.png'))
   if(preview||k%12===0||k===count-1)console.log(name,k,count,shot?.state,Math.round((Date.now()-start)/1000)+'s')
  }
  if(!preview){
   await encodeCapture({width,height,fps,total:count,folder,video:path.join(root,name+'.mp4')})
   if(!process.env.KEEP_FRAMES){
    for(let k=0;k<count;k++)await fs.unlink(fileAt(k))
    await fs.rmdir(folder)
   }
  }
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
