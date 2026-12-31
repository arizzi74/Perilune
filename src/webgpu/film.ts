import {grading,shimmerClock} from '../imperium/grading'
import {photoSamples,type PhotoBlend} from './photo-samples'
import type {FlightFrame} from './abi'
import type {ColourLayer} from './draw'
import {detailSize} from './deep-plate'
import {depthFormat,radianceFormat} from './pipelines'
import {EarthResolve} from './earth-resolve'
import type {TextureCache} from './textures'
import type {WeatherField} from './weather'
import earthSource from './earth-resolve.wgsl?raw'
import source from './film.wgsl?raw'

type Pipeline=GPUComputePipeline|GPURenderPipeline
type Step={size:[number,number],group:GPUBindGroup}

function fitPixels(width:number,height:number,limit:number){
 const scale=Math.min(1,Math.sqrt(limit/width/height))
 return [Math.max(2,Math.floor(width*scale)),Math.max(2,Math.floor(height*scale))]
}

export function frameSize(frame:FlightFrame,mobile:boolean,transient=false){
 const {width:w,height:h,quality,cloudy}=frame
 const low=quality==='low',high=quality==='high'
 // A single, discarded MSAA pass can stay in tile memory on supported
 // GPUs. Never raise the budget for two-pass, mobile or still rendering.
 const full=transient&&high&&!mobile&&!frame.photograph&&!frame.foreground&&!frame.orbital&&w*h<=4800000
 if(frame.flight.s.deep&&!frame.photograph&&!cloudy&&!frame.studio&&!frame.gallery){
  // Keep the hull's multisample resolve below its attachment budget.
  // The galaxy integration has an independent limit so a large canvas can
  // retain native-pixel instruments and a sharp final display transfer.
  const [localWidth,localHeight]=fitPixels(w,h,full?4800000:low?750000:mobile?1090000:2300000)
  const [sw,sh]=fitPixels(w,h,high?1550000:low?400000:mobile?760000:1180000)
  return {w:localWidth,h:localHeight,sw,sh,samples:4}
 }
 const max=high?1550000:low?186000:mobile?495000:796000
 const scale=cloudy?Math.min(high?1:low?.67:.85,Math.sqrt(max/w/h)):1
 const sw=Math.max(2,Math.round(w*scale)),sh=Math.max(2,Math.round(h*scale))
 // At photograph resolutions the film filter can resolve edges without
 // reserving another four large 16-bit surfaces on constrained hardware.
 const samples=full||w*h<=(low?750000:mobile?1090000:2680000)?4:1
 return {w,h,sw,sh,samples}
}

export class Film{
 readonly transient=(GPUTextureUsage as typeof GPUTextureUsage&{TRANSIENT_ATTACHMENT?:number}).TRANSIENT_ATTACHMENT??0
 private multisampleUsage=0
 private earth:EarthResolve
 private meter:GPUComputePipeline
 private reduce:GPUComputePipeline
 private adapt:GPUComputePipeline
 private present:GPURenderPipeline
 private integrator?:GPURenderPipeline
 photo?:PhotoBlend
 private sampler:GPUSampler
 private pupil:GPUBuffer
 private settings:GPUBuffer
 private textures:GPUTexture[]=[]
 private chain:Step[]=[]
 private iris!:GPUBindGroup
 private output!:GPUBindGroup
 private reduced!:GPUTextureView
 private detail?:{layer:ColourLayer,group:GPUBindGroup,textures:GPUTexture[]}
 private flight=-1
 private params=new Float32Array(12)
 sky!:ColourLayer
 local!:ColourLayer
 constructor(private device:GPUDevice,format:GPUTextureFormat,textures:TextureCache){
  const module=device.createShaderModule({label:'Flight radiometry',code:source})
  const compute=(entryPoint:string)=>device.createComputePipeline({label:entryPoint,layout:'auto',compute:{module,entryPoint}})
  this.meter=compute('meter')
  this.reduce=compute('reduce')
  this.adapt=compute('adapt')
  this.present=device.createRenderPipeline({
   label:'Exposure, optical scatter and colour transfer',layout:'auto',vertex:{module,entryPoint:'triangle'},
   fragment:{module,entryPoint:'present',targets:[{format}]},primitive:{topology:'triangle-list'}
  })
  this.earth=new EarthResolve(device,textures,earthSource)
  this.sampler=device.createSampler({label:'Radiance sampling',magFilter:'linear',minFilter:'linear',mipmapFilter:'linear'})
  this.pupil=device.createBuffer({label:'Adapted exposure',size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.STORAGE})
  this.settings=device.createBuffer({label:'Lens settings',size:this.params.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
 }
 private group(pipe:Pipeline,entries:Record<number,GPUBindingResource>){
  return this.device.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:
   Object.entries(entries).map(([binding,resource])=>({binding:Number(binding),resource}))})
 }
 private texture(desc:GPUTextureDescriptor){
  const texture=this.device.createTexture(desc)
  this.textures.push(texture)
  return texture
 }
 private layer(width:number,height:number,samples:number,label:string,extraUsage=0,msaaUsage=0):ColourLayer{
  const size={width,height},usage=GPUTextureUsage.RENDER_ATTACHMENT
  const depth=this.texture({label:label+' depth',size,sampleCount:samples,format:depthFormat,usage:usage|this.transient}).createView()
  const sampled=this.texture({label,size,format:radianceFormat,usage:usage|GPUTextureUsage.TEXTURE_BINDING|extraUsage}).createView()
  if(samples===1)return {depth,colour:sampled,width,height,samples}
  const colour=this.texture({label:label+' multisample',size,sampleCount:samples,format:radianceFormat,usage:usage|msaaUsage}).createView()
  return {depth,colour,resolve:sampled,width,height,samples}
 }
 // One reusable exposure and one accumulation buffer, independent of
 // the number of samples. The input and destination are both linear HDR.
 private photoTarget(w:number,h:number){
  if(!this.integrator){
   const module=this.device.createShaderModule({label:'Still exposure',code:source})
   const add:GPUBlendComponent={srcFactor:'one',dstFactor:'one'}
   this.integrator=this.device.createRenderPipeline({label:'Integrate subpixel exposures',layout:'auto',
    vertex:{module,entryPoint:'triangle'},fragment:{module,entryPoint:'accumulate',
     constants:{shutterWeight:1/photoSamples.length},targets:[{format:radianceFormat,blend:{color:add,alpha:add}}]}})
  }
  const pipeline=this.integrator
  const group=this.group(pipeline,{1:this.local.colour})
  const view=this.texture({label:'Still coverage',size:[w,h],format:radianceFormat,
   usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}).createView()
  this.photo=(encoder,first)=>{
   const pass=encoder.beginRenderPass({label:'Integrate still exposure',
    colorAttachments:[{view,loadOp:first?'clear':'load',storeOp:'store',clearValue:[0,0,0,0]}]})
   pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.draw(3);pass.end()
  }
  return view
 }
 resize({w,h,sw,sh,samples}:ReturnType<typeof frameSize>,photo=false,stacked=false){
  // EVA and orbital scenery preserve colour across multiple cameras. Only
  // a clear / discard pair is valid for transient attachments.
  const usage=!stacked&&samples>1?this.transient:0
  if(this.textures.length&&this.local.width===w&&this.local.height===h&&this.local.samples===samples&&
     this.sky.width===sw&&this.sky.height===sh&&!!this.photo===photo&&usage===this.multisampleUsage)return
  this.clear()
  this.multisampleUsage=usage
  this.sky=this.layer(sw,sh,1,'Space',GPUTextureUsage.STORAGE_BINDING)
  this.local=this.layer(w,h,samples,'Vehicle',0,usage)
  const coverage=photo?this.photoTarget(w,h):this.local.resolve??this.local.colour
  const main={0:this.sky.colour,1:coverage,2:this.sampler}
  const size:[number,number]=[Math.ceil(w/4),Math.ceil(h/4)]
  const levels=1+Math.floor(Math.log2(Math.max(...size)))
  const texture=this.texture({label:'Log radiance and optical scattering',size,mipLevelCount:levels,
   format:radianceFormat,usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING})
  const view=(baseMipLevel:number)=>texture.createView({baseMipLevel,mipLevelCount:1})
  for(let i=0;i<levels;i++){
   const group=i===0?this.group(this.meter,{...main,3:view(i)}):
    this.group(this.reduce,{2:this.sampler,3:view(i),4:view(i-1)})
   this.chain.push({size:[Math.max(1,size[0]>>i),Math.max(1,size[1]>>i)],group})
  }
  this.reduced=texture.createView()
  const lens={4:this.reduced,5:{buffer:this.settings}}
  this.iris=this.group(this.adapt,{...lens,2:this.sampler,6:{buffer:this.pupil}})
  this.output=this.group(this.present,{...main,...lens,7:{buffer:this.pupil}})
 }
 private releaseDetail(){
  if(!this.detail)return
  for(const t of this.detail.textures)t.destroy()
  this.detail=undefined
 }
 still(frame:FlightFrame,coarse:boolean){
  const size=detailSize(frame,coarse,this.sky)
  if(this.detail&&(size?.width!==this.detail.layer.width||size?.height!==this.detail.layer.height))this.releaseDetail()
  if(!size)return
  return {...size,layer:()=>{
   if(!this.detail){
    const from=this.textures.length
    const layer=this.layer(size.width,size.height,1,'Resolved galaxies')
    const group=this.group(this.present,{0:layer.colour,1:this.local.resolve??this.local.colour,2:this.sampler,
     4:this.reduced,5:{buffer:this.settings},7:{buffer:this.pupil}})
    this.detail={layer,group,textures:this.textures.splice(from)}
   }
   return this.detail.layer
  }}
 }
 finish(encoder:GPUCommandEncoder,frame:FlightFrame,view:GPUTextureView,weather:WeatherField,timestampWrites?:GPURenderPassTimestampWrites,sharp=false){
  this.earth.encode(encoder,frame,this.sky,weather)
  const id=frame.studio?-2:frame.flight.startCount
  const scaled=this.local.width!==frame.width||this.local.height!==frame.height
  this.params.set([id===this.flight?Math.min(Math.max(frame.dt,0),.2):-1,2**Math.max(-2,Math.min(2,frame.ev)),
   +frame.metering,frame.glow?.71:0,this.chain.length,+(this.local.samples>1||!!this.photo),+frame.cloudy,+(scaled&&frame.quality==='high'),
   scaled?frame.width:0,scaled?frame.height:0,frame.studio?0:grading(frame.flight),frame.flight.port?shimmerClock(frame.flight):-1])
  this.flight=id
  this.device.queue.writeBuffer(this.settings,0,this.params)
  const compute=encoder.beginComputePass({label:'Optical scatter and pupil response'})
  for(const [i,step] of this.chain.entries()){
   if(i<=1)compute.setPipeline(i===0?this.meter:this.reduce)
   compute.setBindGroup(0,step.group)
   compute.dispatchWorkgroups(Math.ceil(step.size[0]/8),Math.ceil(step.size[1]/8))
  }
  compute.setPipeline(this.adapt);compute.setBindGroup(0,this.iris)
  compute.dispatchWorkgroups(1);compute.end()
  const pass=encoder.beginRenderPass({label:'Display transfer',timestampWrites,colorAttachments:[{view,loadOp:'clear',clearValue:[0,0,0,1],storeOp:'store'}]})
  pass.setPipeline(this.present)
  pass.setBindGroup(0,sharp&&this.detail?this.detail.group:this.output)
  pass.draw(3)
  pass.end()
 }
 releasePhoto(){
  // Avoid retaining the larger targets when the next scene uses WebGL.
  // The next render, even at this same aspect, must allocate fresh layers.
  if(this.photo)this.clear()
 }
 reset(){this.flight=-1}
 private clear(){
  this.photo=undefined
  this.releaseDetail()
  for(const texture of this.textures)texture.destroy()
  this.textures=[];this.chain=[]
 }
 dispose(){this.clear();this.earth.dispose();this.settings.destroy();this.pupil.destroy()}
}
