import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parseWgsl,validate} from 'naga-wasm'
import {Vector2,Vector3,Vector4} from 'three'
import {EarthResolve} from '../src/webgpu/earth-resolve'
import type {FlightFrame} from '../src/webgpu/abi'
import type {ColourLayer} from '../src/webgpu/draw'
import type {TextureCache} from '../src/webgpu/textures'
import type {WeatherField} from '../src/webgpu/weather'

const earthSource=readFileSync('src/webgpu/earth-resolve.wgsl','utf8')

test('Earth recovery runs on the sky texture before metering and presentation',()=>{
 const filmSource=readFileSync('src/webgpu/film.wgsl','utf8')
 for(const source of [earthSource,filmSource]){
  const module=parseWgsl(source)
  try{validate(module).free()}finally{module.free()}
 }
 assert.match(earthSource,/@compute[^\n]*\nfn inspectSurface\(/)
 assert.match(earthSource,/@compute[^\n]*\nfn restoreSurface\(/)
 assert.match(filmSource,/fn measure\b[^}]*textureSampleLevel\(sky,/)
 assert.match(filmSource,/fn background\b[^}]*textureSampleLevel\(sky,/)

 const film=readFileSync('src/webgpu/film.ts','utf8')
 const finish=film.slice(film.indexOf(' finish('))
 const recovery=finish.indexOf('this.earth.encode(encoder,frame,this.sky,weather)')
 const meter=finish.indexOf('encoder.beginComputePass(')
 const display=finish.indexOf('encoder.beginRenderPass(')
 assert.ok(recovery>=0&&recovery<meter&&meter<display)
 assert.match(film,/this\.sky=this\.layer\([^\n]*GPUTextureUsage\.STORAGE_BINDING\)/)
 assert.match(film,/const main=\{0:this\.sky\.colour,/)
})

function fixture(t:TestContext){
 const old=Object.getOwnPropertyDescriptor(globalThis,'GPUBufferUsage')
 const usage={UNIFORM:64,STORAGE:128,INDIRECT:256,COPY_DST:8}
 Object.defineProperty(globalThis,'GPUBufferUsage',{configurable:true,value:usage})
 t.after(()=>{
  if(old)Object.defineProperty(globalThis,'GPUBufferUsage',old)
  else Reflect.deleteProperty(globalThis,'GPUBufferUsage')
 })

 const buffers:GPUBufferDescriptor[]=[]
 const writes:{label:string,offset:number,data:Float32Array|Uint32Array}[]=[]
 const bindings:GPUBindGroupDescriptor[]=[]
 const pipelines:string[]=[]
 const device={
  createShaderModule:(descriptor:GPUShaderModuleDescriptor)=>descriptor,
  createComputePipeline:({label,compute}:GPUComputePipelineDescriptor)=>{
   pipelines.push(compute.entryPoint!)
   return {label,getBindGroupLayout:(i:number)=>{assert.equal(i,0);return {}}}
  },
  createBuffer:(descriptor:GPUBufferDescriptor)=>{
   buffers.push(descriptor)
   return {label:descriptor.label,destroy(){}}
  },
  createSampler:(descriptor:GPUSamplerDescriptor)=>descriptor,
  createBindGroup:(group:GPUBindGroupDescriptor)=>{bindings.push(group);return group},
  queue:{writeBuffer(buffer:GPUBuffer,offset:number,data:Float32Array|Uint32Array){
   writes.push({label:buffer.label,offset,data:data.slice()})
  }}
 } as unknown as GPUDevice

 const view=(label:string)=>({label} as GPUTextureView)
 const blank=view('placeholder'),blankVolume=view('volume placeholder'),flow=view('advected weather')
 const textureReads:{value:GPUTextureView|null,dimension:string}[]=[]
 const cache={get:(value:GPUTextureView|null,dimension='2d')=>{
  textureReads.push({value,dimension})
  return {view:value??(dimension==='3d'?blankVolume:blank)}
 }} as unknown as TextureCache
 const weather={field:()=>({view:flow}),billows:{view:view('native billows')}} as unknown as WeatherField
 const check=new EarthResolve(device,cache,earthSource)
 t.after(()=>check.dispose())
 const ref=<T>(value:T)=>({value})
 const u={
  eye:ref(new Vector3(1.06,0,0)),c:ref(.1236),flatten:ref(1.003),
  uLook:ref(new Vector3(-1,0,0)),uRight:ref(new Vector3(0,0,-1)),uUp:ref(new Vector3(0,1,0)),
  uSize:ref(new Vector2(1,.5)),axisX:ref(new Vector3(0,0,1)),axisY:ref(new Vector3(0,1,0)),axisZ:ref(new Vector3(-1,0,0)),
  light:ref(new Vector3(1,0,0)),exposure:ref(.5),weatherTime:ref(86400*5.25),
  tileWeight:ref(.75),tileBody:ref(0),tileOrigin:ref(new Vector2(.5,.75)),
  shadowCount:ref(1),casters:ref([new Vector4(60,0,0,.25)]),shadowSource:ref(new Vector4(.00465,.000042,0,0)),
  altitude:ref(229000),radius:ref(6378000),detail:ref(true),simTime:ref(290.5),
  launchSite:ref(new Vector3(1,2,290.5)),launchWeather:ref(1),rayOffsets:ref(view('offsets')),
  albedo:ref(view('land')),weather:ref(view('clouds')),ocean:ref(view('water')),localTile:ref(view('region')),
  randomMap:ref(view('noise')),droplets:ref(view('droplets')),solarDepth:ref(view('sunlight'))
 }
 const earth={visible:true,material:{uniforms:u,defines:{VOLUME:0}}}
 const flight:{s:{primary:string},startCount:number,jump?:unknown}={s:{primary:'earth'},startCount:1}
 const frame={sky:{planets:new Map([['earth',earth]])},flight,width:1024,height:512} as unknown as FlightFrame
 const sky={colour:view('sky'),width:769,height:385,samples:1} as ColourLayer

 const commands:unknown[][]=[]
 const encoder={beginComputePass:({label}:GPUComputePassDescriptor)=>{
  commands.push(['pass',label])
  return {
   setPipeline:(pipeline:GPUComputePipeline)=>commands.push(['pipeline',pipeline.label]),
   setBindGroup:(index:number,group:GPUBindGroup)=>commands.push(['bind',index,group.label]),
   dispatchWorkgroups:(x:number,y:number)=>commands.push(['dispatch',x,y]),
   dispatchWorkgroupsIndirect:(buffer:GPUBuffer,offset:number)=>commands.push(['indirect',buffer.label,offset]),
   end:()=>commands.push(['end'])
  }
 }} as unknown as GPUCommandEncoder

 const resource=(group:number,binding:number)=>Array.from(bindings[group].entries).find(entry=>entry.binding===binding)?.resource
 const projections=()=>writes.filter(write=>write.label==='Earth projection').map(write=>Array.from(write.data))
 const resets=()=>writes.filter(write=>write.label==='Earth redraw arguments').map(write=>Array.from(write.data))
 return {u,frame,sky,earth,flight,view,blank,blankVolume,flow,usage,buffers,bindings,commands,pipelines,resource,projections,resets,writes,textureReads,
  encode:()=>check.encode(encoder,frame,sky,weather)}
}

test('recovery projects the camera into the sky target and rebinds only the changed plates',t=>{
 const {u,sky,view,blank,blankVolume,flow,encode,bindings,resource,projections,resets}=fixture(t)
 encode()
 assert.equal(bindings.length,2)
 assert.equal(resource(0,1),sky.colour)
 assert.equal(resource(1,3),sky.colour)
 assert.equal(resource(1,6),u.albedo.value)
 assert.equal(resource(1,10),u.randomMap.value)
 assert.equal(resource(1,11),flow)
 assert.equal(resource(1,12),blankVolume)
 assert.equal(resource(1,13),blank)
 const [first]=projections()
 assert.deepEqual(first.slice(0,4),[Math.fround(1.06),0,0,Math.fround(.1236)])
 assert.deepEqual(first.slice(4,16),[0,0,1,Math.fround(1.003),-1,0,0,Math.fround(2/sky.width),0,.5,0,Math.fround(1/sky.height)])
 assert.deepEqual(first.slice(16,28),[1,0,0,.5,.5,.75,.75,5.25,60,0,0,.25])
 assert.deepEqual(first.slice(28,32),[Math.fround(.00465),Math.fround(.000042),0,0])
 assert.deepEqual(first.slice(32),[229,6378,1,290.5,1,2,290.5,1])

 u.shadowCount.value=0;u.tileBody.value=1;u.uSize.value.set(.25,.125)
 encode()
 assert.equal(bindings.length,2)
 const second=projections()[1]
 assert.equal(second[11],Math.fround(.5/sky.width))
 assert.equal(second[22],0)
 assert.deepEqual(second.slice(24,28),[0,0,0,0])
 u.localTile.value=view('next region')
 encode()
 assert.equal(bindings.length,3)
 assert.equal(resource(2,9),u.localTile.value)
 assert.equal(resets().length,1)
})

test('the atmospheric volume enables recovery with the resident cloud data',t=>{
 const {u,earth,encode,bindings,resource,textureReads,projections,resets}=fixture(t)
 encode()
 assert.ok(textureReads.every(read=>read.value!==u.droplets.value&&read.value!==u.solarDepth.value))
 earth.material.defines.VOLUME=1
 u.altitude.value=8500;u.detail.value=false
 encode()
 assert.equal(bindings.length,3)
 assert.equal(resource(2,12),u.droplets.value)
 assert.equal(resource(2,13),u.solarDepth.value)
 assert.equal((resource(2,14) as GPUTextureView).label,'native billows')
 assert.equal(resource(2,15),u.rayOffsets.value)
 assert.ok(textureReads.some(read=>read.dimension==='3d'&&read.value===u.droplets.value))
 assert.deepEqual(projections()[1].slice(32,36),[8.5,6378,0,290.5])
 assert.equal(resets().length,1)
})

test('recovery inspects the sky and dispatches redraw indirectly with flight and resize resets',t=>{
 const {frame,flight,sky,view,encode,usage,buffers,bindings,resource,commands,pipelines,resets,writes}=fixture(t)
 encode()
 assert.deepEqual(pipelines,['inspectSurface','restoreSurface'])
 assert.deepEqual(buffers,[
  {label:'Earth projection',size:160,usage:usage.UNIFORM|usage.COPY_DST},
  {label:'Earth redraw arguments',size:16,usage:usage.STORAGE|usage.INDIRECT|usage.COPY_DST}
 ])
 assert.deepEqual(commands,[
  ['pass','Earth surface continuity'],
  ['pipeline','Earth inspectSurface'],['bind',0,'Check Earth pixels'],['dispatch',13,7],
  ['pipeline','Earth restoreSurface'],['bind',0,'Earth maps and sky'],['indirect','Earth redraw arguments',0],['end']
 ])
 assert.ok(writes[0].data instanceof Uint32Array)
 assert.ok(writes[1].data instanceof Float32Array)
 assert.deepEqual(writes.map(write=>write.offset),[0,0])
 assert.equal((resource(0,2) as GPUBufferBinding).buffer.label,'Earth redraw arguments')
 const reset=[0,Math.ceil(sky.height/8),1,0]
 encode()
 assert.deepEqual(resets(),[reset])
 flight.startCount++
 encode()
 assert.deepEqual(resets(),[reset,reset])
 frame.flight={...frame.flight} as FlightFrame['flight']
 encode()
 assert.deepEqual(resets(),[reset,reset,reset])
 assert.equal(bindings.length,2)
 sky.colour=view('resized sky');sky.height=401
 encode()
 assert.deepEqual(resets(),[reset,reset,reset,[0,51,1,0]])
 assert.equal(bindings.length,4)
})

test('recovery does no GPU work when Earth is hidden, too distant, or outside the active flight view',t=>{
 const {earth,frame,flight,u,encode,bindings,commands,resets,writes,textureReads}=fixture(t)
 const idle=()=>{
  const before=[bindings.length,commands.length,writes.length,textureReads.length]
  encode()
  assert.deepEqual([bindings.length,commands.length,writes.length,textureReads.length],before)
 }
 earth.visible=false;idle()
 earth.visible=true;encode()
 frame.studio=true;idle();frame.studio=false
 frame.aperture={} as FlightFrame['aperture'];idle();frame.aperture=undefined
 frame.gallery={} as FlightFrame['gallery'];idle();frame.gallery=undefined
 flight.jump={};idle();flight.jump=undefined
 flight.s.primary='moon';idle();flight.s.primary='earth'
 u.c.value=500;idle()
 u.c.value=0;idle()
 u.c.value=.1236;encode()
 assert.equal(resets().length,2)
 assert.equal(bindings.length,4)
})
