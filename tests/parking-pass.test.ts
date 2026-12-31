import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight,type Course} from '../src/sim/flight'
import {forecast} from '../src/sim/forecast'
import {B,type Id} from '../src/sim/world'
import {elements} from '../src/sim/orbit'
import {instruments} from '../src/sim/telemetry'
import {JUMP_DURATION} from '../src/sim/warp'
import {TAU} from '../src/sim/math'
import {configure} from '../src/expedition/survival'
import {needsParkingPass,parkingPass,parkingWarning} from '../src/expedition/burn/predict'

const route=(target:Id,inc?:number,mode:'warp'|'orbit'='orbit'):Course=>({mode,target,inc,km:B[target].orbit/1000})
function arrive(course:Course){
 const f=new Flight()
 assert.ok(f.navigate(course.mode,course.target,course.km,course.inc))
 for(let i=0;i<100&&f.ap;i++)f.advance(.057)
 assert.equal(f.ap,false)
 assert.equal(f.s.primary,course.target)
 assert.equal(f.s.destroyed,'')
 return f
}
function preview(course:Course,crew=false){
 const f=new Flight()
 if(crew)configure(f.s,true)
 const seed=f.snapshot(),copy=structuredClone(seed)
 const p=forecast({seed,course,trajectory:false})
 assert.deepEqual(seed,copy)
 assert.deepEqual(f.snapshot(),copy)
 assert.equal(p.error,'')
 assert.ok(Math.abs((p.end-p.start)-JUMP_DURATION)<1e-6)
 assert.equal(p.remaining,f.s.deltaV)
 assert.equal(p.fuel,0)
 assert.deepEqual(p.path,[])
 return p
}

test('High-tide Auto insertions avoid spurious warnings even with osculating apoapsis beyond the SOI',()=>{
 assert.equal(needsParkingPass(new Flight()),false)
 for(const target of ['wasp12b','hde','phobos','amalthea'] as const){
  const course=route(target),f=arrive(course)
  assert.ok(needsParkingPass(f))
  assert.equal(preview(course).advisory,'',target)
  if(target!=='wasp12b')continue
  const b=f.d.b,el=elements(b,f.s.p,f.s.u)
  assert.ok(el.ap+b.r>b.soi)
  const before=f.snapshot()
  let t=-1,steps=0
  const event=parkingPass(f,step=>{
   assert.notEqual(step,f)
   assert.ok(step.time>t&&step.s.p.length()<b.soi&&step.d.alt>b.atmos)
   t=step.time;steps++
  })
  assert.equal(event,undefined)
  assert.ok(t-f.time>=2*TAU*Math.sqrt(f.d.r**3/b.mu))
  assert.ok(steps>100&&steps<=6401)
  assert.deepEqual(f.snapshot(),before)
 }
})

test('Inclined jump arrivals warn at the first integrated atmosphere, stellar heat or terrain contact',()=>{
 for(const [target,kind,word] of [
  ['wasp12b','entry','atmosphere'],['hde','thermal','thermal limit'],
  ['phobos','impact','surface'],['amalthea','impact','surface']
 ] as const){
  const course=route(target,90),f=arrive(course),b=f.d.b
  const before=f.snapshot()
  const event=parkingPass(f)
  assert.deepEqual(f.snapshot(),before)
  assert.ok(event,target)
  assert.equal(event.kind,kind,target)
  assert.equal(event.body,target)
  const p=preview(course)
  assert.equal(p.advisory,parkingWarning(f,event))
  assert.ok(p.advisory.includes(word)&&p.advisory.includes(b.name)&&p.advisory.includes('after arrival'))
  if(kind!=='impact')assert.ok(Math.abs(event.p.length()-b.r-b.atmos)<.1)
  // Use different frame sizes from the worker and approach the event at 1×.
  f.setRate(200)
  for(let i=0;i<12000&&!f.s.destroyed&&(!b.atmos||f.d.alt>b.atmos)&&f.time<event.time+20;i++){
   if(f.time>event.time-35)f.setRate(1)
   f.advance(.157)
  }
  assert.ok(Math.abs(f.time-event.time)<1,target+' '+(f.time-event.time))
  if(kind==='thermal')assert.equal(f.s.destroyed,'Stellar thermal overload')
  else if(kind==='entry')assert.ok(f.d.alt<=b.atmos)
  else assert.ok(f.d.height<=0&&f.s.destroyed)
 }
})

test('Sphere changes use the incoming frame until crossing and name the next primary',()=>{
 for(const [target,next] of [['phobos','mars'],['amalthea','jupiter'],['wasp12b','wasp12']] as const){
  const course=route(target,0,'warp'),f=arrive(course)
  let last=f.time
  const event=parkingPass(f,step=>{
   assert.equal(step.s.primary,target)
   last=step.time
  })
  assert.ok(event)
  assert.equal(event.kind,'soi')
  assert.equal(event.body,next)
  assert.ok(last<event.time)
  assert.ok(Math.abs(event.p.length()-f.d.b.soi)<2)
  const p=preview(course)
  assert.ok(p.advisory.includes(B[next].name)&&p.advisory.includes('sphere of influence'))
  const trace=forecast({seed:new Flight().snapshot(),course,trajectory:true})
  assert.equal(trace.advisory,'')
  assert.equal(trace.end,p.end)
 }
})

test('Solar heat uses the flight cutoff and optional crew resources remain isolated',()=>{
 const f=new Flight()
 f.s.primary='sun'
 f.s.p.set(B.sun.r+50000000+1e4,0,0)
 f.s.u.set(-1000,0,0)
 f.d=instruments(f.s,f.e)
 const event=parkingPass(f)
 assert.equal(event?.kind,'thermal')
 assert.ok(Math.abs(event.p.length()-B.sun.r-50000000)<.1)
 assert.match(preview(route('wasp12b',90),true).advisory,/atmosphere/)
})
