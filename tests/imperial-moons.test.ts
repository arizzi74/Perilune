import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {worldOf} from '../src/imperium/orbits'
import {ImperiumSite} from '../src/view/imperium'
import {caravanClearance} from '../src/view/imperium/moons'
import {cityBuffers} from '../src/view/imperium/scenery'

const eye=new T.Vector3(42,30,220)
for(const id of ['arvon','krelln'] as const){
 test(id+' keeps its moving machinery clear of the terrain and landing path after prefetch',()=>{
  const built=new ImperiumSite(worldOf(id))
  const city=cityBuffers(built.group,built.sunDepth,built.roof)
  const s=new ImperiumSite(built.world,undefined,'shield',city)
  try{
   assert.deepEqual(s.landmark,built.landmark)
   const reduced={matches:true}
   Object.defineProperty(s,'reduced',{value:reduced})
   const name=id==='arvon'?'Mouse Trail caravan':'Eclipse sight'
   const object=s.group.getObjectByName(name) as T.Mesh
   const pose=(t:number)=>{
    s.update(t,eye,true);s.group.updateMatrixWorld(true)
    return object instanceof T.InstancedMesh?object.instanceMatrix.array.slice():object.matrixWorld.clone()
   }
   assert.deepEqual(pose(9),pose(31))
   reduced.matches=false
   assert.notDeepEqual(pose(9),pose(31))
   const p=new T.Vector3(),m=new T.Matrix4()
   if(id==='arvon'){
    assert.ok(object instanceof T.InstancedMesh)
    assert.equal(s.heightAt(-78,-220),-Infinity)
    assert.equal(s.heightAt(-78,-274),caravanClearance(-78,-274))
    // A full circuit in the busiest detail mode. Sweep the whole
    // undercarriage across the actual crater slopes, including curvature.
    for(let t=0;t<485;t+=4){
     s.update(t,eye,false)
     const spheres:T.Sphere[]=[]
     for(let i=0;i<object.count;i++){
      object.getMatrixAt(i,m)
      const bounds:T.Sphere=object.geometry.boundingSphere!.clone().applyMatrix4(m)
      assert.ok(bounds.center.z+bounds.radius < -180)
      for(const other of spheres)assert.ok(!bounds.intersectsSphere(other))
      spheres.push(bounds)
      for(const x of [-19,19])for(const z of [-45,0,45]){
       p.set(x,-8,z).applyMatrix4(m)
       assert.ok(p.y>s.ground(p.x,p.z)-(p.x*p.x+p.z*p.z)/(2000*s.world.radiusKm)+1)
       p.set(x,21.3,z).applyMatrix4(m)
       assert.ok(caravanClearance(p.x,p.z)>p.y+(p.x*p.x+p.z*p.z)/(2000*s.world.radiusKm))
      }
     }
    }
   }else{
    const v=object.geometry.attributes.position
    const {x,y,z}=s.landmark
    assert.ok(s.heightAt(x,z)>y+143)
    for(let t=0;t<112;t+=2){
     pose(t)
     for(let i=0;i<v.count;i++){
      p.fromBufferAttribute(v,i).applyMatrix4(object.matrixWorld)
      assert.ok((p.x-x)**2+(p.y-y)**2 < 143**2)
     }
    }
   }
  }finally{s.dispose();built.dispose()}
 })
}
