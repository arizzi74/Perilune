import {studio} from './studio.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'

// Local WebGL regression check. Fly two-second powered hops and final approaches
// at real sites. Read just the ejecta pass against black with a low horizon.
// Separate the intentional ignition/cutoff brightness change from the motion
// of the plume while powered. FRAMES=1 adds one complete scene per test.
const folder='checks/eva/plume',width=320,height=180
const cases=[['moon','eagle'],['enceladus','eagle'],['io','pl01'],['europa','starship'],
 ['mars','starship'],['titan','pl01'],['mare','pl01'],['ocean','pl01'],['earth','pl01']]
const wanted=process.argv.slice(2)
const selected=cases.filter(([id])=>!wanted.length||wanted.includes(id))
assert.ok(selected.length)
await mkdir(folder,{recursive:true})
const {browser,p,errors}=await studio({width,height,quality:'low'})
const rows=[],withScene=process.env.FRAMES==='1'
try{
 await p.evaluate(async()=>{
  const {flight:f,view:g}=window
  const {placeSite}=await import('/space/src/expedition/sites.ts')
  const {instruments}=await import('/space/src/sim/telemetry.ts')
  const {launchEagle}=await import('/space/src/expedition/fleet/sortie.ts')
  const r=g.renderer,plume=g.plume,layer=new g.scene.constructor(),cam=g.rig.camera.clone()
  r.setPixelRatio(1);r.setSize(320,180,false)
  const gl=r.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
  const pixels=new Uint8Array(w*h*4),dt=1/24
  g.optics.mode='standard'
  function read(){
   r.setRenderTarget(null);r.setClearColor(0,1);r.clear();r.render(layer,cam)
   gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
   let total=0,sky=0
   const first=Math.floor(h*.62)
   for(let j=0;j<w*h;j++){
    const k=j*4,luma=.2126*pixels[k]+.7152*pixels[k+1]+.0722*pixels[k+2]
    total+=luma
    if(j>=first*w)sky+=luma
   }
   return {luma:total/(w*h),sky:sky/((h-first)*w)}
  }
  window.plumeRun=async({id,vehicle,land,scene})=>{
   if(!placeSite(f,id,vehicle)||f.s.vehicle!==vehicle)throw Error('Missing preset '+id+' / '+vehicle)
   if(land){
    // Start the last 2.15 metres with a 0.96 m/s sink rate and continue
    // under the simulator’s gravity, atmospheric drag and gear contact.
    f.s.p.addScaledVector(f.d.n,2.15);f.s.u.addScaledVector(f.d.n,-.96)
    f.s.onGround=false;f.d=instruments(f.s,f.e)
   }else if(vehicle==='eagle')launchEagle(f)
   if(scene){
    g.maps.focus(f.d.id,g.quality)
    g.ground.update(f,1)
    const stop=performance.now()+15000
    const ready=()=>g.maps.high.has(f.d.id)&&(!g.ground.requested||
     ['lunar','stone'].every(key=>g.ground.uniform[key].value.image?.complete))
    while(!ready()&&performance.now()<stop)await new Promise(r=>setTimeout(r,65))
   }
   layer.add(plume.group)
   const range=vehicle==='starship'?55:vehicle==='eagle'?14.8:25
   const history=[]
   let frame,full
   for(let i=0;i<78;i++){
    if(!f.ap){
     const velocity=f.d.vr-f.d.surfaceRate
     const correction=land?(-.96-velocity)*1.6:1.55
     f.setThrottle((f.d.gravity+correction)/f.s.available);f.setRate(1)
    }
    f.advance(dt)
    if(f.s.destroyed)throw Error(f.s.destroyed)
    if(land&&f.s.onGround)break
    g.ground.update(f,1);plume.update(f)
    const d=f.d
    const site=d.n.clone().multiplyScalar(-d.height-d.contact)
    const side=d.east.clone().applyAxisAngle(d.n,.38)
    cam.position.copy(site).addScaledVector(side,range).addScaledVector(d.n,range*.155)
    cam.up.copy(d.n);cam.lookAt(site.clone().addScaledVector(d.n,range*.102))
    cam.fov=52;cam.aspect=w/h;cam.near=.04;cam.far=230000
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
    const sample=read()
    history.push({...sample,height:f.d.height,drive:f.s.burn})
    if(i===28){
     frame=g.canvas.toDataURL('image/jpeg',.98)
     if(scene){
      g.scene.add(plume.group)
      g.cameraEffect=lens=>{
       lens.position.copy(cam.position)
       lens.up.copy(cam.up)
       lens.lookAt(site.clone().addScaledVector(d.n,d.contact+d.height*.44))
       lens.fov=59;lens.near=.04;lens.updateProjectionMatrix();lens.updateMatrixWorld()
      }
      g.draw(f,dt)
      full=g.canvas.toDataURL('image/jpeg',.97)
      g.cameraEffect=undefined
      layer.add(plume.group)
     }
    }
    if(!land&&i===47)break
   }
   g.scene.add(plume.group)
   return {history,frame,full,water:f.d.water,down:f.s.onGround,contact:f.lastContact}
  }
 })
 for(const [id,vehicle] of selected)for(const land of [true,false]){
  const key=id+'-'+vehicle+'-'+(land?'down':'up')
  const {history,frame,full,water,down,contact}=await p.evaluate(arg=>plumeRun(arg),{id,vehicle,land,scene:withScene})
  assert.equal(down,land,key+' failed to complete')
  assert.ok(history.length>28&&history.every(s=>Number.isFinite(s.luma+s.sky+s.drive+s.height)),key+' invalid data')
  const steady=history.slice(7)
  assert.ok(steady.some(s=>s.luma>.015),key+' missing surface plume')
  const peak=k=>Math.max(...steady.slice(1).map((s,i)=>Math.abs(s[k]-steady[i][k])))
  const result={key,water,contact:land?contact:undefined,peak:peak('luma'),sky:peak('sky'),count:history.length,
    mean:steady.reduce((a,s)=>a+s.luma,0)/steady.length}
  rows.push(result)
  console.log(key,history.length,'frames, mean',result.mean.toFixed(2),'peak change',result.peak.toFixed(2),'sky',result.sky.toFixed(2))
  await writeFile(folder+'/'+key+'.json',JSON.stringify(history))
  await writeFile(folder+'/'+key+'.jpg',Buffer.from(frame.split(',')[1],'base64'))
  if(full)await writeFile(folder+'/'+key+'-scene.jpg',Buffer.from(full.split(',')[1],'base64'))
 }
 for(const suffix of withScene?['','-scene']:['']){
  const columns=Math.min(4,rows.length)
  const images=rows.map(({key},i)=>({input:folder+'/'+key+suffix+'.jpg',left:i%columns*width,top:Math.floor(i/columns)*height}))
  await sharp({create:{width:columns*width,height:Math.ceil(rows.length/columns)*height,channels:3,background:'#040810'}})
   .composite(images).jpeg({quality:95}).toFile(folder+'/contact'+suffix+'.jpg')
 }
 await writeFile(folder+'/summary.json',JSON.stringify(rows,null,1))
 assert.deepEqual(errors,[])
 assert.deepEqual(rows.filter(r=>r.peak>5||r.sky>4),[],'Unexpected large-area plume fluctuation')
}finally{await browser.close()}
