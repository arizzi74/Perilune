import * as T from 'three'
import {terrainBindings,type TerrainKind} from './terrain-binding'
import {terrainShader} from '../view/terrain-shaders.js'
import ground from '../view/ground.frag?raw'
import glacier from '../view/glacier.frag?raw'
import padSlab from '../expedition/ascent/pad-slab.glsl?raw'
import vertex from './terrain.vert?raw'
import fragment from './terrain.frag?raw'
import {sceneLightLayout} from './materials'

const vectors=(length:number)=>Array.from({length},()=>new T.Vector4())
const lighting={
 terrainShadowMatrix:{value:new T.Matrix4()},
 terrainShadowParams:{value:new T.Vector4()},
 terrainShadowMap:{value:null},
 terrainAmbient:{value:new T.Vector4()},
 terrainDirections:{value:vectors(sceneLightLayout.directionalCount*2)},
 terrainHemisphere:{value:vectors(sceneLightLayout.hemisphereCount*3)},
 terrainLamps:{value:vectors(sceneLightLayout.localCount*4)},
 terrainLightCounts:{value:new T.Vector4()},
}

export function terrainFrame(uniforms:Float32Array){
 lighting.terrainShadowMatrix.value.fromArray(uniforms,sceneLightLayout.shadowMatrix)
 lighting.terrainShadowParams.value.fromArray(uniforms,sceneLightLayout.shadow)
 lighting.terrainAmbient.value.fromArray(uniforms,sceneLightLayout.ambient)
 lighting.terrainLightCounts.value.fromArray(uniforms,sceneLightLayout.counts)
 for(const [index,v] of lighting.terrainDirections.value.entries())v.fromArray(uniforms,sceneLightLayout.directional+4*index)
 for(const [index,v] of lighting.terrainHemisphere.value.entries())v.fromArray(uniforms,sceneLightLayout.hemisphere+4*index)
 for(const [index,v] of lighting.terrainLamps.value.entries())v.fromArray(uniforms,sceneLightLayout.local+4*index)
}

type Source=ReturnType<typeof terrainShader>
const sources=new Map<TerrainKind,Source>()
const instances=new WeakMap<T.MeshStandardMaterial,[T.ShaderMaterial?,T.ShaderMaterial?]>()

// Only materials registered by terrain builders get a companion program.
// Keep dynamic clocks and sampler references with the original builders.
export function terrainMaterial(object:T.Object3D,material:T.Material):T.Material|undefined{
 if(!(material instanceof T.MeshStandardMaterial))return
 const binding=terrainBindings.get(material)
 if(!binding)return
 const receive=+object.receiveShadow as 0|1
 let variants=instances.get(material)
 if(!variants){
  variants=[]
  instances.set(material,variants)
 }
 let native=variants[receive]
 if(!native){
  let source=sources.get(binding.kind)
  if(!source){
   source=terrainShader(binding.kind,vertex,fragment,ground,glacier,padSlab)
   sources.set(binding.kind,source)
  }
  native=new T.ShaderMaterial({...source,uniforms:{
   ...binding.uniforms,...lighting,
   terrainColor:{value:new T.Vector4()},terrainProperties:{value:new T.Vector4()},
  }})
  variants[receive]=native
  material.addEventListener('dispose',()=>native?.dispose())
 }
 native.name=material.name||binding.kind
 native.side=material.side;native.depthFunc=material.depthFunc
 native.depthTest=material.depthTest;native.depthWrite=material.depthWrite
 native.transparent=material.transparent;native.forceSinglePass=material.forceSinglePass
 native.blending=material.blending;native.colorWrite=material.colorWrite
 native.polygonOffset=material.polygonOffset;native.polygonOffsetFactor=material.polygonOffsetFactor
 native.polygonOffsetUnits=material.polygonOffsetUnits
 native.uniforms.terrainColor.value.set(material.color.r,material.color.g,material.color.b,material.opacity)
 native.uniforms.terrainProperties.value.set(material.roughness,material.metalness,material.alphaTest,receive)
 return native
}
