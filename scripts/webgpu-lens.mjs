import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'

process.env.OPTICS='ultra'
const {p,browser,base,errors}=await pilot({width:320,height:186,quality:'low',local:true})
try{
 await p.goto(base+'sources.html',{waitUntil:'domcontentloaded'})
 const result=await p.evaluate(async()=>{
  const [{Geodesics},{lightPath,criticalImpact}]=await Promise.all([
   import('/space/src/webgpu/lens.ts'),import('/space/src/view/light-paths.ts')
  ])
  const adapter=await navigator.gpu.requestAdapter()
  const device=await adapter.requestDevice()
  const diagnostics=[]
  device.addEventListener('uncapturederror',event=>diagnostics.push(event.error.message))
  const lens=new Geodesics(device)
  const reports=[]
  for(const [quality,radius] of [['low',32],['auto',2000],['high',7.5]]){
   const inv=1/radius
   const frame={quality,sky:{stellar:{lensRadius:inv}}}
   const encoder=device.createCommandEncoder()
   lens.update(encoder,frame)
   lens.update(encoder,frame)
   const {texture,width}=lens.field
   const steps=texture.height-2
   const bytesPerRow=width*4,size=bytesPerRow*texture.height
   const out=device.createBuffer({size,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
   encoder.copyTextureToBuffer({texture},{buffer:out,bytesPerRow},[width,texture.height])
   device.queue.submit([encoder.finish()])
   await out.mapAsync(GPUMapMode.READ)
   const data=new Float32Array(out.getMappedRange())
   const center=criticalImpact/(criticalImpact+4)
   let radiusError=0,escapeError=0,offBranch=0,samples=0
   for(let i=11;i<width-1;i+=37){
    const s=2*(i+.5)/width-1
    const x=center+(s<0?-center:1-center)*s*s
    const b=4*x/(1-x)
    if(Math.abs(b-criticalImpact)<.003||b>radius*.85)continue
    const trace=new Float32Array(513)
    const cpu=lightPath(inv,b,trace)
    const escape=data[(steps+1)*width+i]
    if((cpu.escape<0)!==(escape<0))offBranch++
    if(cpu.escape>0&&escape>0)escapeError=Math.max(escapeError,Math.abs(escape-cpu.escape))
    for(let n=0;n<12;n++){
     const a=trace[n*32],v=data[width*(steps/12*n)+i]
     if(a>0&&a<.8)radiusError=Math.max(radiusError,Math.abs(v-a))
    }
    samples++
   }
   reports.push({quality,width,steps,radius,radiusError,escapeError,offBranch,samples})
   out.unmap();out.destroy()
  }
  const updates=lens.updates
  lens.dispose();device.destroy()
  return {diagnostics,reports,updates}
 })
 console.log(JSON.stringify(result))
 assert.deepEqual(errors,[])
 assert.deepEqual(result.diagnostics,[])
 assert.equal(result.updates,3)
 for(const row of result.reports){
  assert.ok(row.samples>50);assert.equal(row.offBranch,0)
  assert.ok(row.radiusError<.0004)
  assert.ok(row.escapeError<.001)
 }
}finally{await browser.close()}
