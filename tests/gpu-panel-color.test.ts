import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {parseWgsl,validate} from 'naga-wasm'
import * as T from 'three'
import {createServer} from 'vite'
import type {GeometryObject} from '../src/webgpu/abi'
import type {Bindings} from '../src/webgpu/geometry'
import type {ProgramState} from '../src/webgpu/pipelines'
import type {DrawItem} from '../src/webgpu/visible'

test('only stock basic and line shaders encode color for the native panel canvas',async()=>{
 const shader=parseWgsl(readFileSync(new URL('../src/webgpu/material.wgsl',import.meta.url),'utf8'))
 try{validate(shader).free()}finally{shader.free()}

 const vite=await createServer({
  optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false},appType:'custom'
 })
 try{
  const {Pipelines,radianceFormat}=await vite.ssrLoadModule('/src/webgpu/pipelines.ts') as typeof import('../src/webgpu/pipelines')
  Object.assign(globalThis,{GPUColorWrite:{ALL:15}})
  const accepted:GPURenderPipelineDescriptor[]=[]
  const layout={}
  const device={
   createShaderModule:()=>({}),createBindGroupLayout:()=>layout,createPipelineLayout:()=>layout,
   createRenderPipelineAsync:async(desc:GPURenderPipelineDescriptor)=>{accepted.push(desc);return {}}
  } as unknown as GPUDevice
  const pipelines=new Pipelines(device,reason=>{throw reason})
  const describe=(node:GeometryObject):DrawItem=>({object:node,material:node.material as T.Material,
   side:T.FrontSide,visible:true,shadow:false,order:0,depth:0})
  const bindings:Bindings={buffers:[],layout:[],key:'test',instances:1,first:0,count:3,points:false}
  const dust=describe(new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({color:0xc2b7a0})))
  const course=describe(new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x92e4ff})))
  const custom=describe(new T.Mesh(new T.PlaneGeometry(),new T.ShaderMaterial()))
  const program={code:{label:'observatory sky'},layout,vertex:{},fragment:{}} as unknown as ProgramState

  pipelines.pipeline(dust,bindings,1,undefined,false,'bgra8unorm')
  pipelines.pipeline(course,bindings,1,undefined,false,'rgba8unorm')
  pipelines.pipeline(dust,bindings,1,undefined,false,radianceFormat)
  pipelines.pipeline(course,bindings,1,undefined,false,radianceFormat)
  pipelines.pipeline(custom,bindings,1,program,false,'bgra8unorm')
  await pipelines.wait()
  assert.deepEqual(accepted.map(pass=>pass.fragment?.entryPoint),[
   'basicDisplayFragment','basicDisplayFragment','basicFragment','basicFragment','main'
  ])
  pipelines.dispose()
 }finally{await vite.close()}
})
