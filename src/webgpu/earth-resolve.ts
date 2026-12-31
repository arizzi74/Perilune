import type {Vector3} from 'three'
import type {FlightFrame} from './abi'
import type {ColourLayer} from './draw'
import type {TextureCache} from './textures'
import type {WeatherField} from './weather'

// Validate the sky before metering or blending the vehicle. On a bad frame
// the GPU schedules one coherent redraw into the existing sky texture. The
// indirect arguments stay on the GPU, including while the camera rotates.
export class EarthResolve{
 private readonly data=new Float32Array(10*4)
 private readonly params:GPUBuffer
 private readonly dispatch:GPUBuffer
 private readonly sampler:GPUSampler
 private readonly periodic:GPUSampler
 private readonly scan:GPUComputePipeline
 private readonly paint:GPUComputePipeline
 private target?:GPUTextureView
 private previous?:GPUTextureView[]
 private check?:GPUBindGroup
 private surface?:GPUBindGroup
 private flight?:FlightFrame['flight']
 private serial=-1
 constructor(private device:GPUDevice,private textures:TextureCache,source:string){
  const module=device.createShaderModule({label:'Earth surface continuity',code:source})
  const pipeline=(entryPoint:string)=>device.createComputePipeline({label:'Earth '+entryPoint,layout:'auto',compute:{module,entryPoint}})
  this.scan=pipeline('inspectSurface')
  this.paint=pipeline('restoreSurface')
  this.params=device.createBuffer({label:'Earth projection',size:this.data.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
  this.dispatch=device.createBuffer({label:'Earth redraw arguments',size:16,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.INDIRECT|GPUBufferUsage.COPY_DST})
  const filter:GPUSamplerDescriptor={minFilter:'linear',magFilter:'linear',mipmapFilter:'linear',addressModeU:'repeat'}
  this.sampler=device.createSampler({...filter,label:'Earth reference plates'})
  this.periodic=device.createSampler({...filter,label:'Earth cloud detail',addressModeV:'repeat',addressModeW:'repeat'})
 }
 private bind(sky:ColourLayer,plates:GPUTextureView[],flight:FlightFrame['flight']){
  const target=sky.colour
  // Once a contiguous area has failed, keep the same renderer for the
  // rest of that view. Turning away from the problem must not pop the
  // clouds back and forth. New flights and resized targets start clean.
  if(this.target!==target||this.flight!==flight||this.serial!==flight.startCount){
   this.flight=flight;this.serial=flight.startCount
   this.device.queue.writeBuffer(this.dispatch,0,new Uint32Array([0,Math.ceil(sky.height/8),1,0]))
  }
  if(this.target!==target){
   this.target=target
   this.previous=undefined
   this.check=this.device.createBindGroup({label:'Check Earth pixels',layout:this.scan.getBindGroupLayout(0),entries:[
    {binding:0,resource:{buffer:this.params}},{binding:1,resource:target},{binding:2,resource:{buffer:this.dispatch}}
   ]})
  }
  const previous=this.previous
  if(previous&&plates.every((view,i)=>view===previous[i]))return
  this.surface=this.device.createBindGroup({label:'Earth maps and sky',layout:this.paint.getBindGroupLayout(0),entries:[
   {binding:0,resource:{buffer:this.params}},{binding:3,resource:target},
   {binding:4,resource:this.sampler},{binding:5,resource:this.periodic},
   ...plates.map((resource,i)=>({binding:i+6,resource}))
  ]})
  this.previous=plates
 }
 private release(){
  this.target=this.check=this.surface=this.previous=this.flight=undefined
 }
 encode(encoder:GPUCommandEncoder,frame:FlightFrame,sky:ColourLayer,weather:WeatherField){
  const earth=frame.sky.planets.get('earth'),u=earth?.material.uniforms
  // Launch, orbit, atmospheric entry and descent use the same test. Limit
  // the ray intersection to near Earth, where a float resolves its limb.
  if(!earth?.visible||!u||frame.flight.s.primary!=='earth'||frame.studio||frame.aperture||frame.gallery||
     frame.flight.jump||!(u.c.value>0&&u.c.value<20**2-1)){
   this.release()
   return
  }
  const d=this.data
  const vector=(i:number,v:Vector3,k:number,extra:number)=>{
   d[i]=v.dot(u.axisX.value)*k;d[i+1]=v.dot(u.axisY.value)*k;d[i+2]=v.dot(u.axisZ.value)*k;d[i+3]=extra
  }
  u.eye.value.toArray(d,0);d[3]=u.c.value
  vector(4,u.uLook.value,1,u.flatten.value)
  vector(8,u.uRight.value,u.uSize.value.x,2*u.uSize.value.x/sky.width)
  vector(12,u.uUp.value,u.uSize.value.y,2*u.uSize.value.y/sky.height)
  u.light.value.toArray(d,16);d[19]=u.exposure.value
  u.tileOrigin.value.toArray(d,20);d[22]=u.tileBody.value===0?u.tileWeight.value:0
  d[23]=u.weatherTime.value/86400
  if(u.shadowCount.value>0)u.casters.value[0].toArray(d,24)
  else d.fill(0,24,28)
  u.shadowSource.value.toArray(d,28)
  d[32]=u.altitude.value*.001;d[33]=u.radius.value*.001
  d[34]=+u.detail.value;d[35]=u.simTime.value
  u.launchSite.value.toArray(d,36);d[39]=u.launchWeather.value
  const plates=[u.albedo,u.weather,u.ocean,u.localTile,u.randomMap].map(field=>this.textures.get(field.value).view)
  const volume=earth.material.defines.VOLUME
  const cells=this.textures.get(volume?u.droplets.value:null,'3d').view
  plates.push(weather.field(earth.material).view,cells,this.textures.get(volume?u.solarDepth.value:null).view,
   volume&&weather.billows?weather.billows.view:cells,this.textures.get(volume?u.rayOffsets.value:null).view)
  this.bind(sky,plates,frame.flight)
  this.device.queue.writeBuffer(this.params,0,d)
  const pass=encoder.beginComputePass({label:'Earth surface continuity'})
  pass.setPipeline(this.scan);pass.setBindGroup(0,this.check!)
  pass.dispatchWorkgroups(Math.ceil(sky.width/64),Math.ceil(sky.height/64))
  pass.setPipeline(this.paint);pass.setBindGroup(0,this.surface!)
  pass.dispatchWorkgroupsIndirect(this.dispatch,0)
  pass.end()
 }
 dispose(){this.release();this.params.destroy();this.dispatch.destroy()}
}
