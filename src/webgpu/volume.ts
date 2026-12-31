import type {NativeInput} from './abi'
import shader from './volume.wgsl?raw'

const groupSize=4

// Shared periodic detail stays fixed in each atmosphere's moving world frame.
// It is generated once, on the first rendered descent.
export class CloudVolume{
 readonly input:NativeInput
 private texture:GPUTexture

 constructor(device:GPUDevice,encoder:GPUCommandEncoder,side:number){
  const sampler=device.createSampler({
   label:'Cloud volume detail',minFilter:'linear',magFilter:'linear',mipmapFilter:'linear',
   addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat'
  })
  const mipLevelCount=1+Math.floor(Math.log2(side))
  const texture=this.texture=device.createTexture({
   label:'Periodic cloud billows and erosion',dimension:'3d',size:[side,side,side],format:'rgba8unorm',
   mipLevelCount,usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING
  })
  this.input={view:texture.createView(),sampler}
  const module=device.createShaderModule({label:'Periodic cloud structure',code:shader})
  const pipeline=(entryPoint:string)=>device.createComputePipeline({label:'Cloud '+entryPoint,layout:'auto',compute:{module,entryPoint}})
  const generate=pipeline('generate'),downsample=pipeline('downsample')
  const view=(level:number)=>texture.createView({baseMipLevel:level,mipLevelCount:1})
  const pass=encoder.beginComputePass({label:'Generate and filter the cloud structure'})
  pass.setPipeline(generate)
  pass.setBindGroup(0,device.createBindGroup({
   layout:generate.getBindGroupLayout(0),entries:[{binding:2,resource:view(0)}]
  }))
  const resolution=Math.ceil(side/groupSize)
  pass.dispatchWorkgroups(resolution,resolution,resolution)
  pass.setPipeline(downsample)
  const layout=downsample.getBindGroupLayout(0)
  for(let level=1;level<mipLevelCount;level++){
   const size=Math.max(1,Math.ceil((side>>level)/groupSize))
   pass.setBindGroup(0,device.createBindGroup({layout,entries:[
    {binding:0,resource:sampler},{binding:1,resource:view(level-1)},{binding:2,resource:view(level)}
   ]}))
   pass.dispatchWorkgroups(size,size,size)
  }
  pass.end()
 }

 dispose(){this.texture.destroy()}
}
