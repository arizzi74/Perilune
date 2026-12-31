import {offsetProjection,photoSamples,type PhotoOffset} from './photo-samples'

export type ParticleExposure={offset:PhotoOffset,width:number,height:number}

// Every exposure in one submission needs its own uniform range. The
// simulation can continue to bind its original, unshifted frame block.
export class ParticlePhotoFrame{
 private readonly buffer:GPUBuffer
 private readonly stride:number
 private readonly frame:Float32Array
 private readonly words:Uint32Array
 private readonly original:Uint32Array
 private readonly groups=new WeakMap<GPURenderPipeline,Map<number,GPUBindGroup>>()

 constructor(private device:GPUDevice,source:Float32Array,private particleBinding:number,private particles:GPUBuffer){
  const alignment=device.limits.minUniformBufferOffsetAlignment
  this.stride=Math.ceil(source.byteLength/alignment)*alignment
  this.buffer=device.createBuffer({label:'Particle photo projections',size:this.stride*photoSamples.length,
   usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
  this.frame=new Float32Array(source.length)
  this.words=new Uint32Array(this.frame.buffer)
  this.original=new Uint32Array(source.buffer,source.byteOffset,source.length)
 }

 bind(pipeline:GPURenderPipeline,{offset,width,height}:ParticleExposure){
  const slot=photoSamples.findIndex(([x,y])=>x===offset[0]&&y===offset[1])
  if(slot<0)throw new RangeError('Unknown particle photo exposure')
  const start=slot*this.stride
  this.words.set(this.original)
  offsetProjection(this.frame,0,offset,width,height)
  this.device.queue.writeBuffer(this.buffer,start,this.frame)

  let groups=this.groups.get(pipeline)
  if(!groups){groups=new Map();this.groups.set(pipeline,groups)}
  let group=groups.get(slot)
  if(!group){
   group=this.device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
    {binding:0,resource:{buffer:this.buffer,offset:start,size:this.frame.byteLength}},
    {binding:this.particleBinding,resource:{buffer:this.particles}}
   ]})
   groups.set(slot,group)
  }
  return group
 }

 dispose(){this.buffer.destroy()}
}
