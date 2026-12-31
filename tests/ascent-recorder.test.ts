import test from 'node:test'
import assert from 'node:assert/strict'
import {LaunchPhysics} from '../src/expedition/ascent/physics'
import {LaunchRecorder,ParcelEmitter} from '../src/expedition/ascent/recorder'
import {v} from '../src/sim/math'

// Include the private guidance history and aerodynamic cache in exact
// comparisons. The ephemeris' rolling cache can have a different extent.
function state(s:LaunchPhysics){
 const {e,onTrail,onSubstep,...flight}=s
 return structuredClone({...flight,clock:e.time,earth:e.get('earth')})
}

test('Launch recording preserves every stage and the reference trajectory across frame rates',()=>{
 for(const dt of [1/60,.143,2000]){
  const live=new LaunchPhysics(),reference=new LaunchPhysics(),log=new LaunchRecorder(live)
  assert.equal(log.length,1)
  assert.equal(log.sample(0).time,-10)
  for(let i=0;i<40000&&live.stage!=='orbit'&&live.stage!=='failed';i++){
   live.advance(dt);reference.advance(dt)
  }
  assert.equal(live.stage,'orbit',live.error)
  assert.deepEqual(state(live),state(reference))
  const phases:string[]=[]
  let prev=-Infinity
  for(let i=0;i<log.length;i++){
   const row=log.sample(i)
   if(row.stage!==phases.at(-1))phases.push(row.stage)
   assert.ok(row.time>prev&&(!i||row.time-prev<.150001))
   assert.equal(log.indexAt(row.time),i)
   prev=row.time
  }
  assert.deepEqual(phases,['countdown','booster','hot','upper','coast','insertion','orbit'])
  assert.equal(prev,live.time)
  assert.ok(Math.abs(log.length-(live.time+10)*10)<10)
  assert.ok(log.byteLength<3*1024*1024)
  const n=log.length
  live.advance(2000);log.capture()
  assert.equal(log.length,n)
 }
})

test('A full 30-minute launch window retains one ephemeris seed and under 8 MiB of sample buffers',()=>{
 const s=new LaunchPhysics(),snapshot=s.e.snapshot.bind(s.e)
 let seeds=0
 s.e.snapshot=()=>{seeds++;return snapshot()}
 const log=new LaunchRecorder(s)
 // Add just enough speed to stay aloft through the launch deadline.
 s.advance(480)
 s.auto=false;s.requestedPitch=0;s.requestedThrottle=1;s.advance(2)
 s.requestedThrottle=0;s.advance(2000)
 assert.equal(s.stage,'failed')
 assert.match(s.error,/launch window/)
 assert.equal(log.sample(log.length-1).time,s.time)
 assert.equal(seeds,1)
 assert.ok(log.length>=18100&&log.length<18110)
 assert.ok(log.byteLength<8*1024*1024)
 log.resume(0)
 assert.equal(s.time,-10)
 assert.equal(log.length,1)
 assert.ok(log.byteLength<128*1024)
})

test('Scrubbing keeps the source untouched and restarts reproduce orbit down to the last bit',()=>{
 // Earth's ephemeris discards its oldest boundaries at 12 h.
 const live=new LaunchPhysics(42800),view=new LaunchPhysics(live.epoch),log=new LaunchRecorder(live)
 const pad=state(live)
 live.advance(2000)
 const orbit=state(live),length=log.length,bytes=log.byteLength
 let emitted=0
 view.onTrail=view.onSubstep=()=>{emitted++}
 for(const time of [580,499,222,140,51,0,-10]){
  const index=log.indexAt(time),row=log.sample(index)
  log.restore(index,view)
  assert.equal(emitted,0)
  assert.equal(view.time,row.time)
  assert.equal(view.stage,row.stage)
  assert.equal(view.u.length(),row.speed)
  assert.equal(view.separated?view.throttle:view.booster.throttle,row.throttle)
  assert.equal(view.booster.prop,row.boosterProp)
  assert.deepEqual(state(live),orbit)
  assert.equal(log.length,length)
  const expected=state(view)
  if(time===-10)assert.deepEqual(expected,pad)
  view.p.setScalar(0);view.booster.q.identity();row.alt=-1
  assert.ok(log.sample(index).alt>0)
  log.resume(index)
  assert.deepEqual(state(live),expected)
  assert.equal(log.length,index+1)
  assert.equal(log.indexAt(1e9),index)
  if(time<=51)assert.ok(log.byteLength<bytes/2)
  live.advance(2000)
  assert.deepEqual(state(live),orbit)
  assert.equal(log.length,length)
 }
})

test('Mid-flight practice, exact holds and manual engine cuts preserve pending pilot commands',()=>{
 const s=new LaunchPhysics(12000),view=new LaunchPhysics(s.epoch)
 s.advance(205.023)
 s.auto=false;s.requestedPitch=.41;s.requestedThrottle=.74
 s.advance(.17)
 const practice=state(s),log=new LaunchRecorder(s)
 assert.equal(log.length,1)
 assert.equal(log.sample(0).throttle,.74)
 assert.equal(log.sample(0).auto,false)
 s.requestedThrottle=0;s.advance(.027)
 assert.equal(s.stage,'coast')
 assert.equal(log.length,2)
 s.advance(.011);log.capture()
 const hold=log.length-1
 s.requestedPitch=.52;log.capture()
 assert.equal(log.length,hold+1)
 assert.equal(log.sample(hold).time,s.time)
 log.restore(hold,view)
 assert.deepEqual(state(view),state(s))
 // Auto needs to know the previous step was manual to exit this early coast.
 s.auto=true;log.capture()
 s.advance(30)
 assert.equal(s.stage as string,'upper')
 const expected=state(s)
 log.resume(hold)
 s.advance(30)
 assert.deepEqual(state(s),expected)
 log.resume(0)
 assert.deepEqual(state(s),practice)
 s.requestedThrottle=.32;s.advance(.4)
 assert.equal(log.sample(log.length-1).throttle,.32)
 assert.equal(log.sample(0).throttle,.74)
})

test('Failures are recorded at their terminal step and can be retried from the previous state',()=>{
 const s=new LaunchPhysics(),view=new LaunchPhysics(),log=new LaunchRecorder(s)
 s.auto=false;s.requestedPitch=NaN;s.advance(1)
 assert.equal(log.length,2)
 assert.equal(log.sample(0).stage,'countdown')
 assert.equal(log.sample(1).stage,'failed')
 assert.equal(log.indexAt(-10),1)
 log.restore(1,view)
 assert.match(view.error,/control input/)
 log.resume(0)
 assert.equal(s.error,'')
 assert.equal(s.auto,true)
 s.auto=false;s.requestedThrottle=.4;s.advance(20)
 log.restore(log.length-1,view)
 assert.equal(view.stage,'failed')
 assert.equal(view.time,0)
 assert.match(view.error,/lift off/)
 log.resume(0)
 s.auto=true;s.advance(150)
 s.auto=false;s.requestedThrottle=0;s.advance(10)
 log.restore(log.length-1,view)
 assert.match(view.error,/separation/)
 assert.deepEqual(state(view),state(s))
 log.resume(log.indexAt(139))
 s.auto=true;s.advance(2000)
 assert.equal(s.stage,'orbit')
 assert.equal(s.error,'')
})

test('Plume history matches live rotating-pad parcels for 37 seconds and resumes at the same spacing',()=>{
 const s=new LaunchPhysics(14000),log=new LaunchRecorder(s),emitter=new ParcelEmitter()
 const parcels:number[][]=[]
 s.onTrail=x=>emitter.record(x,(time,east,height,south)=>{
  if(!parcels.length){
   const rel=v(0,0,123).applyQuaternion(s.booster.q).add(s.booster.p).sub(s.pad)
   assert.deepEqual([east,height,south],[rel.dot(s.east),rel.dot(s.up),rel.dot(s.south)])
  }
  parcels.push([time,east,height,south])
 })
 s.advance(160)
 function trail(i:number){
  const out:number[][]=[]
  log.trail(i,(...point)=>out.push(point))
  return out
 }
 const i=log.indexAt(78),end=log.sample(i).time
 const past=parcels.filter(([t])=>t>=end-37&&t<=end)
 assert.ok(past.length>500)
 assert.deepEqual(trail(i),past)
 assert.deepEqual(trail(0),[])
 assert.deepEqual(trail(log.length-1),[])
 const j=log.indexAt(47),start=log.sample(j).time
 log.resume(j)
 const next=new ParcelEmitter(),replayed:number[][]=[]
 log.seedEmitter(j,next)
 s.onTrail=x=>next.record(x,(...point)=>replayed.push(point))
 s.advance(100)
 assert.deepEqual(replayed,parcels.filter(([t])=>t>start))
 assert.deepEqual(trail(i),past)
 log.resume(j)
 s.auto=false;s.requestedThrottle=0;s.advance(.1);log.capture()
 log.seedEmitter(log.length-1,emitter)
 assert.equal(emitter.active,false)
})

test('Nearest frame lookup clamps endpoints and invalid seeks leave both states intact',()=>{
 const s=new LaunchPhysics(),view=new LaunchPhysics(),log=new LaunchRecorder(s)
 s.advance(3)
 const initial=state(s),untouched=state(view)
 assert.equal(log.indexAt(-1e9),0)
 assert.equal(log.indexAt(-9.96),0)
 assert.equal(log.indexAt(-9.94),1)
 assert.equal(log.indexAt(1e9),log.length-1)
 for(const i of [-1,.5,log.length,NaN,Infinity]){
  assert.throws(()=>log.sample(i),RangeError)
  assert.throws(()=>log.restore(i,view),RangeError)
  assert.throws(()=>log.resume(i),RangeError)
  assert.throws(()=>log.trail(i,()=>{}),RangeError)
 }
 assert.throws(()=>log.indexAt(NaN),RangeError)
 assert.throws(()=>log.restore(0,s))
 assert.throws(()=>log.restore(0,new LaunchPhysics(1)))
 assert.throws(()=>new LaunchRecorder(s))
 assert.deepEqual(state(s),initial)
 assert.deepEqual(state(view),untouched)
 const recent=log.sample(log.length-1)
 s.booster.p.x=NaN
 assert.throws(()=>log.capture(),RangeError)
 assert.deepEqual(log.sample(log.length-1),recent)
 log.resume(log.length-1)
 assert.deepEqual(state(s),initial)
 log.dispose()
 assert.equal(s.onSubstep,undefined)
 assert.equal(log.byteLength,0)
 assert.throws(()=>log.capture())
 s.advance(1)
 assert.equal(log.length,0)
 const corrupt=new LaunchPhysics()
 corrupt.time=NaN
 assert.throws(()=>new LaunchRecorder(corrupt),RangeError)
 assert.equal(corrupt.onSubstep,undefined)
})
