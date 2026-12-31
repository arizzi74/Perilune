import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {imperiumById} from '../src/imperium/worlds'
import {ImperiumSite} from '../src/view/imperium'
import {cityBuffers,type City} from '../src/view/imperium/scenery'

const poses=[
 ['ecaz',['Fogwood seed']],
 ['hagal',['Quarry cutter','Quartz gondola','Return gondola']],
 ['tupile',['Sanctuary seal']]
] as const

for(const [id,names] of poses){
 const site=(prepared?:City)=>new ImperiumSite(imperiumById.get(id)!,undefined,'shield',prepared)
 test(id+' reserves the approach, walking route and all eight guide towers',()=>{
  const s=site()
  try{
   const {x,y,z}=s.landmark
   assert.ok(s.heightAt(x,z)>=y*.5)
   assert.ok(s.sunDepth.some(d=>d>70))
   for(const side of [-1,1]){
    for(let i=0;i<4;i++){
     const x=side*(i===0?139:261+i*33),z=i===0?-104:50+i*195
     // The 19 and 31 metre guide lights should be the highest objects
     // in their footprints. At 4 m map resolution only the foundation
     // of a slender tower is guaranteed to have a roof sample.
     const tower=s.heightAt(x,z)-s.ground(x,z)
     assert.ok(tower>1&&tower<32,'guide tower footprint at '+x+', '+z+' measures '+tower)
    }
    for(let step=0;step<=20;step++){
     assert.equal(s.heightAt(side*125*step/20,-93*step/20),-Infinity)
    }
   }
   for(const finish of ['alloy','stone','rock','trees','lamps']){
    const mesh=s.group.getObjectByName(finish)
    if(!(mesh instanceof T.Mesh))continue
    const p=mesh.geometry.attributes.position
    for(let i=0;i<p.count;i++){
     const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
     if(!Number.isFinite(x+y+z))assert.fail('nonfinite '+finish+' vertex')
     if(y>1&&(x*x+z*z<142**2||z>=0&&Math.abs(x)<220))assert.fail('obstruction in '+finish)
    }
   }
  }finally{s.dispose()}
 })

 test(id+' keeps the same landmark and machinery after a worker transfer',()=>{
  const a=site(),city=cityBuffers(a.group,a.sunDepth,a.roof)
  const b=site(city)
  try{
   assert.deepEqual(b.landmark,a.landmark)
   const {x,z}=a.landmark
   assert.equal(b.heightAt(x,z),a.heightAt(x,z))
   const eye=new T.Vector3(-95,350,565)
   const pose=(s:ImperiumSite,t:number,low:boolean)=>{
    s.update(t,eye,low)
    s.group.updateMatrixWorld(true)
    return names.map(name=>s.group.getObjectByName(name)!.matrixWorld.clone())
   }
   const first=pose(a,2,false)
   assert.deepEqual(first,pose(b,2,true))
   for(const [i,m] of pose(b,23,true).entries())assert.ok(!m.equals(first[i]))
   assert.deepEqual(first,pose(b,2,false))
   Object.defineProperty(b,'reduced',{value:{matches:true}})
   assert.deepEqual(pose(b,8,true),pose(b,31,true))
   let calls=0,triangles=0
   b.group.traverse(g=>{
    if(!(g instanceof T.Mesh))return
    calls++
    const count=g.geometry.index?.count??g.geometry.attributes.position.count
    triangles+=count/3*(g instanceof T.InstancedMesh?g.count:1)
   })
   assert.ok(calls<=20&&triangles<110000)
  }finally{a.dispose();b.dispose()}
  assert.equal(b.group.children.length,0)
  assert.equal(b.animate.length,0)
 })
}
