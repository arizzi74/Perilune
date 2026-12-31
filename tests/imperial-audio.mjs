// Run with the local Vite server on 5178. All output stays inside a browser
// OfflineAudioContext. No speakers, microphone or voice service are used.
import assert from 'node:assert/strict'
import {pilot as launch} from '../scripts/browser.mjs'
const localTest=/^http:\/\/(?:127\.0\.0\.1|localhost):\d+\/space\/$/.test(process.env.TEST_BASE||'')
const {browser,p,base,errors}=await launch({local:!localTest,width:240,height:160})
try{
 await p.route('**/favicon.ico',route=>route.fulfill({status:204}))
 await p.goto(base+'licenses.txt')
 await p.setContent('<!doctype html><link rel=icon href=data:,><title>Flight audio</title>')
 for(const rate of [44100,48000]){
  const levels=await p.evaluate(async rate=>{
   const [{Sound},{Flight},{stagePort}]=await Promise.all([
    import('/space/src/ui/sound.ts'),import('/space/src/sim/flight.ts'),import('/space/src/imperium/approach.ts')
   ])
   const audio=new OfflineAudioContext(2,rate*75,rate)
   let frame=0,sources=0
   const voices=[]
   const clock=new Proxy(audio,{get(ctx,prop){
    if(prop==='currentTime')return frame/50
    if(prop==='state')return 'running'
    if(prop==='createBufferSource')return ()=>{
     const node=ctx.createBufferSource()
     voices.push(node);sources++
     return node
    }
    const value=Reflect.get(ctx,prop,ctx)
    return typeof value==='function'?value.bind(ctx):value
   }})
   window.AudioContext=class{constructor(){return clock}}
   const f=new Flight('earth','ornithopter'),sound=new Sound()
   sound.enabled=true
   await sound.unlock()
   const until=(end,tick=()=>sound.update(f))=>{for(;frame<50*end;frame++){f.clock+=.02;tick()}}
   until(1)
   until(3,()=>sound.previewEngine('ornithopter',.8))
   until(5,()=>sound.previewEngine('lighter',.8))
   until(7,()=>sound.previewEngine('ixian',.8))
   until(8,()=>sound.previewEngine('ixian',.8,true))
   sound.enabled=false
   until(9,()=>sound.previewEngine('ixian',.8))
   sound.enabled=true
   const landed=(id,craft,light='day')=>{
    stagePort(f,id,craft,light)
    f.port.p.set(0,f.s.spec.gearHeight,0)
    f.port.u.setScalar(0);f.port.landed=true
    f.advance(.02)
   }
   landed('caladan','lighter')
   until(11)
   landed('salusa','ixian')
   until(13)
   landed('arrakis','ornithopter')
   until(15)
   stagePort(f,'arrakis','ornithopter')
   f.s.burn=.39;until(17)
   f.paused=true;until(18)
   f.paused=false;until(19)
   f.s.onGround=true;f.s.burn=0;until(20)
   f.reset('moon','ornithopter');until(21)
   f.s.burn=.5;until(22)
   sound.fadeCabin();until(23,()=>{})
   stagePort(f,'ix','ixian')
   f.port.guide()
   until(25,()=>{f.advance(.02);sound.update(f)})
   f.reset('earth','pl01');until(27)
   // Follow the moving front past a parked ship. Only the weather changes.
   const originalSources=sources
   landed('arrakis','ixian','storm')
   f.port.stormClock=18;until(29)
   let arrival=0,roll=0
   until(37,()=>{
    const time=f.port.stormClock=frame/50
    sound.update(f)
    if(!arrival&&sound.imperial.desertRoll>.12)arrival=time-31.8
    roll=Math.max(roll,sound.imperial.desertRoll)
   })
   until(38,()=>sound.update(f,true))
   f.paused=true;until(39)
   f.paused=false;until(40)
   sound.enabled=false;until(41)
   sound.enabled=true;f.port.stormClock=34.42;until(42)
   f.reset('moon','ixian');until(43)
   landed('arrakis','ixian','storm')
   f.port.stormClock=62;until(45)
   f.port.lighting='day';f.port.stormClock=34.42;until(46)
   const extraSources=sources-originalSources
   const step=()=>{sound.update(f);f.advance(.02)}
   // The ordinary forty-four second pass is underground after the lure
   // ends. Isolate that quiet interval from the incoming second call.
   f.e.at(12)
   if(!f.port.startThumper())throw Error('Thumper did not engage on the pad')
   const initial=sources
   until(71,step)
   const loops=voices.slice(initial).filter(v=>v.loop).length
   const strokes=sources-initial-loops
   if(!f.port.startThumper())throw Error('Thumper did not reset')
   until(71.06,step)
   f.paused=true;until(71.5)
   f.paused=false;until(72,step)
   const resumeStrokes=sources-initial-strokes-loops
   until(72.76,step)
   sound.enabled=false;until(73.16,step)
   sound.enabled=true;until(73.96,step)
   f.reset('moon','ixian');until(75)
   const output=await audio.startRendering()
   let peak=0
   const rms=(a,b,channel=-1)=>{
    let sum=0,count=0
    for(let c=0;c<2;c++){
     if(channel>=0&&c!==channel)continue
     const data=output.getChannelData(c)
     for(let i=Math.round(a*rate);i<Math.round(b*rate);i++){
      peak=Math.max(peak,Math.abs(data[i]));sum+=data[i]*data[i];count++
     }
    }
    return Math.sqrt(sum/count)
   }
   const balance=(a,b)=>rms(a,b,0)-rms(a,b,1)
   rms(46,75)
   const bands=[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26].map(n=>rms(n+.4,n+.99))
   return {idle:bands[0],kite:bands[2],lighter:bands[4],courier:bands[6],quiet:bands[7],muted:bands[8],
    sea:bands[10],storm:bands[12],sand:bands[14],wings:bands[16],paused:bands[17],resumed:bands[18],
    contact:rms(19.002,19.18),after:bands[19],vacuum:bands[20],power:bands[21],faded:bands[22],
    ix:bands[24],switch:bands[26],clear:rms(28,29),inside:rms(31.3,33.5),echo:rms(34.4,35.8),
    speaking:rms(37.4,38),held:rms(38.4,39),resume:rms(39.4,40),off:rms(40.4,41),back:rms(41.4,42),
    space:rms(42.4,43),passed:rms(44,45),day:rms(45.4,46),arrival,roll,extraSources,
    loops,strokes,impact:rms(46,46.26),gap:rms(46.7,47.1),crossing:rms(58.5,59.1),settled:rms(70.4,71),
    left:balance(58.62,59.12),right:balance(64.66,65.15),
    holdHit:rms(71.33,71.5),resumeStrokes,mutedHit:rms(73,73.16),departed:rms(74.4,75),peak}
  },rate)
  console.log(rate,Object.fromEntries(Object.entries(levels).map(([k,v])=>[k,+v.toFixed(5)])))
  for(const key of ['idle','muted','paused','vacuum','faded','switch'])assert.ok(levels[key]<.0001,key)
  for(const key of ['kite','lighter','courier','sea','storm','sand','wings','resumed','power','ix'])assert.ok(levels[key]>.00025&&levels[key]<.055,key)
  assert.ok(levels.quiet<levels.courier*.21)
  assert.ok(levels.contact>levels.after*1.6)
  assert.ok(levels.inside>.003&&levels.inside<.035)
  assert.ok(levels.echo>.003&&levels.echo<.035)
  assert.ok(levels.arrival>2.2&&levels.arrival<2.8&&levels.roll>.2)
  for(const key of ['clear','passed','day','speaking'])assert.ok(levels[key]<levels.inside*.28,key)
  for(const key of ['held','off','space'])assert.ok(levels[key]<.0001,key)
  for(const key of ['resume','back'])assert.ok(levels[key]>.003,key)
  assert.equal(levels.extraSources,0)
  assert.equal(levels.loops,4)
  assert.equal(levels.strokes,20)
  assert.equal(levels.resumeStrokes,1)
  assert.ok(levels.impact>.006&&levels.impact<.065)
  assert.ok(levels.crossing>.003&&levels.crossing<.035)
  assert.ok(levels.left>0&&levels.right<0)
  for(const key of ['gap','settled'])assert.ok(levels[key]<levels.crossing*.24,key)
  for(const key of ['holdHit','mutedHit','departed'])assert.ok(levels[key]<.0001,key)
  assert.ok(levels.peak<.4)
 }
 // The two opposed blade banks push air twice per revolution. Check
 // modulation of the actual rendered signal well below and above the
 // visual sampling limit. A frame-driven oscillator aliases at 8 FPS.
 const pulse=await p.evaluate(async()=>{
  const [{ImperialAudio},{kiteBench},{seeded}]=await Promise.all([
   import('/space/src/ui/imperial-audio.ts'),import('/space/src/sim/kite-flight.ts'),import('/space/src/sim/math.ts')
  ])
  const rate=24000,audio=new OfflineAudioContext(1,rate*6,rate)
  let time=0
  const ctx=new Proxy(audio,{get(target,key){
   if(key==='currentTime')return time
   const x=Reflect.get(target,key,target)
   return typeof x==='function'?x.bind(target):x
  }})
  const noise=ctx.createBuffer(1,3*rate,rate),rand=seeded(88)
  const samples=noise.getChannelData(0)
  for(let i=0;i<samples.length;i++)samples[i]=rand()*2-1
  const master=ctx.createGain(),power=.49
  master.connect(ctx.destination)
  const cockpit=new ImperialAudio(ctx,noise,master)
  for(const fps of [8,60])for(let i=0;i<3*fps;i++){
   time=(fps===8?0:3)+i/fps
   cockpit.update('ornithopter',power,false)
  }
  const data=(await audio.startRendering()).getChannelData(0),hz=kiteBench(power).hz
  const strength=(start,h)=>{
   let accum=0,a=0,b=0
   for(let i=start*rate;i<(start+2)*rate;i++){
    const energy=data[i]**2,phase=2*Math.PI*i*h/rate
    a+=energy*Math.cos(phase);b+=energy*Math.sin(phase);accum+=energy
   }
   return Math.hypot(a,b)/accum
  }
  return [1,4].map(t=>[strength(t,2*hz),strength(t,2*hz-3),strength(t,2*hz+3)])
 })
 console.log('Kite pressure modulation at 8 and 60 FPS',pulse)
 for(const [peak,before,after] of pulse)assert.ok(peak>.07&&peak>2*Math.max(before,after))
 assert.deepEqual(errors,[])
}finally{await browser.close()}
