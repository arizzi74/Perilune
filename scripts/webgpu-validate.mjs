import {pilot} from './browser.mjs'
import {flightShaders} from './webgpu/library.mjs'
import {terrainProgram} from './webgpu/terrain.mjs'
import {strict as assert} from 'node:assert'

process.env.OPTICS='ultra'
const {p,browser,base,errors}=await pilot({width:336,height:208,local:true,quality:'low'})
try{
 const {compile}=await import('./webgpu/compiler.mjs')
 await p.goto(base+'sources.html',{waitUntil:'domcontentloaded'})
 const details=await p.evaluate(async()=>{
  const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'})
  if(!adapter)throw Error('A WebGPU adapter is required for shader validation')
  window.device=await adapter.requestDevice()
  return {vendor:adapter.info?.vendor,architecture:adapter.info?.architecture,software:adapter.info?.isFallbackAdapter}
 })
 console.log('WebGPU',details)
 const shaders=flightShaders(process.cwd())
 const failed=[]
 for(const [name,args] of shaders){
  const program=terrainProgram(compile(args))
  const outcome=await p.evaluate(async({program:p,name})=>{
   const device=window.device
   const reports=[]
   const make=async(stage)=>{
    const module=device.createShaderModule({label:name+' '+stage,code:p[stage]})
    for(const m of (await module.getCompilationInfo()).messages){
     if(m.type==='error')reports.push([stage,m.lineNum,m.message])
    }
    return module
   }
   device.pushErrorScope('validation')
   const [vertex,fragment]=await Promise.all([make('vertex'),make('fragment')])
   try{
    if(!reports.length){
     const entries=p.uniformByteLength?[{binding:0,visibility:3,buffer:{type:'uniform',minBindingSize:p.uniformByteLength}}]:[]
     for(const t of p.textures){
      entries.push({binding:t.textureBinding,visibility:3,texture:{
       sampleType:t.name==='terrainShadowMap'?'depth':t.name==='nativePaths'?'unfilterable-float':'float',
       viewDimension:t.type==='sampler3D'?'3d':'2d'}})
      if(t.samplerBinding!==null)entries.push({binding:t.samplerBinding,visibility:3,sampler:{}})
     }
     const buffers=p.attributes.map(a=>{
      const size=a.size/a.columns
      return {arrayStride:a.size*4,stepMode:p.points?'instance':'vertex',attributes:Array.from({length:a.columns},(_,i)=>({
       shaderLocation:a.location+i,format:size===1?'float32':'float32x'+size,offset:4*i*size
      }))}
     })
     const layout=device.createPipelineLayout({bindGroupLayouts:[device.createBindGroupLayout({entries})]})
     const pipeline=await device.createRenderPipelineAsync({
      label:name,layout,
      vertex:{module:vertex,entryPoint:'main',buffers},fragment:{module:fragment,entryPoint:'main',targets:[{format:'rgba16float'}]},
      primitive:{topology:'triangle-list'},depthStencil:{format:'depth24plus',depthCompare:'less-equal',depthWriteEnabled:true}
     })
     if(!pipeline)reports.push(['pipeline',0,'no pipeline'])
    }
   }catch(error){reports.push(['pipeline',0,error.message])}
   const error=await device.popErrorScope()
   if(error&&!reports.length)reports.push(['validation',0,error.message])
   return reports.slice(0,5)
  },{program,name})
  if(outcome.length){failed.push(name);console.log('FAIL',name,JSON.stringify(outcome).slice(0,1400))}
  else console.log('PASS',name)
 }
 console.log(shaders.size-failed.length,'of',shaders.size,'WebGPU pipelines built')
 await p.evaluate(()=>window.device.destroy())
 assert.deepEqual(errors,[])
 assert.deepEqual(failed,[])
}finally{await browser.close()}
