import assert from 'node:assert/strict'
import {test} from 'node:test'
import {photoSamples} from '../src/webgpu/photo-samples'
import {ParticlePhotoFrame} from '../src/webgpu/ring-detail-photo'

test('Particle photos bind independent, aligned projections and preserve the simulation data',t=>{
 const originalUsage=Object.getOwnPropertyDescriptor(globalThis,'GPUBufferUsage')
 Object.defineProperty(globalThis,'GPUBufferUsage',{configurable:true,value:{UNIFORM:64,COPY_DST:8}})
 t.after(()=>{
  if(originalUsage)Object.defineProperty(globalThis,'GPUBufferUsage',originalUsage)
  else Reflect.deleteProperty(globalThis,'GPUBufferUsage')
 })

 const width=3840,height=2400,alignment=256
 const layout={} as GPUBindGroupLayout
 const pipeline={getBindGroupLayout:()=>layout} as unknown as GPURenderPipeline
 for(const [length,particleBinding] of [[48,4],[44,2]]){
  const writes:{offset:number,data:Uint32Array}[]=[]
  const descriptors:GPUBindGroupDescriptor[]=[]
  const particles={label:'unchanged particles'} as GPUBuffer
  let destroyed=false
  const uniforms={destroy:()=>{destroyed=true}} as unknown as GPUBuffer
  const device={
   limits:{minUniformBufferOffsetAlignment:alignment},
   createBuffer:({size}:GPUBufferDescriptor)=>{
    assert.equal(size,alignment*photoSamples.length)
    return uniforms
   },
   createBindGroup:(desc:GPUBindGroupDescriptor)=>{
    descriptors.push(desc)
    return desc
   },
   queue:{writeBuffer(buffer:GPUBuffer,offset:number,data:Float32Array){
    assert.equal(buffer,uniforms)
    writes.push({offset,data:new Uint32Array(data.buffer,data.byteOffset,data.length).slice()})
   }}
  } as unknown as GPUDevice

  const source=new Float32Array(length+4).subarray(4)
  source.set([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1])
  const bits=new Uint32Array(source.buffer,source.byteOffset,length)
  bits[length-1]=0x7f800123
  const snapshot=bits.slice()
  const photo=new ParticlePhotoFrame(device,source,particleBinding,particles)
  const groups=photoSamples.map(offset=>photo.bind(pipeline,{offset,width,height}))
  assert.equal(new Set(groups).size,photoSamples.length)
  for(const [slot,offset] of photoSamples.entries()){
   const start=slot*alignment
   assert.equal(writes[slot].offset,start)
   const matrix=new Float32Array(writes[slot].data.buffer)
   assert.ok(Math.abs(matrix[12]-offset[0]/(8*width))<1e-10)
   assert.ok(Math.abs(matrix[13]-offset[1]/(8*height))<1e-10)
   assert.deepEqual(writes[slot].data.slice(14),snapshot.slice(14))
   assert.deepEqual(descriptors[slot],{layout,entries:[
    {binding:0,resource:{buffer:uniforms,offset:start,size:source.byteLength}},
    {binding:particleBinding,resource:{buffer:particles}}
   ]})
  }
  assert.deepEqual(bits,snapshot)

  source[12]=.5
  assert.equal(photo.bind(pipeline,{offset:photoSamples[0],width,height}),groups[0])
  assert.equal(descriptors.length,photoSamples.length)
  assert.ok(new Float32Array(writes.at(-1)!.data.buffer)[12]>.49)
  photo.dispose()
  assert.equal(destroyed,true)
 }
})
