import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {TextureCache,updateTextureAnisotropy} from '../src/webgpu/textures'

type Globals=Partial<Record<'GPUTextureUsage',unknown>>
async function withGlobals(values:Globals,run:()=>void|Promise<void>){
 const descriptors=new Map<string,PropertyDescriptor|undefined>()
 for(const [name,value] of Object.entries(values)){
  descriptors.set(name,Object.getOwnPropertyDescriptor(globalThis,name))
  Object.defineProperty(globalThis,name,{configurable:true,enumerable:true,writable:true,value})
 }
 try{await run()}
 finally{
  for(const [name,descriptor] of descriptors){
   if(descriptor)Object.defineProperty(globalThis,name,descriptor)
   else delete (globalThis as unknown as Record<string,unknown>)[name]
  }
 }
}

function fakeDevice(){
 let next=0
 const textures:{label?:string,destroyed:boolean}[]=[]
 const samplers:{descriptor:GPUSamplerDescriptor}[]=[]
 const writes:{label?:string,bytes:number[]}[]=[]
 const copies:{label?:string,source:unknown}[]=[]
 let submits=0
 const device={
  createTexture(descriptor:GPUTextureDescriptor){
   const entry={label:descriptor.label,destroyed:false}
   textures.push(entry)
   return {
    label:descriptor.label,
    createView:()=>({id:++next}) as unknown as GPUTextureView,
    destroy(){entry.destroyed=true}
   } as unknown as GPUTexture
  },
  createSampler(descriptor:GPUSamplerDescriptor){
   const sampler={descriptor}
   samplers.push(sampler)
   return sampler as unknown as GPUSampler
  },
  queue:{
   writeTexture(destination:{texture:GPUTexture},data:ArrayBuffer|ArrayBufferView){
    const bytes=data instanceof ArrayBuffer?new Uint8Array(data):new Uint8Array(data.buffer,data.byteOffset,data.byteLength)
    writes.push({label:destination.texture.label,bytes:[...bytes]})
   },
   copyExternalImageToTexture(source:{source:unknown},destination:{texture:GPUTexture}){
    copies.push({label:destination.texture.label,source:source.source})
   },
   submit(){submits++}
  },
  createShaderModule:()=>({}),
  createRenderPipeline:()=>({getBindGroupLayout:()=>({})}),
  createBindGroup:()=>({}),
  createCommandEncoder:()=>({
   beginRenderPass:()=>({setPipeline(){},setBindGroup(){},draw(){},end(){}}),
   finish:()=>({})
  })
 } as unknown as GPUDevice
 return {device,textures,samplers,writes,copies,get submits(){return submits}}
}

const usage={TEXTURE_BINDING:1,COPY_DST:2,RENDER_ATTACHMENT:4}

test('sampler-only anisotropy updates keep the texture and mip contents intact',async()=>{
 await withGlobals({GPUTextureUsage:usage},()=>{
  const fake=fakeDevice(),other=fakeDevice()
  const cache=new TextureCache(fake.device),otherCache=new TextureCache(other.device)
  const texture=new T.DataTexture(new Uint8Array(4*4*4).fill(10),4,4,T.RGBAFormat)
  texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter
  const first=cache.get(texture)
  const otherFirst=otherCache.get(texture)
  const writesBefore=fake.writes.filter(write=>write.label==='WebGPU data texture').length
  const texturesBefore=fake.textures.filter(item=>item.label==='WebGPU data texture').length
  assert.equal(fake.submits,1,'initial allocation generates mip levels')
  updateTextureAnisotropy(texture,4)
  const updated=cache.get(texture)
  const otherUpdated=otherCache.get(texture)
  assert.equal(updated.view,first.view)
  assert.equal(otherUpdated.view,otherFirst.view)
  assert.notEqual(updated.sampler,first.sampler)
  assert.equal(fake.samplers.at(-1)?.descriptor.maxAnisotropy,4)
  assert.equal(fake.writes.filter(write=>write.label==='WebGPU data texture').length,writesBefore)
  assert.equal(fake.textures.filter(item=>item.label==='WebGPU data texture').length,texturesBefore)
  assert.equal(fake.submits,1,'sampler change does not regenerate the mip chain')
  assert.equal(other.writes.filter(write=>write.label==='WebGPU data texture').length,1,'another cache recognizes the same sampler-only version')
  assert.equal(other.submits,1)
  cache.dispose();otherCache.dispose();texture.dispose()
 })
})

test('same-shape DataTexture content updates survive sampler changes on either side',async()=>{
 await withGlobals({GPUTextureUsage:usage},()=>{
  const fake=fakeDevice(),cache=new TextureCache(fake.device)
  const data=new Uint8Array([10,20,30,255])
  const texture=new T.DataTexture(data,1,1,T.RGBAFormat)
  texture.minFilter=T.LinearFilter;texture.magFilter=T.LinearFilter
  const initial=cache.get(texture),initialView=initial.view
  const dataWrites=()=>fake.writes.filter(write=>write.label==='WebGPU data texture')
  assert.equal(dataWrites().length,1)

  // Content changes before the anisotropy-only version bump.
  data.fill(80);texture.needsUpdate=true
  updateTextureAnisotropy(texture,4)
  const beforeSampler=cache.get(texture)
  assert.equal(beforeSampler.view,initialView)
  assert.equal(dataWrites().length,2)
  assert.deepEqual(dataWrites().at(-1)?.bytes,[80,80,80,80])

  updateTextureAnisotropy(texture,2)
  const samplerOnly=cache.get(texture)
  assert.equal(samplerOnly.view,initialView)
  assert.equal(dataWrites().length,2)

  // Content changes after the sampler-only bump must also upload.
  updateTextureAnisotropy(texture,3)
  data.fill(160);texture.needsUpdate=true
  const afterSampler=cache.get(texture)
  assert.equal(afterSampler.view,initialView)
  assert.equal(dataWrites().length,3)
  assert.deepEqual(dataWrites().at(-1)?.bytes,[160,160,160,160])
  cache.dispose();texture.dispose()
 })
})

test('same-size image-backed canvas updates still copy pixels when anisotropy changes too',async()=>{
 await withGlobals({GPUTextureUsage:usage},()=>{
  const fake=fakeDevice(),cache=new TextureCache(fake.device)
  const canvas={width:5,height:3,revision:0}
  const texture=new T.CanvasTexture(canvas as unknown as HTMLCanvasElement)
  texture.minFilter=T.LinearFilter;texture.magFilter=T.LinearFilter
  const initial=cache.get(texture),initialView=initial.view
  const imageCopies=()=>fake.copies.filter(copy=>copy.label==='WebGPU image texture')
  assert.equal(imageCopies().length,1)

  // The drawing code marks needsUpdate before the settings path changes the
  // sampler. Its additional version must not be mistaken for sampler-only.
  canvas.revision++
  texture.needsUpdate=true
  updateTextureAnisotropy(texture,4)
  const updated=cache.get(texture)
  assert.equal(updated.view,initialView)
  assert.equal(imageCopies().length,2)
  assert.equal(imageCopies().at(-1)?.source,canvas)

  updateTextureAnisotropy(texture,2)
  const samplerOnly=cache.get(texture)
  assert.equal(samplerOnly.view,initialView)
  assert.equal(imageCopies().length,2)

  // A later canvas/video frame after the sampler update is still uploaded.
  updateTextureAnisotropy(texture,3)
  canvas.revision++
  texture.needsUpdate=true
  cache.get(texture)
  assert.equal(imageCopies().length,3)
  cache.dispose();texture.dispose()
 })
})
