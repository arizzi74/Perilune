import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {MeshBVH} from 'three-mesh-bvh'
import {Flight} from '../src/sim/flight'
import {duneVehicles,canLandVehicle,isExpeditionCraft,vacuumHull} from '../src/sim/vehicles'
import {hullAttitude} from '../src/sim/ship'
import {v,up,forward} from '../src/sim/math'
import {kiteStroke,liftPorts} from '../src/sim/imperial-hulls'
import {placeSurface} from '../src/expedition/sites'
import {ImperialVessel} from '../src/view/imperium/vessel'

test('Imperial landers keep the cabin upright and the lift nozzles clear of the surface',()=>{
 for(const id of duneVehicles){
  assert.ok(canLandVehicle(id,true)&&canLandVehicle(id))
  assert.ok(!vacuumHull(id)&&!isExpeditionCraft(id))
  const f=new Flight('earth',id)
  assert.ok(placeSurface(f,'moon',0,35,id))
  assert.equal(f.s.vehicle,id)
  assert.ok(f.s.onGround&&f.s.gear===1)
  const pose=hullAttitude(f.s)
  assert.ok(up(pose).dot(f.d.n)>1-1e-10)
  assert.ok(Math.abs(forward(pose).dot(f.d.n))<1e-8)
  const vessel=new ImperialVessel(id)
  vessel.update(f)
  assert.ok(vessel.group.quaternion.angleTo(pose)<1e-7)
  const inverse=pose.invert()
  let bottom=Infinity
  vessel.group.updateMatrixWorld()
  vessel.group.traverseVisible(mesh=>{
   if(!(mesh instanceof T.Mesh)||!mesh.material.depthWrite)return
   const point=v(),positions=mesh.geometry.attributes.position
   for(let i=0;i<positions.count;i++){
    point.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld).applyQuaternion(inverse)
    bottom=Math.min(bottom,point.y)
   }
  })
  assert.ok(Math.abs(bottom+f.s.spec.gearHeight)<1e-5,id+' foot contact')
  for(const port of liftPorts(id))assert.ok(port.y>bottom&&port.y<0)
  f.s.gear=0
  assert.ok(up(hullAttitude(f.s)).dot(f.d.n)>.999999,'water stance')
  f.s.onGround=false
  assert.ok(hullAttitude(f.s).angleTo(f.s.q)<1e-7,'flight stance')
 }
})

test('All Imperial vessels can complete a Heighliner passage and retain their hull and fuel',()=>{
 for(const id of duneVehicles){
  const f=new Flight('earth',id)
  const propellant=f.s.prop
  assert.ok(f.chooseLiner('earth','saturn','auto'))
  for(let i=0;i<1200&&f.liners.pilot;i++)f.advance(.05)
  assert.ok(!f.liners.pilot&&!f.s.destroyed)
  assert.equal(f.s.primary,'saturn')
  assert.equal(f.s.vehicle,id)
  assert.equal(f.s.prop,propellant)
  assert.equal(Flight.branch(f.snapshot()).s.vehicle,id)
 }
})

test('The ornithopter changes sweep at the shoulders and flaps in dense air',()=>{
 const f=new Flight('earth','ornithopter'),kite=new ImperialVessel('ornithopter')
 const wings=kite.group.children.filter(child=>child.name.startsWith('Kite · wing'))
 assert.equal(wings.length,8)
 kite.update(f)
 const spread=wings.map(o=>o.quaternion.clone())
 f.d.air.density=1;f.d.mach=.34;f.clock=.728
 kite.update(f)
 const beat=wings.map(o=>o.quaternion.clone())
 assert.ok(beat.every((q,i)=>q.angleTo(spread[i])>.1))
 f.s.onGround=true
 kite.update(f)
 const parked=wings.map(o=>o.quaternion.clone())
 assert.ok(parked.every((q,i)=>q.angleTo(spread[i])>.89))
 f.clock+=.5;kite.update(f)
 assert.ok(parked.every((q,i)=>q.angleTo(wings[i].quaternion)<1e-7))
})

test('Adjacent ornithopter blades clear each other while folding',()=>{
 const f=new Flight('earth','ornithopter'),kite=new ImperialVessel('ornithopter')
 f.d.air.density=1;f.d.mach=.34
 // Both sets are mirrored. Each blade is a copy of the first spars and
 // skin beneath a different shoulder and an independent extension frame.
 const wings=kite.group.children.filter(o=>o.name.startsWith('Kite · wing starboard')).map(o=>o.children[0])
 const shape=mergeGeometries(wings[0].children.map(m=>(m as T.Mesh).geometry))
 const bvh=new MeshBVH(shape),relative=new T.Matrix4()
 for(const fold of [.22,.5,.65,.76,.87,1])for(let phase=0;phase<12;phase++){
  f.clock=Math.PI*2*phase/(12*kiteStroke)
  kite.update(f,fold)
  kite.group.updateMatrixWorld(true)
  for(let i=1;i<wings.length;i++){
   relative.copy(wings[i-1].matrixWorld).invert().multiply(wings[i].matrixWorld)
   assert.ok(!bvh.intersectsGeometry(shape,relative),'wing '+i+' at sweep '+fold+' and phase '+phase)
  }
 }
})
