import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Rig} from '../src/view/rig'
import {Flight} from '../src/sim/flight'
import {instruments} from '../src/sim/telemetry'
import {forward,up,right,v} from '../src/sim/math'
import {B} from '../src/sim/world'
import {clearRadius,fromBore,linerFrame,passageTurn,ports,throughPoint,toBore} from '../src/sim/heighliner'
import {vehicleIds} from '../src/sim/vehicles'

test('all port exterior cameras include the hull, both lips and the planet',()=>{
 const f=new Flight('earth','asterion'),rig=new Rig(),cam=rig.camera
 for(const id of ports){
  f.releaseLiner()
  assert.ok(f.chooseLiner(id,id==='earth'?'jupiter':'earth','approach'))
  const orbital=linerFrame(id,f.time)
  for(const aspect of [320/700,390/844,1,16/9,21/9]){
   cam.aspect=aspect
   rig.setLinerAngle(f,'exterior')
   rig.update(f,0)
   const check=(point:ReturnType<typeof v>,sky=false)=>{
    point.sub(f.s.p)
    assert.ok(point.clone().sub(cam.position).dot(forward(cam.quaternion))>0)
    const proj=point.project(cam)
    // The sky disk is ray traced past the finite hull depth buffer.
    assert.ok(Math.max(Math.abs(proj.x),Math.abs(proj.y))<=.99&&(sky||Math.abs(proj.z)<1),
     id+' '+aspect+' '+proj.toArray())
   }
   for(const z of [-12000,-10000,-5800,0,5800,10000,12000]){
    const radius=Math.abs(z)===12000?5420:6400
    for(let i=0;i<32;i++){
     const angle=i*Math.PI/16
     check(fromBore(orbital,v(Math.sin(angle)*radius,Math.cos(angle)*radius,z)))
    }
   }
   for(const axis of [right,up]){
    const r=B[id].r*(id==='saturn'?2.1:1)
    check(axis(cam.quaternion).multiplyScalar(r),true)
    check(axis(cam.quaternion).multiplyScalar(-r),true)
   }
  }
 }
})

test('camera pose is continuous at the change of orbital frame for the whole fleet',()=>{
 const f=new Flight(),rig=new Rig(),cam=rig.camera
 for(const vehicle of vehicleIds){
  f.reset('earth',vehicle)
  assert.ok(f.chooseLiner('earth','saturn','approach'))
  const pilot=f.liners.pilot!
  const a=linerFrame('earth',f.time),b=linerFrame('saturn',f.time),turn=passageTurn(a,b)
  for(const angle of ['forward','aft','cockpit'] as const){
   for(const aspect of [.46,1.8]){
    const pose=(after:boolean)=>{
     pilot.p.set(918,-40,after?-.0001:.0001)
     pilot.crossed=after
     pilot.write(f.s,f.time);f.d=instruments(f.s,f.e)
     rig.setLinerAngle(f,angle==='cockpit'?'forward':angle)
     if(angle==='cockpit')rig.change('cockpit')
     cam.aspect=aspect;rig.drag(40,23);rig.update(f,.016)
     return {q:cam.quaternion.clone(),p:f.s.p.clone().add(cam.position),fov:cam.fov}
    }
    const before=pose(false),after=pose(true)
    assert.ok(Math.abs(before.fov-after.fov)<1e-5)
    assert.ok(after.q.angleTo(before.q.premultiply(turn))<1e-6,vehicle+' '+angle)
    assert.ok(throughPoint(a,b,before.p).distanceTo(after.p)<.00025)
   }
  }
 }
})

test('exterior stays in its selected orbit when the spacecraft crosses the junction',()=>{
 const f=new Flight('earth','asterion'),rig=new Rig(),cam=rig.camera
 const a=linerFrame('earth',0),b=linerFrame('saturn',0),turn=passageTurn(a,b)
 assert.ok(f.chooseLiner('earth','saturn','approach'))
 const pilot=f.liners.pilot!
 for(const anchor of ['earth','saturn'] as const){
  for(const aspect of [.46,1.8]){
   cam.aspect=aspect
   rig.setLinerAngle(f,'exterior',anchor)
   rig.drag(40,23)
   const pose=(z:number)=>{
    pilot.p.z=z;pilot.crossed=z<0
    pilot.write(f.s,f.time);f.d=instruments(f.s,f.e)
    rig.update(f,0)
    assert.equal(rig.linerExterior,anchor)
    return {q:cam.quaternion.clone(),p:f.s.p.clone().add(cam.position),fov:cam.fov}
   }
   const before=pose(.0001),after=pose(-.0001)
   assert.equal(before.fov,after.fov)
   assert.ok(after.q.angleTo(before.q.premultiply(turn))<1e-6)
   assert.ok(throughPoint(a,b,before.p).distanceTo(after.p)<.00025)
  }
 }
})

test('rolling a large carrier along the inner wall keeps its camera out of the armor',()=>{
 const f=new Flight('earth','galactica'),rig=new Rig(),cam=rig.camera
 assert.ok(f.chooseLiner('earth','saturn','approach'))
 const pilot=f.liners.pilot!,frame=linerFrame('earth',f.time)
 for(const aspect of [.46,1.8]){
  for(let i=0;i<48;i++){
   const angle=i*Math.PI/24
   pilot.p.set(3200*Math.cos(angle),3200*Math.sin(angle),0)
   pilot.attitude.setFromAxisAngle(v(0,0,1),angle)
   pilot.write(f.s,f.time)
   cam.aspect=aspect;rig.setLinerAngle(f,'forward')
   rig.drag(i*10,12);rig.zoomBy(1.7)
   rig.update(f,.016)
   const eye=toBore(frame,f.s.p.clone().add(cam.position))
   assert.ok(Math.hypot(eye.x,eye.y)<clearRadius)
   assert.ok(forward(cam.quaternion).dot(cam.position)<0)
   assert.ok(Number.isFinite(cam.fov+cam.position.length()))
  }
 }
})
