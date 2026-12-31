import '../scripts/terrain'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {B} from '../src/sim/world'
import {elements} from '../src/sim/orbit'
import {vehicles} from '../src/sim/vehicles'
import {reviewCheckpoint} from '../src/expedition/flight-file'
import {configure} from '../src/expedition/survival'
import {flyOrbit} from '../src/expedition/ascent/handoff'
import {AscentRun} from '../src/expedition/ascent/mission'
import {LaunchPhysics,adapter,cargoMass,superHeavy} from '../src/expedition/ascent/physics'
import {LaunchRecorder} from '../src/expedition/ascent/recorder'
import {canRelaunch,recovery} from '../src/expedition/ascent/relaunch'

for(const id of ['starship','pl01'] as const){
 test(id+' Earth recovery, serviced relaunch and orbit insertion keep this voyage intact',()=>{
  const f=new Flight('earth',id)
  const {s}=f
  assert.ok(!canRelaunch(f))
  f.liners.connect('caladan','ix')
  const crew=configure(s,true)!
  f.navigate('entry','earth')
  for(let n=0;n<5100&&f.ap;n++)f.advance(.143)
  assert.ok(s.onGround&&canRelaunch(f),s.destroyed||f.events[0]?.text)
  assert.ok(s.prop<s.spec.propellant)
  const before=f.snapshot(),serial=f.startCount,log=f.record.count,age=crew.age
  const mission=recovery(f)
  assert.ok(mission)
  const {state:a}=new AscentRun('dawn',mission)
  assert.equal(a.epoch,f.time)
  assert.deepEqual(a.e.snapshot(),before.ephemeris)
  const cargo=id==='pl01'
  const nominal=vehicles.starship.dry+vehicles.starship.propellant+superHeavy.dry+superHeavy.propellant
  assert.equal(a.mass,nominal+(cargo?s.spec.dry+s.spec.propellant+adapter:0))
  const recorder=new LaunchRecorder(a)
  a.advance(300)
  assert.ok(!flyOrbit(f,a).ok)
  assert.deepEqual(f.snapshot(),before)
  const replay=new AscentRun('day',mission).state
  const i=recorder.indexAt(156)
  recorder.restore(i,replay)
  assert.equal(replay.payload,cargo?cargoMass:0)
  recorder.resume(i)
  assert.equal(a.mass,replay.mass)
  assert.ok(a.p.equals(replay.p))
  a.advance(960)
  recorder.dispose()
  assert.equal(a.stage,'orbit',a.error)
  assert.deepEqual(f.snapshot(),before)
  assert.ok(flyOrbit(f,a,true).ok)
  assert.equal(f.startCount,serial)
  assert.equal(s,f.s)
  assert.equal(s.vehicle,id)
  assert.equal(s.onGround,false)
  assert.ok(!s.chuteStage&&!s.chutesSpent&&!s.gearDown&&!s.shieldOpen&&!f.splash&&!f.result)
  assert.ok(!f.paused&&!f.jump&&!f.ap)
  assert.equal(f.record.count,log)
  assert.equal(f.time,a.e.time)
  assert.equal(s.prop,cargo?s.spec.propellant:a.prop)
  assert.equal(s.offloaded,before.body.offloaded)
  assert.ok(s.impulse>before.body.impulse+8000)
  assert.ok(Math.abs(s.p.distanceTo(a.p)-(cargo?13.2:0))<1e-6)
  assert.ok(Math.abs(s.u.distanceTo(a.u)-(cargo?.45:0))<1e-6)
  assert.ok(Math.abs(s.services!.age-age-10-a.time)<1e-6)
  assert.ok(f.clockLag>before.clockLag)
  assert.ok(Math.abs(f.shipTime+f.clockLag-f.elapsed)<1e-6)
  assert.deepEqual(f.liners.links,before.linerLinks)
  const orbit=elements(B.earth,s.p,s.u)
  assert.ok(orbit.pe>280000&&orbit.ap<340000)
  assert.ok(reviewCheckpoint({state:f.snapshot()}))
  assert.ok(!flyOrbit(f,a).ok)
  f.navigate('entry','earth')
  for(let n=0;n<5100&&f.ap;n++)f.advance(.143)
  assert.ok(s.onGround&&canRelaunch(f),s.destroyed||f.events[0]?.text)
  assert.ok(!flyOrbit(f,a).ok)
 })
}

test('A launch cannot be committed over a different recovered hull at the same epoch',()=>{
 const f=new Flight()
 f.s.onGround=true
 const a=new LaunchPhysics(f.time,recovery(f))
 a.advance(900)
 f.reset()
 f.s.onGround=true
 const before=f.snapshot()
 assert.ok(!flyOrbit(f,a).ok)
 assert.deepEqual(f.snapshot(),before)
})
