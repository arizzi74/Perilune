import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {Viper} from '../src/view/viper'
import {ViperCockpit} from '../src/view/viper-cockpit'
import {CockpitDisplays} from '../src/view/cabin-displays'
import type {Flight} from '../src/sim/flight'

function flight(){
 const axes=new T.Vector3(),translation=new T.Vector3()
 return {
  axes,translation,translationDemand:translation,jetDemand:new T.Vector3(),clock:5,
  s:{q:new T.Quaternion(),burn:0,gear:0,driveHeat:0,prop:80,onGround:false,destroyed:''},
 } as unknown as Flight
}

function visibleBounds(group:T.Group){
 const bounds=new T.Box3()
 group.updateMatrixWorld(true)
 group.traverseVisible(object=>{
  if(!(object instanceof T.Mesh)||object instanceof T.InstancedMesh)return
  object.geometry.computeBoundingBox()
  bounds.union(object.geometry.boundingBox!.clone().applyMatrix4(object.matrixWorld))
 })
 return bounds
}

test('Viper hull has a finite 9.98 m airframe and gear clears the belly',()=>{
 const model=new Viper(),f=flight(),bounds=visibleBounds(model.group)
 assert.ok(Math.abs(bounds.getSize(new T.Vector3()).x-5.8)<.001)
 assert.ok(Math.abs(bounds.getSize(new T.Vector3()).z-9.98)<.001)
 assert.ok(Math.abs(bounds.getSize(new T.Vector3()).y-2.83)<.02)
 model.group.traverse(o=>{
  if(!(o instanceof T.Mesh))return
  for(const key of ['position','normal','uv'])
   assert.ok(o.geometry.getAttribute(key).array.every(Number.isFinite),o.name+' '+key)
 })
 f.s.gear=1;model.update(f)
 assert.ok(Math.abs(visibleBounds(model.group).min.y+1.6)<.003)
 f.s.gear=0;model.update(f)
 assert.ok(Math.abs(visibleBounds(model.group).min.y-bounds.min.y)<.001)
})

test('All three engines fire and reaction jets follow the translation command',()=>{
 const model=new Viper(),f=flight()
 const main=model.group.getObjectByName('Three main-engine shock plumes') as T.InstancedMesh
 const jets=model.group.getObjectByName('Viper reaction-control plumes') as T.InstancedMesh
 model.update(f)
 assert.equal(main.count,0)
 assert.equal(jets.count,0)
 f.s.burn=.72;f.translation.z=-1;model.update(f)
 assert.equal(main.count,6)
 assert.equal(jets.count,2)
 const transform=new T.Matrix4(),point=new T.Vector3()
 jets.getMatrixAt(0,transform)
 point.set(0,0,1).transformDirection(transform)
 assert.ok(point.z>.99)
 f.s.destroyed='impact';model.update(f)
 assert.equal(main.count,0)
 assert.equal(jets.count,0)
})

test('Viper cockpit follows the hull attitude and the portrait eye',()=>{
 const cockpit=new ViperCockpit(new CockpitDisplays()),f=flight(),eye=new T.Vector3(12,2,-1)
 f.s.q.setFromAxisAngle(new T.Vector3(0,1,0),.7)
 cockpit.update(f,eye,16/9)
 assert.ok(cockpit.group.position.equals(eye))
 assert.ok(cockpit.group.quaternion.equals(f.s.q))
 cockpit.update(f,eye,9/16)
 assert.ok(cockpit.group.position.y<eye.y)
 assert.ok(cockpit.group.scale.x<1)
})
