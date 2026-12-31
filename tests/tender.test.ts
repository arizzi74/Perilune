import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {v} from '../src/sim/math'
import {Craft} from '../src/sim/ship'
import {Flight} from '../src/sim/flight'
import {ImperialVessel} from '../src/view/imperium/vessel'
import {vehicleIds} from '../src/sim/vehicles'
import {Tender} from '../src/sim/tender'
import {TenderView,collarPoint} from '../src/view/tender'
import {tenderCamera} from '../src/view/formation-camera'
import type {Rig} from '../src/view/rig'

test('Fuel is metered only while coupled, independent of timestep and without a flight reset',()=>{
 for(const id of vehicleIds){
  const s=new Craft(id)
  const limit=s.spec.propellant
  s.prop*=.27
  s.p.set(4726e3,1820e3,118e3);s.u.set(7400,-12,132)
  const tug=new Tender(s)
  assert.equal(tug.phase,'Approach')
  assert.equal(tug.coupling,0)
  for(const dt of [-1,0,NaN,Infinity])assert.equal(tug.step(s,dt),false)
  assert.equal(tug.elapsed,0)
  tug.step(s,43)
  assert.equal(tug.phase,'Connecting')
  const moored=tug.position.clone()
  tug.step(s,7)
  assert.equal(tug.phase,'Refuelling')
  assert.equal(tug.coupling,1)
  assert.equal(s.prop,limit*.27)
  for(let i=0;i<120;i++)tug.step(s,.25)
  assert.ok(Math.abs(s.prop-limit*.635)<limit*1e-10)
  assert.equal(tug.transfer,.5)
  assert.deepEqual(tug.position,moored)
  tug.step(s,30)
  assert.equal(s.prop,limit)
  assert.equal(tug.phase,'Disconnecting')
  tug.step(s,7)
  assert.equal(tug.phase,'Departure')
  assert.equal(tug.coupling,0)
  assert.deepEqual(tug.position,moored)
  assert.ok(tug.step(s,70))
  assert.ok(tug.range>moored.length())
  assert.equal(tug.progress,1)
  s.prop-=15
  assert.ok(tug.step(s,1))
  assert.equal(s.prop,limit-15)
  assert.deepEqual(s.p,v(4726e3,1820e3,118e3));assert.deepEqual(s.u,v(7400,-12,132))
  s.prop=0
  const empty=new Tender(s)
  assert.ok(empty.step(s,999))
  assert.equal(s.prop,limit)
 }
})

test('All service paths stay clear of the receiver and move forward from aft station',()=>{
 const tug=new TenderView()
 const bounds=new T.Box3().setFromObject(tug.craft)
 assert.ok(bounds.min.x> -6.5&&bounds.max.x<13)
 assert.ok(bounds.min.z> -15&&bounds.max.z<15)
 for(const id of vehicleIds){
  const s=new Craft(id),t=new Tender(s)
  for(let i=0;i<300;i++){
   const prev=t.position.clone()
   t.step(s,.5)
   assert.ok(t.position.z<=prev.z)
   assert.ok(prev.distanceTo(t.position)<2*t.scale)
   assert.ok(t.position.x+bounds.min.x*t.scale>s.spec.beam*.5+7*t.scale)
   if(t.coupling>0)assert.equal(t.position.z,0)
  }
 }
})

test('The service collar follows an oriented hull and ignores transparent exhaust',()=>{
 const s=new Craft('dragon'),t=new Tender(s)
 s.q.setFromAxisAngle(v(.2,.6,.81).normalize(),.925)
 const hull=new T.Group()
 hull.quaternion.copy(s.q)
 hull.add(new T.Mesh(new T.BoxGeometry(6,5,11),new T.MeshStandardMaterial()))
 hull.add(new T.Mesh(new T.BoxGeometry(13,5,11),new T.MeshStandardMaterial({transparent:true})))
 t.step(s,81)
 const contact=collarPoint(t,hull,s.q)
 assert.ok(contact.distanceTo(v(3))<1e-6)
 const tender=new TenderView()
 tender.update(t,s,hull)
 const clamp=tender.hose.group.children.at(-1)!
 assert.ok(clamp.position.distanceTo(contact)<1e-6)
 for(const part of tender.hose.group.children)if(part instanceof T.InstancedMesh){
  assert.ok(part.instanceMatrix.array.every(Number.isFinite))
 }
 t.step(s,39)
 tender.update(t,s,hull)
 assert.equal(tender.hose.group.visible,false)
})

test('The collar seats on the stationary Ixian rim, clear of the moving races',()=>{
 const flight=new Flight('earth','ixian'),body=new ImperialVessel('ixian')
 const tender=new TenderView(),t=new Tender(flight.s)
 body.update(flight)
 t.step(flight.s,78)
 tender.update(t,flight.s,body.group)
 const adapter=tender.hose.group.children.at(-1)!
 assert.ok(adapter.position.x>18.2&&adapter.position.z>.5)
})

test('The exterior rendezvous camera keeps both vehicles in view on portrait and desktop displays',()=>{
 for(const aspect of [.46,1,1.78,2.4])for(const vehicle of vehicleIds){
  const s=new Craft(vehicle),t=new Tender(s)
  s.q.setFromAxisAngle(v(-.3,.5,.5).normalize(),1.72)
  const camera=new T.PerspectiveCamera(42,aspect,.1,230000)
  const rig={mode:'chase',yaw:0,pitch:0,zoom:1,camera} as Rig
  for(const dt of [0,20,20,5,6,40,26]){
   t.step(s,dt)
   tenderCamera(rig,s,t)
   camera.updateMatrixWorld();camera.updateProjectionMatrix()
   for(const p of [v(),t.position.clone(),t.port.clone(),t.intake.clone()]){
    const q=p.applyQuaternion(s.q).project(camera)
    assert.ok(Math.abs(q.x)<.9&&Math.abs(q.y)<.8&&Math.abs(q.z)<1,vehicle+' '+aspect)
   }
  }
 }
})
