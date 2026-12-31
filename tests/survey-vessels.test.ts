import {test} from 'node:test'
import assert from 'node:assert/strict'
import {placeSite} from '../src/expedition/sites'
import {deepPreset} from '../src/expedition/deep/model'
import {startDeep} from '../src/expedition/deep/flight'
import {alignPassage,entryGuide,outboundLimit} from '../src/expedition/deep/encounter'
import {hatch,projectHull,Suit,tetherLimit} from '../src/expedition/eva/motion'
import {Flight} from '../src/sim/flight'
import {instruments} from '../src/sim/telemetry'
import {forward,v} from '../src/sim/math'
import {Rig} from '../src/view/rig'

const hulls=['aurora','lyra'] as const
test('Survey ships stay in space through entry presets, surface links and ground-state imports',()=>{
 for(const id of hulls){
  const flight=new Flight('earth-entry',id)
  assert.equal(flight.s.vehicle,'pl01')
  assert.ok(placeSite(flight,'moon',id))
  assert.ok(flight.s.onGround)
  assert.equal(flight.s.vehicle,'pl01')
  flight.reset('moon',id)
  const state=flight.snapshot(),ship=flight.s
  state.body.onGround=true
  assert.equal(flight.resumeSnapshot(state),false)
  assert.equal(flight.s,ship)
  ship.onGround=true
  assert.match(flight.navigate('orbit','moon'),/requires orbital clearance/)
  flight.setThrottle(1)
  flight.advance(.12)
  assert.match(ship.destroyed,/struck the surface/)
  assert.equal(ship.prop,ship.spec.propellant)
 }
})
test('Descending survey ships report atmosphere contact in the first crossing step',()=>{
 for(const id of hulls){
  const f=new Flight('earth',id),s=f.s
  s.p.setLength(f.d.base+f.d.b.atmos+s.spec.gearHeight+3)
  s.u.copy(f.d.n).multiplyScalar(-150)
  f.d=instruments(s,f.e)
  assert.ok(f.d.alt>f.d.b.atmos+s.spec.gearHeight)
  f.advance(.13)
  assert.match(s.destroyed,/entered the atmosphere/)
  assert.equal(s.onGround,false)
 }
})
test('Both survey ships clear the Choir aperture under assist while preserving bridge and scope views',()=>{
 for(const id of hulls){
  const f=new Flight('earth',id),rig=new Rig()
  const gate=deepPreset('gate')!
  assert.ok(startDeep(f,gate))
  f.s.deep!.answer=f.time-16
  assert.match(alignPassage(f,true),/Auto passage/)
  rig.update(f,1/60)
  rig.change('cockpit');rig.update(f,1/60)
  const eye=rig.camera.position.clone().applyQuaternion(f.s.q.clone().invert())
  assert.ok(eye.y>10&&eye.z<-55)
  assert.ok(forward(rig.camera.quaternion).dot(f.s.forward)>.999)
  rig.change('target');rig.update(f,1/60)
  assert.equal(rig.camera.position.length(),0)
  assert.ok(forward(rig.camera.quaternion).dot(v(...f.s.deep!.local).normalize())<-.999)
  for(let i=0;i<350&&f.ap&&!f.s.destroyed;i++)f.advance(.25)
  assert.equal(f.s.destroyed,'')
  assert.ok(f.s.deep!.passed)
  assert.ok(entryGuide(f.s.deep!).z<=-outboundLimit)
  assert.ok(f.s.prop<f.s.spec.propellant)
  assert.equal(f.ap,false)
 }
})
test('The survey EVA anchors leave a clear line and support the astronaut above each cabin roof',()=>{
 for(const id of hulls){
  const point=hatch(id),suit=new Suit()
  const outside=point.clone().add(v(4.7,4.35,7.15))
  suit.reset(point,outside,id)
  assert.ok(suit.line.length>8&&suit.line.length<tetherLimit)
  const below=point.clone().add(v(0,-2.5,0))
  projectHull(below,id,.49)
  assert.ok(below.y>point.y-.4)
 }
})
