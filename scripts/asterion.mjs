// Restore the opening Earth rendezvous of scripts/free-flight-film.mjs.
// Run from the project directory with Vite serving /space/ on port 5178.
//   node scripts/asterion.mjs stills  (4K stills and six motion samples)
//   node scripts/asterion.mjs loop    (eight-second silent film, resumable)
//   node scripts/asterion.mjs encode  (re-encode without drawing any frames)
//   node scripts/asterion.mjs verify  (check source seam, video, and playback)
// Requires Chromium for Playwright. Encoding requires ffmpeg with libx264,
// audio disabled, and ffprobe. Defaults are STILL_WIDTH=3840 and LOOP_WIDTH=1600.
// All images are native Perilune renders. No compositing, warps, or video input.
// Output goes to checks/promo-art/. Remove orbit-WIDTH before a new camera pass.
import assert from 'node:assert/strict'
import {mkdir,readFile,rename,writeFile,stat,mkdtemp,rm} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import sharp from 'sharp'
const {pilot}=await import(pathToFileURL(resolve('scripts/browser.mjs')))
const root=resolve('checks/promo-art')+'/'
const fps=24,total=192,id=n=>String(n).padStart(3,'0')
const mode=process.argv[2]||'stills',w0=+(process.env.STILL_WIDTH||3840)
const width=+(process.env.LOOP_WIDTH||1600),height=width*9/16
// Keep warm-up samples separate. Switching from 4K to the smaller canvas
// can move auto exposure by a single channel step on some renderers.
const reel=root+(mode==='stills'?'bench-':'orbit-')+width
const movie=root+'asterion-loop-'+width+'.mp4'
const budget=7000000
assert.ok(['stills','loop','encode','verify'].includes(mode),'Choose stills, loop, encode, or verify')
assert.ok([w0,width].every(w=>w>=640&&w<=4096&&w%32===0),'Use a 16:9 size with even height')
const started=Date.now(),elapsed=()=>((Date.now()-started)/1000).toFixed(2)+'s'
await mkdir(reel,{recursive:true})
async function scene(){
 process.env.SILENT='1'
 process.env.OPTICS='ultra'
 const {p,browser,base,errors}=await pilot({width,height,local:true,quality:'high'})
 try{
  await p.routeWebSocket(/^ws:\/\/127\.0\.0\.1:5178/,()=>{})
  await p.addInitScript(()=>{
   const raf=requestAnimationFrame
   window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
  })
  p.setDefaultTimeout(360000)
  await p.emulateMedia({reducedMotion:'no-preference'})
  console.log('Start',mode,elapsed())
  await p.goto(base+'?renderer=webgpu&quality=high&vehicle=pl01&start=earth',{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>window.view?.ready&&!document.getElementById('boot'))
  console.log('WebGPU ready',elapsed())
  await p.evaluate(async({fps,total})=>{
   const {handover}=await import('/space/src/expedition/port-service.ts')
   const f=flight,rig=view.rig,o=view.optics,dt=1/fps
   if(!hud.clean)hud.toggle()
   f.reset('earth','pl01')
   handover(f,'asterion')
   for(let i=0;i<16;i++)f.advance(.25)
   if(f.handover?.other.vehicle!=='asterion')throw Error('Missing inbound Asterion')
   rig.change('chase')
   let lastWidth=0,fresh=true
   // The game clock is fixed for the camera orbit. A closed camera curve
   // gives smooth position and velocity at the join without reversing time.
   window.renderPlate=async({n,w,shift,loop})=>{
    const h=w*9/16
    if(lastWidth!==w){
     view.size(w,h,1)
     rig.camera.aspect=w/h
     lastWidth=w
    }
    const a=loop?2*Math.PI*(n%total)/total:0,s=Math.sin(a),z=1-Math.cos(a)
    const fov=39,yaw=-.73-.061*s,pitch=-.24-.017*z,roll=-.15+.008*s
    const span=97-3.1*z,x=-.02,y=-.06
    const offset=f.handover.offset.clone().applyQuaternion(f.s.q)
    view.cameraEffect=cam=>{
     const range=span/Math.tan(fov*Math.PI/360)
     cam.quaternion.copy(f.s.q)
     cam.rotateY(yaw);cam.rotateX(pitch);cam.rotateZ(roll)
     cam.position.set(-x*span*cam.aspect,-y*span,range).applyQuaternion(cam.quaternion)
     cam.position.addScaledVector(offset,.55)
     // Translate the camera along its own X axis to give the right edge
     // more room. Preserve the lens angle and leave Earth unaltered.
     const depth=range-.45*offset.clone().applyQuaternion(cam.quaternion.clone().invert()).z
     cam.translateX(2*depth*Math.tan(fov*Math.PI/360)*cam.aspect*shift)
     cam.near=range*.022;cam.fov=fov
     cam.updateProjectionMatrix();cam.updateMatrixWorld()
    }
    view.cameraEffect(rig.camera)
    const draw=step=>{
     const prior=o.frames
     view.draw(f,step)
     return o.frames>prior&&o.native&&!o.waitingForFrame
    }
    let complete=draw(fresh?dt:0)
    fresh=false
    for(let i=0;i<12&&!complete;i++){
     await o.warm(()=>view.draw(f,0),240000)
     complete=draw(0)
     if(!complete)await new Promise(resolve=>setTimeout(resolve,75))
    }
    if(!complete||o.output.width!==w||o.output.height!==h)throw Error('Output '+o.output.width+'x'+o.output.height+' '+o.status)
    const centre=offset.clone().project(rig.camera)
    return {image:o.output.toDataURL('image/png').split(',')[1],native:o.native,width:w,height:h,index:n,time:f.time,body:f.s.primary,ship:f.handover.other.vehicle,
     x:(1+centre.x)/2,y:(1-centre.y)/2,range:f.handover.range,fov,yaw,pitch,roll,span,shift}
   }
  },{fps,total})
  const shot=async(file,w,shift,n=0,loop=false)=>{
   const tick=Date.now()
   if(mode==='loop')try{
    const prev=JSON.parse(await readFile(file+'.json'))
    const saved=await stat(file)
    if(saved.size>50000&&prev.native&&prev.width===w&&prev.index===n&&prev.shift===shift)return
   }catch{}
   const {image,...data}=await p.evaluate(params=>window.renderPlate(params),{n,w,shift,loop})
   const bytes=Buffer.from(image,'base64')
   assert.equal(data.native,true)
   assert.equal(data.ship,'asterion')
   assert.ok(bytes.length>50000)
   await writeFile(file+'.part',bytes)
   await rename(file+'.part',file)
   await writeFile(file+'.json',JSON.stringify(data,null,1))
   console.log(elapsed(),file.slice(root.length),'x',data.x.toFixed(4),'y',data.y.toFixed(4),'size',bytes.length,'render',((Date.now()-tick)/1000).toFixed(3))
  }
  if(mode==='stills'){
   await shot(root+'asterion-'+w0+'.png',w0,0)
   await shot(root+'asterion-space-'+w0+'.png',w0,.06)
  }
  // Warm the same field of view and detail level before the first retained
  // frame, including on resumption. Keep the final duplicate for verification.
  if(mode==='loop')await p.evaluate(w=>window.renderPlate({n:0,w,shift:0,loop:true}).then(()=>{}),width)
  const frames=mode==='loop'?Array.from({length:total+1},(_,i)=>i):[0,48,96,144,191,192]
  for(const i of frames)await shot(reel+'/'+id(i)+'.png',width,0,i,true)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
async function checkFrames(){
 const pixels=i=>sharp(reel+'/'+id(i)+'.png').removeAlpha().raw().toBuffer()
 assert.ok((await pixels(0)).equals(await pixels(total)),'The end of the camera orbit must match its start')
 for(let i=0;i<=total;i++){
  const entry=JSON.parse(await readFile(reel+'/'+id(i)+'.png.json'))
  assert.ok(entry.native&&entry.width===width&&entry.height===height&&entry.index===i&&entry.ship==='asterion'&&entry.body==='earth'&&entry.shift===0)
 }
}
async function encode(){
 // Exclude the duplicate test frame at t=8s. The player supplies it by looping.
 const args=['-hide_banner','-v','error','-y','-framerate',String(fps),'-threads','2','-i',reel+'/%03d.png','-frames:v',String(total),'-an','-sn',
  '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
  '-c:v','libx264','-preset','slow','-threads','2','-map_metadata','-1']
 const render=(...extra)=>execFileSync('ffmpeg',[...args,...extra],{stdio:'inherit'})
 const tmp=await mkdtemp(root+'h264-')
 try{
  const file=tmp+'/orbit.mp4',out=['-movflags','+faststart',file]
  render('-crf','16.5',...out)
  if((await stat(file)).size>budget){
   // If the high-detail sky exceeds the page budget, distribute bits across
   // the entire camera move instead of setting a hard per-frame ceiling.
   const rate=['-b:v','6450k','-passlogfile',tmp+'/bitrate']
   render(...rate,'-pass','1','-f','null','-')
   render(...rate,'-pass','2',...out)
  }
  await verify(file)
  await rename(file,movie)
  console.log('Saved',movie)
 }finally{await rm(tmp,{recursive:true,force:true})}
}
async function verify(file){
 const {streams}=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_streams',file]))
 const [v]=streams
 assert.ok(streams.length===1&&v.codec_name==='h264'&&v.pix_fmt==='yuv420p'&&v.width===width&&v.height===height)
 assert.ok(v.avg_frame_rate===fps+'/1'&&+v.nb_frames===total&&+v.duration===total/fps)
 const bytes=await readFile(file)
 assert.ok(bytes.indexOf('moov')>0&&bytes.indexOf('moov')<bytes.indexOf('mdat'),'Movie index must precede video data')
 assert.ok(bytes.length<budget,'Over the 7 MB page budget')
 // Decode every frame and compare consecutive tones, including the wrap.
 // A zero span would be a repeated frame. At the join, expect the step to
 // be comparable to the neighbours on both sides of the camera curve.
 const pixels=320*180
 const data=execFileSync('ffmpeg',['-v','error','-threads','2','-i',file,'-an','-vf','scale=320:180:flags=area,format=gray','-f','rawvideo','-'],{maxBuffer:pixels*(total+1)})
 assert.equal(data.length,pixels*total)
 const step=Array.from({length:total},(_,i)=>{
  const a=i*pixels,b=(i+1)%total*pixels
  let sum=0
  for(let j=0;j<pixels;j++)sum+=Math.abs(data[a+j]-data[b+j])
  return sum/pixels
 })
 assert.ok(Math.min(...step)>0,'A frame is duplicated')
 const seam=step.at(-1),near=(step[0]+step.at(-2))/2
 assert.ok(seam<near*1.65&&seam>near*.55,'The playback join is discontinuous')
 console.log('Verified silent H.264 faststart',width,height,fps+' fps',bytes.length,'bytes','join vs nearby step',seam.toFixed(3),near.toFixed(3))
}
if(mode==='stills'||mode==='loop')await scene()
if(mode!=='stills'){
 await checkFrames()
 if(mode==='verify')await verify(movie)
 else await encode()
}
