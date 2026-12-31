// Run with the local Vite server on 5178. Four shots from one Flight.
// --preview samples the same WebGPU take at low resolution.
// --resume verifies completed frames. --encode packages a finished take.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

const preview=process.argv.includes('--preview'),resume=process.argv.includes('--resume')
const root='checks/regatta/open-film',dir=root+(preview?'/blocking':'/frames')
const fps=24,warp=60,entrance=126,bore=192,count=324,rate=48000
const width=preview?704:1152,height=width*9/16
const samples=[0,30,59,60,74,87,107,125,126,150,175,191,192,209,231,263,293,323]
const picks=process.env.SAMPLES?.split(',').map(Number)??samples
const path=i=>dir+'/'+String(i).padStart(3,'0')+'.png'
const started=Date.now()
await mkdir(dir,{recursive:true})

async function capture(){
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
  await p.goto(base+'?renderer=webgpu&quality=high&vehicle=pl01&start=earth',{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>window.view?.ready&&!document.getElementById('boot'))
  console.log('WebGPU',width,height,'ready')
  await p.evaluate(async({fps,warp,entrance,bore,count,rate,width,height})=>{
   const [{handover},{B},{Sound}]=await Promise.all([
    import('/space/src/expedition/port-service.ts'),import('/space/src/sim/world.ts'),import('/space/src/ui/sound.ts')
   ])
   const f=flight,rig=view.rig,o=view.optics,dt=1/fps
   view.size(width,height,1)
   if(!hud.clean)hud.toggle()
   // Drive the normal flight mixer on the same clock as the camera.
   let index=-1
   const offline=new OfflineAudioContext(2,rate*count/fps,rate)
   const timeline=new Proxy(offline,{get(ctx,key){
    if(key==='currentTime')return Math.max(0,index)/fps
    if(key==='state')return 'running'
    const value=Reflect.get(ctx,key,ctx)
    return typeof value==='function'?value.bind(ctx):value
   }})
   const original=window.AudioContext,sound=new Sound()
   window.AudioContext=class{constructor(){return timeline}}
   sound.enabled=true
   sound.field=controls.sound.field
   try{await sound.unlock()}finally{window.AudioContext=original}
   // All cuts skip forward under the normal physics and guidance rules.
   // Preserve the same Asterion, clock, fuel, and route through every cut.
   f.reset('earth','pl01')
   const condition=(ok,what)=>{if(!ok)throw Error(what+' at frame '+index+' · '+f.events[0]?.text)}
   let craft,shot
   const advance=()=>{
    ++index
    if(index===0){
     handover(f,'asterion')
     for(let i=0;i<16;i++)f.advance(.25)
     craft=f.handover?.other
     condition(craft?.vehicle==='asterion','Missing inbound ship')
     rig.change('chase')
    }else if(index===warp){
     f.advance(dt)
     for(let i=0;i<54;i++)f.advance(.25)
     condition(!f.ap&&f.s===craft,'Crew transfer failed')
     f.route({mode:'orbit',propulsion:'warp',target:'caladan',km:B.caladan.orbit/1000,fieldLevel:8})
     condition(f.guidance?.cruise,'Warp unavailable')
     f.advance(dt)
    }else if(index===entrance){
     for(let i=0;i<1200&&f.ap;i++)f.advance(dt)
     condition(f.s.primary==='caladan'&&!f.ap,'Warp did not arrive')
     // Let the drive's optical afterglow decay in the off-camera coast.
     view.localField.update(f,1,false)
     f.route({mode:'orbit',propulsion:'heighliner',target:'arrakis',km:B.arrakis.orbit/1000})
     for(let i=0;i<2000&&f.ap&&!f.liners.pilot;i++)f.advance(.12)
     condition(f.liners.pilot?.p.z>21999,'Failed to meet Heighliner')
     rig.setLinerAngle(f,'forward')
    }else if(index===bore){
     for(let i=0;i<144;i++)f.advance(dt)
     condition(f.liners.pilot?.p.z>2000&&f.liners.pilot.p.z<5000,'Missed the throat')
    }else f.advance(index<entrance?dt:index<bore?1.7*dt:2.4*dt)
    condition(!f.jump&&!f.s.destroyed&&!f.paused&&(index<warp||f.s===craft),'Flight interrupted')
    shot=pose()
    view.cameraEffect(rig.camera)
    sound.update(f)
   }
   function pose(){
    const shot=index<warp?0:index<entrance?1:index<bore?2:3
    const a=[0,warp,entrance,bore,count],t=(index-a[shot])/(a[shot+1]-a[shot]-1)
    const u=t*.52+.48*(.5-.5*Math.cos(t*Math.PI)),m=(x,y)=>x+(y-x)*u
    // Lens, azimuth, pitch, roll, projected centre, and vertical half span in metres.
    const [fov,yaw,pitch,roll,x,y,span]=[
     [39,m(-.73,-.97),m(-.24,-.39),m(-.15,.06),-.02,-.06,m(97,80)],
     [42,m(-2.01,-2.81),m(-.22,-.37),m(.19,-.12),m(-.04,.075),m(.01,.014),m(93,132)],
     [m(64,71),m(.078,.02),m(-.027,-.058),m(.11,-.04),m(-.44,-.37),m(-.45,-.49),m(204,258)],
     [m(59,38),m(.048,.078),m(-.061,-.024),m(-.13,.14),m(-.33,-.40),m(-.49,-.46),m(255,199)]
    ][shot]
    view.cameraEffect=cam=>{
     const range=span/Math.tan(fov*Math.PI/360)
     cam.quaternion.copy(f.s.q)
     cam.rotateY(yaw);cam.rotateX(pitch);cam.rotateZ(roll)
     cam.position.set(-x*span*cam.aspect,-y*span,range).applyQuaternion(cam.quaternion)
     if(!shot)cam.position.addScaledVector(f.handover.offset.clone().applyQuaternion(f.s.q),.55)
     cam.near=range*.022;cam.fov=fov
     cam.updateProjectionMatrix();cam.updateMatrixWorld()
    }
    return shot
   }
   window.shoot=async n=>{
    while(index<n){
     advance()
     if(index<n&&index>=warp&&index<entrance)view.localField.update(f,dt,false)
    }
    const draw=step=>{
     const prior=o.frames
     view.draw(f,step)
     return o.frames>prior&&o.native&&!o.waitingForFrame
    }
    let complete=draw(dt)
    for(let i=0;i<12&&!complete;i++){
     await o.warm(()=>view.draw(f,0),240000)
     complete=draw(0)
     if(!complete)await new Promise(resolve=>setTimeout(resolve,75))
    }
    condition(complete&&o.output.width===width&&o.output.height===height,'No native frame '+o.status)
    return {image:o.output.toDataURL('image/png').split(',')[1],native:o.native,index,shot,clock:f.clock,
     time:f.time,vehicle:f.s.vehicle,body:f.s.primary,field:f.s.fieldSpeed,z:f.liners.pilot?.p.z,
     range:f.handover?.range,fuel:f.s.prop,rows:view.liner?.traffic?.group.children.filter(g=>g.visible).length??0}
   }
   window.finish=async()=>{
    while(index<count-1)advance()
    for(let i=0;i<60&&f.liners.pilot;i++)f.advance(dt)
    condition(f.s.primary==='arrakis'&&f.liners.arrived==='arrakis'&&f.s===craft,'Missed Arrakis')
    const output=await offline.startRendering()
    const pcm=new Float32Array(output.length*2)
    for(let c=0;c<2;c++){
     const samples=output.getChannelData(c)
     for(let i=0;i<samples.length;i++)pcm[i*2+c]=samples[i]
    }
    const bytes=new Uint8Array(pcm.buffer)
    let raw=''
    for(let i=0;i<bytes.length;i+=0x4000)raw+=String.fromCharCode(...bytes.subarray(i,i+0x4000))
    return btoa(raw)
   }
  },{fps,warp,entrance,bore,count,rate,width,height})
  const log=[]
  for(let i=0;i<count;i++){
   if(preview&&!picks.includes(i))continue
   const file=path(i),sidecar=file+'.json'
   if(resume){
    try{
     const prior=JSON.parse(await readFile(sidecar,'utf8'))
     const meta=await sharp(file).metadata()
     if(prior.native&&prior.index===i&&meta.width===width&&meta.height===height)continue
    }catch{}
   }
   const {image,...data}=await p.evaluate(i=>window.shoot(i),i)
   assert.ok(data.native)
   const bytes=Buffer.from(image,'base64')
   assert.ok(bytes.length>10000)
   await writeFile(file+'.part',bytes)
   await rename(file+'.part',file)
   await writeFile(sidecar,JSON.stringify(data))
   log.push(Date.now())
   if(i%10===0||picks.includes(i)||log.length<5){
    const sec=(Date.now()-started)/1000,mean=(Date.now()-log[0])/1000/Math.max(1,log.length-1)
    console.log(i,data.body,Math.round(data.range??data.z??data.field),Math.round(sec)+'s',mean.toFixed(2)+'s/frame')
   }
  }
  const audio=Buffer.from(await p.evaluate(()=>window.finish()),'base64')
  assert.equal(audio.length,rate*count/fps*8)
  await writeFile(dir+'/cockpit.f32le',audio)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}

async function strip(indices,file){
 const tiles=await Promise.all(indices.map(async(i,k)=>({
  input:await sharp(path(i)).resize(480).png().toBuffer(),left:k%3*480,top:Math.floor(k/3)*270
 })))
 await sharp({create:{width:1440,height:270*Math.ceil(tiles.length/3),channels:3,background:'#040810'}})
  .composite(tiles).webp({quality:94}).toFile(file)
}

async function encode(){
 const audio=dir+'/cockpit.f32le',samples=await readFile(audio)
 assert.equal(samples.length,rate*count/fps*8)
 let prior,top=0
 const moments=[]
 for(let i=0;i<count;i++){
  const frame=JSON.parse(await readFile(path(i)+'.json','utf8'))
  assert.ok(frame.native&&frame.index===i,'Missing native frame '+i)
  const {shot,clock,vehicle,time,body,z,field,rows}=frame
  assert.equal(shot,i<warp?0:i<entrance?1:i<bore?2:3)
  assert.equal(vehicle,shot===0?'pl01':'asterion')
  if(i)assert.ok(time>prior.time&&clock>prior.clock)
  if(shot===prior?.shot){
   const step=shot<2?1:shot===2?1.7:2.4
   assert.ok(Math.abs((clock-prior.clock)*fps-step)<1e-8,'Timing error on frame '+i)
   if(shot>=2)assert.ok(z<prior.z,'Passage discontinuity on frame '+i)
  }else moments.push({shot,frame:i,seconds:i/fps,body,time})
  if(shot>=2)assert.ok(rows>0,'Missing convoy on frame '+i)
  if(shot===3&&body!==prior.body)moments.push({passage:body,frame:i,seconds:i/fps,time})
  top=Math.max(top,field)
  prior=frame
 }
 assert.ok(top>1e14&&prior.body==='arrakis'&&prior.z< -21500)
 console.log('Story',moments)
 await writeFile(root+'/cuts.json',JSON.stringify(moments,null,2))
 // Retain the game's silence in the unpowered rendezvous. Bring the
 // quieter ring vibrations up by 12 dB after the field has released.
 const rise=entrance/fps+.09
 let peak=0
 for(let i=0;i<samples.length;i+=4){
  const envelope=1+3*Math.min(1,Math.max(0,(i/(rate*8)-rise)/.54))
  peak=Math.max(peak,Math.abs(samples.readFloatLE(i))*envelope)
 }
 assert.ok(peak>.005&&Number.isFinite(peak))
 const gain=Math.min(8,.74/peak)
 console.log('Stereo cabin peak',peak,'gain',gain)
 const film=root+'/Perilune-Open-Flight.mp4'
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate',String(fps),'-i',dir+'/%03d.png',
  '-f','f32le','-ac','2','-ar',String(rate),'-i',audio,
  '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
  '-color_primaries','bt709','-colorspace','bt709','-color_trc','bt709',
  '-c:v','libx264','-preset','slow','-crf','15','-threads','2','-movflags','+faststart',
  '-af',`volume='${gain}*(1+3*clip((t-${rise})/.54,0,1))':eval=frame,afade=t=in:d=0.075,afade=t=out:st=${count/fps-.23}:d=0.23`,
  '-c:a','aac','-b:a','192k','-metadata','title=Perilune · Open Flight','-t',String(count/fps),film])
 const [video,stereo]=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_streams',film])).streams
 assert.equal(+video.nb_frames,count)
 assert.equal(video.avg_frame_rate,fps+'/1')
 assert.ok(video.width===width&&video.height===height)
 assert.ok(stereo.channels===2&&+stereo.sample_rate===rate&&Math.abs(+stereo.duration-count/fps)<.025)
 console.log('Verified',film)
}

if(!process.argv.includes('--encode'))await capture()
await strip(preview?picks:samples,root+(preview?'/preview.webp':'/contact.webp'))
if(!preview)await encode()
