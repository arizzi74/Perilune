// Run with local Vite on port 5178. Uploads and samples app texture shapes in
// one Dawn device, including same-size updates and irregular mip dimensions.
import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'

process.env.OPTICS='ultra'
delete process.env.TEST_ENGINE
const {p,browser,base,errors}=await pilot({local:true,quality:'low'})
try{
 await p.goto(base+'sources.html',{waitUntil:'domcontentloaded'})
 const result=await p.evaluate(async()=>{
  const T=await import('/space/node_modules/.vite/deps/three.js')
  const {TextureCache}=await import('/space/src/webgpu/textures.ts')
  const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'})
  if(!adapter)throw Error('No WebGPU adapter')
  const device=await adapter.requestDevice()
  const gpuErrors=[]
  device.addEventListener('uncapturederror',event=>gpuErrors.push(event.error.message))
  const cache=new TextureCache(device)

  const output=device.createTexture({size:{width:8,height:8,depthOrArrayLayers:1},format:'rgba8unorm',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC})
  const readback=device.createBuffer({size:2048,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
  const lodBuffer=device.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
  const makeReader=dim=>{
   const type=dim==='3d'?'texture_3d<f32>':'texture_2d<f32>'
   const coord=dim==='3d'?'vec3f(.5,.5,.5)':'vec2f(.5,.5)'
   const shader=device.createShaderModule({code:`
    @group(0) @binding(0) var source:${type};
    @group(0) @binding(1) var sourceSampler:sampler;
    @group(0) @binding(2) var<uniform> params:vec4f;
    struct V{@builtin(position) pos:vec4f};
    @vertex fn vs(@builtin(vertex_index) n:u32)->V{let p=array<vec2f,3>(vec2f(-1.,-1.),vec2f(3.,-1.),vec2f(-1.,3.));var o:V;o.pos=vec4f(p[n],0.,1.);return o;}
    @fragment fn fs()->@location(0) vec4f{return textureSampleLevel(source,sourceSampler,${coord},params.x);}
   `})
   return device.createRenderPipeline({layout:'auto',vertex:{module:shader,entryPoint:'vs'},fragment:{module:shader,entryPoint:'fs',targets:[{format:'rgba8unorm'}]},primitive:{topology:'triangle-list'}})
  }
  const readers={'2d':makeReader('2d'),'3d':makeReader('3d')}
  const sample=async(input,dim='2d',lod=0)=>{
   device.queue.writeBuffer(lodBuffer,0,new Float32Array([lod,0,0,0]))
   const pipeline=readers[dim]
   const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:input.view},{binding:1,resource:input.sampler},{binding:2,resource:{buffer:lodBuffer}}]})
   const encoder=device.createCommandEncoder()
   const pass=encoder.beginRenderPass({colorAttachments:[{view:output.createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}]})
   pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.draw(3);pass.end()
   encoder.copyTextureToBuffer({texture:output},{buffer:readback,bytesPerRow:256,rowsPerImage:8},{width:8,height:8,depthOrArrayLayers:1})
   device.queue.submit([encoder.finish()]);await readback.mapAsync(GPUMapMode.READ)
   const pixel=[...new Uint8Array(readback.getMappedRange().slice(0,4))]
   readback.unmap()
   return pixel
  }
  const mip=(texture)=>{texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;return texture}
  const data=(w,h,format,type=T.UnsignedByteType,fill=128)=>{
   const count=format===T.RedFormat?1:format===T.RGFormat?2:format===T.RGBFormat?3:4
   const ArrayType=type===T.HalfFloatType?Uint16Array:Uint8Array
   const values=new ArrayType(w*h*count)
   for(let i=0;i<values.length;i++)values[i]=type===T.HalfFloatType?(i%count===3?0x3c00:0x3800):i%count===3?255:fill
   return mip(new T.DataTexture(values,w,h,format,type))
  }
  const cases=[]
  const add=(name,texture,dim='2d',lod=0)=>{
   const first=cache.get(texture,dim),again=cache.get(texture,dim)
   if(first.view!==again.view||first.sampler!==again.sampler)throw Error(name+' cache hit changed native references')
   cases.push({name,texture,dim,lod,input:first})
   return first
  }
  const red=add('r8 13×9',data(13,9,T.RedFormat,undefined,96),'2d',3)
  add('rg8 11×7',data(11,7,T.RGFormat,undefined,128),'2d',3)
  add('rgba8 7×5',data(7,5,T.RGBAFormat,undefined,120),'2d',2)
  add('r16float 7×5',data(7,5,T.RedFormat,T.HalfFloatType),'2d',2)
  add('rg16float 11×7',data(11,7,T.RGFormat,T.HalfFloatType),'2d',3)
  add('rgba16float 7×5',data(7,5,T.RGBAFormat,T.HalfFloatType),'2d',2)

  const canvas=document.createElement('canvas');canvas.width=13;canvas.height=9
  const context=canvas.getContext('2d');context.fillStyle='#8040c0';context.fillRect(0,0,13,9)
  const canvasTexture=mip(new T.CanvasTexture(canvas));canvasTexture.colorSpace=T.SRGBColorSpace
  const canvasInput=add('CanvasTexture sRGB 13×9',canvasTexture,'2d',3)
  const image=new Image();image.src=canvas.toDataURL();await image.decode()
  const imageTexture=mip(new T.Texture(image));imageTexture.colorSpace=T.SRGBColorSpace
  add('HTMLImage sRGB 13×9',imageTexture,'2d',3)
  const bitmap=await createImageBitmap(canvas)
  const bitmapTexture=mip(new T.Texture(bitmap));bitmapTexture.colorSpace=T.SRGBColorSpace
  add('ImageBitmap sRGB 13×9',bitmapTexture,'2d',3)

  const volumeData=new Uint8Array(7*5*3*2).fill(160)
  const volume=mip(new T.Data3DTexture(volumeData,7,5,3));volume.format=T.RGFormat
  add('RG8 3D 7×5×3',volume,'3d',2)
  const pixels=[]
  for(const entry of cases)pixels.push({name:entry.name,pixel:await sample(entry.input,entry.dim,entry.lod)})
  const whitePixel=await sample(cache.get(null))

  const sameView=cache.get(cases[0].texture).view
  const originalTexture=cases[0].texture
  originalTexture.image.data.fill(220);originalTexture.needsUpdate=true
  const refreshed=cache.get(originalTexture)
  const inPlace=refreshed.view===sameView&&refreshed.sampler===red.sampler
  const updatedPixel=await sample(refreshed,'2d',3)

  context.fillStyle='#00ff00';context.fillRect(0,0,canvas.width,canvas.height)
  canvasTexture.needsUpdate=true
  const canvasUpdated=cache.get(canvasTexture)
  const canvasInPlace=canvasUpdated.view===canvasInput.view
  const canvasPixel=await sample(canvasUpdated,'2d',3)

  originalTexture.image={data:new Uint8Array(15*11).fill(210),width:15,height:11}
  originalTexture.needsUpdate=true
  const resized=cache.get(originalTexture)
  const resizedView=resized.view!==sameView
  originalTexture.dispose()
  const disposed=!cache.cache.has(originalTexture)
  await device.queue.onSubmittedWorkDone()
  const info=adapter.info
  const limitNames=['maxTextureDimension1D','maxTextureDimension2D','maxTextureDimension3D','maxTextureArrayLayers','maxBindGroups','maxBindGroupsPlusVertexBuffers','maxBindingsPerBindGroup','maxDynamicUniformBuffersPerPipelineLayout','maxDynamicStorageBuffersPerPipelineLayout','maxSampledTexturesPerShaderStage','maxSamplersPerShaderStage','maxStorageBuffersPerShaderStage','maxStorageTexturesPerShaderStage','maxUniformBuffersPerShaderStage','maxUniformBufferBindingSize','maxStorageBufferBindingSize','minUniformBufferOffsetAlignment','minStorageBufferOffsetAlignment','maxVertexBuffers','maxBufferSize','maxVertexAttributes','maxVertexBufferArrayStride','maxInterStageShaderVariables','maxColorAttachments','maxColorAttachmentBytesPerSample','maxComputeWorkgroupStorageSize','maxComputeInvocationsPerWorkgroup','maxComputeWorkgroupSizeX','maxComputeWorkgroupSizeY','maxComputeWorkgroupSizeZ','maxComputeWorkgroupsPerDimension']
  const limits=Object.fromEntries(limitNames.map(name=>[name,adapter.limits[name]]))
  const adapterDetails={vendor:info.vendor,architecture:info.architecture,device:info.device,description:info.description,features:[...adapter.features].sort(),limits}
  cache.dispose();device.destroy();bitmap.close();readback.destroy();lodBuffer.destroy();output.destroy()
  return {adapter:adapterDetails,pixels,whitePixel,updates:{inPlace,updatedPixel,canvasInPlace,canvasPixel,resizedView,disposed},gpuErrors}
 })
 console.log(JSON.stringify(result))
 assert.ok(result.pixels.every(entry=>entry.pixel[3]>200),JSON.stringify(result.pixels))
 assert.ok(result.whitePixel.every((value,index)=>index===3?value>245:value>245))
 assert.ok(result.updates.inPlace&&result.updates.updatedPixel[0]>200)
 assert.ok(result.updates.canvasInPlace&&result.updates.canvasPixel[1]>245)
 assert.ok(result.updates.resizedView&&result.updates.disposed)
 assert.deepEqual(result.gpuErrors,[])
 assert.deepEqual(errors,[])
}finally{
 await browser.close()
}
