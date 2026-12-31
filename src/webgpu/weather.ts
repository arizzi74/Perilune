import type {Material,ShaderMaterial,Vector2,Vector4} from 'three'
import {giantType} from '../sim/giants'
import {isGiant,type Id} from '../sim/world'
import type {FlightFrame,GpuTexture,NativeInput} from './abi'
import {CloudVolume} from './volume'
import shader from './weather.wgsl?raw'

const width=512,height=256,groupSize=8
const day=86400
const maxAdvectionSeconds=day/6

type Target={id:Id,material:ShaderMaterial,apparent:number}
type Atlas={
 draw:GPUTexture
 input:NativeInput
 params:GPUBuffer
 pipeline:GPUComputePipeline
 fields:[GPUTexture,GPUTexture]
 groups:[GPUBindGroup,GPUBindGroup]
 front:0|1
 owner?:Id
}

function visibleWeather(frame:FlightFrame,last:Material|undefined){
 let best:Target|undefined
 for(const [id,mesh] of frame.sky.planets){
  if(!mesh.visible||id!=='earth'&&!isGiant(id))continue
  const material=mesh.material,un=material.uniforms
  const distance=Math.sqrt(Math.max(1,1+Number(un.c.value)))
  const scale=(un.uSize.value as Vector2).y
  const apparent=1/(distance*Math.max(.0001,scale))
  if(apparent<.035)continue
  // Prefer the existing field when two disks have nearly the same scale.
  const previous=material===last?1.18:1
  if(!best||apparent*previous>best.apparent)best={id,material,apparent:apparent*previous}
 }
 return best
}

function seedOf(id:Id){
 let seed=0
 for(let i=0;i<id.length;i++)seed=(Math.imul(seed,31)+id.charCodeAt(i))>>>0
 return .5+(seed%32749)/121
}

export class WeatherField{
 private sampler:GPUSampler
 private empty:GPUTexture
 private fallback:NativeInput
 private atlas?:Atlas
 private volume?:CloudVolume
 private data=new Float32Array(12)
 private selected?:Material
 private lastTime=0
 private lastClock=0
 private flight=-1
 private elapsed=0

 constructor(private device:GPUDevice){
  this.sampler=device.createSampler({
   label:'Planet weather sampling',addressModeU:'repeat',addressModeV:'clamp-to-edge',
   minFilter:'linear',magFilter:'linear'
  })
  // WebGPU zero-initializes textures on first use. Zero alpha suppresses all
  // weather contributions on the other visible planets.
  this.empty=device.createTexture({
   label:'Empty planet weather',size:[1,1],format:'rgba16float',usage:GPUTextureUsage.TEXTURE_BINDING
  })
  this.fallback={view:this.empty.createView(),sampler:this.sampler}
 }

 private createAtlas():Atlas{
  const {device,sampler}=this
  const pipeline=device.createComputePipeline({
   label:'Planet cloud advection',layout:'auto',
   compute:{module:device.createShaderModule({label:'Planet cloud advection',code:shader}),entryPoint:'main'}
  })
  const params=device.createBuffer({
   label:'Planet weather parameters',size:this.data.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST
  })
  const field=(index:number)=>device.createTexture({
   label:'Planet weather history '+index,size:[width,height],format:'rgba16float',
   usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.COPY_SRC
  })
  const fields:[GPUTexture,GPUTexture]=[field(0),field(1)]
  const draw=device.createTexture({
   label:'Current planet weather',size:[width,height],format:'rgba16float',
   usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST
  })
  const views=fields.map(field=>field.createView())
  const group=(read:0|1)=>device.createBindGroup({
   label:'Planet weather update '+read,layout:pipeline.getBindGroupLayout(0),entries:[
    {binding:0,resource:{buffer:params}},{binding:1,resource:sampler},
    {binding:2,resource:views[read]},{binding:3,resource:views[1-read]}
   ]
  })
  // Retain a stable render view while compute alternates the history images.
  return {draw,input:{view:draw.createView(),sampler},params,pipeline,fields,groups:[group(0),group(1)],front:0}
 }

 update(encoder:GPUCommandEncoder,frame:FlightFrame):void{
  const target=visibleWeather(frame,this.selected)
  this.selected=target?.material
  if(!target)return
  if(!this.volume&&target.material.defines.VOLUME===1){
   this.volume=new CloudVolume(this.device,encoder,frame.quality==='low'?64:96)
  }
  const time=frame.sky.weather.value,clock=frame.flight.clock,flight=frame.flight.startCount
  if(!Number.isFinite(time)||!Number.isFinite(clock)){this.selected=undefined;return}
  const atlas=this.atlas??=this.createAtlas()
  const step=time-this.lastTime
  const reset=target.id!==atlas.owner||flight!==this.flight||clock<this.lastClock||step<0||step>maxAdvectionSeconds
  this.elapsed+=Math.max(0,frame.dt)
  const interval=frame.quality==='low'?1/6:1/12
  if(!reset&&(step===0||this.elapsed<interval))return
  const un=target.material.uniforms
  const storm=un.mwStorm.value as Vector4
  const days=(time/day)%4096
  this.data.set([
   days,reset?0:step/day,un.radius.value,target.id==='earth'?-1:giantType(target.id),
   seedOf(target.id),Number(reset),1,0,
   storm.x,storm.y,storm.z,storm.w
  ])
  this.device.queue.writeBuffer(atlas.params,0,this.data)

  const pass=encoder.beginComputePass({label:'Advect the visible planet cloud field'})
  pass.setPipeline(atlas.pipeline)
  pass.setBindGroup(0,atlas.groups[atlas.front])
  pass.dispatchWorkgroups(width/groupSize,height/groupSize)
  pass.end()
  atlas.front=atlas.front===0?1:0
  encoder.copyTextureToTexture({texture:atlas.fields[atlas.front]},{texture:atlas.draw},[width,height])
  atlas.owner=target.id
  this.lastTime=time;this.lastClock=clock;this.flight=flight;this.elapsed=0
 }

 resolve(slot:GpuTexture,material:Material):NativeInput|undefined{
  if(slot.name==='nativeCloudVolume')return this.billows
  if(slot.name!=='nativeWeather')return
  return this.field(material)
 }
 get billows(){return this.volume?.input}
 field(material:Material){
  return material===this.selected&&this.atlas?this.atlas.input:this.fallback
 }

 dispose(){
  this.empty.destroy()
  this.volume?.dispose()
  this.atlas?.params.destroy()
  this.atlas?.draw.destroy()
  this.atlas?.fields.forEach(field=>field.destroy())
 }
}
