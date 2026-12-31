import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,DoubleSide,Group,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial,PlaneGeometry,BufferGeometry,Float32BufferAttribute} from 'three'
import {inspectGeometry} from '../scripts/mesh-contact.mjs'

const paint=(color:number)=>new MeshBasicMaterial({color})
function plate(x=0,z=0){
 const m=new Mesh(new PlaneGeometry(1,1),paint(0x1085ef))
 m.position.set(x,0,z)
 return m
}
test('Hull checker distinguishes seams, overlapping paint, reflected meshes and separate plates',()=>{
 const scene=new Group(),a=plate(),b=plate(1)
 b.material.color.setHex(0xfde270)
 scene.add(a,b)
 assert.equal(inspectGeometry(scene,2).coincident,0)
 b.position.x=.53;b.scale.x=-1
 const overlap=inspectGeometry(scene,2)
 assert.ok(overlap.contrasting>0)
 assert.ok(Math.abs(overlap.risks.reduce((area,r)=>area+r.area,0)-.47)<1e-6)
 b.position.z=.0004
 assert.equal(inspectGeometry(scene,2).coincident,0)
 b.position.z=0;b.rotation.y=Math.PI
 assert.equal(inspectGeometry(scene,2).coincident,0)
 b.material.side=DoubleSide
 assert.ok(inspectGeometry(scene,2).visible>0)
 b.material.depthWrite=false
 assert.equal(inspectGeometry(scene,2).coincident,0)
})
test('Hull checker scans overlaps in a single batch, buried faces and instancing',()=>{
 const pos=[0,0,0,1,0,0,0,1,0]
 const g=new BufferGeometry().setAttribute('position',new Float32BufferAttribute([...pos,...pos],3))
 const batch=new Mesh(g,paint(0x114488))
 assert.equal(inspectGeometry(batch,1).visible,1)
 const box=new Mesh(new BoxGeometry(4,4,4),paint(0x112233))
 box.add(batch)
 const hidden=inspectGeometry(box,4)
 assert.equal(hidden.buried,1)
 assert.equal(hidden.visible,0)
 const instanced=new InstancedMesh(new PlaneGeometry(),paint(0x3877f4),2)
 instanced.setMatrixAt(1,new Matrix4().makeTranslation(.18,.24,0))
 assert.ok(inspectGeometry(instanced,1).visible>0)
 instanced.count=1
 assert.equal(inspectGeometry(instanced,1).coincident,0)
})

test('Coplanarity tolerates transform roundoff across separate BVH leaves',()=>{
 const group=new Group()
 // The two middle plates are on opposite sides of the Z partition.
 const offsets=[-5,-4,-3,-2,-1,0,4e-6,1,2,3,4,5]
 for(const z of offsets)group.add(plate(0,z))
 assert.equal(inspectGeometry(group,100).coincident,2)
 group.children[6].position.z=2e-5
 assert.equal(inspectGeometry(group,100).coincident,0)
})

test('The formation check catches angled intersections between distinct hulls',()=>{
 const group=new Group(),a=plate(),b=plate()
 a.name='host';b.name='capsule'
 b.rotation.x=Math.PI/2
 group.add(a,b)
 const report=()=>inspectGeometry(group,1,(m:Mesh)=>m.name)
 assert.equal(report().coincident,0)
 assert.deepEqual(report().contacts,['capsule/host'])
 b.position.y=.6
 assert.deepEqual(report().contacts,[])
})
