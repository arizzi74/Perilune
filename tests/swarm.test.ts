import {test} from 'node:test'
import assert from 'node:assert/strict'
import {v} from '../src/sim/math'
import {COLONY,STREAM,SWARM_FULL,SWARM_LOW,swarmSeeds} from '../src/odyssey/swarm-model'

test('Jovian swarm reproduces a complete sequence of doublings on every replay',()=>{
 const seeds=swarmSeeds(),{life,source,course}=seeds
 assert.deepEqual(swarmSeeds(),seeds)
 const generations=new Map<number,number>()
 for(let i=0;i<COLONY;i++){
  const k=4*i,generation=course[k+1]
  assert.ok(source[k+3]<0)
  generations.set(generation,(generations.get(generation)??0)+1)
  if(i===0){assert.equal(life[k],0);continue}
  const parent=4*(i-(1<<(generation-1)))
  assert.equal(source[k+2],source[parent])
  assert.equal(course[k],source[parent+1])
  assert.ok(life[parent]<life[k]&&life[k]<life[parent+1])
 }
 assert.deepEqual([...generations.values()],[1,1,2,4,8,16,32,64])
})

test('Both detail tiers have a dense orbital phase and settle before ignition',()=>{
 const {life,source,course}=swarmSeeds()
 const observer=v(-.943,.315,-.108).normalize()
 assert.ok(SWARM_LOW<SWARM_FULL)
 for(const tier of [SWARM_LOW,SWARM_FULL]){
  assert.equal((tier-COLONY)%STREAM,0)
  let peak=0,transits=0,limb=0
  for(let i=0;i<tier;i++){
   const k=i*4
   assert.ok(0<=life[k]&&life[k]<life[k+1]&&life[k+1]<.94)
   assert.ok(life[k+2]>0)
   if(life[k]<.5&&life[k+1]>.5)peak++
   if(i<COLONY)continue
   const radial=v().fromArray(source,k),heading=v().fromArray(course,k)
   assert.ok(Math.abs(radial.lengthSq()-1)<1e-6&&Math.abs(heading.lengthSq()-1)<1e-6)
   assert.ok(Math.abs(radial.dot(heading))<1e-6)
   assert.ok(source[k+3]>0&&course[k+3]>0)
   if((i-COLONY)%STREAM===0){
    const alignment=Math.abs(radial.cross(heading).dot(observer))
    if(alignment<.3)transits++
    if(alignment>.65)limb++
   }
  }
  assert.ok(peak>.85*tier)
  // Keep the guided view from collapsing to a single hub or a flat ring.
  assert.ok(transits>0&&limb>0)
 }
})
