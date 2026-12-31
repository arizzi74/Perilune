import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight,type Course} from '../src/sim/flight'
import {forecast} from '../src/sim/forecast'
import {canTransfer} from '../src/sim/jovian'
import {elements} from '../src/sim/orbit'
import {B} from '../src/sim/world'
import {configure} from '../src/expedition/survival'

test('Conventional route estimates use the departure window and respect fuel and thrust limits',()=>{
 const worlds=['earth','mars','venus'] as const
 for(const from of worlds)for(const to of worlds)if(from!==to){
  assert.ok(canTransfer(from,to))
  const f=new Flight(from,'enterprise')
  const msg=f.navigate('transfer',to)
  assert.ok(f.guidance?.solar,msg)
  assert.ok(f.guidance.solar.cost>0&&f.guidance.solar.cost<f.s.deltaV)
 }
 assert.ok(canTransfer('earth','moon')&&canTransfer('io','europa'))
 assert.ok(!canTransfer('earth','titan')&&!canTransfer('moon','venus'))
 const f=new Flight(),seed=f.snapshot()
 const estimate=forecast({seed,course:{target:'mars',mode:'orbit',propulsion:'conventional',km:320},trajectory:false})
 assert.ok(estimate.approximate&&!estimate.error)
 assert.equal(estimate.origin,'sun')
 assert.ok(estimate.fuel>7000&&estimate.remaining>0)
 assert.ok(estimate.end-estimate.start>150*86400)
 assert.deepEqual(f.snapshot(),seed)
 assert.match(f.navigate('transfer','venus'),/km\/s of Δv/)
 assert.deepEqual(f.snapshot(),seed)
 const slow=new Flight('earth','lyra')
 assert.match(slow.navigate('transfer','mars'),/Thrust/)
 assert.ok(!slow.ap&&!slow.jump)
})

test('Pausing and aborting during the escape burn preserves the actual parking trajectory',()=>{
 const f=new Flight()
 f.navigate('transfer','mars')
 for(let i=0;i<300&&f.ap&&!f.s.burn;i++)f.advance(.143)
 assert.ok(f.s.burn>0&&f.guidance?.solar)
 f.paused=true
 const before=f.snapshot()
 f.advance(.143)
 assert.deepEqual(f.snapshot(),before)
 f.cancel()
 f.paused=false
 f.advance(.143)
 assert.ok(!f.ap&&!f.jump&&!f.s.burn&&f.time>before.ephemeris.time)
 assert.equal(f.s.prop,before.body.prop)
})

test('Outer-planet departures use the finite burn and keep clear of the atmosphere',()=>{
 for(const target of ['jupiter','saturn','uranus','neptune','ceres','pluto'] as const){
  const f=new Flight('earth','ixian'),{s}=f
  const msg=f.route({target,mode:'orbit',propulsion:'conventional',km:B[target].orbit/1000})
  const a=f.guidance?.solar
  assert.ok(a,msg)
  assert.ok(a.duration>300*86400&&a.cost<s.deltaV)
  assert.equal(f.time,0)
  for(let n=0;n<550&&f.ap&&s.primary==='earth';n++){
   f.advance(.149)
   assert.ok(f.d.alt>f.d.b.atmos&&!f.jump&&!s.fieldSpeed&&!s.destroyed)
  }
  assert.equal(s.primary,'sun',target+' · '+f.events[0]?.text)
  assert.ok(s.impulse>10000)
  assert.ok(canTransfer(target,'earth'))
 }
})

test('Planning an outer planet crossing accounts for life support and ring crossings',()=>{
 const f=new Flight('earth','ixian')
 configure(f.s,true)
 const seed=f.snapshot()
 const plan=forecast({seed,course:{target:'saturn',mode:'orbit',propulsion:'conventional',km:40000},trajectory:true})
 assert.ok(plan.approximate&&!plan.error,plan.error)
 assert.ok(plan.end>600*86400&&plan.end<1600*86400)
 assert.equal(plan.path.length,0)
 assert.match(plan.advisory,/oxygen/)
 assert.match(plan.advisory,/B ring/)
 assert.deepEqual(f.snapshot(),seed)
 const away=new Flight('mars','ixian')
 assert.match(away.route({target:'neptune',mode:'orbit',propulsion:'conventional',km:2400}),/Earth orbit/)
 assert.ok(!away.ap)
})

test('An Io departure establishes a circular Jupiter parking orbit before continuing toward Earth',()=>{
 const route:Course={mode:'orbit',propulsion:'conventional',target:'earth',km:420}
 const underpowered=new Flight('io')
 const before=underpowered.snapshot()
 assert.match(underpowered.route(route),/Jupiter alone/)
 assert.deepEqual(underpowered.snapshot(),before)
 const f=new Flight('io','enterprise'),{s}=f
 f.route(route)
 assert.equal(f.pending?.target,'earth')
 const modes=new Set()
 for(let i=0;i<2200&&f.ap&&!f.guidance?.solar;i++){
  modes.add(f.guidance?.mode)
  f.advance(.143)
  assert.ok(!f.jump&&!s.destroyed&&!s.fieldSpeed)
 }
 assert.deepEqual([...modes],['transfer','orbit'])
 assert.equal(f.pending,undefined)
 assert.equal(s.primary,'jupiter')
 assert.ok(Math.abs(f.d.alt-144e6)<2000)
 assert.ok(elements(B.jupiter,s.p,s.u).e<.01)
 assert.ok(f.guidance?.solar,f.events[0]?.text)
 assert.ok(f.guidance.solar.cost<s.deltaV)
 f.cancel()
 assert.ok(!f.ap&&!f.pending)
})

for(const [origin,target,vehicle,step] of [['earth','mars','pl01',.033],['moon','venus','enterprise',.163],['mars','earth','enterprise',.149]] as const){
 test('Finite '+B[origin].name+' departure, solar coast and orbital capture at '+B[target].name+' with '+vehicle,()=>{
  const f=new Flight(origin,vehicle),{s}=f
  const course:Course={mode:'orbit',propulsion:'conventional',target,km:B[target].orbit/1000}
  if(origin==='moon'){
   const initial=f.time,dv=s.deltaV
   const estimate=forecast({seed:f.snapshot(),course,trajectory:true})
   assert.ok(estimate.approximate&&!estimate.error,estimate.error)
   assert.equal(estimate.origin,'sun')
   f.route(course)
   assert.equal(f.guidance?.mode,'return-orbit')
   assert.equal(f.pending?.target,target)
   f.cancel()
   assert.equal(f.pending,undefined)
   f.route(course)
   for(let n=0;n<2500&&f.ap&&!f.guidance?.solar;n++)f.advance(step)
   assert.equal(s.primary,'earth')
   assert.ok(f.guidance?.solar)
   assert.ok(f.time>initial&&s.deltaV<dv)
   assert.ok(Math.abs(estimate.end-f.time-f.guidance.solar.duration)<86400)
   assert.ok(Math.abs(estimate.fuel-(dv-s.deltaV)-f.guidance.solar.cost)<500)
  }else f.route(course)
  const start=f.time,dv=s.deltaV
  const transfer=f.guidance?.solar
  assert.ok(transfer,f.events[0]?.text)
  const legs=new Set<string>()
  for(let n=0;n<8000&&f.ap;n++){
   legs.add(transfer.phase)
   f.advance(step)
   assert.ok(!f.jump&&!s.fieldSpeed&&!s.destroyed)
  }
  assert.deepEqual([...legs],['parking','injection','escape','coast','trim','approach','capture'])
  assert.ok(!f.ap&&f.events[0]?.kind!=='warn',f.events[0]?.text)
  assert.equal(s.primary,target)
  assert.ok(s.deltaV>0&&dv-s.deltaV>6000)
  assert.ok(Math.abs((dv-s.deltaV)/transfer.cost-1)<.08)
  assert.ok(Math.abs(f.time-start-transfer.duration)<86400)
  const orbit=elements(B[target],s.p,s.u)
  assert.ok(orbit.e<.003&&orbit.pe>B[target].atmos)
  assert.ok(Math.abs(f.d.alt-course.km*1000)<2000)
 })
}
