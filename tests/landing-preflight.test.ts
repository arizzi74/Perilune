import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight,Course} from '../src/sim/flight'
import {forecast} from '../src/sim/forecast'
import {DRY,EXHAUST} from '../src/sim/ship'
import {B,Id} from '../src/sim/world'

function departure(deltaV:number){
 const f=new Flight('earth')
 f.s.prop=DRY*Math.expm1(deltaV/EXHAUST)
 return f
}
function predict(f:Flight,mode:Course['mode'],target:Id,km=B[target].orbit/1000){
 return forecast({seed:f.snapshot(),course:{mode,target,km},trajectory:false})
}
function expectRefusal(f:Flight,mode:Course['mode'],target:Id,km?:number){
 const state=f.snapshot(),selected=f.target
 assert.match(f.navigate(mode,target,km),/propellant/i,target)
 assert.equal(f.events[0]?.kind,'warn',target)
 assert.ok(!f.ap&&!f.jump&&!f.pending,target)
 assert.equal(f.target,selected,target)
 assert.deepEqual(f.snapshot(),state,target)
}
function finish(f:Flight){
 assert.ok(f.ap,f.events[0]?.text)
 for(let i=0;i<1200&&f.ap;i++)f.advance(.143)
 assert.ok(!f.ap&&!f.s.destroyed,f.guidance?.label||f.s.destroyed)
 assert.equal(f.events[0]?.kind,'good',f.events[0]?.text)
}

test('A survey orbit is reachable even when the subsequent powered landing is unaffordable',()=>{
 // These partial tanks still have more than 4 km/s. The cost of the
 // braking burn depends on the world, even above that reserve.
 for(const [id,budget] of [['trappistd',7300],['trappisth',6700],['proximad',5600]] as const){
  const f=departure(budget),initial=f.snapshot()
  const orbit=predict(f,'warp',id),landing=predict(f,'land',id)
  assert.equal(orbit.error,'',id)
  assert.match(orbit.advisory,/too little fuel to land/i,id)
  assert.match(landing.error,/propellant/i,id)
  assert.deepEqual(f.snapshot(),initial)
  expectRefusal(f,'land',id)
  f.navigate('warp',id)
  finish(f)
  assert.equal(f.s.primary,id)
  assert.equal(f.s.prop,initial.body.prop)
  expectRefusal(f,'land',id)
 }
})

test('A full tank permits a TRAPPIST-1 d landing and the predicted one-way trip preserves its reserve',()=>{
 const f=new Flight('earth')
 const plan=predict(f,'land','trappistd')
 assert.equal(plan.error,'')
 assert.match(plan.advisory,/too little fuel to launch/i)
 f.navigate('land','trappistd')
 finish(f)
 assert.equal(f.s.primary,'trappistd')
 assert.ok(f.s.onGround&&f.s.prop>0)
 assert.ok(Math.abs(f.s.deltaV-plan.remaining)<1)
 expectRefusal(f,'launch','trappistd')
 expectRefusal(f,'orbit','trappistd')
})

test('Entry and landing both protect the departure orbit if the ship cannot deorbit at Venus or Titan',()=>{
 for(const id of ['venus','titan'] as const){
  const f=departure(65)
  for(const mode of ['entry','land'] as const){
   assert.match(predict(f,mode,id).error,/propellant/i,id)
   expectRefusal(f,mode,id)
  }
 }
})

test('The entry forecast distinguishes a one-way Venus landing from a Titan landing with return fuel',()=>{
 const f=new Flight('earth'),initial=f.snapshot()
 const venus=predict(f,'entry','venus'),titan=predict(f,'entry','titan')
 for(const plan of [venus,titan]){
  assert.equal(plan.error,'')
  assert.ok(plan.remaining>4000)
 }
 assert.match(venus.advisory,/too little fuel to launch/i)
 assert.equal(titan.advisory,'')
 assert.deepEqual(f.snapshot(),initial)
})

test('High Mercury orbit consumes the landing reserve that suffices from the default parking orbit',()=>{
 const f=departure(4100)
 assert.equal(predict(f,'land','mercury').error,'')
 const high=predict(f,'warp','mercury',12000)
 assert.equal(high.error,'')
 assert.match(high.advisory,/too little fuel to land/i)
 assert.match(predict(f,'land','mercury',12000).error,/propellant/i)
 expectRefusal(f,'land','mercury',12000)
})

test('A rejected orbit change at Ceres cancels the entire landing before the jump',()=>{
 const f=departure(10),initial=f.snapshot()
 const plan=predict(f,'land','ceres',520)
 // The first burn is unaffordable, so the trial stops with fuel still
 // in the tanks. Checking for an empty tank alone misses this refusal.
 assert.match(plan.error,/orbit change/i)
 assert.equal(plan.fuel,0)
 assert.equal(f.navigate('land','ceres',520),plan.error)
 assert.equal(f.events[0]?.kind,'warn')
 assert.ok(!f.ap&&!f.jump&&!f.pending)
 assert.deepEqual(f.snapshot(),initial)
})

test('Airless low-gravity destinations account for both braking and relaunch fuel',()=>{
 for(const [id,budget,km] of [['ceres',140,85],['phobos',2,1.8],['bennu',1,.65]] as const){
  const f=departure(budget)
  assert.match(predict(f,'land',id,km).error,/propellant/i,id)
  expectRefusal(f,'land',id,km)
 }
 // The same small reserve is enough for a round trip at Dimorphos
 // but only reaches the surface at Bennu.
 for(const id of ['dimorphos','bennu'] as const){
  const f=departure(40),plan=predict(f,'land',id)
  assert.equal(plan.error,'',id)
  f.navigate('land',id)
  finish(f)
  assert.ok(f.s.onGround&&f.s.primary===id)
  if(id==='bennu'){
   assert.match(plan.advisory,/launch/)
   expectRefusal(f,'launch',id)
  }else{
   assert.equal(plan.advisory,'')
   f.navigate('launch',id)
   finish(f)
   assert.ok(!f.s.onGround&&f.s.deltaV>0&&f.d.height>0)
  }
 }
})
