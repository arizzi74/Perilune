import test from 'node:test'
import assert from 'node:assert/strict'
import {InstancedMesh,Vector3} from 'three'
import {imperiumById} from '../src/imperium/worlds'
import {riverZ} from '../src/imperium/terrain'
import {ImperiumSite} from '../src/view/imperium'
import {cityBuffers} from '../src/view/imperium/scenery'

for(const [id,moving] of [['chapterhouse','Orchard swifts'],['rossak','Drifting seed pods'],['poritrin','Starda river barge']]){
 test(id+' keeps its landmark, flight corridor and animation when loaded from worker geometry',()=>{
  const world=imperiumById.get(id)!
  const site=new ImperiumSite(world)
  const city=cityBuffers(site.group,site.sunDepth,site.roof)
  const cached=new ImperiumSite(world,undefined,'shield',city)
  const eye=new Vector3(0,125,381)
  try{
   assert.ok(site.landmark.z< -240)
   assert.deepEqual(cached.landmark.toArray(),site.landmark.toArray())
   for(let z=0;z<3610;z+=50)for(let x=-214;x<=214;x+=17)assert.equal(cached.heightAt(x,z),-Infinity)
   // An identical clock must reproduce the moving population even when
   // static trees and buildings have already been generated in the worker.
   const pose=(place:ImperiumSite,t:number)=>{
    place.update(t,eye,false)
    const item=place.group.getObjectByName(moving)!
    assert.ok(item.visible)
    item.updateMatrixWorld(true)
    return Array.from(item instanceof InstancedMesh?item.instanceMatrix.array:item.matrixWorld.elements)
   }
   const first=pose(site,2)
   assert.deepEqual(pose(cached,2),first)
   assert.notDeepEqual(pose(cached,24),first)
   assert.deepEqual(pose(cached,2),first)
   Object.defineProperty(cached,'reduced',{value:{matches:true}})
   assert.deepEqual(pose(cached,5),pose(cached,13))
   if(id==='poritrin'){
    for(let x=-1272;x<=1272;x+=6)for(const d of [-24,24]){
     const z=riverZ(x)+d
     assert.equal(cached.ground(x,z),-1.3)
     // Only the high bridge can cross either traffic lane.
     const y=cached.heightAt(x,z)
     assert.ok(y===-Infinity||y>48)
    }
   }
  }finally{site.dispose();cached.dispose()}
 })
}
