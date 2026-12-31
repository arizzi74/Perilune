// Render the PL-01 recovery hardware in isolation, using the same powered
// deorbit and entry handoff as the lesson. Requires local Vite, no WebGL.
import assert from 'node:assert/strict'
import {pilot} from '../scripts/browser.mjs'
const {browser,p,base,errors}=await pilot({local:true,width:240,height:160})
try{
 await p.route(base,r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}))
 await p.goto(base,{waitUntil:'domcontentloaded'})
 const report=await p.evaluate(async()=>{
  const {Sound}=await import('/space/src/ui/sound.ts')
  const {Flight}=await import('/space/src/sim/flight.ts')
  const {Tape}=await import('/space/src/expedition/director/tape.ts')
  const {startBurn}=await import('/space/src/sim/burn.ts')
  const {setWaterMask}=await import('/space/src/sim/terrain.ts')
  setWaterMask(new Uint8Array(await (await fetch('/space/maps/coast.bin')).arrayBuffer()))
  const f=new Flight('earth','pl01'),sound=new Sound()
  const hz=48000,render=new OfflineAudioContext(2,hz*14,hz)
  let t=0
  window.AudioContext=class{constructor(){
   return new Proxy(render,{get(ctx,key){
    if(key==='currentTime')return t
    if(key==='state')return 'running'
    const value=Reflect.get(ctx,key,ctx)
    return typeof value==='function'?value.bind(ctx):value
   }})
  }}
  sound.field=()=>({rotation:f.s.q,speed:0,ride:'',storm:0,flash:0,jet:21,manual:0,pump:false})
  sound.enabled=true
  await sound.unlock()
  // Keep the normal flight mix and control paths, but disconnect steady
  // engine, wind and hull loops so they cannot mask a missing transient.
  sound.master.disconnect()
  const out=render.createGain()
  out.gain.value=.57;out.connect(render.destination)
  sound.effects.master=out
  const at=(time,craft=f)=>{t=time;sound.update(craft)}
  const why=startBurn(f,{delay:60,along:-135,normal:0,radial:0})
  if(why)throw Error(why)
  f.pending={mode:'entry',target:'earth',km:420,vehicle:'pl01'}
  at(0)
  const cues=[]
  // Omit empty stretches of flight on the audio timeline. Each transition
  // gets two seconds, with repeated updates to catch double triggering.
  for(let i=0;i<8000&&!f.s.onGround&&!f.s.destroyed;i++){
   const {shieldOpen,chuteStage}=f.s
   f.advance(1/24)
   const cue=f.s.onGround?'splash':f.s.chuteStage>chuteStage?f.s.chuteStage===1?'drogue':'mains':
    shieldOpen!==f.s.shieldOpen?f.s.shieldOpen?'deploy':'release':''
   if(!cue)continue
   const time=1+cues.length*2
   cues.push({cue,mission:f.elapsed,time})
   at(time);at(time+.1);at(time+1)
  }
  const result=f.result
  f.reset('earth-entry');at(11)
  f.reset('jupiter-storm');at(11.25)
  f.reset('earth');at(11.5)
  sound.enabled=false;f.s.shieldOpen=true;at(11.6)
  sound.enabled=true;at(11.8)
  f.paused=true;f.s.shieldOpen=false;at(12)
  f.paused=false;at(12.25)
  // Replay samples share the live mission number, including after a seek.
  const tape=new Tape()
  tape.record(f,.1,true)
  f.s.shieldOpen=true;tape.record(f,.1,true)
  at(12.4,tape.sample(.1));at(12.5,tape.sample(0));at(12.6,tape.sample(.1))
  f.s.shieldOpen=false;at(12.7)
  f.s.shieldOpen=true;at(13)
  f.reset('earth');at(13.03)
  const output=await render.startRendering()
  const peak=(start,end)=>{
   let max=0
   for(let c=0;c<2;c++){
    const data=output.getChannelData(c)
    for(let i=Math.round(hz*start);i<Math.round(hz*end);i++)max=Math.max(max,Math.abs(data[i]))
   }
   return max
  }
  return {result,cues:cues.map(c=>({...c,peak:peak(c.time,c.time+.4),tail:peak(c.time+1,c.time+1.9)})),
   reset:peak(13,13.03),quiet:Math.max(peak(0,1),peak(11,13),peak(13.16,14)),peak:peak(0,14)}
 })
 console.log(report)
 assert.equal(report.result,'Ocean splashdown')
 assert.deepEqual(report.cues.map(c=>c.cue),['deploy','release','drogue','mains','splash'])
 for(const c of report.cues)assert.ok(c.peak>.005&&c.tail<.001,c.cue)
 assert.ok(report.reset>.005&&report.quiet<.0002&&report.peak<.5)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
