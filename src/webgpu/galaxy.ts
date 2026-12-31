import {ShaderMaterial,type Material,type Object3D,type Vector4} from 'three'
import {noiseAtlas} from '../sim/climates'
import type {FlightFrame,GpuTexture,NativeInput} from './abi'
import shader from './galaxy.wgsl?raw'

const groupSize=8
const atlasSide=256
const maxPanoramas=2

type Panorama={
 texture:GPUTexture
 uniform:GPUBuffer
 input:NativeInput
 group:GPUBindGroup
}

type GalacticPrepass={
 noise:GPUTexture
 plate:GPUTexture
 repeating:GPUSampler
 linear:GPUSampler
 panorama:GPUSampler
 integrate:GPUComputePipeline
 downsample:GPUComputePipeline
 width:number
 height:number
 bins:number
}

function chartOrigin(material:Material|undefined):Vector4|undefined{
 if(!(material instanceof ShaderMaterial)||material.defines.CHARTED!==1)return
 return material.uniforms.chartOrigin?.value
}

const chartKey=(origin:Vector4)=>[origin.x,origin.y,origin.z].join(',')

export class GalaxyField{
 private prepass?:GalacticPrepass
 private cache=new Map<string,Panorama>()
 private params=new Float32Array(8)
 private integers=new Uint32Array(this.params.buffer)

 constructor(private device:GPUDevice){}

 private target(label:string,width:number,height:number){
  return this.device.createTexture({
   label,size:[width,height],format:'rgba8unorm',mipLevelCount:1+Math.floor(Math.log2(Math.max(width,height))),
   usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING
  })
 }

 private dispatch(pass:GPUComputePassEncoder,width:number,height:number){
  pass.dispatchWorkgroups(Math.ceil(width/groupSize),Math.ceil(height/groupSize))
 }

 private mips(encoder:GPUCommandEncoder,texture:GPUTexture,prepass:GalacticPrepass){
  const pass=encoder.beginComputePass({label:'Filter galactic light across angular scales'})
  const layout=prepass.downsample.getBindGroupLayout(0)
  pass.setPipeline(prepass.downsample)
  for(let level=1;level<texture.mipLevelCount;level++){
   pass.setBindGroup(0,this.device.createBindGroup({layout,entries:[
    {binding:2,resource:prepass.linear},
    {binding:3,resource:texture.createView({baseMipLevel:level-1,mipLevelCount:1})},
    {binding:5,resource:texture.createView({baseMipLevel:level,mipLevelCount:1})}
   ]}))
   this.dispatch(pass,Math.max(1,texture.width>>level),Math.max(1,texture.height>>level))
  }
  pass.end()
 }

 private initialize(encoder:GPUCommandEncoder,compact:boolean):GalacticPrepass{
  const {device}=this
  const filter={minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'} as const
  const repeating=device.createSampler({...filter,addressModeU:'repeat',addressModeV:'repeat'})
  const linear=device.createSampler(filter)
  const panorama=device.createSampler({...filter,addressModeU:'repeat'})
  const module=device.createShaderModule({label:'Milky Way density and radiance',code:shader})
  const pipeline=(entryPoint:string)=>device.createComputePipeline({label:'Milky Way '+entryPoint,layout:'auto',compute:{module,entryPoint}})
  const paint=pipeline('paint'),integrate=pipeline('integrate'),downsample=pipeline('downsample')
  const noise=device.createTexture({
   label:'Milky Way shared noise',size:[atlasSide,atlasSide],format:'rgba8unorm',
   usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST
  })
  device.queue.writeTexture({texture:noise},noiseAtlas(atlasSide),{bytesPerRow:atlasSide*4},[atlasSide,atlasSide])
  const side=compact?512:896
  const plate=this.target('Milky Way intrinsic disk plate',side,side)
  const prepass={noise,plate,repeating,linear,panorama,integrate,downsample,
   width:compact?512:1024,height:compact?224:384,bins:compact?30:42}
  const group=device.createBindGroup({layout:paint.getBindGroupLayout(0),entries:[
   {binding:0,resource:repeating},{binding:1,resource:noise.createView()},
   {binding:5,resource:plate.createView({baseMipLevel:0,mipLevelCount:1})}
  ]})
  const pass=encoder.beginComputePass({label:'Precompute Milky Way disk light and dust'})
  pass.setPipeline(paint);pass.setBindGroup(0,group)
  this.dispatch(pass,side,side)
  pass.end()
  this.mips(encoder,plate,prepass)
  return prepass
 }

 private allocate(prepass:GalacticPrepass):Panorama{
  const {device}=this,{width,height,integrate,plate,noise,repeating,linear,panorama}=prepass
  const texture=this.target('Galactic sight-line panorama',width,height)
  const uniform=device.createBuffer({
   label:'Galactic observer',size:this.params.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST
  })
  const group=device.createBindGroup({layout:integrate.getBindGroupLayout(0),entries:[
   {binding:0,resource:repeating},{binding:1,resource:noise.createView()},
   {binding:2,resource:linear},{binding:3,resource:plate.createView()},{binding:4,resource:{buffer:uniform}},
   {binding:5,resource:texture.createView({baseMipLevel:0,mipLevelCount:1})}
  ]})
  return {texture,uniform,group,input:{view:texture.createView(),sampler:panorama}}
 }

 private draw(encoder:GPUCommandEncoder,target:Panorama,origin:Vector4,prepass:GalacticPrepass){
  const {width,height,integrate,bins,plate}=prepass
  this.params.set([origin.x,origin.y,origin.z,plate.width/111])
  this.integers[4]=bins
  this.device.queue.writeBuffer(target.uniform,0,this.params)
  const pass=encoder.beginComputePass({label:'Integrate the Milky Way from this system'})
  pass.setPipeline(integrate);pass.setBindGroup(0,target.group)
  this.dispatch(pass,width,height)
  pass.end()
  this.mips(encoder,target.texture,prepass)
 }

 update(encoder:GPUCommandEncoder,frame:FlightFrame):void{
  const visible=new Map<string,Vector4>()
  for(const node of frame.sky.scene.children){
   if(!node.visible)continue
   const origin=chartOrigin((node as Object3D&{material?:Material}).material)
   if(origin)visible.set(chartKey(origin),origin)
   if(visible.size===maxPanoramas)break
  }
  if(!visible.size)return
  const prepass=this.prepass??=this.initialize(encoder,frame.width<740||frame.quality==='low')
  for(const [key,origin] of visible){
   const ready=this.cache.get(key)
   if(ready){this.cache.delete(key);this.cache.set(key,ready);continue}
   let target:Panorama|undefined
   if(this.cache.size===maxPanoramas){
    const reusable=[...this.cache].find(([address])=>!visible.has(address))
    if(reusable){this.cache.delete(reusable[0]);target=reusable[1]}
   }
   target??=this.allocate(prepass)
   this.draw(encoder,target,origin,prepass)
   this.cache.set(key,target)
  }
 }

 resolve(slot:GpuTexture,material:Material):NativeInput|undefined{
  if(slot.name!=='chartSky')return
  const origin=chartOrigin(material)
  if(origin)return this.cache.get(chartKey(origin))?.input
 }

 dispose(){
  this.prepass?.noise.destroy()
  this.prepass?.plate.destroy()
  for(const {texture,uniform} of this.cache.values()){texture.destroy();uniform.destroy()}
  this.cache.clear()
 }
}
