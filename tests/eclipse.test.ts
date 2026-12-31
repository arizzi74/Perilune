import test from 'node:test'
import assert from 'node:assert/strict'
import {diskLight,shadowCasters,sunlight} from '../src/sim/eclipse'
import {B,Ephemeris} from '../src/sim/world'
import {Flight,TRANSIT_START} from '../src/sim/flight'
import {v,delta} from '../src/sim/math'

test('A finite solar disk supports total, partial and annular eclipses',()=>{
 assert.equal(diskLight(1,2,1),0)
 assert.equal(diskLight(3,2,1),1)
 assert.equal(diskLight(0,.5,1),.75)
 const expected=1-(2*Math.PI/3-Math.sqrt(3)/2)/Math.PI
 assert.ok(Math.abs(diskLight(1,1,1)-expected)<1e-12)
 for(const r of [.045,.94,1,1.3,834]){
  let last=0
  for(let n=0;n<=200;n++){
   const transmission=diskLight(Math.max(0,r-1+n/100),r,1)
   assert.ok(transmission>=last-1e-7&&transmission<=1)
   last=transmission
  }
 }
})

test('Jupiter transit against independent Horizons vectors at 12:35 TDB',()=>{
 const e=new Ephemeris(),at='jupiter'
 assert.deepEqual(shadowCasters(e,at,e.sunDir(at)).bodies,['amalthea'])
 e.at(TRANSIT_START)
 // Geometric JPL Horizons, 500@599, FRAME, 2026-12-22 12:35 TDB. Kilometers.
 const io=v(303668.8179953662,-121030.2102573564,263717.5486730327)
 const europa=v(511349.7341178199,-179455.4478989482,406195.683986297)
 assert.ok(e.relative('io',at,e.time).p.distanceTo(io.multiplyScalar(1e3))<300)
 assert.ok(e.relative('europa',at,e.time).p.distanceTo(europa.multiplyScalar(1e3))<80)
 assert.deepEqual(shadowCasters(e,at,e.sunDir(at)).bodies,['io','europa'])
 // Each shadow core is dark. A point between them remains illuminated.
 const origin=e.get(at).p
 const shadowPoints=[]
 for(const key of ['io','europa'] as const){
  const pos=e.get(key).p
  const axis=delta(pos,e.get('sun').p).normalize()
  const p=delta(pos,origin)
  p.addScaledVector(axis,-p.dot(axis))
  p.addScaledVector(axis,-Math.sqrt(B.jupiter.r**2-p.lengthSq()))
  const point=origin.clone().add(p)
  assert.equal(sunlight(e,point,at),0)
  shadowPoints.push(point)
 }
 assert.equal(sunlight(e,shadowPoints[0].lerp(shadowPoints[1],.5),at),1)
 e.at(TRANSIT_START+7200)
 assert.deepEqual(shadowCasters(e,at,e.sunDir(at)).bodies,[])
})
test('Observation orbit is bound, allows a conventional descent, and resets its clock',()=>{
 const f=new Flight('jupiter')
 assert.equal(f.time,TRANSIT_START)
 assert.equal(f.elapsed,0)
 assert.equal(f.s.primary,'jupiter')
 assert.ok(Math.abs(f.d.alt-144e6)<1)
 assert.ok(Math.abs(f.d.speed-f.d.ve)<.01)
 f.navigate('entry','jupiter')
 for(let i=0;i<3200&&f.ap;i++){f.advance(.1);assert.ok(!f.jump)}
 assert.match(f.s.destroyed,/1000 bar/)
 assert.ok(f.s.deltaV>200&&f.elapsed>15000)
 f.reset('earth')
 assert.equal(f.elapsed,0)
 assert.equal(f.time,0)
})
