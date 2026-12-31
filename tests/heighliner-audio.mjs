// Run with the local Vite server on 5178: node tests/heighliner-audio.mjs
// Render the procedural liner sound with OfflineAudioContext only.
import assert from 'node:assert/strict'
import {pilot as launch} from '../scripts/browser.mjs'

const {browser,p,base,errors}=await launch({local:true,width:240,height:160})
try{
 await p.route(base,r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}))
 await p.goto(base,{waitUntil:'domcontentloaded'})
 const levels=await p.evaluate(async()=>{
  const {Sound}=await import('/space/src/ui/sound.ts')
  const {Flight}=await import('/space/src/sim/flight.ts')
  const rate=48000,render=new OfflineAudioContext(2,rate*32,rate)
  let frame=0
  const timed=new Proxy(render,{get(ctx,prop){
   if(prop==='currentTime')return frame/50
   if(prop==='state')return 'running'
   const value=Reflect.get(ctx,prop,ctx)
   return typeof value==='function'?value.bind(ctx):value
  }})
  window.AudioContext=class{constructor(){return timed}}
  const f=new Flight('earth','aurora'),sound=new Sound()
  sound.enabled=true
  await sound.unlock()
  const sample=(count=1)=>{for(let i=0;i<count;i++,frame++){sound.update(f);if(f.liners.pilot)f.advance(.02)}}
  sample(50)
  const idle=frame/50
  f.chooseLiner('earth','saturn','approach')
  f.releaseLiner()
  sample(100)
  const proximity=frame/50
  f.chooseLiner('earth','saturn','auto')
  let seamAt=0
  while(f.liners.pilot&&frame<31*50){
   const previous=f.liners.pilot.here
   f.advance(.02);sound.update(f);frame++
   if(previous!==f.liners.pilot?.here&&!seamAt)seamAt=frame/50
  }
  const transitEnd=frame/50
  f.paused=true;sample(75)
  const pausedEnd=frame/50
  const output=await render.startRendering()
  const rms=(a,b)=>{
   let sum=0,count=0
   for(let c=0;c<2;c++){
    const data=output.getChannelData(c)
    for(let i=Math.round(a*rate);i<Math.round(b*rate);i++){sum+=data[i]*data[i];count++}
   }
   return Math.sqrt(sum/Math.max(1,count))
  }
  return {idle:rms(0,1),proximity:rms(idle+.35,proximity-.15),transit:rms(4,Math.max(4.5,transitEnd-.8)),
   seam:seamAt?rms(seamAt,seamAt+.32):0,paused:rms(pausedEnd-1,pausedEnd),seamAt,transitEnd}
 })
 assert.ok(levels.idle<.00015,JSON.stringify(levels))
 assert.ok(levels.proximity>.0003,JSON.stringify(levels))
 assert.ok(levels.transit>.0003,JSON.stringify(levels))
 assert.ok(levels.seam>.0003,JSON.stringify(levels))
 assert.ok(levels.paused<.00015,JSON.stringify(levels))
 assert.deepEqual(errors,[])
 console.log('Heighliner audio RMS:',levels)
}finally{await browser.close()}
