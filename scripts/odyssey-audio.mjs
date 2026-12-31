// Run against the local Vite server. Exercise the real Web Audio nodes and
// shipped MP3s in a blank document, without booting the game or its renderer.
import assert from 'node:assert/strict'
import {pilot} from './browser.mjs'

const {browser,p,base,errors}=await pilot({local:true,width:340,height:220})
const media=[]
try{
 await p.route(base+'audio-probe.html',route=>route.fulfill({
  contentType:'text/html',body:'<!doctype html><button>Enable sound</button>'
 }))
 p.on('request',req=>{
  const url=new URL(req.url())
  if(url.pathname.endsWith('.mp3'))media.push(url.pathname.slice(new URL(base).pathname.length))
  if(url.origin!==new URL(base).origin||url.pathname.includes('/api/'))errors.push('Unexpected request '+url.pathname)
 })
 await p.goto(base+'audio-probe.html')
 await p.evaluate(async()=>{
  const [{Flight},{Sound},{Score,soundtrack},{stageSwarm,stageMoon},{ENCLOSURE,SECOND_SUN},{shockArrival}]=await Promise.all([
   import('./src/sim/flight.ts'),import('./src/ui/sound.ts'),import('./src/expedition/score.ts'),
   import('./src/odyssey/stage.ts'),import('./src/odyssey/state.ts'),import('./src/odyssey/nova-model.ts')
  ])
  const f=new Flight('jupiter'),sound=new Sound(),score=new Score(sound)
  stageSwarm(f,'pl01',51)
  f.paused=true
  score.tick(f,false,false,false,false)
  sound.update(f)
  if(sound.ctx||score.enabled)throw Error('Sound started before the gesture')
  document.querySelector('button').onclick=()=>{
   window.ready=sound.unlock()
   score.toggle(true)
  }
  window.probe={f,sound,score,soundtrack,stageSwarm,stageMoon,ENCLOSURE,SECOND_SUN,shockArrival}
 })
 assert.deepEqual(media,[])
 await p.getByRole('button').click()
 const stats=await p.evaluate(async()=>{
  const {f,sound,score,soundtrack,stageSwarm,stageMoon,ENCLOSURE,SECOND_SUN,shockArrival}=window.probe
  const ctx=await window.ready
  const startOffsets=new WeakMap(),start=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(when,offset,...args){
   startOffsets.set(this,offset??0)
   return start.call(this,when,offset,...args)
  }
  const check=(ok,message)=>{if(!ok)throw Error(message)}
  const near=(a,b,label,d=.05)=>check(Math.abs(a-b)<d,label+' '+a+' expected '+b)
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  async function until(fn,label){
   for(let i=0;i<500;i++){
    if(fn())return
    if(score.error)throw Error('Music download or decode failed')
    await wait(20)
   }
   throw Error('Timed out waiting for '+label)
  }
  const tick=(voice=false,hidden=false)=>score.tick(f,false,false,voice,hidden)
  const play=cue=>until(()=>{tick();return score.now===cue},cue)
  const seek=age=>{f.odyssey.since=f.time-age}
  const durations={}
  const clip=(name,node,seconds,offset)=>{
   const buffer=node.buffer
   check(buffer.numberOfChannels===2,name+' should be stereo')
   durations[name]=+buffer.duration.toFixed(3)
   near(buffer.duration,seconds,name+' duration',.09)
   near(startOffsets.get(node),offset,name+' entry offset')
   const channel=buffer.getChannelData(0)
   check(channel.some(v=>Math.abs(v)>.01),name+' decoded to silence')
  }
  const rms=meter=>{
   const data=new Float32Array(meter.fftSize)
   meter.getFloatTimeDomainData(data)
   return Math.sqrt(data.reduce((sum,n)=>sum+n*n,0)/data.length)
  }
  await play('Penumbra')
  const cue=score.active,meter=ctx.createAnalyser()
  score.output.connect(meter)
  clip('Penumbra',cue.source,SECOND_SUN,51)
  check(cue.synced&&cue.source.playbackRate.value===0,'Started paused at the ignition chapter')
  await wait(130)
  check(rms(meter)<.00001,'Starting paused held a nonzero sample')
  f.paused=false;tick()
  near(ctx.currentTime-cue.start,51,'Resume at ignition')
  await until(()=>rms(meter)>.0005,'audible Penumbra')
  const normal=score.level**1.5*.92
  await until(()=>score.output.gain.value>.78*normal,'score fade in')
  // Freeze the scene, then resume at the same sample on the same node.
  const before=ctx.currentTime-cue.start
  seek(before);f.paused=true;tick()
  await until(()=>ctx.currentTime-cue.freeze>.22,'pause envelope')
  check(cue.source.playbackRate.value===0,'Paused score was still advancing')
  const paused=rms(meter)
  check(paused<.00001,'Paused score retained a DC offset of '+paused)
  f.paused=false;tick()
  check(score.active===cue&&cue.source.playbackRate.value===1,'Pause replaced or retuned the source')
  near(ctx.currentTime-cue.start,before,'Paused duration leaked into the cue')
  tick(true)
  await until(()=>score.output.gain.value<normal*.059,'voice ducking')
  const ducked=score.output.gain.value
  tick(false,true)
  await until(()=>score.output.gain.value>normal*.41,'background mix')
  check(score.output.gain.value<normal*.54,'Background mix too loud')
  tick()
  await until(()=>score.output.gain.value>normal*.82,'voice release')
  f.actualRate=16;seek(62);tick()
  check(score.active===cue&&cue.source.playbackRate.value===1,'Time acceleration retuned the cue')
  f.actualRate=1;tick()
  check(score.active.source.buffer===cue.source.buffer,'Seeking decoded a second copy')
  near(startOffsets.get(score.active.source),62,'Rejoin after accelerated flight')
  score.select('Traces');await play('Traces')
  clip('Traces',score.active.source,88,0)
  check(!score.active.synced,'A manual track followed flight time')
  score.select('Penumbra');await play('Penumbra')
  near(startOffsets.get(score.active.source),0,'Manual Penumbra should start at zero')
  score.select();tick()
  check(score.active.synced,'Returning to automatic Penumbra did not rejoin the flight clock')
  near(startOffsets.get(score.active.source),62,'Automatic Penumbra')
  seek(SECOND_SUN)
  check(soundtrack(f)==='Traces','Score did not release after ignition')
  score.toggle(false)
  check(!score.now,'Disabled score kept playing')

  // Effects must work independently of music, and load on encounter only.
  check(stageMoon(f),'Lunar staging failed')
  sound.update(f)
  check(!sound.odyssey,'Effects started while sound was disabled')
  sound.enabled=true
  const cabin=ctx.createAnalyser()
  sound.master.connect(cabin)
  const current=()=>sound.odyssey?.current?.node
  const effect=async name=>until(()=>{sound.update(f);return current()},name)
  sound.update(f)
  check(!current(),'Pulse played before the pilot sent it')
  f.odyssey.chapter='moon'
  for(const dt of [.1,.1,.1,.05])f.advance(dt)
  await effect('pulse')
  clip('pulse',current(),4.24,.35)
  check(!current().loop,'The lunar pulse looped')
  await until(()=>rms(cabin)>.0001,'audible lunar pulse')
  check(sound.odyssey.current.pan.pan.value>0,'Missing spatial pulse')
  // Lose the first impact request while the relay continues to play. Keep
  // the successful fetch/decoder real and skip only the retry waiting time.
  const fetchClip=window.fetch
  let attempts=0
  window.fetch=(url,options)=>{
   if(String(url).endsWith('/effects/impact.mp3')&&++attempts===1)
    return Promise.reject(new TypeError('Simulated offline transition'))
   return fetchClip(url,options)
  }
  stageSwarm(f,'pl01',18.375)
  await effect('relay')
  clip('relay',current(),8,18.375%current().buffer.duration)
  check(current().loop,'The receiver should loop')
  const deadlines=sound.odyssey.retryAt
  const retry=deadlines.get('impact')
  check(Number.isFinite(retry)&&retry>ctx.currentTime&&attempts===1,'Missing impact retry delay')
  for(let i=0;i<5;i++)sound.update(f)
  check(attempts===1,'Impact retry flooded the network')
  deadlines.set('impact',ctx.currentTime)
  sound.update(f)
  window.fetch=fetchClip
  check(attempts===2,'Impact did not retry after reconnect')
  f.paused=true;sound.update(f)
  check(!current(),'Relay persisted through pause')
  f.paused=false;await effect('relay')
  await wait(170)
  await until(()=>rms(cabin)>.0001,'audible relay')
  f.actualRate=8;sound.update(f)
  check(!current(),'Effects persisted through time acceleration')
  f.actualRate=1
  const crossing=ENCLOSURE+shockArrival(f.s.relative(f.e,'jupiter').length())
  seek(crossing-.25);sound.update(f)
  check(!current(),'Impact arrived ahead of the front')
  seek(crossing+.18);await effect('impact')
  clip('impact',current(),5.8,.30)
  check(!current().loop,'Hull impulse looped')
  await wait(170)
  await until(()=>rms(cabin)>.0001,'audible shock arrival')
  seek(crossing+6);sound.update(f)
  check(!current(),'Impact persisted after its natural end')
  f.odyssey=undefined;sound.update(f)
  await ctx.close()
  return {durations,paused,ducked,normal,crossing}
 })
 assert.deepEqual([...new Set(media)].sort(),['effects/impact.mp3','effects/pulse.mp3','effects/relay.mp3','score/penumbra.mp3','score/traces.mp3'])
 assert.deepEqual(errors,[])
 console.log('PASS',browser.browserType().name(),stats)
}finally{await browser.close()}
