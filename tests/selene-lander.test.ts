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
