import type {FlightFrame,GpuTexture,NativeInput} from './abi'
import shader from './lens.wgsl?raw'

type Field={
 texture:GPUTexture
 input:NativeInput
 width:number
 group:GPUBindGroup
 observer:number
}

// The disk appearance is an artistic exposure. Only the light propagation
// in this table assumes a non-rotating metric. The observatory's spinning
// metric and the freely falling observer each have their own ray model.
export class Geodesics{
 private field?:Field
 private observer?:GPUBuffer
 private compute?:GPUComputePipeline
 private sampler:GPUSampler
 private empty:GPUTexture
 private unused:NativeInput
 updates=0
 constructor(private device:GPUDevice){
  this.sampler=device.createSampler({label:'Ray table (explicit interpolation)'})
  this.empty=device.createTexture({label:'Unused geodesics',size:[1,1],format:'r32float',usage:GPUTextureUsage.TEXTURE_BINDING})
  this.unused={view:this.empty.createView(),sampler:this.sampler}
 }
 private allocate(width:number,steps:number){
  const device=this.device
  this.observer??=device.createBuffer({label:'Observer radius',size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
  this.compute??=device.createComputePipeline({label:'Curved null paths',layout:'auto',
   compute:{module:device.createShaderModule({code:shader,label:'Schwarzschild lens'}),entryPoint:'geodesics'}})
  const texture=device.createTexture({label:'Geodesic radii and deflection',size:[width,steps+2],format:'r32float',
   usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_SRC})
  const view=texture.createView(),group=device.createBindGroup({layout:this.compute.getBindGroupLayout(0),entries:[
   {binding:0,resource:{buffer:this.observer}},{binding:1,resource:view}
  ]})
  this.field?.texture.destroy()
  return this.field={texture,input:{view,sampler:this.sampler},width,group,observer:Infinity}
 }
 update(encoder:GPUCommandEncoder,frame:FlightFrame){
  const inverse=frame.sky.stellar.lensRadius
  if(!inverse){
   // These high-resolution tables are only resident in the lensing view.
   this.field?.texture.destroy()
   this.field=undefined
   return
  }
  const compact=frame.quality==='low',high=frame.quality==='high'
  const width=high?8192:compact?3072:4096,steps=high?768:compact?384:576
  const field=this.field?.width===width?this.field:this.allocate(width,steps)
  if(Math.abs(inverse-field.observer)<(high?.00018:.00045)*Math.max(.0005,inverse))return
  this.device.queue.writeBuffer(this.observer!,0,new Float32Array([inverse]))
  const pass=encoder.beginComputePass({label:'Integrate sky geodesics'})
  pass.setPipeline(this.compute!);pass.setBindGroup(0,field.group)
  pass.dispatchWorkgroups(width/64);pass.end()
  field.observer=inverse;this.updates++
 }
 resolve(slot:GpuTexture){
  if(slot.name==='nativePaths')return this.field?.input??this.unused
 }
 dispose(){
  this.observer?.destroy()
  this.field?.texture.destroy();this.empty.destroy()
 }
}
