import * as T from 'three'
import {v} from '../../sim/math'
import {patchLandscapeShader} from '../../view/terrain-shaders.js'
import {registerTerrain} from '../../webgpu/terrain-binding'

export function fieldLighting(randomMap:T.Texture,stone:T.Texture){
 return {
  grNoise:{value:randomMap},grStone:{value:stone},grTime:{value:0},grDay:{value:1},
  grWeather:{value:new T.Vector4()},grSun:{value:v()},
  grFog:{value:new T.Vector4()},grAnchor:{value:v()},
  grWind:{value:0},grFlash:{value:0},grMotion:{value:1},grHaze:{value:new T.Color()},
  grEye:{value:v()},grKind:{value:0},grTerrain:{value:0},grFade:{value:1},grCloud:{value:1}
 }
}
export type Lighting=ReturnType<typeof fieldLighting>

export function landscapeMaterial(uniforms:Lighting){
 const mat=new T.MeshStandardMaterial({roughness:.89,metalness:.024,side:T.DoubleSide,vertexColors:true})
 mat.shadowSide=T.BackSide
 registerTerrain(mat,'landscape',uniforms)
 mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms)
  patchLandscapeShader(shader)
 }
 return mat
}
