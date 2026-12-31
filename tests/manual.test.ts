import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {Craft,INERTIA,RCS_FORCE,RCS_EXHAUST} from '../src/sim/ship'
import {v,Q,RAD,tangent,orient} from '../src/sim/math'
import {aero,flightVelocity} from '../src/sim/telemetry'
test('Free rotation around an asymmetric body conserves angular momentum',()=>{
 const s=new Craft()
 s.omega.set(.29,-.21,.24);s.control='free'
 const momentum=()=>s.omega.clone().multiply(INERTIA).applyQuaternion(s.q)
 const kinetic=()=>s.omega.dot(s.omega.clone().multiply(INERTIA))*.5
 const start=momentum(),energy=kinetic(),fuel=s.prop
 for(let i=0;i<10000;i++)s.orient(.013,v())
 assert.ok(start.distanceTo(momentum())<1e-8)
 assert.ok(Math.abs(kinetic()/energy-1)<.0001)
 assert.equal(s.prop,fuel)
 assert.ok(s.omega.distanceTo(v(.29,-.21,.24))>.01)
})
test('Manual angular impulses and braking consume propellant',()=>{
 const s=new Craft(),initial=s.deltaV
 s.control='free';s.orient(.1,v(1))
 assert.ok(s.deltaV<initial)
 const coast=s.prop
 for(let i=0;i<40;i++)s.orient(.03,v())
 assert.equal(s.prop,coast)
 s.control='hold'
 for(let i=0;i<60;i++)s.orient(.03,v())
 assert.ok(s.prop<coast&&s.omega.length()<.001)
})
test('Translation consumes RCS propellant separately from the main engines',()=>{
 const f=new Flight('io')
 const {s}=f,before=s.mass
 const dv=s.translate(v(.5,-.5),1.25)
 assert.ok(Math.abs(before-s.mass-1.25*RCS_FORCE/RCS_EXHAUST)<.000001)
 assert.ok(dv.clone().applyQuaternion(s.q.clone().invert()).normalize().distanceTo(v(1,-1).normalize())<1e-8)
 f.translation.set(1,0,0)
 f.advance(.22)
 assert.ok(s.load>0&&s.load<.1)
 assert.equal(s.burn,0)
 assert.equal(s.impulse,0)
 s.prop=0
 assert.equal(s.translate(v(1),5).length(),0)
})
test('Entry roll changes manual lift without changing drag',()=>{
 const f=new Flight('earth-entry')
 while(f.d.alt>66000&&f.ap)f.advance(.031)
 f.cancel()
 const s=f.s,d=f.d
 assert.ok(d.pressure>1)
 const retro=d.flow.clone().normalize().negate()
 s.q.copy(orient(retro,d.n))
 const vertical=tangent(d.n,retro)
 const a=aero(s,d,false)
 s.q.multiply(new Q().setFromAxisAngle(v(0,0,1),180*RAD))
 const b=aero(s,d,false)
 assert.ok(a.dot(vertical)>0&&b.dot(vertical)<0)
 assert.ok(Math.abs(a.dot(retro)-b.dot(retro))<1e-7)
 assert.ok(Math.abs(a.dot(vertical)/a.dot(retro)-.27)<1e-5)
 assert.ok(flightVelocity(s,d).distanceTo(d.flow)<1e-9)
})
