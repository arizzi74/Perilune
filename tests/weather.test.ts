import test from 'node:test'
import assert from 'node:assert/strict'
import {Color} from 'three'
import {WeatherClock,stormLight,ThunderClock} from '../src/view/weather-clock'
import {Flight,soundings} from '../src/sim/flight'
import {surveyWind} from '../src/sim/giants'
import {localPilot} from '../src/ui/local-pilot'
import {Tape} from '../src/expedition/director/tape'
import {deepScatter} from '../src/expedition/optics/cloud-light'

test('Wind determines canopy drift and local cloud motion independently of the orbital time-lapse',()=>{
 assert.equal(surveyWind('hd189733b',0),2414)
 assert.equal(surveyWind('wasp12b',0),3211)
 for(const id of soundings){
  const f=new Flight(`${id}-storm`),d=f.d
  assert.ok(Math.abs(d.wind)>1,id)
  assert.ok(Math.abs(d.rel.dot(d.east)-d.wind)<1e-6,id)
  assert.ok(Math.abs(d.flow.dot(d.east))<1e-6,id)
  const step=.001,angular=d.wind/(d.r*Math.sqrt(1-d.n.dot(d.b.pole)**2))
  f.setRate(1);f.advance(step)
  assert.ok(Math.abs(f.s.windPhase-step*angular)<1e-10,id)
  f.paused=true;const phase=f.s.windPhase
  f.advance(.35)
  assert.equal(f.s.windPhase,phase)
  assert.equal(Flight.branch(f.snapshot()).s.windPhase,phase)
  const report=localPilot('How strong is the wind?',{primary:id,eastWindMS:d.wind})
  assert.ok(report.message.includes(d.wind>0?'east':'west'),id)
 }
})

test('Cloud motion takes the faster clock without compounding time compression',()=>{
 for(const frames of [4,17,30,60,144]){
  for(const [sim,rate] of [[1,1],[1,60],[10,60],[100,60],[20,3600],[1000,43200],[50000,43200]]){
   const sky=new WeatherClock()
   for(let i=0;i<=frames*2;i++)sky.update({clock:i/frames,time:i/frames*sim,startCount:1},rate)
   assert.ok(Math.abs(sky.value-2*Math.max(sim,rate))<1e-6,'frame rate '+frames+' Hz with '+sim+'× flight and '+rate+'× clouds')
  }
 }
})
test('Pausing, restarting, changing the speed and viewing the map preserve a consistent cloud phase',()=>{
 const f=new Flight('earth')
 const sky=new WeatherClock()
 sky.update(f,1)
 f.setRate(10)
 f.advance(.22);sky.update(f,600)
 assert.ok(Math.abs(sky.value-132)<1e-6)
 f.paused=true;f.advance(.35);sky.update(f,43200)
 assert.ok(Math.abs(sky.value-132)<1e-6)
 f.paused=false
 f.setRate(100);f.advance(.28);sky.update(f,60)
 assert.ok(Math.abs(sky.value-160)<1e-6)
 f.reset('jupiter');sky.update(f,1)
 assert.equal(sky.value,f.time)
 f.advance(.325);sky.update(f,1)
 assert.equal(sky.value,f.time)
 const start=f.time
 for(let i=0;i<60;i++)f.advance(.05)
 sky.update(f,600)
 assert.ok(Math.abs(sky.value-start-1800)<1e-6)
 f.reset('earth');sky.update(f,1)
 assert.equal(sky.value,0)
})

test('Lightning follows the pilot clock, tapers with pressure and leaves a dark interval',()=>{
 let active=false,events=0,previous=-10
 for(let i=0;i<90*60;i++){
  const t=i/60,flash=stormLight(t,5e5)
  assert.ok(flash>=0&&flash<1)
  assert.equal(stormLight(t,0),0)
  assert.equal(stormLight(t,1e8),0)
  assert.ok(stormLight(t,1e7)<=flash)
  if(flash>.1&&!active){
   assert.ok(t-previous>2.5)
   previous=t;events++
  }
  active=flash>.1
 }
 assert.equal(events,20)
})

test('Hot deep gas shifts the hull light gradually while leaving cool decks and clear air alone',()=>{
 const warm=new Color(1,.36,.16)
 const tint=(temperature:number,depth=1)=>{
  const c=warm.clone()
  deepScatter(c,temperature,depth)
  return c
 }
 assert.deepEqual(tint(2700),warm)
 assert.deepEqual(tint(18000,0),warm)
 const white=tint(6200),hot=tint(18000)
 assert.ok(white.r>white.g&&white.g>white.b&&white.b>.5)
 assert.ok(hot.b>hot.g&&hot.g>hot.r&&hot.b<2*hot.r)
 for(let k=2800;k<18500;k+=25){
  const prev=tint(k-25).toArray()
  assert.ok(tint(k).toArray().every((v,i)=>v<=1&&v>=0&&Math.abs(v-prev[i])<.01))
 }
})

test('A storm sends a near crack and a later roll with travel times set at the source',()=>{
 const thunder=new ThunderClock()
 const sample=(t:number,paused=false)=>thunder.sample('neptune',1,t,t<2.8?2e5:1e8,t<2.8?1000:2400,paused)
 for(let i=0;i<345;i++)assert.equal(sample(i*.01).snap,0)
 assert.ok(sample(3.69).snap>.5)
 assert.deepEqual(sample(3.69,true),{snap:0,roll:0})
 assert.ok(sample(4.01).roll>.3)
 assert.equal(sample(7).roll,0)
 assert.ok(sample(19.17).roll>.1)
 assert.equal(thunder.sample('neptune',2,19.17,0,0).roll,0)
})

test('Rewinding a storm recording clears thunder from the previous playback',()=>{
 const f=new Flight('jupiter-storm'),tape=new Tape(20,10),thunder=new ThunderClock()
 for(let i=0;i<=100;i++){
  if(i)f.advance(.1)
  tape.record(f,i===0?0:.1)
 }
 // Replay a pair of flashes under the same flight ID. Sample at exact
 // tape frames, including a paused frame before each playback.
 const times=[0,2.7,2.8,3.8,3.9,4.2,4.5,5.9,6.1,6.3,6.5,7.5,7.8,8.2,9.5]
 const frames=times.map(t=>tape.sample(t)!)
 const play=()=>frames.map(({d,startCount,clock},index)=>
  thunder.sample(d.id,startCount,clock,d.air.pressure,d.air.sound,index===0))
 const first=play()
 assert.ok(first.some(w=>w.snap>.3)&&first.some(w=>w.roll>.2))
 assert.deepEqual(play(),first)
 assert.deepEqual(play(),first)
})

test('Every giant descent gets its first storm flash before canopy release',()=>{
 for(const id of soundings){
  const f=new Flight(`${id}-storm`)
  let flash=0
  for(let i=0;i<45&&f.s.chuteStage>0&&!f.s.destroyed;i++){
   f.advance(.1)
   flash=stormLight(f.clock,f.d.air.pressure)
   if(flash>.5)break
  }
  assert.ok(flash>.5&&f.s.chuteStage>0&&!f.s.destroyed,id)
  f.paused=true
  f.advance(.35)
  assert.equal(stormLight(f.clock,f.d.air.pressure),flash,id)
 }
})
