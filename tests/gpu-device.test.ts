import test from 'node:test'
import assert from 'node:assert/strict'
import {flightDevice,initialDevice,initialOptics,requestedRenderer,requestedQuality,withinWarmup} from '../src/webgpu/device'

type Globals=Partial<Record<'location'|'localStorage'|'navigator'|'window',unknown>>

async function withGlobals(values:Globals,run:()=>void|Promise<void>){
 const descriptors=new Map<string,PropertyDescriptor|undefined>()
 for(const [name,value] of Object.entries(values)){
  descriptors.set(name,Object.getOwnPropertyDescriptor(globalThis,name))
  Object.defineProperty(globalThis,name,{configurable:true,enumerable:true,writable:true,value})
 }
 try{await run()}
 finally{
  for(const [name,descriptor] of descriptors){
   if(descriptor)Object.defineProperty(globalThis,name,descriptor)
   else delete (globalThis as unknown as Record<string,unknown>)[name]
  }
 }
}

test('Flight quality links only accept values available in Graphics',async()=>{
 for(const value of ['high','auto','low','full','hd','HIGH','',null]){
  const search='?renderer=webgpu'+(value===null?'':'&quality='+value)
  await withGlobals({location:{search}},()=>{
   assert.equal(requestedRenderer(),'ultra')
   assert.equal(requestedQuality(),value&&['high','auto','low'].includes(value)?value:undefined)
  })
 }
})

function setGlobal(name:keyof Globals,value:unknown){
 Object.defineProperty(globalThis,name,{configurable:true,enumerable:true,writable:true,value})
}

function deferred<T>(){
 let resolve!:(value:T)=>void
 let reject!:(reason?:unknown)=>void
 const promise=new Promise<T>((yes,no)=>{resolve=yes;reject=no})
 return {promise,resolve,reject}
}

function fakeWindow(){
 let next=1
 const scheduled=new Map<number,{callback:()=>void,delay:number}>()
 const cleared:number[]=[]
 const windowMock={
  setTimeout(callback:()=>void,delay:number){const id=next++;scheduled.set(id,{callback,delay});return id},
  clearTimeout(id:number){cleared.push(id);scheduled.delete(id)}
 }
 return {
  window:windowMock as unknown as Window,scheduled,cleared,
  fire(id:number){const entry=scheduled.get(id);assert.ok(entry,'timer is scheduled');scheduled.delete(id);entry.callback()}
 }
}

const fakeDevice=(destroy:()=>void=()=>{})=>({destroy}) as unknown as GPUDevice

test('renderer query takes precedence over a remembered optics mode',async()=>{
 const storage={getItem:()=>JSON.stringify({optics:'ultra'})}
 await withGlobals({location:{search:'?renderer=webgl2'},localStorage:storage},()=>{
  assert.equal(requestedRenderer(),'standard')
  assert.equal(initialOptics(),'standard')
 })
})

test('initial optics uses a remembered supported mode and safely defaults to automatic',async()=>{
 const location={search:''}
 let stored:string|null=JSON.stringify({optics:'cinema'})
 const storage={getItem:()=>stored}
 await withGlobals({location,localStorage:storage},()=>{
  assert.equal(initialOptics(),'cinema')
  stored=JSON.stringify({optics:'auto'})
  assert.equal(initialOptics(),'auto')
  stored=JSON.stringify({optics:'unsupported'})
  assert.equal(initialOptics(),'auto')
  stored='{broken'
  assert.equal(initialOptics(),'auto')
 })
 await withGlobals({location,localStorage:{getItem(){throw Error('storage blocked')}}},()=>{
  assert.equal(initialOptics(),'auto')
 })
})

test('automatic mode declines software adapters while explicit WebGPU accepts them',async()=>{
 const device=fakeDevice(),requests:string[]=[]
 const adapter={
  info:{isFallbackAdapter:true,architecture:'',description:'SwiftShader'},
  async requestDevice(options:GPUDeviceDescriptor){requests.push(options.label||'');return device}
 } as unknown as GPUAdapter
 const gpu={async requestAdapter(options:GPURequestAdapterOptions){assert.equal(options.powerPreference,'high-performance');return adapter}}
 await withGlobals({navigator:{gpu}},async()=>{
  assert.equal(await flightDevice('auto'),undefined)
  assert.deepEqual(requests,[])
  assert.equal(await flightDevice('ultra'),device)
  assert.deepEqual(requests,['Perilune · native flight'])
 })
})

test('automatic mode also recognizes software through legacy adapter and descriptive fields',async()=>{
 for(const adapter of [
  {info:{isFallbackAdapter:false,architecture:'',description:''},isFallbackAdapter:true},
  {info:{isFallbackAdapter:false,architecture:'llvmpipe',description:'Mesa'}},
  {info:{isFallbackAdapter:false,architecture:'',description:'software rasterizer'}}
 ]){
  let deviceRequests=0
  const gpu={requestAdapter:async()=>({
   ...adapter,requestDevice:async()=>{deviceRequests++;return fakeDevice()}
  })}
  await withGlobals({navigator:{gpu}},async()=>{
   assert.equal(await flightDevice('auto'),undefined)
   assert.equal(deviceRequests,0)
  })
 }
})

test('disabled GPU, denied adapter, and rejected device requests all return no device',async()=>{
 await withGlobals({navigator:{gpu:undefined}},async()=>{
  assert.equal(await flightDevice('auto'),undefined)
  assert.equal(await flightDevice('ultra'),undefined)
 })
 for(const gpu of [
  {requestAdapter:async()=>undefined},
  {requestAdapter:async()=>{throw Error('adapter denied')}},
  {requestAdapter:async()=>({info:{isFallbackAdapter:false},requestDevice:async()=>{throw Error('device denied')}})}
 ]){
  await withGlobals({navigator:{gpu}},async()=>{
   assert.equal(await flightDevice('ultra'),undefined)
  })
 }
 assert.equal(await flightDevice('standard'),undefined)
 assert.equal(await flightDevice('cinema'),undefined)
})

test('initialDevice returns a quick device and clears its timeout',async()=>{
 const timer=fakeWindow(),device=fakeDevice()
 const gpu={requestAdapter:async()=>({info:{isFallbackAdapter:false},requestDevice:async()=>device})}
 await withGlobals({navigator:{gpu},window:timer.window},async()=>{
  assert.equal(await initialDevice('auto'),device)
  assert.deepEqual([...timer.scheduled.values()].map(item=>item.delay),[])
  assert.deepEqual(timer.cleared,[1])
 })
})

test('a device that arrives after the startup timeout is destroyed',async()=>{
 const timer=fakeWindow(),adapterGate=deferred<GPUAdapter|null>(),deviceGate=deferred<GPUDevice>()
 let deviceRequests=0,destroyed=0
 const adapter={
  info:{isFallbackAdapter:false},
  requestDevice(){deviceRequests++;return deviceGate.promise}
 } as unknown as GPUAdapter
 const gpu={requestAdapter:()=>adapterGate.promise}
 const device=fakeDevice(()=>{destroyed++})
 await withGlobals({navigator:{gpu},window:timer.window},async()=>{
  const pending=initialDevice('ultra')
  assert.equal(timer.scheduled.get(1)?.delay,4500)
  timer.fire(1)
  assert.equal(await pending,undefined)
  assert.ok(timer.cleared.includes(1))
  adapterGate.resolve(adapter)
  await Promise.resolve()
  assert.equal(deviceRequests,1)
  deviceGate.resolve(device)
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(destroyed,1)
 })
})
test('GPU timing is optional, with a fresh adapter for a core device retry',async()=>{
 const device=fakeDevice()
 let adapters=0
 const gpu={requestAdapter:async()=>{
  const number=++adapters
  return {features:new Set(['timestamp-query']),requestDevice:async(options:GPUDeviceDescriptor)=>{
   if(number===1){
    assert.deepEqual(options.requiredFeatures,['timestamp-query'])
    throw Error('timing unavailable')
   }
   assert.equal(options.requiredFeatures,undefined)
   return device
  }}
 }}
 await withGlobals({navigator:{gpu}},async()=>{
  assert.equal(await flightDevice('auto'),device)
  assert.equal(adapters,2)
 })
})

test('automatic selection still skips a software adapter on a diagnostics retry',async()=>{
 let adapters=0,devices=0
 const gpu={requestAdapter:async()=>({
  info:{isFallbackAdapter:++adapters>1},features:new Set(['timestamp-query']),
  requestDevice:async()=>{devices++;throw Error('timing denied')}
 })}
 await withGlobals({navigator:{gpu}},async()=>{
  assert.equal(await flightDevice('auto'),undefined)
  assert.deepEqual([adapters,devices],[2,1])
 })
})
test('a stalled shader cannot keep the flight on the boot screen forever',async()=>{
 const timer=fakeWindow(),download=deferred<void>()
 await withGlobals({window:timer.window},async()=>{
  const until=performance.now()+8000
  const blocked=withinWarmup(download.promise,until)
  const wait=timer.scheduled.get(1)!.delay
  assert.ok(wait>0&&wait<=8000)
  timer.fire(1)
  assert.equal(await blocked,false)
  assert.equal(timer.scheduled.size,0)
  // The download can complete, and a later frame can use that shader.
  download.resolve()
  assert.equal(await withinWarmup(download.promise,performance.now()+5000),true)
  assert.deepEqual(timer.cleared,[1,2])
  assert.equal(await withinWarmup(download.promise,performance.now()-1),false)
  assert.equal(timer.scheduled.size,0)
 })
})
