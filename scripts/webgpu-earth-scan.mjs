// Run with local Vite on port 5178. Exercise the real GPU scan without a flight.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {pilot} from './browser.mjs'

process.env.OPTICS='ultra'
delete process.env.TEST_ENGINE
const {p,browser,base,errors}=await pilot({local:true,width:320,height:194})
try{
 await p.goto(new URL('sources.html',base).href,{waitUntil:'domcontentloaded'})
 const source=readFileSync(new URL('../src/webgpu/earth-resolve.wgsl',import.meta.url),'utf8')
 const {adapter,results}=await p.evaluate(async code=>{
  const adapter=await navigator.gpu?.requestAdapter()
  if(!adapter)throw Error('No WebGPU adapter')
  const device=await adapter.requestDevice()
  device.pushErrorScope('validation')
  const module=device.createShaderModule({code})
  const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'inspectSurface'}})
  const width=95,height=49
  const sky=device.createTexture({size:[width,height],format:'rgba16float',usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING})
  const buffer=(size,usage)=>device.createBuffer({size,usage})
  const camera=buffer(160,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST)
  const dispatch=buffer(16,GPUBufferUsage.STORAGE|GPUBufferUsage.INDIRECT|GPUBufferUsage.COPY_DST|GPUBufferUsage.COPY_SRC)
  const read=buffer(16,GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ)
  const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
   {binding:0,resource:{buffer:camera}},{binding:1,resource:sky.createView()},{binding:2,resource:{buffer:dispatch}}
  ]})
  const projection=new Float32Array(40)
  projection.set([0,0,2,3,0,0,-1,1,1.15,0,0,2.3/width,0,.65,0,1.3/height])
  const reset=new Uint32Array([0,Math.ceil(height/8),1,0])
  // Half-float words keep the exceptional values intact on upload.
  const daylight=[0x3800,0x3800,0x3800],night=[0x1c00,0x2000,0x2400]
  const black=[0,0,0],dim=[0x2000,0x2000,0x2000]
  const nan=[0x7e00,daylight[1],daylight[2]],inf=[0xfc00,daylight[1],daylight[2]]
  const pixels=new Uint16Array(width*height*4)
  const pixel=(x,y,rgb)=>pixels.set([...rgb,0x3c00],4*(y*width+x))
  const scan=async({ground=daylight,fault,extent=2,exposure=1,clear=true,outside=false}={})=>{
   for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=((x+.5)*2/width-1)*1.15,v=(1-(y+.5)*2/height)*.65
    pixel(x,y,u*u+v*v<1/3?ground:black)
   }
   // The inner probe is in the second workgroup of the irregular-width sky.
   if(fault){
    const x=outside?3:67,y=outside?3:27
    for(let i=0;i<extent;i++)for(let j=0;j<extent;j++)pixel(x+i,y+j,fault)
   }
   if(clear)device.queue.writeBuffer(dispatch,0,reset)
   projection[19]=exposure
   device.queue.writeBuffer(camera,0,projection)
   device.queue.writeTexture({texture:sky},pixels,{bytesPerRow:8*width},[width,height])
   const encoder=device.createCommandEncoder()
   const pass=encoder.beginComputePass()
   pass.setPipeline(pipeline);pass.setBindGroup(0,group)
   pass.dispatchWorkgroups(Math.ceil(width/64),Math.ceil(height/64));pass.end()
   encoder.copyBufferToBuffer(dispatch,0,read,0,16)
   device.queue.submit([encoder.finish()])
   await read.mapAsync(GPUMapMode.READ)
   const result=Array.from(new Uint32Array(read.getMappedRange()))
   read.unmap()
   return result
  }
  const results={
   daylight:await scan(),
   night:await scan({ground:night}),
   offLimbFault:await scan({fault:nan,outside:true}),
   isolatedOutlier:await scan({fault:black,extent:1}),
   darkCluster:await scan({fault:black}),
   persists:await scan({clear:false}),
   afterReset:await scan(),
   nan:await scan({fault:nan}),
   infinity:await scan({fault:inf}),
   dimAtFullExposure:await scan({fault:dim}),
   dimAtHalfExposure:await scan({fault:dim,exposure:.5})
  }
  const error=await device.popErrorScope()
  device.destroy()
  if(error)throw Error(error.message)
  const {vendor,architecture,description}=adapter.info
  return {adapter:{vendor,architecture,description},results}
 },source)
 assert.match(JSON.stringify(adapter),/swiftshader/i)
 const inactive=[0,7,1,0],active=[12,7,1,0]
 for(const [name,actual] of Object.entries(results)){
  const triggered=['darkCluster','persists','nan','infinity','dimAtFullExposure'].includes(name)
  assert.deepEqual(actual,triggered?active:inactive,name)
 }
 assert.deepEqual(errors,[])
 console.log('Earth surface scan passed',Object.keys(results).length,'cases on',adapter.description||adapter.architecture)
}finally{await browser.close()}
