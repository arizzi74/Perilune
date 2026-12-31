import type {ColourLayer} from './draw'
import type {Aperture} from '../view/fold'
import type {FlightFrame,GpuTexture} from './abi'
import {depthFormat,radianceFormat} from './pipelines'
import {Geodesics} from './lens'
import {WeatherField} from './weather'
import type {TextureCache} from './textures'
import type {NativeInput} from './abi'

export class Offscreen{
 private colour?:GPUTexture
 private depth?:GPUTexture
 layer!:ColourLayer
 constructor(private device:GPUDevice,private label:string){}
 resize(width:number,height:number){
  if(this.colour?.width===width&&this.colour?.height===height)return
  this.dispose()
  const size=[width,height],usage=GPUTextureUsage.RENDER_ATTACHMENT
  this.colour=this.device.createTexture({label:this.label,size,format:radianceFormat,usage:usage|GPUTextureUsage.TEXTURE_BINDING})
  this.depth=this.device.createTexture({label:this.label+' depth',size,format:depthFormat,usage})
  this.layer={colour:this.colour.createView(),depth:this.depth.createView(),width,height,samples:1}
 }
 dispose(){this.colour?.destroy();this.depth?.destroy();this.colour=this.depth=undefined}
}

// One floating-point plate for the luminous gallery, shared between its
// geometric pass and the scatter/composite pass. The glass, rails and
// echoes all depth-test in the same camera before we build the pyramid.
export class GalleryTarget{
 private colour?:GPUTexture
 private multisample?:GPUTexture
 private depth?:GPUTexture
 private sampler:GPUSampler
 input!:NativeInput
 layer!:ColourLayer
 reduce!:(encoder:GPUCommandEncoder)=>void
 constructor(private device:GPUDevice,private textures:TextureCache){
  this.sampler=device.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'})
 }
 resize(width:number,height:number,samples:number){
  if(this.colour?.width===width&&this.colour?.height===height&&this.layer.samples===samples)return
  this.dispose()
  const size=[width,height],usage=GPUTextureUsage.RENDER_ATTACHMENT
  const mipLevelCount=Math.min(9,1+Math.floor(Math.log2(Math.max(width,height))))
  const target=this.colour=this.device.createTexture({label:'Gallery radiance',size,mipLevelCount,
   format:radianceFormat,usage:usage|GPUTextureUsage.TEXTURE_BINDING})
  const direct=target.createView({mipLevelCount:1})
  this.input={view:target.createView(),sampler:this.sampler}
  this.reduce=this.textures.mipChain(target,radianceFormat,mipLevelCount)
  this.depth=this.device.createTexture({label:'Gallery depth',size,sampleCount:samples,format:depthFormat,usage})
  if(samples>1)this.multisample=this.device.createTexture({label:'Gallery samples',size,sampleCount:samples,format:radianceFormat,usage})
  this.layer={colour:this.multisample?.createView()??direct,depth:this.depth.createView(),
   resolve:this.multisample?direct:undefined,width,height,samples}
 }
 dispose(){
  this.colour?.destroy();this.depth?.destroy();this.multisample?.destroy()
  this.colour=this.depth=this.multisample=undefined
 }
}

// Preserve both independently lit skies while the jump aperture is visible.
// The ship and its instruments remain in a single, undistorted local frame.
export class Passage{
 from:Offscreen
 to:Offscreen
 private sampler:GPUSampler
 private arrived?:Aperture['jump']
 private lens:Geodesics
 private weather:WeatherField
 private crossed=false
 constructor(device:GPUDevice){
  this.from=new Offscreen(device,'Departure sky')
  this.to=new Offscreen(device,'Arrival sky')
  this.sampler=device.createSampler({minFilter:'linear',magFilter:'linear'})
  this.lens=new Geodesics(device)
  this.weather=new WeatherField(device)
 }
 preview(encoder:GPUCommandEncoder,frame:FlightFrame,gate:Aperture){
  this.arrived=undefined
  this.to.resize(gate.width,gate.height)
  this.lens.update(encoder,frame)
  this.weather.update(encoder,frame)
 }
 captured(gate:Aperture){this.arrived=gate.jump}
 hasArrival(gate:Aperture){
  return this.arrived===gate.jump&&this.to.layer.width===gate.width&&this.to.layer.height===gate.height
 }
 arrival(slot:GpuTexture,material:import('three').Material){
  return this.lens.resolve(slot)??this.weather.resolve(slot,material)
 }
 ready(gate:Aperture){
  this.crossed=gate.jump.crossed
  if(!this.crossed&&!this.hasArrival(gate))return false
  this.from.resize(gate.width,gate.height)
  return true
 }
 resolve(slot:GpuTexture){
  if(slot.name!=='departure'&&slot.name!=='destination')return
  const buffer=slot.name==='departure'||this.crossed?this.from:this.to
  return {view:buffer.layer.colour,sampler:this.sampler}
 }
 dispose(){this.arrived=undefined;this.from.dispose();this.to.dispose();this.lens.dispose();this.weather.dispose()}
}
