import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Mesh,MeshBasicMaterial,Vector3} from 'three'
import {inspectGeometry} from '../scripts/mesh-contact.mjs'
import {Flight} from '../src/sim/flight'
import {Enterprise} from '../src/view/enterprise'

const mesh=(model:Enterprise,name:string)=>model.group.getObjectByName(name) as Mesh
const radiance=(model:Enterprise,name:string)=>(mesh(model,name).material as MeshBasicMaterial).color.r

test('Enterprise-D has a centered Galaxy-class envelope and separated nacelles',()=>{
 const model=new Enterprise()
 const hull=new Box3()
 model.group.traverse(o=>{
  if(o instanceof Mesh&&!Array.isArray(o.material)&&!o.material.transparent)hull.union(new Box3().setFromObject(o,true))
 })
 const size=hull.getSize(new Vector3())
 assert.ok(Math.abs(size.x-464)<1)
 assert.ok(Math.abs(size.y-138)<1)
 assert.ok(Math.abs(size.z-642)<1)
 assert.ok(hull.getCenter(new Vector3()).length()<.5)
 const collectors=mesh(model,'Bussard collectors')
 const positions=collectors.geometry.getAttribute('position')
 for(let i=0;i<positions.count;i++){
  assert.ok(Math.abs(positions.getX(i))>100)
  assert.ok(positions.getZ(i)>50)
 }
 assert.ok(model.group.getObjectByName('U.S.S. ENTERPRISE · NCC-1701-D'))
 const result=inspectGeometry(model.group,642)
 assert.equal(result.coincident,0)
 assert.ok(result.triangles<160000)
})

test('Impulse and warp controls independently light their respective hardware',()=>{
 const f=new Flight('earth','enterprise'),model=new Enterprise()
 const impulse='Main impulse manifold',warp='Warp field emitter filaments'
 const plume=model.group.getObjectByName('Impulse plasma exhaust')!
 model.update(f)
 const idleImpulse=radiance(model,impulse),idleWarp=radiance(model,warp)
 assert.equal(plume.visible,false)
 f.s.burn=.8
 model.update(f)
 assert.ok(plume.visible)
 assert.ok(plume.scale.z>110)
 assert.ok(radiance(model,impulse)>idleImpulse*2)
 assert.equal(radiance(model,warp),idleWarp)
 f.s.burn=0
 model.update(f,1)
 assert.equal(plume.visible,false)
 assert.equal(radiance(model,impulse),idleImpulse)
 assert.ok(radiance(model,warp)>idleWarp*2)
 model.update(f)
 assert.equal(radiance(model,warp),idleWarp)
 f.s.burn=.81;f.s.fieldSpeed=100
 model.update(f)
 assert.equal(plume.visible,false)
 assert.equal(radiance(model,impulse),idleImpulse)
 assert.ok(radiance(model,warp)>idleWarp*2)
 f.s.burn=0;f.s.fieldSpeed=0
 assert.match(f.navigate('warp','moon'),/Moon/)
 for(let i=0;i<6;i++)f.advance(.25)
 model.update(f)
 assert.ok(radiance(model,warp)>idleWarp*2)
 assert.equal(plume.visible,false)
 for(let i=0;i<20&&f.jump;i++)f.advance(.25)
 model.update(f)
 assert.equal(f.s.primary,'moon')
 assert.equal(radiance(model,warp),idleWarp)
})
