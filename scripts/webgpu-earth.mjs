// Exercise the final WebGPU pipeline, including minified releases. The fault
// and the disabled recovery pass exist only inside this Playwright browser.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

process.env.OPTICS='ultra'
process.env.SILENT='1'
const hardware=process.env.HARDWARE==='1'
const fault=process.env.FAULT||'zero'
assert.ok(['none','zero','dim'].includes(fault))
const root='checks/webgpu/earth-'+fault
mkdirSync(root,{recursive:true})
const {p,errors,browser,base}=await pilot({
 width:Number(process.env.W||(hardware?1280:600)),height:Number(process.env.H||(hardware?800:374)),
 quality:process.env.Q||(hardware?'auto':'low'),local:!process.env.TEST_BASE,hardware
})
try{
 p.setDefaultTimeout(180000)
 await p.addInitScript(fault=>{
  if(!navigator.gpu)return
  const adapter=GPUAdapter.prototype,request=adapter.requestDevice
  adapter.requestDevice=function(...args){
   const info=this.info
   window.testAdapter={vendor:info.vendor,architecture:info.architecture,description:info.description,software:info.isFallbackAdapter}
   return request.apply(this,args)
  }
  const gpu=GPUDevice.prototype,create=gpu.createShaderModule
  const queue=GPUQueue.prototype,write=queue.writeBuffer,submit=queue.submit
  const test=window.earthTest={enabled:true,shaders:0,waiting:null,armed:false}
  // Keep the real limb, stars, vehicle, uniforms, alpha and exposure. Drop
  // only the colour of the hit pixels, just as in the reported image.
  gpu.createShaderModule=function(descriptor){
   if(descriptor.label==='earth fragment'){
    const level=fault==='dim'?'.0065':'0.'
    const code=fault==='none'?descriptor.code:descriptor.code.replace(/(let \w+ = )earth\([^;]+\);/,'$1vec3<f32>('+level+');')
    if(fault!=='none'&&code===descriptor.code)throw Error('Missing native Earth surface')
    test.shaders++
    descriptor={...descriptor,code}
   }
   return create.call(this,descriptor)
  }
  queue.writeBuffer=function(buffer,offset,data,...rest){
   if(buffer.label==='Earth projection'){
    test.armed=!!data[3]
    if(!test.enabled)data=new Float32Array(data.length)
   }
   return write.call(this,buffer,offset,data,...rest)
  }
  queue.submit=function(batch){
   const result=submit.call(this,batch)
   if(test.armed&&test.waiting){
    const capture=test.waiting
    test.waiting=null
    const canvas=document.getElementById('optical-image')
    capture({image:canvas.toDataURL(),shaders:test.shaders,active:!canvas.hidden})
   }
   test.armed=false
   return result
  }
 },fault)
 const url=new URL(base)
 url.search='?start=earth&vehicle=starship&renderer=webgpu'
 await p.goto(url.href,{waitUntil:'domcontentloaded'})
 await p.waitForSelector('#boot',{state:'detached'})
 const adapter=await p.evaluate(()=>window.testAdapter)
 console.log('Adapter',adapter)
 assert.ok(adapter,'No WebGPU device was requested')
 if(hardware)assert.ok(!adapter.software&&!/software|swiftshader|llvmpipe/i.test(JSON.stringify(adapter)),'A hardware-backed adapter is required')
 await p.waitForSelector('#optical-image:not([hidden])')
 const capture=async (label,enabled)=>{
  const photo=await p.evaluate(enabled=>{
   const test=window.earthTest
   test.enabled=enabled
   return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('No native Earth frame')),90000)
    test.waiting=x=>{clearTimeout(timer);resolve(x)}
   })
  },enabled)
  assert.ok(photo.active&&photo.shaders>=1,'WebGPU must remain active with the simulated fault')
  const bytes=Buffer.from(photo.image.split(',')[1],'base64')
  writeFileSync(root+'/'+label+'.png',bytes)
  const {width:w,height:h}=await sharp(bytes).metadata()
  // Only surface pixels, well below the horizon and clear of the engines.
  const region=async (top,height)=>{
   const data=await sharp(bytes).extract({left:Math.floor(w*.12),top:Math.floor(h*top),
    width:Math.floor(w*.76),height:Math.floor(h*height)}).removeAlpha().raw().toBuffer()
   let sum=0,square=0,blue=0,black=0
   for(let i=0;i<data.length;i+=3){
    const l=.21*data[i]+.72*data[i+1]+.07*data[i+2]
    sum+=l;square+=l*l
    blue+=Number(data[i+2]>data[i]+18)
    black+=Number(Math.max(data[i],data[i+1],data[i+2])<=4)
   }
   const n=data.length/3,mean=sum/n
   return {mean,contrast:Math.sqrt(Math.max(0,square/n-mean**2)),blue:blue/n,black:black/n}
  }
  const ground=await region(.81,.15),space=await region(.04,.12)
  console.log(label,w+'×'+h,'surface',JSON.stringify(ground),'sky mean',space.mean.toFixed(2))
  assert.ok(space.mean<24,'empty space stays dark')
  return ground
 }
 const control=await capture('control',false)
 if(fault==='zero')assert.ok(control.black>.96,'fault must erase the visible surface without the recovery step')
 else if(fault==='dim')assert.ok(control.mean>.5&&control.mean<6,'dim output needs a nonzero control')
 else assert.ok(control.mean>28&&control.contrast>10&&control.blue>.18&&control.black<.01,'unassisted shader paints daylight Earth')
 const restored=await capture('restored',true)
 assert.ok(restored.mean>28&&restored.contrast>10&&restored.blue>.18&&restored.black<.01,
  'native recovery should show ocean, surface detail and clouds')
 if(fault==='none')assert.ok(Math.abs(control.mean-restored.mean)<15,'healthy Earth retains its brightness')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
