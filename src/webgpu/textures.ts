import * as T from 'three'
import type {NativeInput} from './abi'

type Dimension='2d'|'3d'
type DataImage={data:ArrayBufferView,width:number,height:number,depth?:number}
type ImageSource=HTMLImageElement|HTMLCanvasElement|OffscreenCanvas|ImageBitmap
type Allocation={dimension:Dimension,width:number,height:number,depth:number,format:GPUTextureFormat,viewFormat:GPUTextureFormat,mips:number,kind:'data'|'image'}
type Cached={texture:GPUTexture,view:GPUTextureView,sampler:GPUSampler,version:number,image:unknown,allocation?:Allocation,samplerKey?:string,update?:(source:T.Texture,image:unknown)=>void,dispose:()=>void}
const samplerOnlyBumps=new WeakMap<T.Texture,Set<number>>()

/** Marks an anisotropy-only change while preserving Three.js WebGL updates. */
export function updateTextureAnisotropy(texture:T.Texture,anisotropy:number){
 if(texture.anisotropy===anisotropy)return
 texture.anisotropy=anisotropy
 texture.needsUpdate=true
 let versions=samplerOnlyBumps.get(texture)
 if(!versions)samplerOnlyBumps.set(texture,versions=new Set())
 versions.add(texture.version)
}

function onlySamplerUpdates(texture:T.Texture,from:number,to:number){
 const versions=samplerOnlyBumps.get(texture)
 for(let version=from+1;version<=to;version++)if(!versions?.has(version))return false
 return to>from
}

const isDataImage=(image:unknown):image is DataImage=>typeof image==='object'&&image!==null&&
 'data' in image&&ArrayBuffer.isView((image as {data?:unknown}).data)
const isImageSource=(image:unknown):image is ImageSource=>typeof image==='object'&&image!==null&&
 !('data' in image)&&('width' in image||'videoWidth' in image)

function channels(format:number){
 if(format===T.RedFormat)return 1
 if(format===T.RGFormat)return 2
 if(format===T.RGBFormat)return 3
 if(format===T.RGBAFormat)return 4
 throw Error('TextureCache supports Red, RG, RGB and RGBA data textures')
}
function wrap(mode:number):GPUAddressMode{
 if(mode===T.RepeatWrapping)return 'repeat'
 if(mode===T.MirroredRepeatWrapping)return 'mirror-repeat'
 return 'clamp-to-edge'
}
function magFilter(mode:number):GPUFilterMode{return mode===T.NearestFilter?'nearest':'linear'}
function minFilter(mode:number):GPUFilterMode{return mode===T.NearestFilter||mode===T.NearestMipmapNearestFilter||mode===T.NearestMipmapLinearFilter?'nearest':'linear'}
function mipFilter(mode:number):GPUMipmapFilterMode{return mode===T.NearestMipmapNearestFilter||mode===T.LinearMipmapNearestFilter?'nearest':'linear'}
function needsMips(texture:T.Texture){
 return texture.generateMipmaps&&texture.minFilter!==T.NearestFilter&&texture.minFilter!==T.LinearFilter
}
function mipCount(width:number,height:number,depth=1){return Math.floor(Math.log2(Math.max(width,height,depth)))+1}
function halfToFloat(bits:number){
 const sign=(bits&0x8000)?-1:1,exp=(bits>>10)&31,fraction=bits&1023
 if(exp===0)return sign*Math.pow(2,-14)*(fraction/1024)
 if(exp===31)return fraction?NaN:sign*Infinity
 return sign*Math.pow(2,exp-15)*(1+fraction/1024)
}
function floatToHalf(value:number){
 if(Number.isNaN(value))return 0x7e00
 const sign=value<0?0x8000:0;value=Math.abs(value)
 if(value===Infinity)return sign|0x7c00
 if(value===0)return sign
 let exp=Math.floor(Math.log2(value)),mantissa=value/Math.pow(2,exp)-1
 if(exp < -14){const sub=Math.round(value/Math.pow(2,-24));return sign|Math.min(0x3ff,sub)}
 if(exp>15)return sign|0x7c00
 let fraction=Math.round(mantissa*1024)
 if(fraction===1024){fraction=0;exp++}
 if(exp>15)return sign|0x7c00
 return sign|((exp+15)<<10)|(fraction&0x3ff)
}

/** Uploads Three.js textures once and keeps native GPU views stable until update/dispose. */
export class TextureCache{
 private readonly cache=new Map<T.Texture,Partial<Record<Dimension,Cached>>>()
 private readonly listeners=new Map<T.Texture,()=>void>()
 private readonly missing2d:Cached
 private readonly missing3d:Cached
 private readonly mipPipelines=new Map<string,GPURenderPipeline>()
 private disposed=false

 constructor(private readonly device:GPUDevice){
  this.missing2d=this.makePlaceholder('2d')
  this.missing3d=this.makePlaceholder('3d')
 }

 get(t:T.Texture|null|undefined,dim:Dimension='2d'):NativeInput{
  if(this.disposed)throw Error('TextureCache is disposed')
  if(!t)return this.missing(dim)
  const actualDim=(t as T.Texture&{isData3DTexture?:boolean}).isData3DTexture?'3d':dim
  const image=t.image as unknown
  if(!image||!isDataImage(image)&&!isImageSource(image)){
   this.evict(t)
   return this.missing(actualDim)
  }
  const allocation=this.describe(t,image,actualDim)
  const entries=this.cache.get(t),old=entries?.[actualDim]
  if(old&&old.allocation&&this.sameAllocation(old.allocation,allocation)){
   const changed=old.version!==t.version||old.image!==image
   const samplerOnly=old.image===image&&onlySamplerUpdates(t,old.version,t.version)
   if(changed&&!samplerOnly)old.update?.(t,image)
   const nextSamplerKey=this.samplerKey(t)
   if(old.samplerKey!==nextSamplerKey){old.sampler=this.makeSampler(t,allocation.mips-1);old.samplerKey=nextSamplerKey}
   old.version=t.version;old.image=image
   return {view:old.view,sampler:old.sampler}
  }
  old?.dispose()
  const created=isDataImage(image)
   ?this.uploadData(t,image,allocation)
   :this.uploadImage(t,image as ImageSource,allocation)
  const next=entries??{}
  next[actualDim]=created
  this.cache.set(t,next)
  if(!this.listeners.has(t)){
   const listener=()=>this.evict(t)
   t.addEventListener('dispose',listener)
   this.listeners.set(t,listener)
  }
  return {view:created.view,sampler:created.sampler}
 }

 dispose(){
  if(this.disposed)return
  this.disposed=true
  for(const [texture,listener] of this.listeners)texture.removeEventListener('dispose',listener)
  this.listeners.clear()
  for(const entries of this.cache.values())for(const entry of Object.values(entries))entry?.dispose()
  this.cache.clear()
  this.missing2d.dispose();this.missing3d.dispose()
  this.mipPipelines.clear()
 }

 private evict(texture:T.Texture){
  const listener=this.listeners.get(texture)
  if(listener){texture.removeEventListener('dispose',listener);this.listeners.delete(texture)}
  const entries=this.cache.get(texture)
  if(entries)for(const entry of Object.values(entries))entry?.dispose()
  this.cache.delete(texture)
 }

 private missing(dim:Dimension):NativeInput{
  const entry=dim==='3d'?this.missing3d:this.missing2d
  return {view:entry.view,sampler:entry.sampler}
 }

 private makePlaceholder(dim:Dimension):Cached{
  const texture=this.device.createTexture({
   label:`WebGPU white fallback ${dim}`,size:{width:1,height:1,depthOrArrayLayers:1},
   dimension:dim,format:'rgba8unorm',mipLevelCount:1,usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST
  })
  this.device.queue.writeTexture({texture},new Uint8Array([255,255,255,255]),{bytesPerRow:4,rowsPerImage:1},{width:1,height:1,depthOrArrayLayers:1})
  return {texture,view:texture.createView({dimension:dim}),sampler:this.device.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear'}),version:0,image:null,dispose:()=>texture.destroy()}
 }

 private makeSampler(texture:T.Texture,maxLod:number):GPUSampler{
  const mag=magFilter(texture.magFilter),min=minFilter(texture.minFilter)
  const anisotropy=mag==='linear'&&min==='linear'?Math.max(1,Math.min(16,Math.round(texture.anisotropy||1))):1
  return this.device.createSampler({
   addressModeU:wrap(texture.wrapS),addressModeV:wrap(texture.wrapT),addressModeW:wrap((texture as T.Texture&{wrapR?:number}).wrapR??texture.wrapT),
   magFilter:mag,minFilter:min,mipmapFilter:mipFilter(texture.minFilter),
   lodMinClamp:0,lodMaxClamp:maxLod,maxAnisotropy:anisotropy
  })
 }

 private samplerKey(texture:T.Texture){
  return [texture.wrapS,texture.wrapT,(texture as T.Texture&{wrapR?:number}).wrapR??texture.wrapT,texture.magFilter,texture.minFilter,texture.anisotropy].join('|')
 }

 private describe(texture:T.Texture,image:unknown,dim:Dimension):Allocation{
  if(isDataImage(image)){
   if(texture.type!==T.UnsignedByteType&&texture.type!==T.HalfFloatType)throw Error('TextureCache supports unsigned byte and half float data')
   const width=Math.max(1,image.width|0),height=Math.max(1,image.height|0),depth=dim==='3d'?Math.max(1,image.depth||1):1
   if(dim==='3d'&&!image.depth)throw Error('3D texture data must include depth')
   const count=channels(texture.format),half=texture.type===T.HalfFloatType
   if(image.data.byteLength<width*height*depth*count*(half?2:1))throw Error('Texture data is shorter than its dimensions')
   const format:GPUTextureFormat=count===1?(half?'r16float':'r8unorm'):count===2?(half?'rg16float':'rg8unorm'):(half?'rgba16float':'rgba8unorm')
   return {dimension:dim,width,height,depth,format,viewFormat:format,mips:needsMips(texture)?mipCount(width,height,depth):1,kind:'data'}
  }
  if(dim==='3d')throw Error('Image-backed textures cannot use a 3d view')
  const {width,height}=this.dimensions(image as ImageSource)
  if(!width||!height)throw Error('Texture image has no pixels')
  const format:GPUTextureFormat='rgba8unorm',viewFormat:GPUTextureFormat=texture.colorSpace===T.SRGBColorSpace?'rgba8unorm-srgb':format
  return {dimension:'2d',width,height,depth:1,format,viewFormat,mips:needsMips(texture)?mipCount(width,height):1,kind:'image'}
 }

 private sameAllocation(a:Allocation,b:Allocation){
  return a.dimension===b.dimension&&a.width===b.width&&a.height===b.height&&a.depth===b.depth&&
   a.format===b.format&&a.viewFormat===b.viewFormat&&a.mips===b.mips&&a.kind===b.kind
 }

 private dimensions(image:ImageSource){
  const img=image as ImageSource&{naturalWidth?:number,naturalHeight?:number,videoWidth?:number,videoHeight?:number}
  return {width:Number(img.naturalWidth||img.videoWidth||img.width)||0,height:Number(img.naturalHeight||img.videoHeight||img.height)||0}
 }

 private uploadImage(texture:T.Texture,image:ImageSource,allocation:Allocation):Cached{
  const gpu=this.device.createTexture({
   label:'WebGPU image texture',size:{width:allocation.width,height:allocation.height,depthOrArrayLayers:1},format:allocation.format,
   viewFormats:allocation.viewFormat===allocation.format?[]:[allocation.viewFormat],mipLevelCount:allocation.mips,
   usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT
  })
  try{
   this.writeImage(gpu,texture,image,allocation)
  }catch(error){gpu.destroy();throw error}
  return this.entry(gpu,texture,allocation)
 }

 private uploadData(texture:T.Texture,image:DataImage,allocation:Allocation):Cached{
  const {dimension:dim,width,height,depth,format,mips}=allocation
  const gpu=this.device.createTexture({
   label:dim==='3d'?'WebGPU 3d data texture':'WebGPU data texture',dimension:dim,
   size:{width,height,depthOrArrayLayers:depth},format,mipLevelCount:mips,
   usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT
  })
  try{
   this.writeData(gpu,texture,image,allocation)
  }catch(error){gpu.destroy();throw error}
  return this.entry(gpu,texture,allocation)
 }

 private writeImage(gpu:GPUTexture,texture:T.Texture,image:ImageSource,allocation:Allocation){
  this.device.queue.copyExternalImageToTexture(
   {source:image,flipY:texture.flipY},
   {texture:gpu,mipLevel:0,premultipliedAlpha:texture.premultiplyAlpha,colorSpace:'srgb'},
   {width:allocation.width,height:allocation.height,depthOrArrayLayers:1}
  )
  if(allocation.mips>1)this.generateMipmaps(gpu,allocation.viewFormat,allocation.mips)
 }

 private writeData(gpu:GPUTexture,texture:T.Texture,image:DataImage,allocation:Allocation){
  const {dimension,width,height,depth,format,mips}=allocation
  const count=channels(texture.format),half=texture.type===T.HalfFloatType,bpc=half?2:1
  const outChannels=count===3?4:count
  const upload=this.pack(image.data,width*height*depth,count,outChannels,bpc,half)
  this.device.queue.writeTexture({texture:gpu,mipLevel:0},upload,{bytesPerRow:width*outChannels*bpc,rowsPerImage:height},{width,height,depthOrArrayLayers:depth})
  if(mips>1){
   if(dimension==='2d')this.generateMipmaps(gpu,format,mips)
   else this.generate3dMipmaps(gpu,upload,width,height,depth,count,outChannels,half,mips)
  }
 }

 private pack(data:ArrayBufferView,pixels:number,inputChannels:number,outputChannels:number,bpc:number,half:boolean):Uint8Array|Uint16Array{
  const outBytes=new Uint8Array(pixels*outputChannels*bpc)
  const source=new DataView(data.buffer,data.byteOffset,data.byteLength),target=new DataView(outBytes.buffer)
  for(let pixel=0;pixel<pixels;pixel++)for(let component=0;component<outputChannels;component++){
   const at=(pixel*outputChannels+component)*bpc
   if(component<inputChannels){
    const from=(pixel*inputChannels+component)*bpc
    for(let byte=0;byte<bpc;byte++)target.setUint8(at+byte,source.getUint8(from+byte))
   }else if(component===3){if(half)target.setUint16(at,0x3c00,true);else target.setUint8(at,255)}
   else if(half)target.setUint16(at,0,true)
   else target.setUint8(at,0)
  }
  return bpc===2?new Uint16Array(outBytes.buffer):outBytes
 }

 private entry(gpu:GPUTexture,source:T.Texture,allocation:Allocation):Cached{
  return {
   texture:gpu,view:gpu.createView({dimension:allocation.dimension,format:allocation.viewFormat}),
   sampler:this.makeSampler(source,allocation.mips-1),version:source.version,image:source.image,
   allocation,samplerKey:this.samplerKey(source),
   update:(t,image)=>allocation.kind==='data'?this.writeData(gpu,t,image as DataImage,allocation):this.writeImage(gpu,t,image as ImageSource,allocation),
   dispose:()=>gpu.destroy()
  }
 }

 private generateMipmaps(texture:GPUTexture,format:GPUTextureFormat,mipLevelCount:number){
  const encoder=this.device.createCommandEncoder({label:'WebGPU 2d texture mip chain'})
  this.mipChain(texture,format,mipLevelCount)(encoder)
  this.device.queue.submit([encoder.finish()])
 }

 // Animated offscreen plates reuse the pipeline, views and bind groups.
 // Copying or sampling the rendered pixels on the CPU is never required.
 mipChain(texture:GPUTexture,format:GPUTextureFormat,mipLevelCount:number){
  let pipeline=this.mipPipelines.get(format)
  if(!pipeline){
  const module=this.device.createShaderModule({label:'WebGPU texture mip filter',code:`
   @group(0) @binding(0) var source:texture_2d<f32>;
   struct VertexOutput{@builtin(position) position:vec4f};
   @vertex fn vertex(@builtin(vertex_index) index:u32)->VertexOutput{
    let points=array<vec2f,3>(vec2f(-1.,-1.),vec2f(3.,-1.),vec2f(-1.,3.));
    var out:VertexOutput;out.position=vec4f(points[index],0.,1.);return out;
   }
   @fragment fn fragment(@builtin(position) position:vec4f)->@location(0) vec4f{
    let srcSize=textureDimensions(source);let dstSize=max(srcSize/2u,vec2u(1u));let id=vec2u(position.xy);
    let begin=id*srcSize/dstSize;let end=max((id+vec2u(1u))*srcSize/dstSize,begin+vec2u(1u));
    var sum=vec4f(0.);var count=0.;
    for(var y=begin.y;y<end.y;y=y+1u){for(var x=begin.x;x<end.x;x=x+1u){sum+=textureLoad(source,vec2i(i32(x),i32(y)),0);count+=1.;}}
    return sum/count;
   }
  `})
   pipeline=this.device.createRenderPipeline({layout:'auto',vertex:{module,entryPoint:'vertex'},fragment:{module,entryPoint:'fragment',targets:[{format}]},primitive:{topology:'triangle-list'}})
   this.mipPipelines.set(format,pipeline)
  }
  const render=pipeline
  const steps:{target:GPUTextureView,bindGroup:GPUBindGroup}[]=[]
  for(let level=1;level<mipLevelCount;level++){
   const source=texture.createView({dimension:'2d',baseMipLevel:level-1,mipLevelCount:1,format})
   const target=texture.createView({dimension:'2d',baseMipLevel:level,mipLevelCount:1,format})
   const bindGroup=this.device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:source}]})
   steps.push({target,bindGroup})
  }
  return (encoder:GPUCommandEncoder)=>{
   for(const {target,bindGroup} of steps){
    const pass=encoder.beginRenderPass({colorAttachments:[{view:target,clearValue:[0,0,0,0],loadOp:'clear',storeOp:'store'}]})
    pass.setPipeline(render);pass.setBindGroup(0,bindGroup);pass.draw(3);pass.end()
   }
  }
 }

 private generate3dMipmaps(texture:GPUTexture,base:Uint8Array|Uint16Array,width:number,height:number,depth:number,channelsIn:number,channelsOut:number,half:boolean,mipLevelCount:number){
  let previous={width,height,depth,values:new Float32Array(width*height*depth*channelsOut)}
  const view=new DataView(base.buffer,base.byteOffset,base.byteLength)
  for(let i=0;i<previous.values.length;i++)previous.values[i]=half?halfToFloat(view.getUint16(i*2,true)):view.getUint8(i)/255
  for(let level=1;level<mipLevelCount;level++){
   const w=Math.max(1,previous.width>>1),h=Math.max(1,previous.height>>1),d=Math.max(1,previous.depth>>1)
   const values=new Float32Array(w*h*d*channelsOut)
   for(let z=0;z<d;z++)for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const x0=Math.floor(x*previous.width/w),x1=Math.max(x0+1,Math.floor((x+1)*previous.width/w))
    const y0=Math.floor(y*previous.height/h),y1=Math.max(y0+1,Math.floor((y+1)*previous.height/h))
    const z0=Math.floor(z*previous.depth/d),z1=Math.max(z0+1,Math.floor((z+1)*previous.depth/d))
    for(let c=0;c<channelsOut;c++){
     let sum=0,count=0
     for(let sz=z0;sz<z1;sz++)for(let sy=y0;sy<y1;sy++)for(let sx=x0;sx<x1;sx++){sum+=previous.values[((sz*previous.height+sy)*previous.width+sx)*channelsOut+c];count++}
     values[((z*h+y)*w+x)*channelsOut+c]=sum/count
    }
   }
   const packed=new Uint8Array(values.length*(half?2:1)),dst=new DataView(packed.buffer)
   for(let i=0;i<values.length;i++)if(half)dst.setUint16(i*2,floatToHalf(values[i]),true);else dst.setUint8(i,Math.round(Math.max(0,Math.min(1,values[i]))*255))
   this.device.queue.writeTexture({texture,mipLevel:level},packed,{bytesPerRow:w*channelsOut*(half?2:1),rowsPerImage:h},{width:w,height:h,depthOrArrayLayers:d})
   previous={width:w,height:h,depth:d,values}
  }
 }
}
