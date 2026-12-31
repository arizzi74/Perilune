import {Matrix4,Vector3,WebGPUCoordinateSystem} from 'three'
import type {FlightFrame} from './abi'
import {ParticlePhotoFrame,type ParticleExposure} from './ring-detail-photo'
import {WakeClock,wakeAllowed,wakeCapacity,wakeLifetime,wakeSource} from './wake-state'
import shader from './wake.wgsl?raw'

const workgroup=64
const parcelSize=48
const clipRange=new Matrix4().set(
 1,0,0,0,
 0,1,0,0,
 0,0,.5,.5,
 0,0,0,1,
)

type Buffers={frame:GPUBuffer,parcels:GPUBuffer,module:GPUShaderModule,compute:GPUComputePipeline,simulation:GPUBindGroup}
type Renderer={pipeline:GPURenderPipeline,resources:GPUBindGroup}

export class WakeDetail{
 private clock=new WakeClock()
 private data=new Float32Array(44)
 private counts=new Uint32Array(this.data.buffer)
 private projection=new Matrix4()
 private eye=new Vector3()
 private downstream=new Vector3()
 private across=new Vector3()
 private side=new Vector3()
 private buffers?:Buffers
 private photo?:ParticlePhotoFrame
 private renderers=new Map<number,Renderer>()
 private cursor=0
 private serial=0
 private carry=0
 private remaining=0
 private active=false

 constructor(private device:GPUDevice){}

 private allocate():Buffers{
  const {device}=this
  const frame=device.createBuffer({label:'Vehicle wake frame',size:this.data.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
  const parcels=device.createBuffer({label:'Advected vehicle wake parcels',size:wakeCapacity*parcelSize,
   usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST})
  const module=device.createShaderModule({label:'Cooling vehicle wake',code:shader})
  const compute=device.createComputePipeline({label:'Advect and cool vehicle wake parcels',layout:'auto',compute:{module,entryPoint:'advance'}})
  const simulation=device.createBindGroup({layout:compute.getBindGroupLayout(0),entries:[
   {binding:0,resource:{buffer:frame}},{binding:1,resource:{buffer:parcels}}
  ]})
  return {frame,parcels,module,compute,simulation}
 }

 update(encoder:GPUCommandEncoder,frame:FlightFrame,width:number,height:number){
  this.active=false
  if(width<2||height<2||!wakeAllowed(frame)){
   this.clock.clear()
   return false
  }
  const {flight,camera}=frame,{s}=flight
  const {seconds,reset}=this.clock.step(flight,camera,frame.dt)
  if(reset){
   this.cursor=this.serial=this.carry=this.remaining=0
   if(this.buffers)encoder.clearBuffer(this.buffers.parcels)
   return false
  }
  const source=wakeSource(flight)
  this.carry+=seconds*source.rate*source.strength
  const count=Math.floor(this.carry)
  this.carry-=count
  this.remaining=count?wakeLifetime:Math.max(0,this.remaining-seconds)
  if(!this.remaining)return false

  const b=this.buffers??=this.allocate()
  this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  if(camera.coordinateSystem!==WebGPUCoordinateSystem)this.projection.premultiply(clipRange)
  this.data.set(this.projection.elements,0)
  this.eye.setFromMatrixPosition(camera.matrixWorld)
  this.data.set([this.eye.x,this.eye.y,this.eye.z,seconds],16)

  const upper=s.vehicle==='starship',length=s.spec.length,beam=s.spec.beam
  const axis=s.forward
  this.downstream.copy(axis).negate()
  this.across.set(1,0,0).applyQuaternion(s.q)
  let center=upper?38:14
  let major=(upper?1.45:.66)*(1.23-.43*source.confinement)
  let minor=major
  let ribbonWidth=upper?2.16:1.04
  if(source.entry){
   this.downstream.copy(flight.d.flow).normalize().negate()
   const incidence=axis.dot(this.downstream)
   const side=Math.sqrt(Math.max(0,1-incidence*incidence))
   if(side>.075)this.across.copy(axis).addScaledVector(this.downstream,-incidence)
   else this.across.addScaledVector(this.downstream,-this.across.dot(this.downstream))
   center=4.2+length*(.19+.45*Math.abs(incidence))
   minor=beam*(upper?.64:.52)
   major=minor+(Math.max(minor,length*.53)-minor)*side
   ribbonWidth=length*.058
  }
  this.across.normalize()
  this.side.crossVectors(this.downstream,this.across)
  const axialSpeed=source.speed*(source.entry&&upper?1.26:1)
  this.data.set([this.across.x,this.across.y,this.across.z,0,
   this.downstream.x,this.downstream.y,this.downstream.z,axialSpeed,
   this.side.x,this.side.y,this.side.z,0,center,major,minor,ribbonWidth,
   source.strength,source.confinement,source.tint,+upper],20)
  this.counts.set([this.cursor,count,this.serial,wakeCapacity],40)
  this.cursor=(this.cursor+count)%wakeCapacity
  this.serial=(this.serial+count)>>>0
  this.device.queue.writeBuffer(b.frame,0,this.data)
  if(seconds>0){
   const pass=encoder.beginComputePass({label:'Follow and cool the local wake'})
   pass.setPipeline(b.compute);pass.setBindGroup(0,b.simulation)
   pass.dispatchWorkgroups(Math.ceil(wakeCapacity/workgroup));pass.end()
  }
  this.active=true
  return true
 }

 draw(pass:GPURenderPassEncoder,samples:number,exposure?:ParticleExposure){
  const b=this.buffers
  if(!b||!this.active)return
  let renderer=this.renderers.get(samples)
  if(!renderer){
   const {device}=this
   const pipeline=device.createRenderPipeline({label:'Wake ribbons through foreground depth',layout:'auto',
    vertex:{module:b.module,entryPoint:'ribbon'},
    fragment:{module:b.module,entryPoint:'scattering',targets:[{format:'rgba16float',blend:{
     color:{srcFactor:'one',dstFactor:'one'},alpha:{srcFactor:'zero',dstFactor:'one'}
    }}]},
    primitive:{topology:'triangle-list'},
    depthStencil:{format:'depth24plus',depthWriteEnabled:false,depthCompare:'less-equal'},
    multisample:{count:samples}
   })
   const resources=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
    {binding:0,resource:{buffer:b.frame}},{binding:2,resource:{buffer:b.parcels}}
   ]})
   renderer={pipeline,resources}
   this.renderers.set(samples,renderer)
  }
  const group=exposure?(this.photo??=new ParticlePhotoFrame(this.device,this.data,2,b.parcels))
   .bind(renderer.pipeline,exposure):renderer.resources
  pass.setPipeline(renderer.pipeline);pass.setBindGroup(0,group)
  pass.draw(6,wakeCapacity)
 }

 dispose(){
  this.buffers?.frame.destroy();this.buffers?.parcels.destroy();this.buffers=undefined
  this.photo?.dispose();this.photo=undefined
  this.renderers.clear()
 }
}
