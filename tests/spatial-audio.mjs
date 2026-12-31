// Exercise the complete spatial graph with an isolated, rendered Web Audio
// context and no microphone, credentials or paid services.
import assert from 'node:assert/strict'
import {pilot} from '../scripts/browser.mjs'
const {browser,p,base,errors}=await pilot({local:true,width:240,height:160})
try{
 await p.route(base,r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}))
 await p.goto(base,{waitUntil:'domcontentloaded'})
 for(const rate of [44100,48000]){
  const levels=await p.evaluate(async rate=>{
   const {Sound}=await import('/space/src/ui/sound.ts')
   const {Flight}=await import('/space/src/sim/flight.ts')
   const {Rig}=await import('/space/src/view/rig.ts')
   const {stormLight}=await import('/space/src/view/weather-clock.ts')
   const {v,Q}=await import('/space/src/sim/math.ts')
   const render=new OfflineAudioContext(2,rate*38,rate)
   let frame=0
   const timed=new Proxy(render,{get(ctx,prop){
    if(prop==='currentTime')return frame/50
    if(prop==='state')return 'running'
    const value=Reflect.get(ctx,prop,ctx)
    return typeof value==='function'?value.bind(ctx):value
   }})
   window.AudioContext=class{constructor(){return timed}}
   const f=new Flight('earth')
   const sound=new Sound()
   const side=a=>f.s.q.clone().multiply(new Q().setFromAxisAngle(v(0,1),a))
   const field={rotation:side(1.43),speed:0,ride:'',sealed:false,suited:false,pump:false,storm:0,flash:0,jet:21,manual:0}
   sound.field=()=>field
   sound.enabled=true
   await sound.unlock()
   sound.spatial=rate===48000;sound.mixSettings()
   const until=(end,update)=>{for(;frame<50*end;frame++){update?.();sound.update(f)}}
   until(1)
   f.s.burn=.7;until(3)
   field.rotation=side(-1.43);until(5)
   f.s.burn=0;until(6)
   field.suited=true;until(7)
   until(7.5,()=>field.jet-=.01)
   field.suited=false;field.sealed=true;field.speed=1.6;until(9)
   field.speed=0;field.pump=true;until(10)
   field.suited=true;field.sealed=false;field.pump=false;field.ride='Rover';field.speed=8;until(11)
   field.suited=false;field.ride='';field.speed=0
   sound.notify('Crew rescued');until(12)
   f.d.air.pressure=1e5;field.storm=1;field.flash=.9;until(12.1)
   field.flash=0;until(14)
   field.storm=0;f.paused=true;until(15)
   f.paused=false;sound.intercom=true;sound.mixSettings()
   if(sound.effects.drive.panningModel!==(sound.spatial?'HRTF':'equalpower'))throw Error('Missing spatial mode')
   f.s.burn=.7;until(16)
   sound.fadeCabin();sound.enabled=false
   f.s.burn=0;until(17)
   const input=new Int16Array(16000)
   for(let i=0;i<input.length;i++)input[i]=Math.round(6400*Math.sin(i*.433)*(.64+.36*Math.sin(i*.006)))
   sound.speak(input.buffer)
   until(18)
   sound.enabled=true
   field.rain=.8;field.sea=true;field.speed=0;until(19)
   f.d.id='titan';field.ride='Survey catamaran';field.speed=6.5;until(20)
   f.d.id='mars';field.rain=0;field.sea=false;field.ride='';field.speed=0;field.storm=1;f.d.air.pressure=640;until(21)
   f.d.id='europa';field.storm=0;field.submerged=true;field.ride='Under-ice probe';f.d.air.pressure=0;until(22)
   field.speed=3.4;until(23)
   field.speed=0;field.submerged=false;field.ride='';until(25)
   // Follow the first three optical peaks in a guided Jupiter drop.
   // The live portrait camera sees a cell to its left, then one
   // farther left and a third to its right.
   f.reset('jupiter-storm')
   const rig=new Rig(),flashes=[]
   rig.camera.aspect=360/780
   field.rotation=rig.camera.quaternion
   until(38,()=>{
    f.advance(.02)
    rig.update(f,.02)
    const index=Math.floor(f.clock/4.5),light=stormLight(f.clock,f.d.air.pressure)
    if(light>(flashes[index]?.light??0))flashes[index]={at:frame/50,light}
   })
   const output=await render.startRendering()
   function measure(start,end){
    let sq=0,peak=0,rms=[]
    for(let i=0;i<2;i++){
     let sum=0
     const x=output.getChannelData(i)
     for(let j=Math.round(start*rate);j<Math.round(end*rate);j++){
      sum+=x[j]**2;peak=Math.max(peak,Math.abs(x[j]))
     }
     rms.push(Math.sqrt(sum/(rate*(end-start))));sq+=sum
    }
    return {rms:Math.sqrt(sq/(2*rate*(end-start))),peak,left:rms[0],right:rms[1]}
   }
   const [first,second,third]=flashes.map(({at})=>{
    let loudest={rms:0}
    for(let i=0;i<80;i++){
     const t=at+i*.02,window=measure(t,t+.1)
     if(window.rms>loudest.rms)loudest={...window,delay:t+.05-at}
    }
    return {...loudest,baseline:measure(at,at+.4).rms}
   })
   return {all:measure(0,38),first,second,third,rain:measure(18.5,18.96),methane:measure(19.35,19.94),
    dust:measure(20.3,20.87),sub:measure(21.54,21.94),cavitation:measure(22.5,22.94),vacuum2:measure(24,24.94),vacuum:measure(.1,.94),port:measure(1.4,2.95),starboard:measure(3.55,4.95),
    breath:measure(6.12,6.99),jet:measure(7.1,7.49),walk:measure(7.7,8.98),airlock:measure(9.03,9.96),
    rover:measure(10.24,10.96),radio:measure(11,11.3),thunder:measure(12.5,13.95),pause:measure(14.86,14.98),muted:measure(16.7,16.98),
    intercom:measure(17.2,17.63),hrtf:measure(15.6,15.95)}
  },rate)
  console.log(rate,'Hz',Object.fromEntries(Object.entries(levels).map(([k,v])=>[k,v.rms.toFixed(5)])),levels.port,levels.starboard,levels.all.peak)
  assert.ok(levels.all.peak<.95)
  console.log('Jupiter thunder delays (s)',[levels.first,levels.second,levels.third].map(x=>x.delay.toFixed(2)))
  for(const [crack,arrival] of [[levels.first,.8],[levels.second,1],[levels.third,.8]]){
   assert.ok(Math.abs(crack.delay-arrival)<.2,'Jupiter thunder delay '+crack.delay)
   assert.ok(crack.rms>1.5*crack.baseline,'Jupiter crack masked by the wind')
  }
  assert.ok(levels.second.left>1.04*levels.second.right&&levels.third.right>1.04*levels.third.left,'Jupiter storm bearings')
  for(const name of ['port','starboard','breath','jet','walk','airlock','rover','radio','thunder','intercom','hrtf','rain','methane','dust','sub','cavitation'])
   assert.ok(levels[name].rms>.00015&&levels[name].rms<.22,name+' '+levels[name].rms)
  assert.ok(levels.cavitation.rms>1.3*levels.sub.rms)
  for(const name of ['vacuum','pause','muted','vacuum2'])assert.ok(levels[name].rms<.00015,name+' '+levels[name].rms)
  // Binaural HRTF intentionally has cross-feed, especially at bass
  // frequencies. Equal-power panning should produce a much harder split.
  const separation=rate===48000?1.2:5
  assert.ok(levels.port.left>separation*levels.port.right&&levels.starboard.right>separation*levels.starboard.left)
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
