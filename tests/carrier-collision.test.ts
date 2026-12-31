import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {V,v,cross,right} from '../src/sim/math'
import {rendezvousPoint,podOffset} from '../src/sim/carrier'
import {collisionIn} from '../src/sim/carrier-collision'
import {instruments} from '../src/sim/telemetry'
import {pointJump} from '../src/sim/map-jump'
import {JUNCTION} from '../src/sim/warp'

// The carrier itself is orbiting at several km/s. Set up each encounter
// in its rotated body axes and check the physical motion in those axes.
function approach(p:V,u:V){
 const f=new Flight('earth','galactica'),c=f.s
 f.deployLander()
 f.s.p.copy(c.p).add(p.clone().applyQuaternion(c.q))
 f.s.u.copy(c.u).add(u.clone().applyQuaternion(c.q))
 f.d=instruments(f.s,f.e)
 return f
}
function local(f:Flight){
 const c=f.carrier!
 return f.s.p.clone().sub(c.p).applyQuaternion(c.q.clone().invert())
}

test('A fast pass hits the central hull between steps even at accelerated rates',()=>{
 for(const rate of [1,100,1000]){
  const f=approach(v(1200,0,-500),v(-16000))
  const t=collisionIn(f.carrier!,f.s,20)!
  assert.ok(t>.064&&t<.067)
  f.setRate(rate)
  f.advance(.15/rate)
  assert.equal(f.s.destroyed,'Collision with Galactica')
  assert.ok(f.paused&&!f.ap&&!f.canRecoverLander)
  assert.ok(Math.abs(f.lastContact-16000)<.1)
  assert.ok(Math.abs(local(f).x-(1200-16000*t))<.1)
 }
 const spine=approach(v(140,0,110),v(-2000))
 spine.advance(.14)
 assert.equal(spine.s.destroyed,'Collision with Galactica')
 assert.ok(local(spine).x>60&&local(spine).x<80)
})

test('The flight decks and side apertures are open, including the starboard transfer slot',()=>{
 for(const side of [-1,1]){
  for(const z of [-277,-126,127,282,...(side===1?[0]:[])]){
   const f=approach(v(side*325,0,z),v(-side*300))
   assert.equal(collisionIn(f.carrier!,f.s,.38),undefined)
   f.advance(.38)
   assert.ok(!f.s.destroyed)
   assert.ok(Math.abs(local(f).x-side*211)<.1)
   f.advance(.2)
   assert.equal(f.s.destroyed,'Collision with Galactica')
   assert.ok(Math.abs(local(f).x-side*186.4)<.1)
  }
  for(const direction of [-1,1]){
   const f=approach(v(side*213,-4,direction*520),v(0,0,-direction*2200))
   assert.equal(collisionIn(f.carrier!,f.s,.5),undefined)
   f.advance(.5)
   assert.ok(!f.s.destroyed&&local(f).z*direction< -570)
  }
 }
})

test('Solid armor, roof, floor, drive banks, truss and bridge have distinct collision surfaces',()=>{
 for(const [p,u] of [
  [v(-330,0,0),v(1000)],[v(330,0,42),v(-1000)],
  [v(213,80,0),v(0,-1000)],[v(-213,-80,0),v(0,1000)],
  [v(110,0,950),v(0,0,-2400)],[v(-34,-30,950),v(0,0,-2400)],
  [v(115,100,-280),v(0,-1000)],[v(0,80,-255),v(0,-1000)]
 ]){
  const f=approach(p,u)
  const hit=collisionIn(f.carrier!,f.s,.15)
  assert.ok(hit!==undefined&&hit>0&&hit<.15,p.toArray().join(','))
  f.advance(.15)
  assert.equal(f.s.destroyed,'Collision with Galactica')
  assert.ok(local(f).distanceTo(p.clone().addScaledVector(u,hit))<.1)
 }
})

test('The docking advisory is pure, finite-horizon, and agrees with slow manual flight',()=>{
 const f=approach(v(198),v(-1)),before=structuredClone(f.snapshot())
 const t=collisionIn(f.carrier!,f.s,25)!
 assert.ok(t>11&&t<12)
 assert.equal(collisionIn(f.carrier!,f.s,10),undefined)
 assert.deepEqual(f.snapshot(),before)
 f.setRate(40)
 f.advance(.25)
 assert.ok(!f.s.destroyed)
 f.advance(.1)
 assert.equal(f.s.destroyed,'Collision with Galactica')
 assert.ok(f.lastContact<1.01)
})

test('Transfer departures clear the carrier during long unpowered waits',()=>{
 for(const [origin,mode,target] of [['earth','transfer','moon'],['moon','return','earth'],['io','transfer','europa']] as const){
  const f=new Flight(origin,'galactica')
  f.deployLander()
  assert.ok(f.canRecoverLander)
  assert.equal(collisionIn(f.carrier!,f.s,25),undefined)
  f.navigate(mode,target)
  assert.ok(f.ap)
  for(let i=0;i<500&&f.time<10000&&f.carrierDistance<5000&&f.ap;i++)f.advance(.14)
  assert.ok(!f.s.destroyed&&f.time>=4000,origin+' '+f.s.destroyed)
  assert.ok(f.carrierDistance>800)
 }
})

test('An instantaneous jump across the hull and a later frame switch leave no stale sweep',()=>{
 const f=approach(v(-420),v())
 f.rendezvousCarrier()
 assert.ok(f.jump?.rendezvous)
 const finish=()=>{
  for(let i=0;i<40&&f.ap;i++)f.advance(.13)
  f.advance(.1)
  assert.ok(!f.s.destroyed&&!f.ap)
 }
 finish()
 assert.ok(f.canRecoverLander)
 f.navigate('warp','moon')
 finish()
 assert.equal(f.s.primary,'moon')
 assert.equal(collisionIn(f.carrier!,f.s,25),undefined)
 f.rendezvousCarrier()
 finish()
 assert.ok(f.canRecoverLander)
 f.recoverLander()
 assert.equal(f.s.vehicle,'galactica')
})

test('A natural gravity-frame change cannot draw a chord through the carrier',()=>{
 const f=approach(v(385),v()),c=f.carrier!
 const moon=f.e.get('moon'),earth=f.e.get('earth'),offset=moon.p.clone().sub(earth.p)
 // In lunar coordinates the end position will appear on the opposite
 // side of the carrier if its Earth frame is incorrectly retained.
 f.s.p.copy(c.p).add(offset).addScaledVector(offset,-20000/offset.length())
 f.s.u.copy(c.u).add(moon.v).sub(earth.v)
 f.d=instruments(f.s,f.e)
 f.advance(.01)
 assert.equal(f.s.primary,'moon')
 assert.ok(f.carrierDistance>300e6&&!f.s.destroyed)
})

test('Jump coasts cannot skip imminent contact or insert the lander through the parked hull',()=>{
 const f=approach(v(210),v(-30))
 const before=f.snapshot()
 assert.match(f.navigate('warp','moon'),/clear of Galactica/)
 assert.match(f.rendezvousCarrier(),/clear of Galactica/)
 assert.deepEqual(f.snapshot(),before)
 const g=approach(v(-420),v()),c=g.carrier!
 const berth=rendezvousPoint(c,g.e,JUNCTION)!
 const centre=berth.p.clone().addScaledVector(right(c.q),-podOffset-30)
 const state=g.snapshot()
 const point=pointJump('earth',centre,cross(centre,berth.u).normalize())
 assert.match(g.navigate('warp','earth',undefined,undefined,point),/intersects Galactica/)
 assert.deepEqual(g.snapshot(),state)
})
