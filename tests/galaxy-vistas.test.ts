import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {B,circular} from '../src/sim/world'
import {forward,v} from '../src/sim/math'
import {Rig} from '../src/view/rig'
import {readFlightFile,writeFlightFile} from '../src/expedition/flight-file'
import {position,inertialDirection} from '../src/expedition/galaxy/spatial'
import {placeVista,vistas} from '../src/expedition/galaxy/vistas'

test('The four viewpoints start ordinary circular flights facing the mapped Galactic center',()=>{
 const f=new Flight('moon','galactica'),rig=new Rig()
 const old=f.s
 assert.equal(placeVista(f,rig,'unknown'),false)
 assert.equal(old,f.s)
 assert.equal(vistas.length,4)
 for(const shot of vistas){
  rig.camera.aspect=16/9
  assert.ok(placeVista(f,rig,shot.id))
  assert.equal(f.d.id,shot.body)
  assert.equal(f.d.b.name,shot.name)
  assert.equal(f.s.vehicle,'pl01')
  assert.equal(f.s.prop,f.s.spec.propellant)
  assert.ok(!f.paused&&!f.jump&&!f.s.destroyed&&!f.s.onGround&&!f.ap)
  assert.equal(f.time,shot.epoch)
  assert.equal(f.elapsed,0)
  assert.ok(f.d.alt>f.d.b.atmos)
  assert.ok(Math.min(f.orbitPhase,360-f.orbitPhase)<1e-8)
  assert.ok(Math.abs(f.s.u.length()-circular(B[shot.body],f.s.p.length()))<1e-8)
  assert.ok(Math.abs(f.d.n.dot(f.s.u))<1e-8)
  assert.ok(f.s.forward.distanceTo(f.s.u.clone().normalize())<1e-9)
  const center=inertialDirection(position(shot.address)).normalize().negate()
  assert.equal(rig.mode,'orbit')
  assert.ok(forward(rig.camera.quaternion).distanceTo(center)<1e-9)
  assert.ok(Math.abs(rig.camera.fov-shot.fov)<1e-9)
  const ndc=v().project(rig.camera)
  assert.ok(Math.abs(ndc.x*.5+.5-shot.x)<1e-9)
  assert.ok(Math.abs(.5-ndc.y*.5-shot.y)<1e-9)
  // Responsive framing must leave the craft and horizon in the camera.
  rig.camera.aspect=390/844
  rig.update(f,1/60)
  const mobile=v().project(rig.camera)
  assert.ok(Math.abs(mobile.x)<.3&&Math.abs(mobile.y)<.22)
  assert.ok(rig.camera.fov>shot.fov&&rig.camera.fov<110)
  assert.ok(forward(rig.camera.quaternion).distanceTo(center)<1e-9)
  f.setRate(100)
  for(let n=0;n<12;n++)f.advance(.1)
  assert.ok(f.elapsed>100&&!f.s.destroyed)
  assert.ok(Math.abs(f.d.r-shot.radii*f.d.b.r)<.01*f.d.b.r)
  rig.update(f,1/60)
  assert.ok(forward(rig.camera.quaternion).distanceTo(center)<1e-9)
 }
})
test('Free orbit controls, temporary views and checkpoint loads release the composed lens correctly',()=>{
 const f=new Flight('moon'),rig=new Rig()
 rig.fov=59;rig.camera.aspect=16/9
 const initial=f.snapshot()
 assert.ok(placeVista(f,rig,'halo'))
 const pose=rig.savePose(f),old=rig.camera.quaternion.clone(),distance=rig.camera.position.length()
 rig.change('chase')
 rig.update(f,0)
 assert.equal(rig.camera.fov,59)
 pose()
 rig.update(f,0)
 assert.ok(Math.abs(rig.camera.fov-86)<1e-9)
 assert.ok(rig.camera.quaternion.angleTo(old)<1e-7)
 rig.drag(32,18);rig.zoomBy(1.3);rig.update(f,.5)
 assert.ok(rig.camera.quaternion.angleTo(old)>.08)
 assert.ok(rig.camera.position.length()>distance*1.25)
 const saved=readFlightFile(writeFlightFile({state:f.snapshot()}))
 assert.ok(saved)
 assert.ok(f.resumeSnapshot(initial))
 rig.update(f,0)
 assert.equal(rig.mode,'chase')
 assert.equal(rig.camera.fov,59)
 assert.equal(f.d.id,'moon')
 assert.ok(f.resumeSnapshot(saved.state))
 rig.update(f,0)
 assert.equal(f.d.id,'mw65154744332w3')
 assert.ok(f.paused)
 assert.ok(placeVista(f,rig,'rim'))
 f.reset('io')
 rig.update(f,0)
 assert.equal(rig.mode,'chase')
 assert.equal(rig.fov,59)
 assert.equal(rig.camera.fov,59)
})
