import {photoSamples,offsetProjection,type PhotoOffset,type PhotoBlend} from './photo-samples'
import * as T from 'three'
import {GeometryCache,drawBuffers,type Bindings} from './geometry'
import {builtins,packUniforms,UniformArena} from './uniforms'
import {drawList,lightSource,type DrawItem} from './visible'
import {DRAW_UNIFORM_SIZE,SCENE_UNIFORM_SIZE,materialMaps,packSceneUniforms,packDrawUniforms} from './materials'
import {depthFormat,radianceFormat,Pipelines,Unavailable,type ProgramState} from './pipelines'
import {TextureCache} from './textures'
import {RingDetail} from './ring-detail'
import {DeepPlate} from './deep-plate'
import {WakeDetail} from './wake'
import {terrainFrame,terrainMaterial} from './terrain'
import {GalleryTarget} from './passage'
import type {FlightFrame,GpuTexture,NativeInput} from './abi'

type Pending={
 item:DrawItem
 program?:ProgramState
 binding:Bindings
 pipeline:GPURenderPipeline
 bytes:number
}
type Packet=Pending&{
 offset:number
 resources:GPUBindGroup
}
type Resources={layout:GPUBindGroupLayout,references:GPUBindingResource[],group:GPUBindGroup}
type FramePlan={far:Pending[],portal:Pending[],orbital:Pending[],local:Pending[],shadow:Pending[],gallery:Pending[],composite:Pending[],foreground:Pending[],key?:T.DirectionalLight}
type Resolve=(slot:GpuTexture,material:T.Material)=>NativeInput|undefined

export type ColourLayer={
 colour:GPUTextureView
 depth:GPUTextureView
 resolve?:GPUTextureView
 width:number
 height:number
 samples:number
}
function depthAttachment(view:GPUTextureView,store=false):GPURenderPassDepthStencilAttachment{
 return {view,depthLoadOp:'clear',depthClearValue:1,depthStoreOp:store?'store':'discard'}
}
function colourPass(encoder:GPUCommandEncoder,layer:ColourLayer,sky:boolean,backdrop?:T.Color,load=false,keepSamples=false){
 const view=layer.colour,resolveTarget=keepSamples?undefined:layer.resolve
 const clearValue=backdrop?[backdrop.r,backdrop.g,backdrop.b,1]:[0,0,0,sky?1:0]
 return encoder.beginRenderPass({label:sky?'Astronomical scene':'Local flight scene',
  colorAttachments:[{view,resolveTarget,loadOp:load?'load':'clear',clearValue,
   storeOp:resolveTarget?'discard':'store'}],depthStencilAttachment:depthAttachment(layer.depth)})
}

export class FlightDraw{
 readonly skyDetail=new DeepPlate()
 private rings:RingDetail
 private preparedAtmospheres=new WeakSet<T.ShaderMaterial>()
 private wake:WakeDetail
 private gpu:GeometryCache
 readonly textures:TextureCache
 readonly shaders:Pipelines
 private arena:UniformArena
 private lighting:GPUBuffer
 private cabinLights?:GPUBuffer
 private cabin?:GPUBindGroup
 private light=new Float32Array(SCENE_UNIFORM_SIZE/4)
 private shadowTexture?:GPUTexture
 private shadows!:GPUTextureView
 private comparison:GPUSampler
 private lit!:GPUBindGroup
 private unlit:GPUBindGroup
 private materialBuffer?:GPUBuffer
 private materialGroup!:GPUBindGroup
 private groups=new WeakMap<T.Material,Resources>()
 private codes=new WeakMap<T.Material,Resources>()
 private estimated=0
 private loading=false
 private picture?:GalleryTarget
 draws=0
 surfaces:string[]=[]
 constructor(private device:GPUDevice,failed:(reason:unknown)=>void){
  this.rings=new RingDetail(device)
  this.wake=new WakeDetail(device)
  this.gpu=new GeometryCache(device)
  this.textures=new TextureCache(device)
  this.arena=new UniformArena(device)
  this.shaders=new Pipelines(device,failed)
  this.lighting=device.createBuffer({label:'Sun, planet and local lights',size:SCENE_UNIFORM_SIZE,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
  this.comparison=device.createSampler({label:'Solar penumbra',compare:'less-equal',minFilter:'linear',magFilter:'linear'})
  this.unlit=device.createBindGroup({layout:this.shaders.caster,entries:[{binding:0,resource:{buffer:this.lighting}}]})
 }
 private lightMap(size:number){
  if(this.shadowTexture&&this.shadowTexture.width===size)return
  this.shadowTexture?.destroy()
  const texture=this.shadowTexture=this.device.createTexture({label:'Sun shadow',size:[size,size],format:depthFormat,
   usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING})
  this.shadows=texture.createView()
  this.lit=this.lightGroup(this.lighting)
  this.cabin=undefined
 }
 private lightGroup(buffer:GPUBuffer,offset=0){
  return this.device.createBindGroup({layout:this.shaders.scene,entries:[
   {binding:0,resource:{buffer,offset,size:SCENE_UNIFORM_SIZE}},{binding:1,resource:this.shadows},{binding:2,resource:this.comparison}
  ]})
 }
 private resources(manager:WeakMap<T.Material,Resources>,mat:T.Material,layout:GPUBindGroupLayout,
  entries:GPUBindGroupEntry[],buffer?:GPUBuffer,size=0){
  const found=manager.get(mat)
  const refs=entries.map(e=>e.resource)
  if(buffer){
   refs.push(buffer)
   entries.push({binding:0,resource:{buffer,size}})
  }
  if(found&&found.layout===layout&&found.references.length===refs.length&&refs.every((r,i)=>found.references[i]===r))return found.group
  const group=this.device.createBindGroup({label:mat.name,layout,entries})
  manager.set(mat,{layout,references:refs,group})
  return group
 }
 private maps(m:T.Material){
  const entries:GPUBindGroupEntry[]=[]
  for(const [i,t] of materialMaps(m).entries()){
   const {view,sampler}=this.textures.get(t)
   entries.push({binding:i*2,resource:view},{binding:i*2+1,resource:sampler})
  }
  return this.resources(this.groups,m,this.shaders.maps,entries)
 }
 private custom(program:ProgramState,mat:T.ShaderMaterial,resolve:Resolve){
  const entries:GPUBindGroupEntry[]=[]
  for(const slot of program.code.textures){
   if(slot.name==='terrainShadowMap'){
    entries.push({binding:slot.textureBinding,resource:this.shadows})
    continue
   }
   const input=resolve(slot,mat)??this.textures.get(mat.uniforms[slot.name]?.value,slot.type==='sampler3D'?'3d':'2d')
   entries.push({binding:slot.textureBinding,resource:input.view})
   if(slot.samplerBinding!==null)entries.push({binding:slot.samplerBinding,resource:input.sampler})
  }
  const bytes=program.code.uniformByteLength
  return this.resources(this.codes,mat,program.group,entries,bytes?this.arena.buffer:undefined,bytes)
 }
 private add(target:Pending[],item:DrawItem,samples:number,shadow=false,format=radianceFormat){
  const program=item.material instanceof T.ShaderMaterial?this.shaders.program(item):undefined
  if(program===null){this.loading=true;return}
  const binding=this.gpu.bind(item.object,program?.code,item.group)
  if(!binding)return
  const pipeline=this.shaders.pipeline(item,binding,samples,program,shadow,format)
  if(!pipeline){this.loading=true;return}
  const bytes=program?program.code.uniformByteLength:DRAW_UNIFORM_SIZE
  this.estimated+=this.arena.stride(bytes)
  target.push({item,binding,pipeline,program,bytes})
 }
 private warmAtmosphere(far:Pending[],mat:T.ShaderMaterial){
  if(this.preparedAtmospheres.has(mat))return
  const draw=far.find(d=>d.item.material===mat)
  if(!draw)return
  try{
   // Compile the other side of the atmospheric boundary without changing
   // the live shader, its version, the visible draw list or the frame clock.
   const {item}=draw
   const next=this.shaders.program(item,{...mat.defines,VOLUME:mat.defines.VOLUME?0:1})
   if(!next)return
   const binding=this.gpu.bind(item.object,next.code,item.group)
   if(binding&&this.shaders.pipeline(item,binding,1,next))this.preparedAtmospheres.add(mat)
  }catch(error){
   if(!(error instanceof Unavailable))throw error
  }
 }
 prepare(frame:FlightFrame,samples:number):FramePlan|undefined{
  const {scene,sky,camera}=frame
  const outside=!frame.studio&&frame.gallery?.ease!==1&&!frame.orbital?.occludesSky
  camera.updateWorldMatrix(true,false)
  if(outside)sky.scene.updateMatrixWorld()
  scene?.updateMatrixWorld()
  const far:Pending[]=[],portal:Pending[]=[],local:Pending[]=[],shadow:Pending[]=[],gallery:Pending[]=[],composite:Pending[]=[]
  const key=scene?lightSource(scene):undefined
  this.estimated=0;this.loading=false
  if(outside)for(const item of drawList(sky.scene,camera,false)){
   this.add(far,item,1)
  }
  // A paused, independent spacetime journey supplies its own sky. Keep
  // it in display RGB and resolve the local physical hull over it once.
  if(frame.panorama){
   frame.panorama.updateMatrixWorld()
   for(const item of drawList(frame.panorama,camera,false))this.add(far,item,1)
  }
  if(frame.aperture){
   const city=frame.aperture.city
   if(city){
    city.updateMatrixWorld()
    for(const item of drawList(city,camera,false))this.add(far,item,1)
   }
   frame.aperture.scene.updateMatrixWorld()
   for(const item of drawList(frame.aperture.scene,camera,false))this.add(portal,item,1)
  }
  if(frame.gallery){
   const g=frame.gallery
   const count=g.light?1:samples
   if(g.ease>0)(this.picture??=new GalleryTarget(this.device,this.textures)).resize(g.width,g.height,count)
   g.camera.updateWorldMatrix(true,false)
   g.scene.updateMatrixWorld();g.film.updateMatrixWorld()
   // Compile the gallery while still falling, before the first crossfade.
   const earlier=this.loading
   for(const item of drawList(g.scene,g.camera,false))this.add(gallery,item,count)
   for(const item of drawList(g.film,g.camera,false))this.add(composite,item,1)
   if(g.ease<=0){gallery.length=composite.length=0;this.loading=earlier}
  }else if(this.picture){this.picture.dispose();this.picture=undefined}
  if(scene)for(const item of drawList(scene,camera,!!key)){
   if(item.shadow)this.add(shadow,item,1,true)
   if(item.visible){
    const material=terrainMaterial(item.object,item.material)
    this.add(local,material?{...item,material}:item,samples)
   }
  }
  const orbital:Pending[]=[],foreground:Pending[]=[]
  if(frame.orbital){
   const {scene,camera}=frame.orbital
   camera.updateWorldMatrix(true,false)
   scene.updateMatrixWorld()
   for(const item of drawList(scene,camera,false))this.add(orbital,item,samples)
   this.estimated+=this.arena.stride(SCENE_UNIFORM_SIZE)
  }
  if(frame.foreground){
   const {scene,camera}=frame.foreground
   camera.updateWorldMatrix(true,false)
   scene.updateMatrixWorld()
   for(const item of drawList(scene,camera,false))this.add(foreground,item,samples)
  }
  if(this.loading)return
  if(outside&&sky.approaching)this.warmAtmosphere(far,sky.approaching)
  this.surfaces=[...new Set([...far,...portal,...orbital,...local,...gallery,...composite,...foreground].map(p=>p.program?.code.label??'physical'))]
  return {far,portal,orbital,local,shadow,key,gallery,composite,foreground}
 }
 private packet(draw:Pending,frame:{camera:T.Camera},width:number,height:number,resolve:Resolve,plate=false):Packet{
  const {program,item:{object,material:mat}}=draw
  const block=this.arena.allocate(draw.bytes)
  let resources:GPUBindGroup
  if(program){
   const shader=mat as T.ShaderMaterial
   if(program.code.label==='jet-dust')shader.uniforms.pixelScale.value=height*frame.camera.projectionMatrix.elements[5]*.0048
   packUniforms(block,program.code.uniforms,shader.uniforms,builtins(object,frame.camera,width,height))
   resources=this.custom(program,shader,resolve)
  }else{
   packDrawUniforms(block,object,mat)
   if(plate)block[48]|=1024
   resources=this.maps(mat)
  }
  return {...draw,resources,offset:block.byteOffset}
 }
 private paint(pass:GPURenderPassEncoder,packets:Packet[],scene:GPUBindGroup,afterOpaque?:(pass:GPURenderPassEncoder)=>void){
  let active:GPURenderPipeline|undefined
  for(const draw of packets){
   if(afterOpaque&&draw.item.material.transparent){
    afterOpaque(pass)
    afterOpaque=undefined
    active=undefined
   }
   if(draw.pipeline!==active)pass.setPipeline(active=draw.pipeline)
   if(draw.program){
    pass.setBindGroup(0,draw.resources,draw.bytes?[draw.offset]:[])
   }else{
    pass.setBindGroup(0,scene)
    pass.setBindGroup(1,this.materialGroup,[draw.offset])
    pass.setBindGroup(2,draw.resources)
   }
   drawBuffers(pass,draw.binding)
   this.draws++
  }
  afterOpaque?.(pass)
  pass.end()
 }
 renderSky(encoder:GPUCommandEncoder,frame:FlightFrame,plan:FramePlan,layer:ColourLayer,resolve:Resolve){
  this.arena.begin(Math.max(DRAW_UNIFORM_SIZE,this.estimated))
  const far=plan.far.map(draw=>this.packet(draw,frame,layer.width,layer.height,resolve))
  if(frame.scene&&plan.local.length){
   // Only the arrival camera uses this path. Physical surfaces need its
   // own projection, local lights and transfer to the sky colour space.
   this.lightMap(4)
   packSceneUniforms(this.light,frame.scene,frame.camera,{sky:frame.sky,flight:frame.flight})
   this.device.queue.writeBuffer(this.lighting,0,this.light)
   this.bindMaterials()
   for(const draw of plan.local)far.push(this.packet(draw,frame,layer.width,layer.height,resolve,true))
  }
  this.arena.flush()
  this.paint(colourPass(encoder,layer,true),far,this.lit)
 }
 // Auxiliary instruments output display-referred colours. They use the
 // same geometry, binding cache and shaders as flight, without applying
 // the spacecraft camera's exposure to star charts and telescope data.
 panel(scene:T.Scene,camera:T.Camera,layer:ColourLayer,format:GPUTextureFormat,resolve:Resolve,clear?:T.Color,after?:(encoder:GPUCommandEncoder)=>void){
  const list:Pending[]=[]
  camera.updateWorldMatrix(true,false);scene.updateMatrixWorld()
  this.estimated=0;this.loading=false
  for(const item of drawList(scene,camera,false))this.add(list,item,layer.samples,false,format)
  if(this.loading)return false
  this.arena.begin(Math.max(DRAW_UNIFORM_SIZE,this.estimated))
  if(list.some(draw=>!draw.program)){
   this.lightMap(4)
   packSceneUniforms(this.light,scene,camera,{})
   this.device.queue.writeBuffer(this.lighting,0,this.light)
   this.bindMaterials()
  }
  const encoder=this.device.createCommandEncoder({label:'Astronomical instrument'})
  const packets=list.map(draw=>this.packet(draw,{camera},layer.width,layer.height,resolve))
  this.arena.flush()
  this.paint(colourPass(encoder,layer,true,clear),packets,this.lit)
  after?.(encoder)
  this.device.queue.submit([encoder.finish()])
  return true
 }
 private bindMaterials(){
  if(this.materialBuffer===this.arena.buffer)return
  this.materialBuffer=this.arena.buffer
  this.materialGroup=this.device.createBindGroup({layout:this.shaders.draw,entries:[
   {binding:0,resource:{buffer:this.materialBuffer,size:DRAW_UNIFORM_SIZE}}
  ]})
 }
 // The geometry and all material constants are shared by every exposure.
 // Only camera transforms need new aligned blocks. Preserve the raw bits
 // of integer and packed fields when copying custom shader bindings.
 private photoDraws(input:Packet[],scene:Float32Array|undefined,offset:PhotoOffset,ship:ColourLayer){
  let group:GPUBindGroup|undefined
  if(scene){
   const constants=this.arena.allocate(SCENE_UNIFORM_SIZE)
   constants.set(scene)
   offsetProjection(constants,0,offset,ship.width,ship.height)
   group=this.lightGroup(this.arena.buffer,constants.byteOffset)
  }
  const packets=input.map(draw=>{
   const matrix=draw.program?.code.uniforms.find(u=>u.name==='projectionMatrix'&&u.columns===4&&u.rows===4)
   if(!matrix)return draw
   const copy=this.arena.allocate(draw.bytes)
   new Uint8Array(copy.buffer,copy.byteOffset,draw.bytes).set(new Uint8Array(this.arena.blocks,draw.offset,draw.bytes))
   offsetProjection(copy,matrix.offset/4,offset,ship.width,ship.height)
   return {...draw,offset:copy.byteOffset}
  })
  return {packets,group}
 }
 private photoBytes(plan:FramePlan){
  let bytes=(plan.orbital.length?3:2)*this.arena.stride(SCENE_UNIFORM_SIZE)
  for(const list of [plan.orbital,plan.local,plan.foreground])for(const draw of list){
   if(draw.program)bytes+=this.arena.stride(draw.bytes)
  }
  return bytes*photoSamples.length
 }
 render(encoder:GPUCommandEncoder,frame:FlightFrame,plan:FramePlan,sky:ColourLayer,ship:ColourLayer,resolve:Resolve,
  portal?:ColourLayer,detail?:{width:number,height:number,layer:()=>ColourLayer},photo?:PhotoBlend){
  this.draws=0
  this.arena.begin(Math.max(DRAW_UNIFORM_SIZE,this.estimated+(photo?this.photoBytes(plan):0)))
  const {key}=plan
  if(frame.scene){
   const size=key?Math.min(frame.quality==='low'?1024:2048,key.shadow.mapSize.x):4
   this.lightMap(size)
   packSceneUniforms(this.light,frame.scene,frame.camera,frame.studio?{shadow:key}:
    {sky:frame.sky,flight:frame.flight,shadow:key,vault:frame.orbital?.probe})
   terrainFrame(this.light)
   this.device.queue.writeBuffer(this.lighting,0,this.light)
  }
  this.bindMaterials()
  const layer=(input:Pending[],size:ColourLayer)=>input.map(draw=>this.packet(draw,frame,size.width,size.height,resolve,!!portal&&input===plan.far))
  const far=layer(plan.far,portal??sky),local=layer(plan.local,ship),shadow=layer(plan.shadow,ship)
  const aperture=layer(plan.portal,sky)
  const localLight=photo&&frame.scene?this.light.slice():undefined
  let orbital:{packets:Packet[],group:GPUBindGroup,light:Float32Array}|undefined
  if(frame.orbital&&plan.orbital.length){
   const {scene,camera}=frame.orbital
   if(!frame.scene)this.lightMap(4)
   const light=this.arena.allocate(SCENE_UNIFORM_SIZE)
   packSceneUniforms(light,scene,camera,{})
   const group=this.lightGroup(this.arena.buffer,light.byteOffset)
   const packets=plan.orbital.map(draw=>this.packet(draw,{camera},ship.width,ship.height,resolve))
   orbital={packets,group,light}
  }
  let foreground:Packet[]|undefined
  if(frame.foreground&&plan.foreground.length){
   const {scene,camera}=frame.foreground
   const view={...frame,camera}
   if(!frame.scene)this.lightMap(4)
   const buffer=this.cabinLights??=this.device.createBuffer({label:'Cabin lights',size:SCENE_UNIFORM_SIZE,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
   this.cabin??=this.lightGroup(buffer)
   packSceneUniforms(this.light,scene,camera,{})
   this.device.queue.writeBuffer(buffer,0,this.light)
   foreground=plan.foreground.map(draw=>this.packet(draw,view,ship.width,ship.height,resolve))
  }
  const exposures=photo?photoSamples.map(offset=>({
   orbital:orbital?this.photoDraws(orbital.packets,orbital.light,offset,ship):undefined,
   local:this.photoDraws(local,localLight,offset,ship),
   cabin:foreground?this.photoDraws(foreground,this.light,offset,ship):undefined
  })):undefined
  let interior:Packet[]|undefined,composite:Packet[]|undefined
  const plate=this.picture,gallery=frame.gallery
  if(gallery&&plate&&gallery.ease>0){
   const view={...frame,camera:gallery.camera}
   interior=plan.gallery.map(draw=>this.packet(draw,view,gallery.width,gallery.height,resolve))
   composite=plan.composite.map(draw=>this.packet(draw,view,sky.width,sky.height,slot=>slot.name==='picture'?plate.input:undefined))
  }
  const step=this.skyDetail.step(frame,sky,far,this.arena.blocks,detail)
  if(step.strip&&detail){
   // The dark-field dither uses framebuffer coordinates. Give the
   // generated gl_FragCoord conversion the full refined extent here.
   for(const draw of far){
    const viewport=draw.program?.code.uniforms.find(u=>u.name==='gpuViewportSize')
    if(viewport)new Float32Array(this.arena.blocks,draw.offset+viewport.offset,2).set([detail.width,detail.height])
   }
  }
  this.arena.flush()
  if(key){
   const pass=encoder.beginRenderPass({label:'Sun visibility',colorAttachments:[],depthStencilAttachment:depthAttachment(this.shadows,true)})
   this.paint(pass,shadow,this.unlit)
  }
  const backdrop=frame.studio&&frame.scene?.background instanceof T.Color?frame.scene.background.clone().convertLinearToSRGB():undefined
  if(step.draw)this.paint(colourPass(encoder,portal??sky,true,backdrop),far,this.lit)
  if(step.strip&&detail){
   // The two intergalactic screen shaders measure footprint in the
   // fragment derivatives. All strips share a single projection.
   const layer=detail.layer()
   const pass=colourPass(encoder,layer,true,undefined,step.strip.row!==0)
   pass.setScissorRect(0,step.strip.row,layer.width,step.strip.height)
   this.paint(pass,far,this.lit)
  }
  if(portal)this.paint(colourPass(encoder,sky,true),aperture,this.lit)
  if(plate&&interior&&composite){
   this.paint(colourPass(encoder,plate.layer,true),interior,this.lit)
   plate.reduce(encoder)
   this.paint(colourPass(encoder,sky,true,undefined,true),composite,this.lit)
  }
  const rings=!frame.studio&&this.rings.update(encoder,frame,ship.width,ship.height)
  const wake=this.wake.update(encoder,frame,ship.width,ship.height)
  // The cabin (or the astronaut's hands) has a second camera and independent
  // lights. Reset only depth, and resolve multisampling once at the end.
  for(let i=0;i<(exposures?.length??1);i++){
   const shot=exposures?.[i]
   const afterOpaque=rings||wake?(pass:GPURenderPassEncoder)=>{
    const sample=shot?{offset:photoSamples[i],width:ship.width,height:ship.height}:undefined
    if(rings)this.rings.draw(pass,ship.samples,sample)
    if(wake)this.wake.draw(pass,ship.samples,sample)
   }:undefined
   // The liner is ~24 km long, but cockpit fittings can be centimetres
   // from the eye. Preserve MSAA samples and reset depth between them.
   if(orbital)this.paint(colourPass(encoder,ship,false,undefined,false,true),
    shot?.orbital?.packets??orbital.packets,shot?.orbital?.group??orbital.group)
   this.paint(colourPass(encoder,ship,false,undefined,!!orbital,!!foreground),
    shot?.local.packets??local,shot?.local.group??this.lit,afterOpaque)
   if(foreground)this.paint(colourPass(encoder,ship,false,undefined,true),
    shot?.cabin?.packets??foreground,shot?.cabin?.group??this.cabin!)
   photo?.(encoder,i===0)
  }
 }
 dispose(){
  this.skyDetail.reset()
  this.rings.dispose()
  this.wake.dispose()
  this.picture?.dispose()
  this.shaders.dispose();this.gpu.dispose();this.textures.dispose()
  this.lighting.destroy();this.cabinLights?.destroy();this.shadowTexture?.destroy();this.arena.dispose()
 }
}
