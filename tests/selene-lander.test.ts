import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {SeleneLander,seleneContactZ,seleneFootRadius} from '../src/view/selene-lander'
import type {Flight} from '../src/sim/flight'
import {vehicles} from '../src/sim/vehicles'

function flight(){
 return {clock:14,s:{burn:0,gear:0,onGround:false,destroyed:''}} as unknown as Flight
}

test('Selene gear reaches the PL-01 contact plane at its full radius',()=>{
 const lander=new SeleneLander(),f=flight()
 const near=lander.group.getObjectByName('Selene near footpad')!
 assert.ok(near.getWorldPosition(new T.Vector3()).z<seleneContactZ-2)
 f.s.gear=1;lander.update(f)
 const point=near.getWorldPosition(new T.Vector3())
 assert.ok(Math.abs(point.x)<1e-8)
 assert.ok(Math.abs(point.y-seleneFootRadius)<1e-8)
 assert.equal(point.z,vehicles.pl01.gearHeight)
 for(let i=1;i<=4;i++){
  const leg=lander.group.getObjectByName('Selene gear '+i)!
  const box=new T.Box3().setFromObject(leg,true)
  assert.ok(Math.abs(box.max.z-seleneContactZ)<1e-6)
 }
 lander.group.traverse(o=>{
  if(!(o instanceof T.Mesh))return
  for(const key of ['position','normal','uv'])
   assert.ok(o.geometry.getAttribute(key).array.every(Number.isFinite),o.name+' '+key)
 })
})

test('All four Selene exhausts light on throttle and shut off after damage',()=>{
 const lander=new SeleneLander(),f=flight()
 const exhaust=lander.group.getObjectByName('Selene gold engine flares') as T.InstancedMesh
 lander.update(f)
 assert.equal(exhaust.count,0)
 f.s.burn=.08;lander.update(f)
 assert.equal(exhaust.count,8)
 const transform=new T.Matrix4(),point=new T.Vector3()
 const sockets=new Set<string>()
 for(let i=0;i<8;i+=2){
  exhaust.getMatrixAt(i,transform)
  point.setFromMatrixPosition(transform)
  assert.ok(Math.abs(point.z-6.743)<.001)
  sockets.add([Math.sign(point.x),Math.sign(point.y)].join(','))
 }
 assert.equal(sockets.size,4)
 f.s.destroyed='impact';lander.update(f)
 assert.equal(exhaust.count,0)
 assert.equal(exhaust.visible,false)
})

test('Selene boarding bridge seats on an offset capsule and clears the launch path',async()=>{
 const {createMoonbase,updateMoonbase}=await import('../src/view/moonbase')
 const base=createMoonbase(),sleeve=base.getObjectByName('Telescoping docking collar')!
 const target={x:.14,z:-.22}
 const distance=()=>{
  const front=sleeve.localToWorld(new T.Vector3(17.23,10.12,8.15))
  return Math.hypot(front.x-target.x,front.z-target.z)
 }
 updateMoonbase(base,0,-1)
 const parked=distance()
 assert.ok(parked>17)
 updateMoonbase(base,5,5,target)
 assert.ok(distance()>5&&distance()<parked)
 updateMoonbase(base,9,9,target)
 assert.ok(Math.abs(distance()-3.91)<.01)
 const seal=sleeve.localToWorld(new T.Vector3(16.405,10.6,8.15))
 assert.ok(Math.hypot(seal.x-target.x,seal.z-target.z)<3.2)
 updateMoonbase(base,10,-1)
 assert.equal(distance(),parked)
})
