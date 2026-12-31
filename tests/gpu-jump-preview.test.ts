import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Scene,Texture} from 'three'
import {createServer} from 'vite'
import type {ArrivalCamera} from '../src/view/fold'
import type {Celestial} from '../src/view/celestial'
import type {FlightFrame} from '../src/webgpu/abi'

test('a paused jump refreshes its arrival plate after a native renderer is replaced',async()=>{
 const vite=await createServer({
  optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'
 })
 try{
  Object.assign(globalThis,{
   matchMedia:()=>({matches:false}),
   GPUTextureUsage:{TEXTURE_BINDING:4,RENDER_ATTACHMENT:16}
  })
  const {Fold}=await vite.ssrLoadModule('/src/view/fold.ts') as typeof import('../src/view/fold')
  const {Rig}=await vite.ssrLoadModule('/src/view/rig.ts') as typeof import('../src/view/rig')
  const {Flight}=await vite.ssrLoadModule('/src/sim/flight.ts') as typeof import('../src/sim/flight')
  const {Passage}=await vite.ssrLoadModule('/src/webgpu/passage.ts') as typeof import('../src/webgpu/passage')
  const device={
   createSampler:()=>({}),
   createTexture:({size:[width,height]}:{size:[number,number]})=>({width,height,createView:()=>({}),destroy(){}})
  } as unknown as GPUDevice
  const f=new Flight('earth')
  f.navigate('warp','moon')
  assert.ok(f.jump)
  f.paused=true
  const jump=f.jump,rig=new Rig(),fold=new Fold(new Texture())
  const sky={scene:new Scene(),planets:new Map(),stellar:{lensRadius:0},update(){}} as unknown as Celestial
  let passage=new Passage(device),captures=0
  const renderer:ArrivalCamera={
   canvas:{width:320,height:190} as HTMLCanvasElement,ratio:1,
   hasArrival:gate=>passage.hasArrival(gate),
   capture:(flight,camera,gate)=>{
    captures++
    const frame:FlightFrame={flight,camera,sky,width:gate.width,height:gate.height,
     quality:'low',dt:0,cloudy:false,metering:false,glow:false,ev:0}
    passage.preview({} as GPUCommandEncoder,frame,gate)
    assert.equal(passage.ready(gate),false)
    passage.captured(gate)
    return true
   }
  }
  const prepare=()=>fold.prepare(f,jump,renderer,rig,sky,'low',1)
  assert.equal(prepare(),true)
  const gate=fold.aperture(jump)
  assert.equal(passage.ready(gate),true)
  assert.equal(passage.hasArrival({...gate,width:gate.width+1}),false)
  assert.equal(prepare(),false)
  assert.equal(captures,1)
  passage.dispose()
  assert.equal(passage.hasArrival(gate),false)
  passage=new Passage(device)
  assert.equal(passage.ready(gate),false)
  assert.equal(prepare(),true)
  assert.equal(passage.ready(gate),true)
  assert.equal(prepare(),false)
  assert.equal(captures,2)
  assert.equal(jump.age,0)
  passage.dispose();fold.release()
 }finally{await vite.close()}
})

test('Jump aperture retains the departure map and requests the destination before crossing',async()=>{
 const {flightMaps}=await import('../src/view/cartography')
 assert.deepEqual(flightMaps('earth',undefined),{body:'earth',other:undefined})
 assert.deepEqual(flightMaps('earth','mars'),{body:'earth',other:'mars'})
 const jump={frame:'moon' as const,crossed:false}
 assert.deepEqual(flightMaps('earth','mars',jump),{body:'earth',other:'moon'})
 assert.deepEqual(flightMaps('moon',undefined,{...jump,crossed:true}),{body:'moon',other:undefined})
 assert.deepEqual(flightMaps('sun',undefined,jump),{body:'moon'})
 assert.equal(flightMaps('sun',undefined,{frame:'sun',crossed:false}),undefined)
 assert.deepEqual(flightMaps('earth',undefined,{frame:'sun',crossed:false}),{body:'earth',other:undefined})
})
