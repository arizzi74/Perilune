import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {Flight} from '../src/sim/flight'
import {Asterion} from '../src/view/asterion'
import {Fleet} from '../src/view/fleet'
import type {Shuttle} from '../src/view/shuttle'
import {DRAW_UNIFORM_SIZE,packDrawUniforms} from '../src/webgpu/materials'

function part(model:Asterion,name:string){
 const object=model.group.getObjectByName(name)
 assert.ok(object,name)
 return object
}

function electrodes(model:Asterion){
 let found:T.MeshBasicMaterial|undefined
 model.group.traverse(object=>{
  if(object instanceof T.Mesh&&object.material instanceof T.MeshBasicMaterial&&object.material.name==='Asterion · field electrodes')found=object.material
 })
 assert.ok(found)
 return found
}

test('Asterion uses a single full-size hull across inspection and flights',()=>{
 const fleet=new Fleet({group:new T.Group()} as Shuttle),flight=new Flight('earth','asterion')
 flight.s.q.identity()
 const model=fleet.model('asterion')
 assert.ok(model instanceof Asterion)
 fleet.show(flight)
 assert.equal(fleet.model('asterion'),model)
 assert.ok(model.group.visible)
 const bounds=new T.Box3().setFromObject(model.group,true),span=bounds.getSize(new T.Vector3())
 assert.equal(span.z,168)
 assert.ok(span.x>121&&span.x<=122)
 assert.ok(span.y>100&&span.y<=122)
 assert.equal(bounds.min.z,-84)
 assert.equal(bounds.max.z,84)
 let triangles=0
 const finishIds=new Set<number>(),draw=new Float32Array(DRAW_UNIFORM_SIZE/4)
 model.group.traverse(object=>{
  if(!(object instanceof T.Mesh))return
  triangles+=object.geometry.index.count/3
  if(object.material instanceof T.MeshPhysicalMaterial){
   packDrawUniforms(draw,object,object.material)
   finishIds.add(draw[50])
  }
 })
 assert.ok(triangles<185000)
 assert.deepEqual([...finishIds].sort((a,b)=>a-b),[8,9,10,11,13])
 fleet.show(flight,true)
 assert.equal(model.group.visible,false)
})

test('Asterion primes its field from translation, jump progress, and the inspection control',()=>{
 const model=new Asterion(),flight=new Flight('earth','asterion')
 const lamp=electrodes(model),front=part(model,'Forward phase carriage'),back=part(model,'Aft phase carriage')
 const frontIdle=front.position.z,backIdle=back.position.z
 const fringe=part(model,'Forward compression crown · field fringe')
 model.update(flight)
 const idle=lamp.color.r
 assert.equal(fringe.visible,false)
 flight.s.burn=.7
 model.update(flight)
 assert.equal(lamp.color.r,idle)
 assert.equal(fringe.visible,false)
 flight.s.fieldSpeed=1000
 model.update(flight)
 assert.ok(lamp.color.r>idle*2)
 assert.ok(fringe.visible)
 flight.s.fieldSpeed=0
 flight.s.burn=0
 flight.navigate('warp','moon')
 assert.ok(flight.jump)
 flight.jump.age=flight.jump.duration*.56
 model.update(flight)
 assert.ok(front.position.z>frontIdle)
 assert.ok(back.position.z<backIdle)
 assert.ok(lamp.color.r>idle*3)
 flight.jump=undefined
 model.update(flight,1)
 assert.ok(fringe.visible)
 model.update(flight)
 assert.equal(lamp.color.r,idle)
 assert.equal(front.position.z,frontIdle)
 assert.equal(back.position.z,backIdle)
 assert.equal(fringe.visible,false)
})

test('Reduced motion preserves the drive state without time-driven carriage or field motion',()=>{
 const original=globalThis.matchMedia
 globalThis.matchMedia=query=>({media:query,matches:true}) as MediaQueryList
 try{
  const model=new Asterion(),flight=new Flight('earth','asterion')
  const rotor=part(model,'Forward compression crown · rotary bearing')
  const fringe=part(model,'Forward compression crown · field fringe')
  const idle=rotor.rotation.z
  model.update(flight,1)
  const charged=[rotor.rotation.z,fringe.rotation.z]
  assert.ok(fringe.visible)
  assert.notEqual(charged[0],idle)
  flight.clock=14
  model.update(flight,1)
  assert.deepEqual([rotor.rotation.z,fringe.rotation.z],charged)
 }finally{
  globalThis.matchMedia=original
 }
})

test('Asterion phase carriages clear the stator, yokes and pole shoes throughout deployment',()=>{
 const model=new Asterion(),flight=new Flight('earth','asterion')
 const local=new T.Matrix4()
 for(const name of ['Forward compression crown','Aft expansion crown']){
  const rotor=part(model,name+' · rotary bearing')
  const stator=part(model,name)
  const staticMeshes=stator.children.filter(o=>o instanceof T.Mesh)
  const rotatingMeshes=rotor.children.filter(o=>o instanceof T.Mesh)
  assert.ok(staticMeshes.length>0&&rotatingMeshes.length>0)
  const trees=staticMeshes.map(mesh=>new MeshBVH(mesh.geometry,{indirect:true}))
  for(const mesh of rotatingMeshes)mesh.geometry.boundsTree=new MeshBVH(mesh.geometry,{indirect:true})
  for(const testCoil of [0,.16,.4,.7,1])for(const clock of [0,3.8,8.1]){
   flight.clock=clock
   model.update(flight,testCoil)
   model.group.updateMatrixWorld(true)
   for(const [i,base] of staticMeshes.entries())for(const moving of rotatingMeshes){
    local.copy(base.matrixWorld).invert().multiply(moving.matrixWorld)
    assert.equal(trees[i].intersectsGeometry(moving.geometry,local),false,
     `${base.name} intersects ${moving.name} at charge ${testCoil}, time ${clock}`)
   }
  }
 }
})
