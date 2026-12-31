import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,InstancedMesh,Matrix4,Mesh,type Object3D,type BufferAttribute} from 'three'
import {Flight} from '../src/sim/flight'
import {TAU,v} from '../src/sim/math'
import {Recovery} from '../src/view/recovery'

function geometry(root:Object3D){
 let triangles=0,bytes=0
 const buffers=new Set<ArrayBufferLike>()
 const add=(a?:BufferAttribute|null)=>{
  if(!a||buffers.has(a.array.buffer))return
  buffers.add(a.array.buffer)
  bytes+=a.array.byteLength
 }
 root.traverse(o=>{
  if(!(o instanceof Mesh))return
  const g=o.geometry
  assert.ok(g.index)
  triangles+=g.index.count/3*(o instanceof InstancedMesh?o.count:1)
  add(g.index)
  for(const a of Object.values(g.attributes))add(a as BufferAttribute)
  if(o instanceof InstancedMesh){add(o.instanceMatrix);add(o.instanceColor)}
 })
 return {triangles,bytes,buffers}
}

test('Full Earth canopy and flotation detail stays resident in indexed templates across redeployments',()=>{
 const f=new Flight('earth'),hull=new Group(),recovery=new Recovery(hull)
 function deploy(){
  f.s.onGround=false
  f.s.chuteStage=1;f.s.chute=.029
  recovery.update(f)
  f.s.chuteStage=2;f.s.chute=1
  recovery.update(f)
  f.s.onGround=true;f.d.water=true
  f.s.chuteStage=0;f.s.chute=0
  recovery.update(f)
 }
 deploy()
 const rig=geometry(recovery.group),collar=geometry(hull)
 // The original, fully expanded meshes held these same triangle counts
 // in 5.89 MB of buffers. Include instance transforms in the new budget.
 assert.equal(rig.triangles,41480)
 assert.equal(collar.triangles,15040)
 assert.ok(rig.bytes+collar.bytes<400000)
 deploy()
 for(const [root,before] of [[hull,collar],[recovery.group,rig]] as const){
  const next=geometry(root)
  assert.equal(next.triangles,before.triangles)
  assert.equal(next.bytes,before.bytes)
  for(const slot of next.buffers)assert.ok(before.buffers.has(slot))
 }
})

test('All 32 skirt endpoints on each canopy meet their suspension lines at full or partial inflation',()=>{
 for(const [world,count,r,length,offset,stage,openness] of [
  ['earth',2,5.48,30,7.75,1,.013],
  ['earth',3,22.9,57,26.8,2,1],
  ['jupiter',1,9.1,32,0,2,.48]
 ] as const){
  const f=new Flight(world),recovery=new Recovery(new Group())
  f.s.chuteStage=stage;f.s.chute=openness
  recovery.update(f)
  const fabric=recovery.group.children[0].children[0]
  const meshes=fabric.children.filter((o):o is InstancedMesh=>o instanceof InstancedMesh)
  const lines=meshes.find(o=>o.count===count*32)!
  const panels=meshes.filter(o=>o.count===count*16)
  assert.equal(panels.length,2)
  const transform=new Matrix4()
  const corners=panels.flatMap(o=>Array.from({length:o.count},(_,i)=>{
   o.getMatrixAt(i,transform)
   const pos=o.geometry.attributes.position
   return v().fromBufferAttribute(pos,pos.count-6).applyMatrix4(transform).multiply(fabric.scale)
  }))
  for(let k=0;k<count;k++){
   const phi=k*TAU/count+(count===3?.34:0)
   const x=offset*Math.cos(phi),y=offset*Math.sin(phi),z=-length-1.6*Math.sin(phi)
   for(let j=0;j<32;j++){
    const a=TAU*j/32
    const tip=v(x-r*Math.cos(a)*Math.sin(1.46),y+r*Math.sin(a)*Math.sin(1.46),z-r*.591*Math.cos(1.46)).multiply(fabric.scale)
    lines.getMatrixAt(k*32+j,transform)
    const end=v(0,.5).applyMatrix4(transform).multiply(fabric.scale)
    assert.ok(tip.distanceTo(end)<1e-5)
    assert.ok(corners.some(c=>tip.distanceTo(c)<1e-5))
   }
  }
 }
})
