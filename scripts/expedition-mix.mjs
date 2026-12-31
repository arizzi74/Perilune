// Run with the HMR-free local Vite server and node --import tsx.
// The foley bed uses the game's own Web Audio effects at the edit points.
// All score stems are original Perilune cues. No microphone or external audio.
import {pilot} from './browser.mjs'
const lesson=process.argv.includes('--lesson')
const {chapters,total,fps}=await (lesson?import('../src/tour/lesson.ts'):import('../src/tour/program.ts'))
import {mkdirSync,existsSync,statSync,openSync,closeSync,writeSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
const out=lesson?'checks/burn/movie':'checks/reel',raw=out+'/foley.pcm',rate=48000,duration=total/fps
const stems=process.env.MASTERS||'checks/masters'
mkdirSync(out,{recursive:true})
if(!existsSync(raw)||statSync(raw).size!==rate*4*duration||process.argv.includes('--foley')){
 const {browser,p,base,errors}=await pilot({local:true,width:224,height:128})
 const fd=openSync(raw,'w')
 try{
  await p.route(base,r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}))
  await p.goto(base,{waitUntil:'domcontentloaded'})
  await p.exposeFunction('pcm',s=>{writeSync(fd,Buffer.from(s,'base64'))})
  await p.evaluate(async ({rate,chapters,fps,duration,lesson})=>{
   const {Sound}=await import('/space/src/ui/sound.ts')
   const {Flight}=await import('/space/src/sim/flight.ts')
   const {Q,v}=await import('/space/src/sim/math.ts')
   const ctx=new OfflineAudioContext(2,rate*duration,rate)
   let frame=0
   const proxy=new Proxy(ctx,{get(o,key){
    if(key==='currentTime')return frame/50
    if(key==='state')return 'running'
    const a=Reflect.get(o,key,o)
    return typeof a==='function'?a.bind(o):a
   }})
   window.AudioContext=class{constructor(){return proxy}}
   const sound=new Sound(),f=new Flight('earth')
   const pose={rotation:new Q(),storm:0,flash:0,rain:0,speed:0,ride:'',sealed:false,suited:false,pump:false,sea:false,submerged:false,jet:21,manual:0,breathing:1,drive:false}
   sound.field=()=>pose;sound.spatial=false;sound.enabled=true
   await sound.unlock()
   let last='',started=false,jet=21
   const begin=(id)=>{
    last=id
    Object.assign(pose,{speed:0,ride:'',sealed:false,suited:false,sea:false,submerged:false,manual:0,rain:0,jet})
    const vehicle={jump:'starship',eagle:'eagle',bridge:'galactica',dragon:'dragon'}[id]||'pl01'
    f.reset(id==='eagle'?'moon':'earth',vehicle)
    if(id==='bridge')pose.sealed=true
    if(id==='eva')pose.suited=true
    if(id==='io')f.reset('io')
    if(id==='ocean'){pose.ride='Open sea boat';pose.sea=true}
    if(id==='methane'){pose.ride='Titan boat';pose.sea=true;pose.rain=.53;f.d.id='titan';f.d.air.pressure=146800}
    if(id==='enceladus')pose.ride='Rover'
    if(id==='fissure'){pose.ride='Under-ice probe';pose.submerged=true}
    if(pose.ride)f.s.onGround=true
   }
   if(lesson){
    // Align engine and capsule sounds to the same physics ticks used by
    // lesson-burn and lesson-entry. In the film, long coasts are cut away.
    const {terrainLayers}=await import('/space/src/sim/geodata.ts')
    const {startBurn}=await import('/space/src/sim/burn.ts')
    const {initialOrder}=await import('/space/src/expedition/burn/inputs.ts')
    await Promise.all(terrainLayers())
    f.reset('earth','pl01')
    const error=startBurn(f,initialOrder(f,'entry'))
    if(error)throw Error(error)
    f.pending={mode:'entry',target:'earth',km:420,vehicle:'pl01'}
    const edits=[[420,114],[508,269],[552,707],[600,943],[672,1115],[732,1755],[780,2089],[852,2486]]
    const touch=[75,231,285,326].map(i=>Math.round((84+i)*50/fps))
    let advanced=0,mode=0
    for(;frame<duration*50;frame++){
     if(touch.includes(frame))sound.tick(touch[3]===frame)
     const image=Math.floor(frame*fps/50)
     if(image>=924){sound.fadeCabin();break}
     const cut=edits.findLast(([at])=>at<=image)
     if(cut){
      const target=cut[1]+image-cut[0]
      while(advanced<target){
       if(!mode&&f.d.height<3650){f.setRate(5);mode=1}
       if(mode===1&&f.d.height<2540){f.setTimeAuto();mode=2}
       f.advance(1/fps);advanced++
      }
     }
     if(image===440&&f.s.burn<.9||image===506&&f.s.burn!==0||image===732&&f.s.chuteStage!==2||
       image===890&&f.s.onGround||image===891&&!f.s.onGround)throw Error('Sound sync error at frame '+image)
     pose.sea=f.s.onGround&&f.d.water
     sound.update(f)
    }
    if(!pose.sea||Math.abs(f.lastContact-.826)>.005)throw Error('Flight did not reach splashdown')
   }else for(;frame<duration*50;frame++){
    const t=frame/50
    const c=chapters.find(c=>c.frame<=t*fps&&t*fps<c.next)
    if(!c||t>=53){sound.fadeCabin();break}
    const id=c.clip.split('/')[1],dt=t-c.at
    if(id!==last)begin(id)
    const once=phase=>dt>=phase&&dt<phase+.02
    if(id==='bridge')pose.speed=dt<3.96?1.12:0
    if(id==='dragon'){pose.manual=dt<.32||dt>3.1&&dt<3.28?.32:0}
    if(id==='eva'){
     pose.rotation.setFromAxisAngle(v(0,1),-.25+.12*dt)
     if(dt<.92||dt>3.18)pose.jet=jet-=.004
    }
    if(id==='eagle'&&dt>=.5){
     f.s.burn=.48
     if(once(.5))sound.notify('Stage separation')
    }
    if(id==='io')f.s.burn=dt<.18?0:.15+.25*Math.min(1,dt/2)
    if(id==='jump'){
     if(!started&&dt>.58){f.navigate('warp','saturn');started=true}
     if(started)f.advance(.02)
    }
    if(pose.ride)pose.speed=id==='fissure'?1.68:id==='ocean'?6.55:id==='methane'?2.9:9.6
    sound.update(f)
   }
   const audio=await ctx.startRendering()
   const left=audio.getChannelData(0),right=audio.getChannelData(1)
   const clamp=x=>Math.round(Math.min(.99994,Math.max(-1,x))*32767)
   for(let i=0;i<left.length;i+=32000){
    const interleaved=new Int16Array(2*Math.min(32000,left.length-i))
    for(let k=0;k<interleaved.length;k+=2){
     interleaved[k]=clamp(left[i+k/2]);interleaved[k+1]=clamp(right[i+k/2])
    }
    const a=new Uint8Array(interleaved.buffer)
    let s=''
    for(let j=0;j<a.length;j+=8192)s+=String.fromCharCode(...a.subarray(j,j+8192))
    await window.pcm(btoa(s))
   }
  },{rate,chapters,fps,duration,lesson})
  assert.deepEqual(errors,[])
 }finally{closeSync(fd);await browser.close()}
}
assert.equal(statSync(raw).size,rate*4*duration)
const tracks=lesson?[['Aerobrake',14.75,40,0,.8,2.4,.85]]:[
 ['Traces',9.60,23.5,0,.98,3.8,.82],
 ['Aerobrake',14.75,39,19.25,3.8,4.35,.93],
 ['Redshift',25.96,duration-53,53,4.8,3.4,.95]
]
const args=['-nostdin','-hide_banner','-y','-loglevel','error'],parts=[]
for(const [i,[name,from,length,start,fadeIn,fadeOut,volume]] of tracks.entries()){
 const file=existsSync(stems+'/'+name+'.wav')?stems+'/'+name+'.wav':'public/score/'+name.toLowerCase()+'.mp3'
 args.push('-ss',String(from),'-t',String(length),'-i',file)
 parts.push('['+i+':a]aresample=48000,volume='+volume+',afade=t=in:curve=qsin:d='+fadeIn+',afade=t=out:curve=qsin:st='+(length-fadeOut)+':d='+fadeOut+',adelay='+Math.round(start*1000)+':all=1[a'+i+']')
}
args.push('-f','s16le','-ar',String(rate),'-ac','2','-i',raw)
parts.push('['+tracks.length+':a]highpass=f=24,volume=1.42[fx]',
 tracks.map((_,i)=>'[a'+i+']').join('')+'[fx]amix=inputs='+(tracks.length+1)+':normalize=0:duration=longest,atrim=0:'+duration+'[mix]')
const full=out+'/studio.wav',final=out+'/master.wav'
execFileSync('ffmpeg',[...args,'-filter_complex',parts.join(';'),'-map','[mix]','-c:a','pcm_f32le',full])
const meter='loudnorm=I=-16:LRA=14:TP=-1.5'
import {spawnSync} from 'node:child_process'
const scan=spawnSync('ffmpeg',['-hide_banner','-i',full,'-af',meter+':print_format=json','-f','null','-'],{encoding:'utf8'})
const response=JSON.parse(scan.stderr.match(/\{[\s\S]*?\}/)[0])
console.log('Integrated LUFS',response.input_i,'peak',response.input_tp)
const adjust=meter+':linear=true:measured_I='+response.input_i+':measured_TP='+response.input_tp+':measured_LRA='+response.input_lra+
 ':measured_thresh='+response.input_thresh+':offset='+response.target_offset
execFileSync('ffmpeg',['-nostdin','-loglevel','error','-y','-i',full,'-af',adjust,'-ar','48000','-c:a','pcm_s24le',final])
console.log('Saved stereo master at 48 kHz',final)
