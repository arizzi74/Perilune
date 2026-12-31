// Run against the local Vite server. Offline rendering needs no speakers.
import assert from 'node:assert/strict'
import {pilot} from '../scripts/browser.mjs'

const {browser,p,base,errors}=await pilot({local:true,width:240,height:160})
try{
 await p.route(base,r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}))
 await p.goto(base,{waitUntil:'domcontentloaded'})
 const levels=await p.evaluate(async()=>{
  const [{Sound},{Flight}]=await Promise.all([
   import('/space/src/ui/sound.ts'),import('/space/src/sim/flight.ts'),
  ])
  const rate=48000,render=new OfflineAudioContext(2,rate*28,rate)
  let frame=0
  const timed=new Proxy(render,{get(ctx,prop){
   if(prop==='currentTime')return frame/50
   if(prop==='state')return 'running'
   const value=Reflect.get(ctx,prop,ctx)
   return typeof value==='function'?value.bind(ctx):value
  }})
  window.AudioContext=class{constructor(){return timed}}
  const sound=new Sound()
  if(sound.enabled||!sound.voice)throw Error("Incorrect initial sound state")
  sound.enabled=true
  await sound.unlock()
  const until=(end,update)=>{for(;frame<50*end;frame++)update()}
  until(2,()=>sound.previewEngine('asterion',1))
  until(4,()=>sound.previewEngine('enterprise',1))
  until(6,()=>sound.previewEngine('asterion',0,false,1))
  until(8,()=>sound.previewEngine('enterprise',0,false,1))
  until(10,()=>sound.previewEngine('enterprise',0,true,1))
  sound.enabled=false
  until(11,()=>sound.previewEngine('enterprise',0,false,1))
  const speech=new Int16Array(12000)
  for(let i=0;i<speech.length;i++)speech[i]=Math.round(3200*Math.sin(i*.27)*Math.sin(Math.PI*i/speech.length))
  sound.speak(speech.buffer)
  until(12,()=>sound.previewEngine('enterprise',1))
  sound.enabled=true
  const enterprise=new Flight('earth','enterprise')
  enterprise.s.burn=1
  enterprise.s.fieldSpeed=100
  until(14,()=>sound.update(enterprise))
  enterprise.paused=true
  until(15,()=>sound.update(enterprise))
  enterprise.paused=false
  enterprise.s.fieldSpeed=0
  enterprise.s.burn=0
  const start=(f,prism,end)=>{
   f.navigate('warp','moon')
   if(f.jump?.prism!==prism)throw Error('Missing drive passage')
   until(end,()=>{f.advance(.02);sound.update(f)})
  }
  start(enterprise,4,19)
  start(new Flight('earth','asterion'),3,23)
  sound.fadeCabin()
  frame=24*50
  for(const [id,end] of [['enterprise',26],['asterion',28]]){
   const f=new Flight('earth',id)
   f.setDrive(8);f.setThrottle(1)
   until(end,()=>{f.advance(.02);sound.update(f)})
   if(f.s.fieldSpeed!==299792458e6)throw Error('Missing high-speed sound case')
  }
  const wav=await render.startRendering()
  const measure=(start,end)=>{
   let sum=0,slope=0,stereo=0,peak=0,step=0
   const a=wav.getChannelData(0),b=wav.getChannelData(1)
   for(let i=Math.round(start*rate);i<Math.round(end*rate);i++){
    sum+=a[i]**2+b[i]**2
    slope+=(a[i]-a[i-1])**2+(b[i]-b[i-1])**2
    stereo+=(a[i]-b[i])**2
    peak=Math.max(peak,Math.abs(a[i]),Math.abs(b[i]))
    step=Math.max(step,Math.abs(a[i]-a[i-1]),Math.abs(b[i]-b[i-1]))
   }
   return {rms:Math.sqrt(sum/(2*rate*(end-start))),roughness:sum?Math.sqrt(slope/sum):0,stereo:sum?stereo/sum:0,peak,step}
  }
  return {trim:measure(1,2),impulse:measure(3,4),bubble:measure(5,6),warp:measure(7,8),duck:measure(9,10),
   muted:measure(10.65,11),voice:measure(11.25,11.55),manual:measure(13,14),pause:measure(14.65,15),
   warpJump:measure(16,17.4),bubbleJump:measure(20,21.4),release:measure(23.55,24),
   fastWarp:measure(25.1,26),fastBubble:measure(27.1,28),all:measure(.03,28)}
 })
 console.log(levels)
 for(const name of ['trim','impulse','bubble','warp','voice','manual','warpJump','bubbleJump','fastWarp','fastBubble']){
  assert.ok(levels[name].rms>.003&&levels[name].rms<.10,name)
 }
 for(const name of ['muted','pause','release'])assert.ok(levels[name].rms<.00015,name)
 assert.ok(levels.trim.roughness>1.5*levels.impulse.roughness)
 assert.ok(Math.abs(levels.bubbleJump.roughness-levels.warpJump.roughness)>.006)
 assert.ok(Math.abs(levels.bubble.stereo-levels.warp.stereo)>.002)
 assert.ok(Math.abs(levels.manual.roughness-levels.warp.roughness)<.009)
 assert.ok(levels.fastWarp.roughness>levels.warp.roughness)
 assert.ok(levels.fastBubble.roughness>levels.bubble.roughness)
 assert.ok(levels.duck.rms/levels.warp.rms>.08&&levels.duck.rms/levels.warp.rms<.17)
 assert.ok(levels.all.peak<.95&&levels.all.step<.15)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
