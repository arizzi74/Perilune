import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {FlightFrame} from '../src/webgpu/abi'
import {DeepPlate,detailSize} from '../src/webgpu/deep-plate'

function observation(){
 const frame={quality:'high',flight:{s:{deep:{}}},width:1920,height:1080} as FlightFrame
 const sky={colour:{} as GPUTextureView,width:1659,height:933}
 const data=new Uint32Array([11,1,1,1,100,2,2,2,3,4,5,6])
 const inputs=['deep-field','deep-galaxy'].map((label,i)=>({
  pipeline:{} as GPURenderPipeline,resources:{} as GPUBindGroup,
  program:{code:{label}},offset:16*i,bytes:16
 }))
 const plate=new DeepPlate()
 const step=()=>plate.step(frame,sky,inputs,data.buffer,detailSize(frame,false,sky))
 return {plate,step,frame,sky,data,inputs}
}
test('Steady galaxy views refine offscreen and expose only a finished layer',()=>{
 const {plate,step,frame}=observation()
 assert.deepEqual(step(),{draw:true})
 assert.equal(plate.pending,true)
 assert.deepEqual(step(),{draw:false})
 let n=0
 for(let i=0;i<50&&plate.pending;i++){
  const result=step()
  assert.equal(result.draw,false)
  assert.ok(result.strip)
  assert.equal(result.strip.row,n)
  assert.equal(n%2,0)
  n+=result.strip.height
  assert.ok(n<=frame.height)
  assert.equal(plate.status,n===frame.height?'sharp':'refining')
 }
 assert.equal(n,frame.height)
 for(let i=0;i<20;i++)assert.deepEqual(step(),{draw:false})
})
test('Steady exposure is discarded on any change in the sky, but local movement still renders',()=>{
 const {plate,step,frame,inputs,sky,data}=observation()
 step()
 data[10]++ // This belongs to the vehicle pass, after the last sky binding.
 assert.equal(step().draw,false)
 assert.ok(step().strip)
 data[3]++
 assert.equal(step().draw,true)
 assert.equal(plate.status,'settling')
 assert.equal(step().draw,false)
 assert.equal(step().strip?.row,0)
 inputs[1].resources={} as GPUBindGroup
 assert.equal(step().draw,true)
 inputs[0].pipeline={} as GPURenderPipeline
 assert.equal(step().draw,true)
 sky.colour={} as GPUTextureView
 assert.equal(step().draw,true)
 frame.quality='low'
 assert.equal(step().draw,true)
 assert.equal(plate.pending,false)
 assert.equal(step().draw,false)
 inputs[1].program.code.label='animated-storm'
 assert.equal(step().draw,true)
 assert.equal(step().draw,true)
 assert.equal(plate.status,'live')
})
test('Earth, atmosphere, hangar, portal and gallery always redraw and invalidate a previous sky',()=>{
 for(const patch of [{flight:{s:{}}},{cloudy:true},{studio:true},{aperture:{}},{gallery:{}},{flight:{s:{deep:{}},jump:{}}}]){
  const {step,frame,plate}=observation()
  step()
  assert.equal(step().draw,false)
  const saved={...frame}
  Object.assign(frame,patch)
  assert.equal(step().draw,true)
  assert.equal(step().draw,true)
  assert.equal(plate.status,'live')
  Object.assign(frame,{gallery:undefined,aperture:undefined,studio:false,cloudy:false},saved)
  assert.equal(step().draw,true)
 }
})
test('Still resolution is device bounded, and alignment stays exact for every logical pixel',()=>{
 const {frame,sky}=observation()
 assert.deepEqual(detailSize(frame,false,sky),{width:1920,height:1080})
 const small={width:1023,height:597}
 assert.deepEqual(detailSize({...frame,...small},false,small),{width:2046,height:1194})
 assert.equal(detailSize({...frame,quality:'low'},false,sky),undefined)
 const large={...frame,width:2880,height:1666}
 const desktop=detailSize(large,false,sky)!
 assert.ok(desktop.width*desktop.height<=4800000)
 const phone=detailSize(large,true,{width:780,height:400})!
 assert.ok(phone.width*phone.height<=1940000)
 const high={...frame,width:3840,height:2160}
 assert.equal(detailSize(high,false,sky),undefined)
})
