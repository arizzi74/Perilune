import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import type {GeometryObject,GpuAttribute,GpuUniform,Program} from '../src/webgpu/abi'
import {GeometryCache,drawBuffers,drawRange} from '../src/webgpu/geometry'
import {packUniforms} from '../src/webgpu/uniforms'
import {drawList,lightSource} from '../src/webgpu/visible'

Object.assign(globalThis,{GPUBufferUsage:{COPY_DST:8,INDEX:16,VERTEX:32}})

type FakeBuffer={size:number,label?:string,destroyed:boolean,destroy:()=>void}
type Write={buffer:FakeBuffer,bytes:Uint8Array}
function gpu(){
 const buffers:FakeBuffer[]=[],writes:Write[]=[]
 const device={
  createBuffer:({size,label}:GPUBufferDescriptor)=>{
   const buffer:FakeBuffer={size:Number(size),label,destroyed:false,destroy(){this.destroyed=true}}
   buffers.push(buffer);return buffer
  },
  queue:{writeBuffer:(buffer:FakeBuffer,_offset:number,data:ArrayBuffer|ArrayBufferView,dataOffset=0,size?:number)=>{
   let bytes:Uint8Array
   if(data instanceof ArrayBuffer)bytes=new Uint8Array(data.slice(dataOffset,dataOffset+(size??data.byteLength-dataOffset)))
   else{
    const elementSize='BYTES_PER_ELEMENT' in data?Number(data.BYTES_PER_ELEMENT):1
    bytes=new Uint8Array(data.buffer,data.byteOffset+dataOffset*elementSize,size??data.byteLength-dataOffset*elementSize).slice()
   }
   writes.push({buffer,bytes})
  }}
 } as unknown as GPUDevice
 return {device,buffers,writes}
}
const attribute=(name:string,size:number,location=0):GpuAttribute=>({name,type:size===1?'float':`vec${size}`,size,location,columns:1})
function capturePass(){
 const calls:unknown[][]=[]
 const pass={setVertexBuffer(){},setIndexBuffer(){},draw:(...args:number[])=>calls.push(['draw',...args]),drawIndexed:(...args:number[])=>calls.push(['drawIndexed',...args])}
 return {pass:pass as unknown as GPURenderPassEncoder,calls}
}

test('physical mesh packs normalized byte vertex colors into float attributes',()=>{
 const fake=gpu(),cache=new GeometryCache(fake.device)
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.BufferAttribute(new Float32Array([1,2,3,4,5,6]),3))
 geometry.setAttribute('color',new T.BufferAttribute(new Uint8Array([0,127,255,255,64,128]),3,true))
 const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true}))
 const bindings=cache.bind(mesh as GeometryObject)!
 const packedWrite=fake.writes.find(write=>write.buffer===(bindings.buffers[0] as unknown as FakeBuffer))!
 const packed=new Float32Array(packedWrite.bytes.buffer,packedWrite.bytes.byteOffset,packedWrite.bytes.byteLength/4)
 assert.deepEqual(bindings.layout[0].attributes.map(item=>item.format),['float32x3','float32x3','float32x2','float32x4','float32x2'])
 assert.deepEqual([...packed.slice(0,3)],[1,2,3])
 for(const [actual,expected] of [[[...packed.slice(8,12)],[0,127/255,1,1]],[[...packed.slice(22,26)],[1,64/255,128/255,1]]])
  assert.ok(actual.every((value,index)=>Math.abs(value-expected[index])<1e-7))
 cache.dispose();geometry.dispose();mesh.material.dispose()
})

test('missing shader attributes fail with a useful name before binding',()=>{
 const fake=gpu(),cache=new GeometryCache(fake.device)
 const geometry=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([0,0,0],3))
 const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial())
 const writesBefore=fake.writes.length
 const program={label:'test hull',points:false,attributes:[attribute('notThere',2)]} as Program
 assert.throws(()=>cache.bind(mesh as GeometryObject,program),/Missing attribute notThere in test hull/)
 assert.equal(fake.writes.length,writesBefore)
 cache.dispose();geometry.dispose();mesh.material.dispose()
})

test('indexed group range stays separate from the instance count passed to drawIndexed',()=>{
 const fake=gpu(),cache=new GeometryCache(fake.device)
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,0,1,0,1,1,0],3))
 geometry.setIndex(new T.Uint16BufferAttribute([0,1,2,2,3,0],1))
 geometry.setDrawRange(1,5)
 const mesh=new T.InstancedMesh(geometry,new T.MeshBasicMaterial(),5);mesh.count=4
 const binding=cache.bind(mesh as GeometryObject,undefined,{start:2,count:3})!
 assert.deepEqual(drawRange(geometry,{start:2,count:3}),{first:2,count:3})
 assert.deepEqual([binding.first,binding.count,binding.instances,binding.format],[2,3,4,'uint16'])
 const {pass,calls}=capturePass();drawBuffers(pass,binding)
 assert.deepEqual(calls,[['drawIndexed',3,4,2]])
 cache.dispose();geometry.dispose();mesh.material.dispose()
})

test('instanced program attributes cap instances independently from the vertex range',()=>{
 const fake=gpu(),cache=new GeometryCache(fake.device)
 const geometry=new T.InstancedBufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,0,1,0,1,1,0],3))
 geometry.setAttribute('phase',new T.InstancedBufferAttribute(new Float32Array([.2,.8]),1))
 geometry.instanceCount=9;geometry.setDrawRange(1,2)
 const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial())
 const program={label:'instanced boundary',points:false,attributes:[attribute('position',3),attribute('phase',1,1)]} as Program
 const binding=cache.bind(mesh as GeometryObject,program)!
 assert.deepEqual([binding.first,binding.count,binding.instances],[1,2,2])
 assert.deepEqual(binding.layout.map(layout=>layout.stepMode),['vertex','instance'])
 const {pass,calls}=capturePass();drawBuffers(pass,binding)
 assert.deepEqual(calls,[['draw',2,2,1]])
 cache.dispose();geometry.dispose();mesh.material.dispose()
})

test('point sprites use six vertices per point and draw-range offsets as first instance',()=>{
 const fake=gpu(),cache=new GeometryCache(fake.device)
 const geometry=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,2,0,0,3,0,0,4,0,0],3))
 geometry.setDrawRange(2,2)
 const points=new T.Points(geometry,new T.PointsMaterial({size:4}))
 const program={label:'test point sprites',points:true,attributes:[attribute('position',3)]} as Program
 const binding=cache.bind(points as GeometryObject,program)!
 assert.equal(binding.layout[0].stepMode,'instance')
 const {pass,calls}=capturePass();drawBuffers(pass,binding)
 assert.deepEqual(calls,[['draw',6,2,0,2]])
 cache.dispose();geometry.dispose();points.material.dispose()
})

test('uniform packing preserves integer booleans and padded matrix-array columns',()=>{
 const layout:GpuUniform[]=[
  {name:'index',type:'int',kind:'int',count:1,offset:0,stride:4,rows:1,columns:1},
  {name:'enabled',type:'bool',kind:'bool',count:1,offset:4,stride:4,rows:1,columns:1},
  {name:'basis',type:'mat3',kind:'float',count:2,array:true,offset:16,stride:48,rows:3,columns:3}
 ]
 const first=new T.Matrix3().set(1,2,3,4,5,6,7,8,9)
 const second=new T.Matrix3().set(10,11,12,13,14,15,16,17,18)
 const target=new Float32Array(32)
 packUniforms(target,layout,{index:{value:-7},enabled:{value:true},basis:{value:[first,second]}},{} as Parameters<typeof packUniforms>[3])
 const ints=new Int32Array(target.buffer)
 assert.equal(ints[0],-7);assert.equal(ints[1],1)
 assert.deepEqual([...target.slice(4,16)],[1,4,7,0,2,5,8,0,3,6,9,0])
 assert.deepEqual([...target.slice(16,28)],[10,13,16,0,11,14,17,0,12,15,18,0])
 assert.deepEqual([...target.slice(28)],[0,0,0,0])
})

test('geometry disposal and cache disposal destroy each native buffer exactly once',()=>{
 const fake=gpu(),cache=new GeometryCache(fake.device)
 const geometry=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([0,0,0],3))
 const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial())
 cache.bind(mesh as GeometryObject)
 const physical=fake.buffers.find(buffer=>buffer.label==='Physical mesh')!
 assert.ok(physical)
 geometry.dispose()
 assert.equal(physical.destroyed,true)
 cache.dispose()
 assert.ok(fake.buffers.every(buffer=>buffer.destroyed))
 assert.equal(fake.buffers.length,new Set(fake.buffers).size)
 mesh.material.dispose()
})

test('transparent meshes sort back-to-front while off-camera shadow casters remain shadow-only',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,30)
 camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
 const light=new T.DirectionalLight(0xffffff,2);light.position.set(0,0,10);light.castShadow=true
 light.shadow.camera.left=-10;light.shadow.camera.right=10;light.shadow.camera.top=10;light.shadow.camera.bottom=-10
 light.shadow.camera.near=.1;light.shadow.camera.far=30;light.shadow.camera.updateProjectionMatrix()
 scene.add(light,light.target)
 const far=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({transparent:true,opacity:.5,side:T.FrontSide}))
 far.position.z=-8
 const near=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({transparent:true,opacity:.5,side:T.FrontSide}))
 near.position.z=-4
 const caster=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial())
 caster.position.set(5,-1,-5);caster.castShadow=true
 scene.add(near,far,caster);scene.updateMatrixWorld(true)
 assert.equal(lightSource(scene),light)
 const regular=drawList(scene,camera,false)
 assert.ok(!regular.some(item=>item.object===caster))
 const withShadows=drawList(scene,camera,true)
 const alpha=withShadows.filter(item=>item.material.transparent)
 assert.deepEqual(alpha.map(item=>item.object),[far,near])
 const shadowOnly=withShadows.find(item=>item.object===caster)
 assert.ok(shadowOnly)
 assert.equal(shadowOnly.visible,false)
 assert.equal(shadowOnly.shadow,true)
 for(const object of [far,near,caster]){object.geometry.dispose();(object.material as T.Material).dispose()}
 light.shadow.dispose();scene.clear()
})

test('transparent depth follows geometry bounds, instance bounds and sprite origins',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,30)
 camera.updateMatrixWorld()
 const glass=new T.MeshBasicMaterial({transparent:true,opacity:.5,depthWrite:false})
 const near=new T.Mesh(new T.PlaneGeometry().translate(0,0,-2),glass)
 const far=new T.Mesh(new T.PlaneGeometry().translate(0,0,-8),glass)
 const instances=new T.InstancedMesh(new T.PlaneGeometry(),glass,2)
 instances.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,-5))
 instances.setMatrixAt(1,new T.Matrix4().makeTranslation(0,0,-7))
 const sprite=new T.Sprite(new T.SpriteMaterial({depthWrite:false}))
 sprite.position.z=-4
 for(const object of [near,far,instances,sprite])object.frustumCulled=false
 scene.add(near,far,instances,sprite);scene.updateMatrixWorld()

 let boundsComputations=0
 const compute=near.geometry.computeBoundingSphere.bind(near.geometry)
 near.geometry.computeBoundingSphere=()=>{boundsComputations++;compute()}
 const draws=drawList(scene,camera,false)
 assert.deepEqual(draws.map(draw=>draw.object),[far,instances,sprite,near])
 assert.equal(draws[0].depth,new T.Vector4(0,0,-8,1).applyMatrix4(camera.projectionMatrix).z)
 assert.equal(instances.boundingSphere?.center.z,-6)
 near.geometry.attributes.position.needsUpdate=true
 assert.deepEqual(drawList(scene,camera,false).map(draw=>draw.object),[far,instances,sprite,near])
 assert.equal(boundsComputations,1)
})

test('group order and render order precede transparent depth and keep both sides of each material group together',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,30)
 camera.updateMatrixWorld()
 const parent=new T.Group(),nested=new T.Group(),masked=new T.Group()
 parent.renderOrder=-2;nested.renderOrder=3;masked.renderOrder=4;masked.layers.set(1)
 scene.add(parent);parent.add(nested,masked)

 const single=new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide,forceSinglePass:true})
 const twoSided=new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide})
 const keyed=new T.PlaneGeometry()
 keyed.addGroup(0,3,0);keyed.addGroup(3,3,1)
 const sections=new T.Mesh(keyed,[twoSided,single])
 sections.position.z=-2
 masked.add(sections)
 const earlierDepth=new T.Mesh(new T.PlaneGeometry(),single)
 earlierDepth.position.z=-10;earlierDepth.renderOrder=1
 parent.add(earlierDepth)
 const deepNested=new T.Mesh(new T.PlaneGeometry(),single)
 deepNested.position.z=-14
 nested.add(deepNested)
 scene.updateMatrixWorld()

 const draws=drawList(scene,camera,false)
 assert.deepEqual(draws.map(draw=>[draw.object,draw.order,draw.group?.start,draw.side]),[
  [sections,-2,0,T.BackSide],[sections,-2,0,T.FrontSide],[sections,-2,3,T.DoubleSide],
  [earlierDepth,-2,undefined,T.DoubleSide],[deepNested,3,undefined,T.DoubleSide],
 ])
})
