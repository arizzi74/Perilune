import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {portPosition} from '../src/sim/carrier'
import {v} from '../src/sim/math'
import {approach,podStatus,withinReach} from '../src/ui/docking'

function pair(){
 const f=new Flight('moon','galactica')
 assert.ok(!withinReach(f))
 f.deployLander()
 assert.ok(f.carrier)
 assert.ok(withinReach(f))
 return f
}
test('The docking display resolves the approach point and 3D drift in current lander axes',()=>{
 const f=pair(),s=f.s,c=f.carrier!
 for(const angle of [0,.3,Math.PI/2,Math.PI]){
  s.q.setFromAxisAngle(v(.2,.6,-.7).normalize(),angle)
  const target=v(-120,30,-60),motion=v(-.5,.4,-.78)
  s.p.copy(portPosition(c)).sub(target.clone().applyQuaternion(s.q))
  s.u.copy(c.u).add(motion.clone().applyQuaternion(s.q))
  const before=s.prop,position=s.p.clone(),velocity=s.u.clone()
  const guide=approach(f)!
  assert.ok(guide.point.distanceTo(target)<1e-7)
  assert.ok(guide.drift.distanceTo(motion)<1e-10)
  assert.ok(Math.abs(guide.closing-motion.dot(target.normalize()))<1e-9)
  assert.equal(guide.ready,false)
  assert.match(podStatus(guide),/^Closing /)
  assert.equal(s.prop,before)
  assert.ok(position.equals(s.p)&&velocity.equals(s.u))
 }
})
test('The instrument applies the actual capture checks including lateral motion',()=>{
 const f=pair(),s=f.s,c=f.carrier!
 s.p.copy(portPosition(c));s.u.copy(c.u)
 assert.equal(approach(f)?.closing,0)
 assert.equal(podStatus(approach(f)!),'Ready to board')
 s.u.x+=1.01
 assert.equal(approach(f)?.ready,false)
 s.u.copy(c.u);f.translation.set(1,0,0)
 assert.equal(approach(f)?.ready,false)
 f.translation.setScalar(0)
 f.recoverLander()
 assert.equal(approach(f),undefined)
})
test('Opening range, crossing motion, distant carriers and autopilot cannot appear docked',()=>{
 const f=pair(),s=f.s,c=f.carrier!
 s.p.copy(portPosition(c));s.p.x+=180
 s.u.copy(c.u);s.u.x+=.6
 assert.match(podStatus(approach(f)!),/^Opening /)
 s.u.copy(c.u);s.u.y+=2
 assert.equal(podStatus(approach(f)!),'Crossing')
 s.p.x+=160000
 assert.equal(approach(f),undefined)
 s.p.copy(portPosition(c))
 f.navigate('land','moon')
 assert.ok(f.ap)
 assert.equal(approach(f),undefined)
 f.cancel();s.primary='earth'
 assert.equal(approach(f),undefined)
})
