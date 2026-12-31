// Run with the local Vite server on 5178: node tests/cabin-audio.mjs
// Test real Web Audio nodes without a game canvas, audio device or microphone.
import assert from 'node:assert/strict'
import {pilot} from '../scripts/browser.mjs'

const {browser,p,base,errors}=await pilot({local:true,width:240,height:160})
try{
 await p.route(base,r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}))
 await p.goto(base,{waitUntil:'domcontentloaded'})
 for(const rate of [24000,44100,48000]){
  const levels=await p.evaluate(async rate=>{
   const {Sound}=await import('/space/src/ui/sound.ts')
   const {Flight}=await import('/space/src/sim/flight.ts')
   const render=new OfflineAudioContext(2,rate*26,rate)
   let frame=0
   const timed=new Proxy(render,{get(ctx,prop){
    if(prop==='currentTime')return frame/50
    if(prop==='state')return 'running'
    const value=Reflect.get(ctx,prop,ctx)
    return typeof value==='function'?value.bind(ctx):value
   }})
   window.AudioContext=class{constructor(){return timed}}
   const sound=new Sound()
   if(sound.enabled||!sound.voice)throw Error('Incorrect cabin defaults')
   sound.enabled=true
   await sound.unlock()
   const until=(end,update)=>{for(;frame<50*end;frame++)update()}
   until(2,()=>sound.previewEngine('pl01',1))
   until(4,()=>sound.previewEngine('starship',1))
   until(6,()=>sound.previewEngine('galactica',1))
   until(8,()=>sound.previewEngine('galactica',1,true))
   sound.enabled=false
   until(9,()=>sound.previewEngine('starship',1))
   sound.enabled=true
   until(10,()=>sound.previewEngine('starship',1))
   sound.fadeCabin()
   frame=11*50
   const flight=new Flight('earth','galactica')
   const run=end=>until(end,()=>sound.update(flight))
   run(12)
   flight.deployLander();run(13)
   flight.s.throttle=.2
   flight.recoverLander();run(14)
   flight.s.throttle=0
   flight.recoverLander();run(15)
   flight.reset('earth','pl01');run(16)
   flight.reset('earth','starship');flight.s.burn=1;run(18)
   flight.paused=true;run(19)
   flight.reset('earth','galactica');flight.s.burn=1;run(21)
   flight.s.burn=0;run(23)
   until(24,()=>sound.previewEngine('starship',.16))
   until(25,()=>sound.previewEngine('galactica',1))
   sound.fadeCabin();run(26)
   const output=await render.startRendering()
   function measure(start,end){
    let sq=0,diff=0,peak=0,step=0
    for(let i=0;i<2;i++){
     const x=output.getChannelData(i)
     for(let j=Math.round(start*rate);j<Math.round(end*rate);j++){
      const delta=x[j]-(x[j-1]??0)
      sq+=x[j]**2;diff+=delta**2
      peak=Math.max(peak,Math.abs(x[j]))
      step=Math.max(step,Math.abs(delta))
     }
    }
    return {rms:Math.sqrt(sq/(2*rate*(end-start))),roughness:sq?Math.sqrt(diff/sq):0,peak,step}
   }
   return {all:measure(0,26),pl01:measure(1,2),starship:measure(3,4),carrier:measure(5,6),
    ducked:measure(7,8),mute:measure(8.7,9),fade:measure(10.5,11),resume:measure(11,12),
    release:measure(12,12.4),blocked:measure(13,14),lock:measure(14,14.4),reset:measure(15,16),
    liveShip:measure(17,18),paused:measure(18.8,19),liveCarrier:measure(20,21),idle:measure(22.8,23),
    partial:measure(23.5,24),hangarExit:measure(25.3,26)}
  },rate)
  console.log(rate,'Hz, peak',levels.all.peak.toFixed(3),'largest sample step',levels.all.step.toFixed(3))
  assert.ok(levels.all.peak<.95&&levels.all.step<.15)
  for(const name of ['pl01','starship','carrier','liveShip','liveCarrier','release','lock']){
   assert.ok(levels[name].rms>.003&&levels[name].rms<.09,name)
  }
  for(const name of ['mute','fade','resume','hangarExit','blocked','reset','paused','idle']){
   assert.ok(levels[name].rms<.00015,name)
  }
  assert.ok(levels.starship.roughness>levels.pl01.roughness*1.25)
  assert.ok(levels.carrier.roughness<levels.pl01.roughness)
  assert.ok(levels.release.roughness>levels.lock.roughness*1.5)
  assert.ok(levels.partial.rms>.15*levels.starship.rms&&levels.partial.rms<.55*levels.starship.rms)
  const ratio=levels.ducked.rms/levels.carrier.rms
  assert.ok(ratio>.08&&ratio<.17)
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
