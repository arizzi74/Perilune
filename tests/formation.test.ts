import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {Craft} from '../src/sim/ship'
import {v} from '../src/sim/math'
import {isCarrier,vehicleIds,vehicles,type VehicleId} from '../src/sim/vehicles'
import {Handover,handoverClearance} from '../src/sim/handover'
import {handover,transfers} from '../src/expedition/port-service'
import {Rig} from '../src/view/rig'
import {handoverCamera} from '../src/view/formation-camera'

const width=(id:VehicleId)=>id==='pl01'?8.1:vehicles[id].beam*.5
test('Every boarding path clears both beams and stays inside its allocated orbit margin',()=>{
 for(const id of vehicleIds)for(const to of transfers){
  if(id===to||isCarrier(id))continue
  const s=new Craft(id),trip=new Handover(s,to)
  const margin=handoverClearance(id,to)
  const size=Math.max(s.spec.length,s.spec.beam,vehicles[to].length,vehicles[to].beam)
  const radius=Math.max(width(id),width(to))
  let previous=trip.range
  for(let second=1;second<=trip.duration;second++){
   const done=trip.step(1)
   assert.equal(done,second===trip.duration)
   assert.ok(Math.abs(trip.offset.x)>width(id)+width(to)+8)
   assert.ok(trip.range+Math.hypot(radius,size*.56)<margin)
   assert.ok(trip.aboard?trip.range>=previous:trip.range<=previous)
   if(second>=62&&second<=108){
    assert.ok(trip.offset.y===0&&trip.offset.z===0)
    if(second>62)assert.equal(trip.range,previous)
   }
   previous=trip.range
   if(trip.ready)trip.board(s)
  }
  assert.ok(trip.aboard&&trip.progress===1)
 }
})

test('Changing the piloted origin preserves both inertial positions and relative velocity',()=>{
 const s=new Craft('pl01')
 s.q.setFromAxisAngle(v(.33,-.74,.61).normalize(),1.7)
 s.p.set(-2.87e6,521e3,121e3);s.u.set(2213,-7601,92);s.prop=11640
 const trip=new Handover(s,'asterion')
 for(const dt of [-1,0,Infinity,NaN])trip.step(dt)
 assert.equal(trip.elapsed,0)
 trip.step(76)
 assert.equal(trip.board(s),s)
 trip.step(22)
 assert.ok(trip.ready)
 const old=s.p.clone(),point=trip.offset.clone().applyQuaternion(s.q).add(old),incoming=trip.other
 const next=trip.board(s)
 assert.ok(!trip.ready&&trip.aboard&&next===incoming&&trip.other===s)
 assert.deepEqual(next.p,point)
 assert.ok(next.p.clone().add(trip.offset.clone().applyQuaternion(next.q)).distanceTo(old)<1e-8)
 assert.equal(next.primary,s.primary)
 assert.deepEqual(next.u,s.u);assert.deepEqual(next.q,s.q)
 assert.equal(next.burn,0);assert.equal(next.throttle,0)
 assert.equal(s.prop,11640)
 assert.equal(trip.board(next),next)
})

test('A ring or a capital ship stays behind the smaller craft at the default transfer angles',()=>{
 for(const [from,to] of [['asterion','ornithopter'],['ornithopter','asterion'],['enterprise','pl01'],['pl01','enterprise']] as const){
  for(const mode of ['chase','orbit'] as const){
   const s=new Craft(from),trip=new Handover(s,to),rig=new Rig()
   rig.camera.aspect=16/9;rig.change(mode)
   trip.step(79)
   handoverCamera(rig,s,trip)
   const eye=rig.camera.position
   const closer=eye.distanceTo(trip.offset)<eye.length()?to:from
   assert.ok(closer==='ornithopter'||closer==='pl01')
  }
 }
})

test('The two-ship camera is invariant under boarding, even when zoomed and panned',()=>{
 for(const aspect of [.44,1,1.78,2.4])for(const mode of ['chase','orbit'] as const){
  for(const [from,to] of [['pl01','asterion'],['enterprise','ornithopter'],['lighter','ixian'],['starship','pl01']] as const){
   const s=new Craft(from),trip=new Handover(s,to),rig=new Rig()
   s.q.setFromAxisAngle(v(.42,-.33,.81).normalize(),2.23)
   s.p.set(7143e3,-5e4,4e4)
   rig.camera.aspect=aspect;rig.change(mode)
   rig.drag(53,21);rig.zoomBy(1.34)
   trip.step(98)
   handoverCamera(rig,s,trip)
   const position=rig.camera.position.clone().add(s.p),rotation=rig.camera.quaternion.clone()
   const near=rig.camera.near
   const other=trip.board(s)
   handoverCamera(rig,other,trip)
   assert.ok(Math.abs(rig.camera.near-near)<1e-8)
   assert.ok(rig.camera.position.clone().add(other.p).distanceTo(position)<1e-7)
   assert.ok(rig.camera.quaternion.angleTo(rotation)<1e-6)
  }
 }
})

test('Boarding during a live flight preserves cockpit and exterior controls and both visual targets',()=>{
 for(const mode of ['cockpit','chase','orbit'] as const){
  const rig=new Rig(),f=new Flight('earth','pl01')
  rig.camera.aspect=.49
  rig.update(f,1);rig.change(mode)
  rig.drag(-48,16);rig.zoomBy(1.17)
  const {yaw,pitch,zoom}=rig
  handover(f,'ornithopter')
  assert.ok(f.handover)
  for(let j=0;j<40;j++){
   f.advance(.5)
   rig.update(f,.5)
   assert.equal(rig.mode,mode)
   assert.equal(rig.yaw,yaw);assert.equal(rig.pitch,pitch);assert.equal(rig.zoom,zoom)
   if(mode==='cockpit'||!f.handover||f.handover.elapsed<12||f.handover.elapsed>108)continue
   for(const p of [v(),f.handover.offset.clone()]){
    const q=p.applyQuaternion(f.s.q).project(rig.camera)
    assert.ok(Math.abs(q.x)<.9&&Math.abs(q.y)<.8&&Math.abs(q.z)<1)
   }
  }
  assert.equal(f.s.vehicle,'ornithopter')
  assert.ok(!f.handover)
 }
})
