import {test} from 'node:test'
import assert from 'node:assert/strict'
import {pole,v} from '../src/sim/math'
import {galaxyStars,galaxyPlanets} from '../src/expedition/galaxy/registry'
import {systemAt} from '../src/expedition/galaxy/model'
import {SUN,chartDirection,inertialDirection,lightYear,position,toInertial} from '../src/expedition/galaxy/spatial'
import {apparentMagnitude,neighboringLights} from '../src/expedition/environment/galactic-neighbors'

test('Galactic longitudes and latitude use the published Solar sky frame',()=>{
 const center=pole(266.4051,-28.936175),north=pole(192.85948,27.12825)
 assert.ok(chartDirection(center).distanceTo(v(-1,0,0))<2e-6)
 assert.ok(chartDirection(north).distanceTo(v(0,1,0))<2e-9)
 const l90=pole(318.00438,48.32964)
 assert.ok(chartDirection(l90).distanceTo(v(0,0,1))<2e-6)
 for(const dir of [center,north,l90,v(-.1,.4,.7),v(0,0,0)]){
  assert.ok(inertialDirection(chartDirection(dir)).distanceTo(dir)<1e-14)
  assert.ok(chartDirection(inertialDirection(dir)).distanceTo(dir)<1e-14)
 }
})

test('Unresolved neighbors come from the addressable chart without adding flight destinations',()=>{
 const before=[galaxyStars.size,galaxyPlanets.size]
 let binaries=0
 for(const n of [1,51705241857,30149651658,50876857621,58333647884,65154744332,100000000000]){
  const list=neighboringLights(n),home=position(n)
  assert.ok(list.length<=49)
  assert.equal(new Set(list.map(s=>s.address)).size,list.length)
  assert.deepEqual(neighboringLights(n),list)
  for(const sample of list){
   assert.notEqual(sample.address,n)
   const {stars,pos}=systemAt(sample.address)
   if(stars.length===2)binaries++
   assert.equal(sample.luminosity,stars.reduce((total,x)=>total+x.luminosity,0))
   assert.ok(stars.some(s=>s.color===sample.color))
   const delta=toInertial(pos).sub(toInertial(home)).divideScalar(lightYear)
   assert.ok(delta.distanceTo(sample.offset)<1e-9)
   assert.ok(delta.length()>0&&delta.length()<=70)
  }
 }
 assert.ok(binaries>0)
 assert.deepEqual([galaxyStars.size,galaxyPlanets.size],before)
})

test('A star close to Sol sees the Sun at its correct relative distance and direction',()=>{
 const address=51705937765
 const full=neighboringLights(address),mobile=neighboringLights(address,true)
 const sol=full.find(star=>star.address===0)!
 assert.ok(mobile.length<=25)
 assert.deepEqual(mobile,[...full.slice(0,24),sol])
 const location=position(address)
 assert.ok(sol)
 assert.equal(sol.luminosity,1)
 assert.ok(chartDirection(sol.offset).add(location).distanceTo(SUN)<1e-10)
 assert.ok(sol.offset.length()<3)
 // Twice the range reduces irradiance by the same factor as a quarter of the luminosity.
 assert.ok(Math.abs(apparentMagnitude(1,32.615638)-4.74)<1e-6)
 assert.ok(Math.abs(apparentMagnitude(1,6)-apparentMagnitude(.25,3))<1e-9)
 assert.ok(neighboringLights(58333647884).every(x=>x.address!==0))
})
