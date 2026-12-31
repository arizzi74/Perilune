import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Mesh,PerspectiveCamera,PlaneGeometry,Scene,ShaderMaterial} from 'three'
import {createServer} from 'vite'
import {approachingLayer,atmosphereRange} from '../src/view/atmosphere-range'
import type {FlightFrame} from '../src/webgpu/abi'
import type {FlightDraw as Draw} from '../src/webgpu/draw'
import type {ProgramState} from '../src/webgpu/pipelines'
import type {DrawItem} from '../src/webgpu/visible'

const programs=['orbit','volume'].map(label=>({code:{label,uniformByteLength:16}} as ProgramState))
const pipes=programs.map(()=>({} as GPURenderPipeline))

function approach(FlightDraw:typeof Draw){
 const material=new ShaderMaterial({defines:{WORLD:0,VOLUME:0}})
 const planet=new Mesh(new PlaneGeometry(),material)
 planet.frustumCulled=false
 const scene=new Scene()
 scene.add(planet)
 const sky={scene,approaching:material as ShaderMaterial|undefined}
 const frame={sky,camera:new PerspectiveCamera()} as unknown as FlightFrame
 const requested:ShaderMaterial['defines'][]=[]
 const variants:{program:ProgramState,samples:number}[]=[]
 const controls={next:()=>programs[1] as ProgramState|null,ready:false}
 const draw:Draw=Object.assign(Object.create(FlightDraw.prototype),{
  preparedAtmospheres:new WeakSet(),
  arena:{stride:(bytes:number)=>bytes},
  gpu:{bind:()=>({})},
  shaders:{
   program(item:DrawItem,defines?:ShaderMaterial['defines']){
    assert.equal(item.material,material)
    if(!defines)return material.defines.VOLUME===1?programs[1]:programs[0]
    requested.push(defines)
    return controls.next()
   },
   pipeline(_item:DrawItem,_binding:unknown,samples:number,program:ProgramState){
    variants.push({program,samples})
    if(program===programs[0])return pipes[0]
    return controls.ready?pipes[1]:null
   }
  }
 })
 return {draw,frame,sky,planet,material,requested,variants,controls}
}

test('only an approaching atmospheric boundary calls for the upcoming variant',()=>{
 const limit=atmosphereRange('earth')
 assert.equal(approachingLayer(limit+2000,limit,-500,1),true)
 assert.equal(approachingLayer(limit+20000,limit,-500,1),false)
 assert.equal(approachingLayer(limit+2000,limit,500,1),false)
 assert.equal(approachingLayer(2000,atmosphereRange('moon'),-500,1),false)
})

test('flight prefetches the next atmospheric pipeline without replacing the active drawable',async t=>{
 const vite=await createServer({
  // Both loads must use the same Unavailable class even while other
  // tests write temporary files or a development server is running.
  optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,watch:null},appType:'custom'
 })
 try{
  const {FlightDraw}=await vite.ssrLoadModule('/src/webgpu/draw.ts') as typeof import('../src/webgpu/draw')
  const {Unavailable}=await vite.ssrLoadModule('/src/webgpu/pipelines.ts') as typeof import('../src/webgpu/pipelines')

  await t.test('missing, loading and compiling variants leave the orbital draw ready',()=>{
   const {draw,frame,material,requested,variants,controls}=approach(FlightDraw)
   const liveDefines=Object.freeze(material.defines),version=material.version
   const orbitalFrame=()=>{
    const plan=draw.prepare(frame,4)
    assert.ok(plan)
    assert.equal(plan.far.length,1)
    assert.equal(plan.far[0].pipeline,pipes[0])
    assert.deepEqual(draw.surfaces,['orbit'])
    assert.equal(material.defines,liveDefines)
    assert.equal(material.defines.VOLUME,0)
    assert.equal(material.version,version)
   }

   controls.next=()=>{throw new Unavailable('Upcoming shader download failed')}
   orbitalFrame()
   controls.next=()=>null
   orbitalFrame()
   assert.deepEqual(variants,[{program:programs[0],samples:1},{program:programs[0],samples:1}])
   controls.next=()=>programs[1]
   orbitalFrame()
   assert.deepEqual(variants.at(-1),{program:programs[1],samples:1})
   controls.ready=true
   orbitalFrame()
   orbitalFrame()
   assert.deepEqual(requested,Array.from({length:4},()=>({WORLD:0,VOLUME:1})))
   assert.ok(requested.every(defines=>defines!==liveDefines))

   material.defines={...liveDefines,VOLUME:1}
   const plan=draw.prepare(frame,4)
   assert.ok(plan)
   assert.equal(plan.far.length,1)
   assert.equal(plan.far[0].pipeline,pipes[1])
   assert.deepEqual(draw.surfaces,['volume'])
   assert.equal(requested.length,4)
  })

  await t.test('no upcoming variant is requested in unrelated or invisible views',()=>{
   const {draw,frame,sky,planet,material,requested}=approach(FlightDraw)
   sky.approaching=undefined
   assert.equal(draw.prepare(frame,4)?.far.length,1)
   const orbital={scene:new Scene(),camera:new PerspectiveCamera()}
   assert.equal(draw.prepare({...frame,orbital},4)?.far.length,1)
   sky.approaching=material
   assert.equal(draw.prepare({...frame,orbital:{...orbital,occludesSky:true}},4)?.far.length,0)
   assert.equal(draw.prepare({...frame,studio:true},4)?.far.length,0)
   planet.visible=false
   assert.equal(draw.prepare(frame,4)?.far.length,0)
   assert.deepEqual(requested,[])
  })
 }finally{await vite.close()}
})
