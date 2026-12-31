import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {linerRadius} from '../src/sim/heighliner'
import {canTransfer} from '../src/sim/jovian'
import {elements} from '../src/sim/orbit'
import {B} from '../src/sim/world'

test('Jupiter departure rejects an over-budget moon transfer in place',()=>{
 for(const id of ['io','europa','ganymede','callisto'] as const)assert.ok(canTransfer('jupiter',id))
 assert.ok(!canTransfer('jupiter','titan'))
 const f=new Flight('jupiter','pl01'),before=f.snapshot()
 assert.match(f.route({mode:'orbit',target:'callisto',propulsion:'conventional',km:180}),/km\/s of Δv/)
 assert.deepEqual(f.snapshot(),before)
 assert.ok(!f.ap&&!f.jump)
})

test('Jupiter departure requires enough thrust to brake, even when fuel is plentiful',()=>{
 for(const vehicle of ['lyra','nuclear'] as const){
  const f=new Flight('jupiter',vehicle),before=f.snapshot()
  assert.ok(f.s.deltaV>7000)
  assert.match(f.route({mode:'orbit',target:'io',propulsion:'conventional',km:130}),/Thrust.*brake safely/)
  assert.deepEqual(f.snapshot(),before)
  assert.ok(!f.ap&&!f.jump)
 }
})

for(const [start,vehicle,target] of [['jupiter','pl01','io'],['mars','enterprise','ganymede']] as const){
 test('Powered Jupiter departure to '+B[target].name+' from '+(start==='mars'?'a Heighliner exit':'the Jupiter preset'),()=>{
  const f=new Flight(start,vehicle)
  if(start==='mars'){
   assert.ok(f.chooseLiner('mars','jupiter','auto'))
   for(let i=0;i<1200&&f.ap;i++)f.advance(.143)
   assert.equal(f.liners.arrived,'jupiter')
   assert.ok(Math.abs(f.d.r-linerRadius('jupiter'))<50000)
  }
  const {s}=f,startTime=f.time,dv=s.deltaV
  const msg=f.route({mode:'orbit',target,propulsion:'conventional',km:B[target].orbit/1000})
  assert.ok(f.guidance?.tour,msg)
  const phases=new Set<string>()
  for(let i=0;i<3500&&f.ap;i++){
   const tour=f.guidance?.tour
   if(tour)phases.add(tour.phase)
   f.advance(.143)
   assert.ok(!s.destroyed&&!f.jump&&!s.fieldSpeed)
  }
  assert.ok(!f.ap&&f.events[0]?.kind!=='warn',f.events[0]?.text)
  assert.ok(phases.has('depart')&&phases.has('coast')&&phases.has('trim')&&phases.has('capture'))
  assert.ok(f.time-startTime>40000&&dv-s.deltaV>4000)
  assert.equal(s.primary,target)
  assert.ok(Math.abs(f.d.alt-B[target].orbit)<1000)
  assert.ok(elements(B[target],s.p,s.u).e<.02)
 })
}
