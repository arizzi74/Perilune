// Start local Vite on port 5178, then run node scripts/kite-film.mjs.
// --preview checks camera blocking in WebGL. The finished film uses WebGPU.
// --resume skips complete frames. --encode packages an existing capture.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

const preview=process.argv.includes('--preview'),resume=process.argv.includes('--resume')
const root='checks/regatta/wings',dir=root+(preview?'/blocking':'/frames')
const fps=60,cut=180,count=360,rate=48000,width=960,height=540
const path=i=>dir+'/'+String(i).padStart(3,'0')+'.png'
const picks=[0,37,85,179,180,270,359]
const started=Date.now()
await mkdir(dir,{recursive:true})

async function capture(){
 process.env.SILENT='1'
 if(!preview)process.env.OPTICS='ultra'
 const {p,browser,base,errors}=await pilot({width,height,local:true,quality:'low'})
 try{
  // Lock the loaded scene against unrelated edits during an offline take.
  await p.routeWebSocket(/^ws:\/\/127\.0\.0\.1:5178/,()=>{})
  await p.addInitScript(()=>{
   const raf=requestAnimationFrame
   window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
  })
  p.setDefaultTimeout(360000)
  const renderer=preview?'webgl':'webgpu'
  await p.goto(base+'?imperium=arrakis&vehicle=ornithopter&descent=1&renderer='+renderer,{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>window.view?.ready&&!document.getElementById('boot'))
  console.log(renderer,width,height,'ready')
  await p.evaluate(async({fps,cut,count,rate,width,height,preview})=>{
   const [{stagePort},{kiteMotion},{v,Q,RAD},{Sound}]=await Promise.all([
    import('/space/src/imperium/approach.ts'),import('/space/src/sim/kite-flight.ts'),
    import('/space/src/sim/math.ts'),import('/space/src/ui/sound.ts')
   ])
   const f=flight,rig=view.rig,o=view.optics,model=view.fleet.model('ornithopter')
   view.size(width,height,1)
   if(!hud.clean)hud.toggle()
   // Drive the normal flight mixer on the same clock as the camera.
   // No microphone, external samples, voice or real-time audio output.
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
   try{await sound.unlock()}finally{window.AudioContext=original}
   const X=v(1),Y=v(0,1),Z=v(0,0,1)
   const advance=()=>{
    index++
    if(index===0||index===cut){
     stagePort(f,'arrakis','ornithopter','day')
     f.port.guide()
     // Use actual guidance for both setups. Only the framing is scripted.
     for(let i=0;i<(index===0?180:88);i++)f.advance(.25)
     if(f.port.landed!==(index===0))throw Error('Incorrect starting state')
     rig.change('chase')
    }else{
     if(index===10)f.port.liftoff()
     f.advance(1/fps)
    }
    sound.update(f)
    model.update(f)
   }
   function pose(){
    const first=index<cut,u=first?index/cut:(index-cut)/(count-cut)
    const tween=(a,b)=>a+(b-a)*u
    const yaw=first?tween(-23,9):tween(13,-6)
    const down=first?tween(22,8):tween(12,9)
    const roll=first?tween(-1.3,1.3):tween(2,-.8)
    const distance=first?tween(39,36):tween(89,59)
    const fov=first?34.6:39
    const sx=first?0:tween(-.31,-.23),sy=first?tween(.02,-.16):tween(-.26,-.32)
    view.cameraEffect=cam=>{
     const angle=new Q().setFromAxisAngle(Y,yaw*RAD)
      .multiply(new Q().setFromAxisAngle(X,-down*RAD))
      .multiply(new Q().setFromAxisAngle(Z,roll*RAD))
     const h=distance*Math.tan(fov*RAD*.5)
     cam.quaternion.copy(f.port.frame).multiply(angle)
     cam.position.set(-sx*h*cam.aspect,-sy*h,distance).applyQuaternion(cam.quaternion)
     cam.near=distance*.025;cam.fov=fov
     cam.updateProjectionMatrix();cam.updateMatrixWorld()
    }
   }
   window.shootKite=async n=>{
    while(index<n)advance()
    pose()
    const draw=dt=>{
     const prior=o.frames
     view.draw(f,dt)
     return preview||o.frames>prior&&o.native&&!o.waitingForFrame
    }
    let complete=draw(1/fps)
    for(let i=0;i<12&&!complete;i++){
     await o.warm(()=>view.draw(f,0),240000)
     complete=draw(0)
     if(!complete)await new Promise(resolve=>setTimeout(resolve,75))
    }
    if(!complete||o.output.width!==width||o.output.height!==height||f.s.destroyed||f.port?.id!=='arrakis')
     throw Error('Failed to draw frame '+index+' '+o.status)
    return {image:o.output.toDataURL('image/png').split(',')[1],height:f.d.height,
     native:o.native,wing:kiteMotion(f),clock:f.clock}
   }
   window.finishKite=async()=>{
    while(index<count-1)advance()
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
  },{fps,cut,count,rate,width,height,preview})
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
   const {image,...data}=await p.evaluate(i=>window.shootKite(i),i)
   assert.equal(data.native,!preview)
   const bytes=Buffer.from(image,'base64')
   assert.ok(bytes.length>10000)
   await writeFile(file+'.part',bytes)
   await rename(file+'.part',file)
   await writeFile(sidecar,JSON.stringify({...data,index:i}))
   log.push(Date.now())
   if(i%10===0||picks.includes(i)||log.length<5){
    const sec=(Date.now()-started)/1000,mean=(Date.now()-log[0])/1000/Math.max(1,log.length-1)
    const stroke=data.wing.amplitude>.003?data.wing.hz.toFixed(1)+' Hz':'locked'
    console.log(i,'height',data.height.toFixed(1),'stroke',stroke,Math.round(sec)+'s',mean.toFixed(2)+'s/frame')
   }
  }
  const audio=Buffer.from(await p.evaluate(()=>window.finishKite()),'base64')
  assert.equal(audio.length,rate*count/fps*8)
  await writeFile(dir+'/cockpit.f32le',audio)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}

async function encode(){
 const audio=dir+'/cockpit.f32le',samples=await readFile(audio)
 assert.equal(samples.length,rate*count/fps*8)
 let prior=0
 for(let i=0;i<count;i++){
  const frame=JSON.parse(await readFile(path(i)+'.json','utf8'))
  assert.ok(frame.native&&frame.index===i,'Missing native frame '+i)
  if(i&&i!==cut)assert.ok(Math.abs(frame.clock-prior-1/fps)<1e-8,'Timing error on frame '+i)
  prior=frame.clock
 }
 let peak=0
 for(let i=0;i<samples.length;i+=4)peak=Math.max(peak,Math.abs(samples.readFloatLE(i)))
 assert.ok(peak>.005&&Number.isFinite(peak))
 const gain=Math.min(8,.74/peak)
 console.log('Stereo cabin peak',peak,'gain',gain)
 const film=root+'/Perilune-Kite-60fps.mp4'
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate',String(fps),'-i',dir+'/%03d.png',
  '-f','f32le','-ac','2','-ar',String(rate),'-i',audio,
  '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
  '-color_primaries','bt709','-colorspace','bt709','-color_trc','bt709',
  '-c:v','libx264','-preset','slow','-crf','15','-threads','2','-movflags','+faststart',
  '-af','volume='+gain+',afade=t=in:d=0.075,afade=t=out:st='+(count/fps-.23)+':d=0.23',
  '-c:a','aac','-b:a','192k','-t',String(count/fps),film])
 const [video,stereo]=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_streams',film])).streams
 assert.equal(+video.nb_frames,count)
 assert.equal(video.avg_frame_rate,fps+'/1')
 assert.ok(video.width===width&&video.height===height)
 assert.ok(stereo.channels===2&&+stereo.sample_rate===rate&&Math.abs(+stereo.duration-count/fps)<.025)
 console.log('Verified',film)
}

if(!process.argv.includes('--encode'))await capture()
if(!preview)await encode()
