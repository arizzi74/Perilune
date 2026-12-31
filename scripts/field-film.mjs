// A repeatable WebGPU flight preview. The renderer and sound synthesizer
// share the flight clock, independent of the capture machine's frame rate.
// Run with the local Vite server on 5178. Pass --maximum for the speed
// run, or --preview with either version for a sequence of test frames.
import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import sharp from 'sharp'

const sample=process.argv.includes('--preview'),fps=24,seconds=14,total=fps*seconds
const maximum=process.argv.includes('--maximum')
const width=sample?640:maximum?1600:1280,height=width*9/16,rate=48000
const folder=(maximum?'checks/warp-film/':'checks/field-film/')+(sample?'samples':'full')
const frame=n=>folder+'/'+String(n).padStart(4,'0')+'.jpg'
const checks=maximum?[0,20,23,29,33,38,43,59,96,120,128,132,151,167,168,181,190,195,198,200,202,206,214,220,245,273,310,318,324,335]:
 [0,12,25,38,57,79,107,108,140,159,171,182,193,215,216,228,237,251,260,265,267,268,269,280,296,310,335]
const before=Date.now()
await mkdir(folder,{recursive:true})
process.env.OPTICS='ultra'
process.env.SILENT='1'
const {p,browser,base,errors}=await pilot({width,height,local:true,quality:'high'})
const log=[]
try{
 p.setDefaultTimeout(280000)
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.emulateMedia({reducedMotion:'no-preference'})
 await p.goto(base+'?renderer=webgpu&quality=high&vehicle=asterion&start=saturn',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 await p.evaluate(async({fps,rate,seconds,width,height,maximum})=>{
  const {Sound}=await import('/space/src/ui/sound.ts')
  const {LIGHT}=await import('/space/src/sim/math.ts')
  const {dist}=await import('/space/src/ui/icons.ts')
  const {view:g,flight:f,hud:h}=window,r=g.rig,o=g.optics,dt=1/fps
  const audio=new OfflineAudioContext(2,rate*seconds,rate)
  let index=-1
  const timed=new Proxy(audio,{get(ctx,prop){
   if(prop==='currentTime')return Math.max(index,0)/fps
   if(prop==='state')return 'running'
   const value=Reflect.get(ctx,prop,ctx)
   return typeof value==='function'?value.bind(ctx):value
  }})
  const RealAudio=window.AudioContext
  window.AudioContext=class{constructor(){return timed}}
  const sound=new Sound()
  try{sound.enabled=true;await sound.unlock()}finally{window.AudioContext=RealAudio}
  window.stereo=async()=>{
   const data=await audio.startRendering()
   const left=data.getChannelData(0),right=data.getChannelData(1)
   const result=new Float32Array(data.length*2)
   for(let i=0;i<left.length;i++){result[i*2]=left[i];result[i*2+1]=right[i]}
   const bytes=new Uint8Array(result.buffer)
   let text=''
   for(let i=0;i<bytes.length;i+=0x4000)text+=String.fromCharCode(...bytes.subarray(i,i+0x4000))
   return btoa(text)
  }
  g.size(width,height,1)
  if(!h.clean)h.toggle()
  const reset=(body,id)=>{
   g.cameraEffect=undefined
   f.reset(body,id)
   f.paused=false;f.course=undefined
   f.setRate(1);f.setDrive(maximum?8:0);f.setThrottle(maximum?0:.78)
   g.maps.focus(f.d.id,g.quality)
   r.change('chase');r.update(f,.8)
   r.zoom=1;r.yaw=0;r.pitch=0
  }
  const between=(a,b,u)=>a+(b-a)*u
  const compose=([x,y,z,roll,span])=>{
   g.cameraEffect=cam=>{
    const distance=f.s.spec.length*span/Math.tan(cam.fov*Math.PI/360)
    cam.position.set(x,y,z).setLength(distance).applyQuaternion(f.s.q)
    cam.up.set(0,1,0).applyQuaternion(f.s.q)
    cam.lookAt(0,0,0);cam.rotateZ(roll)
    cam.near=.066*distance
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
   }
  }
  const run=()=>{
   const first=index<168,n=index%168
   if(n===0)reset(first?'saturn':'earth',first?'asterion':'enterprise')
   if(n===21)f.setThrottle(1)
   if(!first&&n===149)f.setThrottle(0)
   f.advance(dt)
   if(f.s.destroyed)throw Error(f.s.destroyed)
   sound.update(f)
   if(first&&n>=129){
    if(n===129){g.cameraEffect=undefined;r.change('cockpit');r.update(f,.8)}
    r.yaw=.027-(n-129)*.0011;r.pitch=.09;r.zoom=1
   }else{
    const u=.5-.5*Math.cos(Math.PI*n/(first?129:167))
    compose(first?
     [between(-1.83,-.59,u),between(.62,.85,u),between(-1.12,-2.36,u),between(-.27,.065,u),between(.49,.794,u)]:
     [between(-.98,-2.27,u),between(.73,1.08,u),between(1.43,.65,u),between(.183,-.205,u),between(.493,.796,u)])
   }
  }
  const move=()=>{
   ++index
   if(maximum)return run()
   if(index===0)reset('saturn','asterion')
   if(index===108)reset('earth','enterprise')
   if(index===216)reset('earth','enterprise')
   if(index===21||index===159){f.setDrive(1);f.setThrottle(1)}
   if(index===222)f.navigate('warp','moon')
   f.advance(dt)
   if(f.s.destroyed)throw Error(f.s.destroyed)
   sound.update(f)
   const first=index<108
   if(index<216){
    const t=(index%108)/107
    const u=.18*t+.82*(.5-.5*Math.cos(t*Math.PI))
    compose(first?
     [between(-1.83,-1.34,u),between(.62,1.10,u),between(-1.12,-2.16,u),between(-.27,-.052,u),between(.49,.768,u)]:
     [between(-.98,-1.91,u),between(.73,1.01,u),between(1.43,1.88,u),between(.183,-.18,u),between(.493,.76,u)])
   }else{
    const t=(index-216)/119
    r.yaw=.055-.13*t;r.pitch=.025-.044*t;r.zoom=1.05-.125*t
   }
  }
  const film=document.createElement('canvas')
  film.width=width;film.height=height
  const c=film.getContext('2d',{alpha:false})
  if(maximum)await document.fonts.ready
  function telemetry(){
   c.drawImage(o.output,0,0,width,height)
   if(r.first)return film
   c.save()
   c.scale(width/1600,width/1600)
   const speed=f.s.fieldSpeed/LIGHT
   const fade=c.createLinearGradient(0,690,0,900)
   fade.addColorStop(0,'rgba(3,8,17,0)');fade.addColorStop(1,'rgba(3,8,17,.93)')
   c.fillStyle=fade;c.fillRect(0,690,1600,210)
   c.fillStyle='#abe9f4';c.font='600 17px Inter';c.letterSpacing='2.5px'
   c.fillText(index<168?'ASTERION    /    ALCUBIERRE':'ENTERPRISE-D    /    WARP',56,792)
   c.textAlign='right'
   c.fillText(f.s.fieldSpeed?'FIELD DISTANCE':'FIELD STATUS',1544,792)
   c.font='500 37px Space';c.letterSpacing='0px';c.fillStyle='#f1f8ff'
   c.fillText(f.s.fieldSpeed?dist(f.fieldDistance):index>=317?'Coasting':'Ready',1544,844)
   c.textAlign='left'
   c.fillText(speed.toLocaleString('en-US',{maximumSignificantDigits:5})+' c',56,844)
   c.restore()
   return film
  }
  window.shoot=async n=>{
   while(index<n)move()
   const frames=o.extra?.frames??0
   await o.warm(()=>g.draw(f,dt),240000)
   if(!o.native||o.holdingFrame||o.extra.frames<=frames)throw Error('Missing native WebGPU frame '+index)
   const jpeg=(maximum?telemetry():o.output).toDataURL('image/jpeg',.992).split(',')[1]
   return {jpeg,details:[n,f.s.vehicle,f.d.id,Math.round(f.s.fieldSpeed),f.s.burn,f.jump?.fraction??0,f.fieldDistance]}
  }
  await window.shoot(0)
  await o.extra.device.queue.onSubmittedWorkDone()
 },{fps,seconds,rate,width,height,maximum})
 for(const n of sample?checks:Array.from({length:total},(_,i)=>i)){
  const {jpeg,details}=await p.evaluate(n=>window.shoot(n),n)
  const data=Buffer.from(jpeg,'base64')
  assert.ok(data.length>9000)
  await writeFile(frame(n),data)
  log.push(details)
  if(checks.includes(n)||n%24===0){
   const {channels}=await sharp(data).stats()
   assert.ok(channels.slice(0,3).some(c=>c.mean<245&&c.stdev>4),'No image at '+n)
   console.log(Math.round((Date.now()-before)/1000)+'s',details.join(' '),data.length)
  }
 }
 const audio=Buffer.from(await p.evaluate(()=>window.stereo()),'base64')
 assert.equal(audio.length,rate*seconds*2*4)
 let peak=0,sum=0
 for(let i=0;i<audio.length;i+=4){
  const x=audio.readFloatLE(i)
  peak=Math.max(peak,Math.abs(x));sum+=x*x
 }
 assert.ok(peak>.01&&peak<1&&sum>10)
 await writeFile(folder+'/drives.f32',audio)
 await writeFile(folder+'/telemetry.json',JSON.stringify(log))
 assert.deepEqual(errors,[])
 assert.equal(log.at(-1)[2],maximum?'sun':'moon')
 const peakSpeed=maximum?299792458e6:25000
 for(const id of ['asterion','enterprise'])assert.ok(log.some(k=>k[1]===id&&k[3]===peakSpeed))
 console.log(log.length,'WebGPU frames and stereo sound, peak',peak)
}finally{await browser.close()}

if(!sample){
 const name=maximum?'Perilune-Maximum-warp':'Perilune-Field-drives'
 const path='checks/'+name+'.mp4'
 const audio=await readFile(folder+'/drives.f32')
 let peak=0
 for(let i=0;i<audio.length;i+=4)peak=Math.max(peak,Math.abs(audio.readFloatLE(i)))
 execFileSync('ffmpeg',['-hide_banner','-v','error','-y','-framerate',String(fps),'-i',folder+'/%04d.jpg',
  '-f','f32le','-ar',String(rate),'-ac','2','-i',folder+'/drives.f32','-vf','scale=iw:ih:in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p,fade=t=in:d=0.16,fade=t=out:st=13.6:d=0.4',
  '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-c:v','libx264','-preset','medium','-threads','3','-crf','15',
  '-af','volume='+Math.min(4,.87/peak)+',afade=t=in:d=0.2,afade=t=out:st=13.52:d=0.48','-c:a','aac','-b:a','224k',
  '-metadata',maximum?'title=Perilune • Maximum warp':'title=Perilune • Field drives','-movflags','+faststart',path])
 const {streams}=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_streams',path]))
 assert.deepEqual(streams.map(s=>s.codec_name),['h264','aac'])
 assert.equal(Number(streams[0].nb_frames),total)
 assert.equal(Number(streams[0].duration),seconds)
 await writeFile('checks/'+name+'.en.vtt',maximum?`WEBVTT

00:00:00.000 --> 00:00:05.375
Asterion leaves Saturn on its Alcubierre drive.
[Low vibration rises into a smooth hum.]

00:00:05.375 --> 00:00:07.000
The cockpit shows a million times light speed.

00:00:07.000 --> 00:00:13.208
Enterprise-D accelerates away from Earth.
[A higher tone builds over the engine noise.]

00:00:13.208 --> 00:00:14.000
Power off. [The engines fall silent.]
`:`WEBVTT

00:00:00.000 --> 00:00:04.500
Asterion engages its Alcubierre field above Saturn.
[A low vibration builds between the rings.]

00:00:04.500 --> 00:00:06.625
Enterprise-D flies over Earth on impulse.
[Steady engine rumble.]

00:00:06.625 --> 00:00:09.000
The ship switches to warp.
[The hum rises.]

00:00:09.000 --> 00:00:12.700
A dimensional jump opens to the Moon.
[The field surges.]

00:00:12.700 --> 00:00:14.000
Lunar orbit. [The pulse fades.]
`)
 console.log('Verified',path)
}
