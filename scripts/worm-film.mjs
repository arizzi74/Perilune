// Local Vite server on port 5178. The default is a four-frame WebGPU
// sampler with the complete stereo soundtrack. --take records all 31 s.
// --resume continues a take. --encode packages previously recorded frames.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

const option=name=>process.argv.includes('--'+name)
const sample=!option('take')&&!option('resume')&&!option('encode')
const fps=option('30fps')?30:24,seconds=31,rate=48000,total=seconds*fps
const width=sample?640:1280,height=width*9/16
const baseDir='checks/regatta/hunt-film',dir=baseDir+'/'+(sample?'sample':'frames')+'-'+fps
const soundFile=dir+'/wormsign.f32le'
const file=i=>dir+'/'+String(i).padStart(4,'0')+'.png'
const picks=[6.5,18.75,20.625,26.75].map(t=>Math.round(t*fps))
const contact=[0,3.8,6.5,8,10.1,13,16.3,18.75,19.5,20.625,21.5,22.3,23.5,25,26.75,28,29.4,30.9].map(t=>Math.round(t*fps))
const start=Date.now()
await mkdir(dir,{recursive:true})

function verify(meta,i){
 assert.ok(meta.native&&meta.clean&&meta.index===i&&meta.width===width&&meta.height===height,'Invalid native image '+i)
 assert.equal(meta.vehicle,'ornithopter')
 assert.equal(meta.world,'arrakis')
 assert.ok(Math.abs(meta.age-i/fps)<1e-6&&Math.abs(meta.clock-i/fps)<1e-5,'Flight clock drift at frame '+i)
}
async function capture(){
 process.env.SILENT='1'
 process.env.OPTICS='ultra'
 const {p,errors,browser,base:local}=await pilot({width,height,quality:'high',local:true})
 const base=option('snapshot')?local.replace(':5178/',':5182/'):local
 try{
  p.setDefaultTimeout(360000)
  await p.emulateMedia({reducedMotion:'no-preference'})
  await p.routeWebSocket(/^ws:\/\/127\.0\.0\.1:(5178|5182)/,()=>{})
  await p.addInitScript(()=>{
   const raf=requestAnimationFrame
   window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
  })
  await p.goto(base+'?journey=wormsign&renderer=webgpu&quality=high',{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'))
  console.log('Ready',width,height,Math.round((Date.now()-start)/1000)+'s')
  await p.evaluate(async({fps,seconds,total,width,height,rate})=>{
   const [{Sound},{huntDuration,sandLoss}]=await Promise.all([
    import('/space/src/ui/sound.ts'),import('/space/src/imperium/hunt.ts')
   ])
   const f=flight,rig=view.rig,o=view.optics,dt=1/fps,h=f.port?.hunt
   let index=-1
   const check=(ok,message)=>{if(!ok)throw Error(message+' at frame '+index)}
   check(h&&h.age===0&&huntDuration===seconds,'Incorrect journey')
   view.size(width,height,1)
   f.paused=false
   if(!hud.clean)hud.toggle()
   check(hud.clean&&view.quality==='high','Incorrect capture quality')
   const epoch=f.time
   // The Web Audio mixer uses the simulation clock, including the rig's
   // changing orientation, for both the sampler and the complete take.
   // The capture machine never needs an audio device.
   const offline=new OfflineAudioContext(2,seconds*rate,rate)
   const timeline=new Proxy(offline,{get(ctx,key){
    if(key==='currentTime')return Math.max(index,0)/fps
    if(key==='state')return 'running'
    const value=Reflect.get(ctx,key,ctx)
    return typeof value==='function'?value.bind(ctx):value
   }})
   const original=window.AudioContext,sound=new Sound()
   window.AudioContext=class{constructor(){return timeline}}
   sound.enabled=true
   sound.field=controls.sound.field
   try{await sound.unlock()}finally{window.AudioContext=original}
   function move(){
    if(++index>0)f.advance(dt)
    check(!f.paused&&!f.s.destroyed&&f.port?.hunt===h&&Math.abs(h.age-index*dt)<1e-5,'Hunt interrupted')
    rig.update(f,dt)
    sound.update(f)
   }
   window.shootWorm=async n=>{
    while(index<n)move()
    const draw=step=>{
     const prior=o.frames
     view.draw(f,step)
     return o.native&&!o.waitingForFrame&&o.frames>prior
    }
    const before=performance.now()
    let complete=draw(dt)
    for(let i=0;i<16&&!complete;i++){
     await o.warm(()=>view.draw(f,0),240000)
     complete=draw(0)
     if(!complete)await new Promise(resolve=>setTimeout(resolve,80))
    }
    check(complete&&o.output.width===width&&o.output.height===height,'Missing WebGPU output '+o.status)
    check(hud.clean&&o.output instanceof HTMLCanvasElement&&o.output===o.extra.output,'Unexpected display layer')
    // Only the native renderer canvas is exported. The flight HUD and
    // touch controls are HTML siblings, never part of these pixels.
    const image=o.output.toDataURL('image/png').split(',')[1]
    return {image,native:o.native,index,width,height,clean:hud.clean,age:h.age,phase:h.phase,clock:f.time-epoch,
     vehicle:f.s.vehicle,world:f.s.primary,elapsed:performance.now()-before,fov:rig.camera.fov}
   }
   window.finishWorm=async()=>{
    while(index<total-1)move()
    // Verify that the last on-screen sample leads to the real end of
    // the encounter without exporting the after-action dialog.
    f.advance(dt+1e-7)
    check(h.finished&&f.s.destroyed===sandLoss,'Missed the end of the encounter')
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
  },{fps,seconds,total,width,height,rate})
  let first=0,frames=0
  for(let i=0;i<total;i++){
   if(sample&&!picks.includes(i))continue
   const target=file(i),record=target+'.json'
   if(option('resume')){
    try{
     verify(JSON.parse(await readFile(record,'utf8')),i)
     const info=await sharp(target).metadata()
     if(info.width===width&&info.height===height)continue
    }catch{}
   }
   const {image,...meta}=await p.evaluate(n=>window.shootWorm(n),i)
   verify(meta,i)
   const bytes=Buffer.from(image,'base64')
   assert.ok(bytes.length>10000)
   await writeFile(target+'.part',bytes)
   await rename(target+'.part',target)
   await writeFile(record,JSON.stringify(meta))
   first||=Date.now()
   frames++
   if(frames<6||!(i%12)||picks.includes(i)||i===total-1){
    const sec=(Date.now()-start)/1000,mean=(Date.now()-first)/1000/Math.max(1,frames-1)
    console.log(i,meta.age.toFixed(3)+'s',meta.phase,Math.round(meta.elapsed)+'ms',Math.round(sec)+'s',mean.toFixed(2)+'s/frame')
   }
  }
  const bytes=Buffer.from(await p.evaluate(()=>window.finishWorm()),'base64')
  assert.equal(bytes.length,rate*seconds*8)
  await writeFile(soundFile,bytes)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}

async function mix(){
 const pcm=await readFile(soundFile)
 assert.equal(pcm.length,rate*seconds*8)
 let peak=0,power=0,side=0
 const levels=[]
 for(let s=0;s<seconds;s++){
  let rms=0
  for(let i=rate*s*8;i<rate*(s+1)*8;i+=8){
   const l=pcm.readFloatLE(i),r=pcm.readFloatLE(i+4)
   peak=Math.max(peak,Math.abs(l),Math.abs(r))
   rms+=l*l+r*r
   side+=(l-r)**2
  }
  power+=rms
  levels.push(Math.round(100*Math.log10(rms/(2*rate)))/10)
 }
 assert.ok(Number.isFinite(peak)&&peak>.005&&side/power>1e-6)
 const gain=Math.min(8,.77/peak)
 console.log('Stereo peak',peak,'gain',gain,'side',side/power,'dBFS per second',levels)
 await writeFile(dir+'/levels.json',JSON.stringify({peak,gain,levels,stereo:side/power}))
 return 'volume='+gain+',afade=t=in:d=0.065,afade=t=out:st=30.76:d=0.24'
}
const audio=['-f','f32le','-ac','2','-ar',String(rate),'-i',soundFile]
const ff=args=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y',...args])
async function strip(){
 const indices=sample?picks:contact,w=sample?width:448,h=w*9/16,columns=sample?2:3
 const tiles=await Promise.all(indices.map(async(i,k)=>({
  input:await sharp(file(i)).resize(w).png().toBuffer(),left:k%columns*w,top:Math.floor(k/columns)*h
 })))
 await sharp({create:{width:w*columns,height:h*indices.length/columns,channels:3,background:'#040810'}})
  .composite(tiles).webp({quality:95}).toFile(baseDir+'/'+(sample?'sampler':'contact')+'.webp')
}
async function encode(filter){
 for(let i=0;i<total;i++)verify(JSON.parse(await readFile(file(i)+'.json','utf8')),i)
 const film=baseDir+'/Perilune-Wormsign.mp4'
 ff(['-framerate',String(fps),'-i',dir+'/%04d.png',...audio,'-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
  '-color_primaries','bt709','-colorspace','bt709','-color_trc','bt709',
  '-c:v','libx264','-preset','slow','-crf','15','-threads','2','-movflags','+faststart',
  '-af',filter,'-c:a','aac','-b:a','224k','-metadata','title=Perilune · Wormsign','-t',String(seconds),film])
 const [video,stereo]=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_streams',film])).streams
 assert.equal(+video.nb_frames,total)
 assert.equal(video.avg_frame_rate,fps+'/1')
 assert.ok(video.width===width&&video.height===height)
 assert.ok(stereo.channels===2&&+stereo.sample_rate===rate&&Math.abs(+stereo.duration-seconds)<.025)
 console.log('Verified',film)
}

if(!option('encode'))await capture()
const filter=await mix()
await strip()
if(sample)ff([...audio,'-af',filter,'-c:a','aac','-b:a','224k',baseDir+'/sampler.m4a'])
else await encode(filter)
