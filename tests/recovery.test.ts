import '../scripts/terrain'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,InstancedMesh,Matrix4} from 'three'
import {Flight} from '../src/sim/flight'
import {isGiant,frontierIds} from '../src/sim/world'
import {v,V,Q,forward,orient} from '../src/sim/math'
import {aero,instruments} from '../src/sim/telemetry'
import {Recovery} from '../src/view/recovery'

function near(a:V,b:V,tol=1e-6){
 assert.ok(a.distanceTo(b)<tol,a.toArray()+' ≠ '+b.toArray())
}
function deployed(f:Flight,stage=2){
 for(let i=0;i<8000&&f.ap&&(f.s.chuteStage!==stage||f.s.chute<.006);i++)f.advance(.01)
 assert.equal(f.s.chuteStage,stage)
 assert.ok(f.s.chute>.004)
}
function rigging(recovery:Recovery){
 const active=recovery.group.children.filter(o=>o.visible)
 assert.equal(active.length,1)
 const straps=active[0].children.find(o=>o instanceof InstancedMesh) as InstancedMesh
 straps.updateWorldMatrix(true,false)
 const m=new Matrix4()
 return Array.from({length:straps.count},(_,i)=>{
  straps.getMatrixAt(i,m)
  m.premultiply(straps.matrixWorld)
  return {anchor:v(0,-.5).applyMatrix4(m),upper:v(0,.5).applyMatrix4(m)}
 })
}

test('Pitch, yaw and roll under the Earth mains move the hull anchors only',()=>{
 const f=new Flight('earth-entry'),hull=new Group(),recovery=new Recovery(hull)
 deployed(f)
 f.cancel()
 f.s.chute=1
 const original=f.s.q.clone()
 recovery.update(f)
 const pose=recovery.group.quaternion.clone()
 const lines=rigging(recovery)
 assert.equal(lines.length,6)
 for(const axis of [v(1),v(0,1),v(0,0,1),v(-1,2,-3).normalize()]){
  for(const angle of [Math.PI/2,Math.PI,Math.PI*1.52,Math.PI*2]){
   f.s.q.copy(original).multiply(new Q().setFromAxisAngle(axis,angle))
   hull.quaternion.copy(f.s.q)
   recovery.update(f)
   assert.ok(pose.angleTo(recovery.group.quaternion)<1e-6)
   const change=f.s.q.clone().multiply(original.clone().invert())
   rigging(recovery).forEach(({anchor,upper},i)=>{
    near(anchor,lines[i].anchor.clone().applyQuaternion(change),3e-6)
    near(upper,lines[i].upper)
   })
  }
 }
})

test('Drogue deployment, main inflation, cutaway and flotation keep separate frames',()=>{
 const f=new Flight('earth-entry'),hull=new Group(),recovery=new Recovery(hull)
 recovery.update(f)
 assert.ok(!recovery.group.visible)
 deployed(f,1)
 f.cancel()
 recovery.update(f)
 const drogue=rigging(recovery)
 assert.equal(drogue.length,4)
 f.s.chute=.029
 recovery.update(f)
 rigging(recovery).forEach(({anchor,upper},i)=>{
  near(anchor,drogue[i].anchor,3e-6)
  assert.ok(upper.distanceTo(drogue[i].upper)>1)
 })
 f.s.chuteStage=2
 recovery.update(f)
 assert.equal(rigging(recovery).length,6)
 f.setParachutes(false)
 recovery.update(f)
 assert.ok(!recovery.group.visible)
 // The quick entry ends inland. A return from parking orbit reaches the ocean.
 f.reset('earth')
 f.navigate('entry','earth')
 for(let i=0;i<5000&&f.ap;i++)f.advance(.075)
 assert.ok(f.s.onGround&&f.d.water)
 recovery.update(f)
 assert.ok(!recovery.group.visible)
 assert.ok(hull.children.some(c=>c.visible))
 f.reset('io')
 recovery.update(f)
 assert.ok(!hull.children.some(c=>c.visible))
})

for(const world of ['earth','jupiter','kepler16b',...frontierIds] as const){
 test(world+' canopies follow air-relative drag through crosswinds, drift and reversals',()=>{
  const f=new Flight(world),recovery=new Recovery(new Group())
  const {s}=f
  const giant=isGiant(world)
  const n=f.d.n
  s.p.copy(n).multiplyScalar(f.d.base+(giant?34000:4200))
  s.deployChutes()
  s.shield=0;s.chute=giant?.18:.029
  f.d=instruments(s,f.e)
  // Rotate with the planet. On the giants zonal wind must still deflect the canopy.
  s.u.copy(f.d.spin).addScaledVector(n,-54)
  f.d=instruments(s,f.e)
  recovery.update(f)
  assert.equal(rigging(recovery).length,giant?2:4)
  near(forward(recovery.group.quaternion),aero(s,f.d).normalize())
  if(giant)assert.ok(forward(recovery.group.quaternion).angleTo(n)>.1)
  s.chuteStage=2;s.chute=1
  recovery.update(f)
  assert.equal(rigging(recovery).length,giant?2:6)
  const fixed=recovery.group.quaternion.clone()
  s.q.multiply(new Q().setFromAxisAngle(f.d.east,Math.PI*.83))
  recovery.update(f)
  assert.ok(fixed.angleTo(recovery.group.quaternion)<1e-6)
  const air=s.u.clone().sub(f.d.flow),east=f.d.east
  s.q.copy(orient(n,east))
  let previous:Q|undefined
  for(let i=0;i<=80;i++){
   const velocity=n.clone().applyAxisAngle(f.d.north,i*Math.PI/40).multiplyScalar(-54)
   s.u.copy(air).add(velocity)
   f.d=instruments(s,f.e)
   recovery.update(f)
   const pose=recovery.group.quaternion
   near(forward(pose),velocity.normalize().negate())
   near(forward(pose),aero(s,f.d).normalize())
   if(previous)assert.ok(pose.angleTo(previous)<.08,'unexpected roll or flip')
   previous=pose.clone()
   s.u.copy(air)
   f.d=instruments(s,f.e)
   recovery.update(f)
   assert.ok(pose.angleTo(previous)<1e-6)
  }
 })
}
