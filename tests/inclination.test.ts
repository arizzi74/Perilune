import test from 'node:test'
import assert from 'node:assert/strict'
import '../scripts/terrain'
import {Flight} from '../src/sim/flight'
import {inclination,planeCost} from '../src/sim/incline'
import {forecast} from '../src/sim/forecast'
import {RAD} from '../src/sim/math'
import {relief} from '../src/sim/terrain'

function fly(f:Flight,dt=.107){
 assert.ok(f.ap,f.events[0].text)
 let warp=false,plane=false
 for(let i=0;i<6200&&f.ap;i++){
  const t=f.time
  if(f.jump)warp=true
  if(f.guidance?.plane?.burning)plane=true
  f.advance(dt)
  assert.ok(f.time>=t)
 }
 assert.equal(f.s.destroyed,'')
 assert.ok(!f.ap)
 assert.ok(f.events[0].kind==='good',f.events[0].text)
 return {warp,plane}
}
test('Warp arrivals can target low, polar and retrograde inclinations without consuming propellant',()=>{
 const f=new Flight('io')
 const prop=f.s.prop
 for(const [id,km,tilt] of [['moon',175,90],['europa',240,37.5],['earth',420,180],['jupiter',5000,3.8]] as const){
  f.navigate('orbit',id,km,tilt)
  const {warp,plane}=fly(f)
  assert.ok(warp&&!plane)
  assert.equal(f.d.id,id)
  assert.ok(Math.abs(inclination(f.d)/RAD-tilt)<.02)
  assert.ok(Math.abs(f.d.alt/1000-km)<.3)
  assert.equal(f.s.prop,prop)
 }
})
test('Local plane changes retain altitude, cross the equator and burn real propellant',()=>{
 for(const [id,km,tilt] of [['moon',100,90],['io',130,90],['earth',420,0]] as const){
  const f=new Flight(id)
  const initial=f.s.deltaV,minimum=planeCost(f.d,tilt*RAD)
  f.navigate('orbit',id,km,tilt)
  const {warp,plane}=fly(f)
  assert.ok(!warp&&plane)
  assert.ok(f.s.deltaV<initial-minimum*.95)
  assert.ok(Math.abs(inclination(f.d)/RAD-tilt)<.05)
  assert.ok(Math.abs(f.d.alt/1000-km)<.25)
 }
})
test('Finite altitude transfer plus inclination change can reach a near-geostationary orbit',()=>{
 const f=new Flight('earth')
 const course={mode:'orbit',target:'earth',km:35786,inc:0} as const
 const prediction=forecast({seed:f.snapshot(),course,trajectory:false})
 assert.equal(prediction.error,'')
 assert.ok(prediction.fuel>4800&&prediction.fuel<5900)
 f.navigate('orbit','earth',35786,0)
 const {warp,plane}=fly(f,.063)
 assert.ok(plane&&!warp)
 assert.ok(Math.abs(f.d.alt-35786000)<240)
 assert.ok(inclination(f.d)/RAD<.05)
 assert.ok(f.d.horizontal<3)
})
test('An unaffordable or invalid plane change is rejected before thrust',()=>{
 const f=new Flight()
 const initial=f.snapshot()
 assert.match(f.navigate('orbit','earth',420,90),/Δv/)
 assert.match(f.navigate('orbit','earth',420,190),/degrees/)
 assert.match(f.navigate('orbit','earth',420,-1),/degrees/)
 assert.match(f.navigate('orbit','earth',420,NaN),/degrees/)
 assert.deepEqual(initial,f.snapshot())
 assert.equal(f.ap,false)
})
test('Earth terrain distinguishes highlands, near sea level and open water',()=>{
 const height=(lat:number,lon:number)=>{
  const r=6375e3,a=lat*RAD,b=lon*RAD
  return relief('earth',r*Math.cos(a)*Math.cos(b),r*Math.sin(a),r*Math.cos(a)*Math.sin(b))
 }
 assert.ok(height(27.988,86.925)>5300)
 assert.ok(height(32,88)>4000)
 assert.ok(height(52.37,4.9)<35)
 assert.equal(height(0,-148),0)
})
