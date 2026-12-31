import {Matrix4,Vector3,WebGPUCoordinateSystem} from 'three'
import {radialFrame,ringPole} from '../expedition/environment/ice'
import {smooth} from '../sim/math'
import type {FlightFrame} from './abi'
import {ringColumns,ringOrbitRows,ringParticleCapacity,ringRowCapacity,ringRowStride} from './ring-orbits'
import {ParticlePhotoFrame,type ParticleExposure} from './ring-detail-photo'
import shader from './ring-detail.wgsl?raw'

const groupSize=8
const drawArguments=new Uint32Array([6,0,0,0])
const clipMatrix=new Matrix4().set(
 1,0,0,0,
 0,1,0,0,
 0,0,.5,.5,
 0,0,0,1
)

type RingBuffers={
 rows:GPUBuffer
 frame:GPUBuffer
 particles:GPUBuffer
 indirect:GPUBuffer
 module:GPUShaderModule
 compute:GPUComputePipeline
 compact:GPUBindGroup
}

export class RingDetail{
 private buffers?:RingBuffers
 private photo?:ParticlePhotoFrame
 private renderers=new Map<number,{pipeline:GPURenderPipeline,group:GPUBindGroup}>()
 private active=false
 private origin=new Vector3()
 private sun=new Vector3()
 private view=new Matrix4()
 private basis=new Matrix4()
 private projection=new Matrix4()
 private rows=new Float32Array(ringRowCapacity*ringRowStride)
 private ids=new Uint32Array(this.rows.buffer)
 private camera=new Float32Array(48)
 private integers=new Uint32Array(this.camera.buffer)

 constructor(private device:GPUDevice){}

 private allocate():RingBuffers{
  const {device}=this
  const buffer=(label:string,size:number,usage:GPUBufferUsageFlags)=>device.createBuffer({label,size,usage})
  const rows=buffer('Saturn ring orbit rows',this.rows.byteLength,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST)
  const frame=buffer('Saturn ring eye and lighting',this.camera.byteLength,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
  const particles=buffer('Visible Saturn ring grains',ringParticleCapacity*32,GPUBufferUsage.STORAGE)
  const indirect=buffer('Saturn ring indirect draw',drawArguments.byteLength,GPUBufferUsage.STORAGE|GPUBufferUsage.INDIRECT|GPUBufferUsage.COPY_DST)
  const module=device.createShaderModule({label:'Saturn ring wakes and ice detail',code:shader})
  const compute=device.createComputePipeline({label:'Find visible ring grains',layout:'auto',compute:{module,entryPoint:'compact'}})
  const compact=device.createBindGroup({layout:compute.getBindGroupLayout(0),entries:[
   {binding:0,resource:{buffer:frame}},{binding:1,resource:{buffer:rows}},
   {binding:2,resource:{buffer:particles}},{binding:3,resource:{buffer:indirect}}
  ]})
  return {rows,frame,particles,indirect,module,compute,compact}
 }

 update(encoder:GPUCommandEncoder,frame:FlightFrame,width:number,height:number){
  this.active=false
  const {flight,camera}=frame,{s}=flight
  if(!frame.scene||s.primary!=='saturn'||flight.jump||s.onGround||s.destroyed)return false
  const low=frame.quality==='low'||width<640
  const {radius,altitude,radial,east,angle}=radialFrame(this.origin.copy(s.p).add(camera.position))
  const heightLimit=low?860:1320
  if(Math.abs(altitude)>=heightLimit||radius<74488e3-4200||radius>136773e3+4200)return false
  const count=ringOrbitRows(radius,angle,flight.time,low,this.rows,this.ids)
  if(!count)return false

  const buffers=this.buffers??=this.allocate()
  this.view.copy(camera.matrixWorldInverse).setPosition(0,0,0)
  this.sun.copy(frame.sky.sun).transformDirection(this.view)
  this.basis.makeBasis(radial,ringPole,east).premultiply(this.view)
  this.projection.copy(camera.projectionMatrix)
  if(camera.coordinateSystem!==WebGPUCoordinateSystem)this.projection.premultiply(clipMatrix)
  this.camera.set(this.projection.elements,0)
  this.camera.set(this.basis.elements,16)
  this.camera.set([this.sun.x,this.sun.y,this.sun.z,frame.sky.visibility,
   altitude,radius,1-smooth(Math.abs(altitude),.42*heightLimit,heightLimit),0,
   2/width,2/height,.5*height*camera.projectionMatrix.elements[5],0],32)
  this.integers[44]=count
  const queue=this.device.queue
  queue.writeBuffer(buffers.rows,0,this.rows.subarray(0,count*ringRowStride))
  queue.writeBuffer(buffers.frame,0,this.camera)
  queue.writeBuffer(buffers.indirect,0,drawArguments)
  const pass=encoder.beginComputePass({label:'Resolve orbiting ring particles and wakes'})
  pass.setPipeline(buffers.compute);pass.setBindGroup(0,buffers.compact)
  pass.dispatchWorkgroups(Math.ceil(ringColumns(low)/groupSize),Math.ceil(count/groupSize))
  pass.end()
  this.active=true
  return true
 }

 draw(pass:GPURenderPassEncoder,samples:number,exposure?:ParticleExposure){
  const buffers=this.buffers
  if(!buffers||!this.active)return
  let renderer=this.renderers.get(samples)
  if(!renderer){
   const {device}=this,{module,frame,particles}=buffers
   const pipeline=device.createRenderPipeline({
    label:'Draw Saturn ring particles behind the hull',layout:'auto',
    vertex:{module,entryPoint:'billboard'},
    fragment:{module,entryPoint:'sparkle',targets:[{format:'rgba16float',blend:{
     color:{srcFactor:'one',dstFactor:'one'},
     alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}
    }}]},
    primitive:{topology:'triangle-list'},
    depthStencil:{format:'depth24plus',depthWriteEnabled:false,depthCompare:'less-equal'},
    multisample:{count:samples}
   })
   const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
    {binding:0,resource:{buffer:frame}},{binding:4,resource:{buffer:particles}}
   ]})
   renderer={pipeline,group}
   this.renderers.set(samples,renderer)
  }
  const group=exposure?(this.photo??=new ParticlePhotoFrame(this.device,this.camera,4,buffers.particles))
   .bind(renderer.pipeline,exposure):renderer.group
  pass.setPipeline(renderer.pipeline);pass.setBindGroup(0,group)
  pass.drawIndirect(buffers.indirect,0)
 }

 dispose(){
  const buffers=this.buffers
  buffers?.rows.destroy();buffers?.frame.destroy();buffers?.particles.destroy();buffers?.indirect.destroy()
  this.photo?.dispose();this.photo=undefined
  this.renderers.clear()
 }
}
