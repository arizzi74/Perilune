import * as T from 'three'
import library from 'virtual:perilune-flight-shaders'
import {signature} from './signature.js'
import type {Program} from './abi'
import type {DrawItem} from './visible'
import type {Bindings} from './geometry'
import {DRAW_UNIFORM_SIZE,SCENE_UNIFORM_SIZE,materialMapKeys} from './materials'
import {ShaderImport,Unavailable} from './shader-import'
import material from './material.wgsl?raw'

export const radianceFormat:GPUTextureFormat='rgba16float'
export const depthFormat:GPUTextureFormat='depth24plus'
export interface ProgramState {
 code:Program
 group:GPUBindGroupLayout
 layout:GPUPipelineLayout
 vertex:GPUShaderModule
 fragment:GPUShaderModule
}
export {Unavailable}

function blendState(m:T.Material):GPUBlendState|undefined{
 if(m.blending===T.NoBlending||!m.transparent&&m.blending===T.NormalBlending)return
 const srcFactor=m.premultipliedAlpha?'one':'src-alpha'
 if(m.blending===T.AdditiveBlending)return {
  color:{srcFactor,dstFactor:'one'},alpha:{srcFactor,dstFactor:'one'}
 }
 if(m.blending===T.MultiplyBlending)return {color:{srcFactor:'zero',dstFactor:'src'},alpha:{srcFactor:'zero',dstFactor:'one'}}
 if(m.blending===T.SubtractiveBlending)return {color:{srcFactor:'zero',dstFactor:'one-minus-src'},alpha:{srcFactor:'zero',dstFactor:'one'}}
 return {color:{srcFactor,dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}
}
function compare(m:T.Material):GPUCompareFunction{
 if(!m.depthTest)return 'always'
 switch(m.depthFunc){
  case T.NeverDepth:return 'never'
  case T.LessDepth:return 'less'
  case T.AlwaysDepth:return 'always'
  case T.EqualDepth:return 'equal'
  case T.NotEqualDepth:return 'not-equal'
  case T.GreaterEqualDepth:return 'greater-equal'
  case T.GreaterDepth:return 'greater'
  default:return 'less-equal'
 }
}
const visibility=(v?:boolean,f?:boolean)=>(v?GPUShaderStage.VERTEX:0)|(f?GPUShaderStage.FRAGMENT:0)||3
const uniformLayout=(size:number,dynamic=false):GPUBindGroupLayoutEntry=>({
 binding:0,visibility:3,buffer:{type:'uniform',minBindingSize:size,hasDynamicOffset:dynamic}
})
const shaderEntries=(code:Program)=>{
 const entries:GPUBindGroupLayoutEntry[]=code.uniformByteLength?[uniformLayout(code.uniformByteLength,true)]:[]
 for(const t of code.textures){
  entries.push({binding:t.textureBinding,visibility:visibility(t.vertex,t.fragment),texture:{
   sampleType:t.name==='terrainShadowMap'?'depth':t.name==='nativePaths'?'unfilterable-float':'float',
   viewDimension:t.type==='sampler3D'?'3d':'2d'}})
  if(t.samplerBinding!==null)entries.push({binding:t.samplerBinding,visibility:visibility(t.samplerVertex,t.samplerFragment),sampler:{}})
 }
 return entries
}

// Compile a variant once, asynchronously. A new destination can add a
// shader family without evicting any of the current flight's pipelines.
export class Pipelines{
 private programs=new Map<string,ProgramState>()
 private imports=new Map<string,ShaderImport<{default:Program}>>()
 private surfaces=new Map<string,GPURenderPipeline|null>()
 private module:GPUShaderModule
 private layout:GPUPipelineLayout
 private casterLayout:GPUPipelineLayout
 private pending=new Set<Promise<void>>()
 private closed=false
 readonly scene:GPUBindGroupLayout
 readonly caster:GPUBindGroupLayout
 readonly draw:GPUBindGroupLayout
 readonly maps:GPUBindGroupLayout
 get busy(){return this.pending.size>0}
 get count(){return this.surfaces.size}
 async wait(){await Promise.all([...this.pending])}
 constructor(private device:GPUDevice,private failed:(reason:unknown)=>void){
  this.module=device.createShaderModule({label:'Vehicle and terrain lighting',code:material})
  this.scene=device.createBindGroupLayout({label:'Flight light sources',entries:[
   uniformLayout(SCENE_UNIFORM_SIZE),
   {binding:1,visibility:2,texture:{sampleType:'depth'}},
   {binding:2,visibility:2,sampler:{type:'comparison'}}
  ]})
  this.caster=device.createBindGroupLayout({label:'Illumination camera',entries:[uniformLayout(SCENE_UNIFORM_SIZE)]})
  this.draw=device.createBindGroupLayout({label:'Mesh transform',entries:[uniformLayout(DRAW_UNIFORM_SIZE,true)]})
  const entries:GPUBindGroupLayoutEntry[]=[]
  for(let i=0;i<materialMapKeys.length;i++){
   entries.push({binding:2*i,visibility:2,texture:{}},{binding:2*i+1,visibility:2,sampler:{}})
  }
  this.maps=device.createBindGroupLayout({label:'Physical surface properties',entries})
  this.layout=device.createPipelineLayout({bindGroupLayouts:[this.scene,this.draw,this.maps]})
  this.casterLayout=device.createPipelineLayout({bindGroupLayouts:[this.caster,this.draw,this.maps]})
 }
 private track(task:Promise<void>){
  const done=task.catch(reason=>{if(!this.closed)this.failed(reason)}).finally(()=>this.pending.delete(done))
  this.pending.add(done)
 }
 program(item:DrawItem,defines?:T.ShaderMaterial['defines']){
  const mat=item.material as T.ShaderMaterial,device=this.device
  const key=signature(mat.vertexShader,mat.fragmentShader,defines??mat.defines??{},item.object instanceof T.Points)
  const existing=this.programs.get(key)
  if(existing)return existing
  const load=library[key]
  const name=key+' '+(item.object.name||mat.name||'')
  if(!load)throw new Unavailable('Scene shader '+name)
  let request=this.imports.get(key)
  if(!request){
   request=new ShaderImport(name,load)
   this.imports.set(key,request)
  }
  const loaded=request.read(work=>this.track(work))
  if(!loaded)return null
  const code=loaded.default,label=code.label
  const group=device.createBindGroupLayout({label,entries:shaderEntries(code)})
  const program={code,group,
   layout:device.createPipelineLayout({label,bindGroupLayouts:[group]}),
   vertex:device.createShaderModule({label:label+' vertex',code:code.vertex}),
   fragment:device.createShaderModule({label:label+' fragment',code:code.fragment})
  }
  this.programs.set(key,program)
  this.imports.delete(key)
  return program
 }
 pipeline(item:DrawItem,binding:Bindings,samples:number,program?:ProgramState,shadow=false,format=radianceFormat){
  const {object,material:m}=item
  const line=object instanceof T.Line
  const topology:GPUPrimitiveTopology=object instanceof T.LineSegments?'line-list':line?'line-strip':'triangle-list'
  // GeometryCache closes LineLoop with an indexed strip as well.
  const strip=topology==='line-strip'&&binding.index?binding.format:undefined
  const flip=object.matrixWorld.determinant()<0
  const side=shadow?m.shadowSide??(m.side===T.DoubleSide?T.DoubleSide:m.side===T.FrontSide?T.BackSide:T.FrontSide):item.side
  const cullMode:GPUCullMode=line||binding.points||side===T.DoubleSide?'none':side===T.FrontSide?'back':'front'
  const instance=object instanceof T.InstancedMesh
  const basic=m instanceof T.MeshBasicMaterial||m instanceof T.SpriteMaterial||line
  const display=format==='rgba8unorm'||format==='bgra8unorm'
  const vertexEntry=program?'main':shadow?(instance?'shadowInstanceVertex':'shadowVertex'):
   object instanceof T.Sprite?'spriteVertex':instance?'instanceVertex':'meshVertex'
  const fragmentEntry=program?'main':shadow?'shadowFragment':basic?(display?'basicDisplayFragment':'basicFragment'):'meshFragment'
  const depth=shadow?'less-equal':compare(m),write=shadow||m.depthWrite&&m.depthTest
  const offset=m.polygonOffset&&!shadow
  const bias=offset?Math.round(m.polygonOffsetUnits):0,slope=offset?m.polygonOffsetFactor:0
  const key=[program?.code.label??'surface',vertexEntry,fragmentEntry,binding.key,samples,format,topology,strip,flip,cullMode,
   depth,write,bias,slope,m.transparent,m.premultipliedAlpha,m.blending,m.colorWrite].join('/')
  const cached=this.surfaces.get(key)
  if(cached!==undefined)return cached
  this.surfaces.set(key,null)
  const desc:GPURenderPipelineDescriptor={
   label:program?.code.label??vertexEntry+' · '+fragmentEntry,
   layout:program?.layout??(shadow?this.casterLayout:this.layout),
   vertex:{module:program?.vertex??this.module,entryPoint:vertexEntry,buffers:binding.layout},
   fragment:{module:program?.fragment??this.module,entryPoint:fragmentEntry,
    targets:shadow?[]:[{format,blend:blendState(m),writeMask:m.colorWrite?GPUColorWrite.ALL:0}]},
   primitive:{topology,stripIndexFormat:strip,frontFace:flip?'cw':'ccw',cullMode},
   depthStencil:{format:depthFormat,depthCompare:depth,depthWriteEnabled:write,depthBias:bias,depthBiasSlopeScale:slope},
   multisample:{count:samples}
  }
  this.track(this.device.createRenderPipelineAsync(desc).then(p=>{if(!this.closed)this.surfaces.set(key,p)}))
  return null
 }
 dispose(){this.closed=true;this.surfaces.clear();this.programs.clear();this.imports.clear()}
}
