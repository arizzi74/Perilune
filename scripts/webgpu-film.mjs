import {pilot} from './browser.mjs'
import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'

process.env.OPTICS='ultra'
const {p,browser,base,errors}=await pilot({width:320,height:194,local:!process.env.TEST_BASE})
try{
 await p.goto(base+'sources.html',{waitUntil:'domcontentloaded'})
 const results=await p.evaluate(async code=>{
  const adapter=await navigator.gpu?.requestAdapter()
  if(!adapter)throw Error('WebGPU unavailable')
  const device=await adapter.requestDevice()
  device.pushErrorScope('validation')
  const module=device.createShaderModule({code})
  const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'reduce'}})
  const sampler=device.createSampler({minFilter:'linear',magFilter:'linear'})
  const out=[]
  for(const [w,h] of [[3,3],[1,3],[3,1],[4,2],[5,7],[6,9],[17,11],[24,24],[41,19]]){
   const input=device.createTexture({size:[w,h],format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST})
   const data=new Uint8Array(w*h*4)
   let r=0,g=0
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=4*(y*w+x)
    data[i]=(y===0||x===w-1)?255:0
    data[i+1]=(x*85+y*22)%256
    r+=data[i];g+=data[i+1]
   }
   device.queue.writeTexture({texture:input},data,{bytesPerRow:4*w},[w,h])
   const encoder=device.createCommandEncoder()
   let src=input,width=w,height=h
   const owned=[input]
   while(width>1||height>1){
    width=Math.max(1,width>>1);height=Math.max(1,height>>1)
    const image=device.createTexture({size:[width,height],format:'rgba16float',
     usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_SRC})
    owned.push(image)
    const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
     {binding:2,resource:sampler},{binding:3,resource:image.createView()},{binding:4,resource:src.createView()}]})
    const pass=encoder.beginComputePass()
    pass.setPipeline(pipeline);pass.setBindGroup(0,group)
    pass.dispatchWorkgroups(Math.ceil(width/8),Math.ceil(height/8));pass.end()
    src=image
   }
   const read=device.createBuffer({size:256,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
   encoder.copyTextureToBuffer({texture:src},{buffer:read,bytesPerRow:256},[1,1])
   device.queue.submit([encoder.finish()])
   await read.mapAsync(GPUMapMode.READ)
   const result=new Uint16Array(read.getMappedRange())
   const half=x=>((x&1023)/1024+((x>>10)?1:0))*2**(Math.max(1,x>>10)-15)
   const drift=Math.max(Math.abs(half(result[0])-r/(w*h*255)),Math.abs(half(result[1])-g/(w*h*255)))
   out.push({w,h,drift})
   read.unmap();read.destroy()
   for(const t of owned)t.destroy()
  }
  const problem=await device.popErrorScope()
  device.destroy()
  if(problem)throw Error(problem.message)
  return out
 },readFileSync('src/webgpu/film.wgsl','utf8'))
 console.log('Brightness reduction across',results.length,'shapes. Peak absolute error',Math.max(...results.map(x=>x.drift)))
 assert.ok(results.every(item=>item.drift<.003),JSON.stringify(results))
 assert.deepEqual(errors,[])
}finally{await browser.close()}
