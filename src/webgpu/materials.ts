import * as T from 'three'
import {B,isCompact,isGiant,luminous} from '../sim/world'
import type {Flight} from '../sim/flight'
import type {VaultProbe} from './abi'
import {surfaceLight} from '../view/ground-profile'
import {tankFrost} from './ascent-binding'
import {deepView,galaxies,isContact} from '../expedition/deep/model'
import {contactAxis,contactFar,contactRadius} from '../expedition/deep/contact-geometry'
import {cloudLightMaterial,cloudRadiance} from '../expedition/optics/cloud-light'
import {jovianProbe} from '../odyssey/nova-model'

const directionalSlots=4
const hemisphereSlots=2
const localSlots=6
const lightCounts=228
export const sceneLightLayout={
 shadowMatrix:16,shadow:44,ambient:72,directional:76,hemisphere:108,local:132,counts:lightCounts,
 fog:lightCounts+4,cloud:lightCounts+8,vault:lightCounts+12,directionalCount:directionalSlots,hemisphereCount:hemisphereSlots,localCount:localSlots,
} as const
export const SCENE_UNIFORM_SIZE=(sceneLightLayout.vault+12)*Float32Array.BYTES_PER_ELEMENT
const surfaceEffects=120
export const DRAW_UNIFORM_SIZE=(surfaceEffects+4)*Float32Array.BYTES_PER_ELEMENT

const hullFinishes=new Map([
 ['Asterion · pearl ceramic',8],
 ['Asterion · brushed titanium',9],
 ['Asterion · copper',10],
 ['Asterion · panoramic glazing',11],
 ['Enterprise · pearl duranium',12],
 ['Asterion · indigo graphite',13],
])

const physicalMapKeys=['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap','alphaMap','bumpMap'] as const
export const materialMapKeys=[...physicalMapKeys,'tankNoise'] as const
type MaterialMapKey=typeof physicalMapKeys[number]
type ForegroundMaterial=T.Material & Partial<Record<MaterialMapKey,T.Texture|null>> & {
 color?:T.Color
 emissive?:T.Color
 emissiveIntensity?:number
 roughness?:number
 metalness?:number
 aoMapIntensity?:number
 normalScale?:T.Vector2
 normalMapType?:number
 envMapIntensity?:number
 clearcoat?:number
 clearcoatRoughness?:number
 bumpScale?:number
 fog?:boolean
 flatShading?:boolean
 rotation?:number
 sizeAttenuation?:boolean
}

export type FlightSky={sun:T.Vector3,sunSize:number,visibility:number,secondary:T.Vector3,second:number,storm?:number}
export type SceneLighting={sky?:FlightSky,flight?:Flight,shadow?:T.DirectionalLight,vault?:VaultProbe}

// Both Three camera types use OpenGL's -w to +w clip range by default.
const gpuClip=new T.Matrix4().set(
 1,0,0,0,
 0,1,0,0,
 0,0,.5,.5,
 0,0,0,1,
)
const viewProjection=new T.Matrix4(),normalMatrix=new T.Matrix4()
const cameraPosition=new T.Vector3(),position=new T.Vector3(),direction=new T.Vector3()
const probeColor=new T.Color(),planetColor=new T.Color(),cloudColor=new T.Color()

function packProjection(out:Float32Array,offset:number,camera:T.Camera){
 viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
 if(camera.coordinateSystem!==T.WebGPUCoordinateSystem)viewProjection.premultiply(gpuClip)
 out.set(viewProjection.elements,offset)
}

function packVector(out:Float32Array,offset:number,vec:T.Vector3,w=0){
 out[offset]=vec.x;out[offset+1]=vec.y;out[offset+2]=vec.z;out[offset+3]=w
}

function packColor(out:Float32Array,offset:number,color:T.Color,w=0,multiplier=1){
 out[offset]=color.r*multiplier;out[offset+1]=color.g*multiplier;out[offset+2]=color.b*multiplier;out[offset+3]=w
}

function lightDirection(light:T.DirectionalLight|T.SpotLight){
 light.target.updateWorldMatrix(true,false)
 return direction.setFromMatrixPosition(light.matrixWorld).sub(position.setFromMatrixPosition(light.target.matrixWorld)).normalize()
}

// Resolve distant directions on the CPU in double precision. In free space
// the unused planet and binary slots carry the largest apparent galaxy and
// the actual position of the Choir in units of its radius. Selecting another
// telescope target never rotates a reflection on the hull.
const probeMajor=new T.Vector3(),probeMinor=new T.Vector3()
function packDeepLight(out:Float32Array,f:Flight){
 const d=f.s.deep!,eye=deepView(f)!.eye
 let apparent=0,source=galaxies[0]
 for(const g of galaxies){
  const ratio=g.radius/Math.max(1,g.center.distanceTo(eye))
  if(ratio>apparent){source=g;apparent=ratio}
 }
 direction.copy(source.center).sub(eye)
 if(direction.lengthSq()<1)direction.copy(source.axis)
 direction.normalize()
 probeMajor.crossVectors(source.axis,direction)
 if(probeMajor.lengthSq()<1e-10)probeMajor.crossVectors(direction,Math.abs(direction.y)>.9?probeMinor.set(1,0,0):probeMinor.set(0,1,0))
 probeMinor.crossVectors(direction,probeMajor).normalize()
 const ratio=source.kind==='elliptical'?.91:Math.min(1,Math.hypot(source.axis.dot(direction),.135))
 packColor(out,52,probeColor.set(source.tint),ratio)
 packVector(out,56,direction,Math.min(1,apparent))
 packVector(out,60,probeMinor)
 out[69]=2
 if(isContact(d.id)&&Math.hypot(...d.local)<contactFar){
  packVector(out,48,position.fromArray(contactAxis),contactRadius)
  packVector(out,64,position.fromArray(d.local).multiplyScalar(1/contactRadius),
   d.answer==null?0:T.MathUtils.smoothstep(f.time-d.answer,0,12))
  out[69]=3
 }
}

export function packSceneUniforms(out:Float32Array,scene:T.Scene,camera:T.Camera,lighting:SceneLighting={}){
 out.fill(0,0,SCENE_UNIFORM_SIZE/4)
 camera.updateWorldMatrix(true,false)
 packProjection(out,0,camera)
 const world=camera.matrixWorld.elements
 packVector(out,32,direction.fromArray(world,0).normalize())
 packVector(out,36,direction.fromArray(world,4).normalize(),camera instanceof T.PerspectiveCamera?1:0)
 cameraPosition.setFromMatrixPosition(camera.matrixWorld)
 packVector(out,40,cameraPosition,scene.environment?scene.environmentIntensity:0)
 const shadow=lighting.shadow?.shadow
 if(shadow&&lighting.shadow?.castShadow&&lighting.shadow.intensity>0){
  packProjection(out,sceneLightLayout.shadowMatrix,shadow.camera)
  out[44]=shadow.bias;out[45]=shadow.normalBias;out[46]=shadow.radius;out[47]=1
 }
 if(scene.fog instanceof T.FogExp2){
  packColor(out,sceneLightLayout.fog,scene.fog.color,scene.fog.density)
 }

 const {flight,sky}=lighting
 if(sky){
  packVector(out,48,sky.sun,sky.sunSize)
  if(sky.second>0)packVector(out,64,sky.secondary,sky.second)
  out[68]=sky.visibility
 }else{
  packVector(out,48,direction.set(.4,.8,.42).normalize(),.03)
  out[68]=.8
 }
 if(flight){
  const {id,b,n,alt}=flight.d
  const air=surfaceLight(id)
  const giant=isGiant(id)
  const radius=isCompact(id)?0:b.r
  const apparent=radius/Math.max(radius+Math.max(1,alt),1)
  const haze=b.atmos?Math.max(0,1-alt/Math.min(b.atmos*(giant?.63:.54),giant?222000:86000)):0
  packColor(out,52,probeColor.set(air?.sky??(giant?b.color:0x84baf1)),haze)
  packVector(out,56,n,apparent)
  packColor(out,60,planetColor.set(B[id].color),id==='earth'?2:giant?1:luminous(id)?3:0)
  const hullHeat=cloudRadiance(flight,sky?.storm??0,cloudColor)
  packColor(out,sceneLightLayout.cloud,cloudColor,hullHeat)
  out[69]=1
  const jovian=jovianProbe(flight)
  out[70]=jovian.phase
  out[71]=jovian.radius
  if(flight.s.deep)packDeepLight(out,flight)
 }
 const vault=lighting.vault
 if(vault&&vault.weight>0){
  const slot=sceneLightLayout.vault
  packVector(out,slot,vault.axis,vault.weight)
  packVector(out,slot+4,vault.up,vault.phase)
  packVector(out,slot+8,vault.origin)
 }

 let directed=0,hemispheres=0,local=0
 const putDirectional=(light:T.DirectionalLight)=>{
  if(directed>=directionalSlots)return
  const slot=sceneLightLayout.directional+8*directed++
  packVector(out,slot,lightDirection(light),light===lighting.shadow?1:0)
  packColor(out,slot+4,light.color,0,light.intensity)
 }
 if(lighting.shadow?.visible&&lighting.shadow.intensity>0)putDirectional(lighting.shadow)
 scene.traverseVisible(object=>{
  if(!(object instanceof T.Light)||object.intensity<=0||!object.layers.test(camera.layers))return
  if(object instanceof T.DirectionalLight){
   if(object!==lighting.shadow)putDirectional(object)
  }else if(object instanceof T.HemisphereLight){
   if(hemispheres>=hemisphereSlots)return
   const slot=sceneLightLayout.hemisphere+12*hemispheres++
   packVector(out,slot,position.setFromMatrixPosition(object.matrixWorld).normalize())
   packColor(out,slot+4,object.color,0,object.intensity)
   packColor(out,slot+8,object.groundColor,0,object.intensity)
  }else if(object instanceof T.AmbientLight){
   const slot=sceneLightLayout.ambient
   out[slot]+=object.color.r*object.intensity
   out[slot+1]+=object.color.g*object.intensity
   out[slot+2]+=object.color.b*object.intensity
  }else if(object instanceof T.PointLight||object instanceof T.SpotLight){
   if(local>=localSlots)return
   const slot=sceneLightLayout.local+16*local++
   packVector(out,slot,position.setFromMatrixPosition(object.matrixWorld),object.distance)
   packColor(out,slot+4,object.color,object.decay,object.intensity)
   if(object instanceof T.SpotLight){
    packVector(out,slot+8,lightDirection(object),Math.cos(object.angle))
    out[slot+12]=Math.cos(object.angle*(1-object.penumbra))
   }else out[slot+11]=-2
  }
 })
 out[lightCounts]=directed;out[lightCounts+1]=hemispheres;out[lightCounts+2]=local
 return out
}

export function materialMaps(material:T.Material){
 const value=material as ForegroundMaterial
 return [...physicalMapKeys.map(name=>value[name]??null),tankFrost(material)?.texture??null]
}

// The runtime samples these textures as linear values, including GPU decoding
// of any sRGB texture. The stored UV matrices follow Texture.updateMatrix().
export function packDrawUniforms(out:Float32Array,object:T.Object3D,material:T.Material){
 const value=material as ForegroundMaterial
 out.fill(0,0,DRAW_UNIFORM_SIZE/4)
 out.set(object.matrixWorld.elements,0)
 out.set(normalMatrix.copy(object.matrixWorld).invert().transpose().elements,16)
 if(value.color)packColor(out,32,value.color,material.opacity,material.userData.hdrGain??1)
 else{out[32]=out[33]=out[34]=1;out[35]=material.opacity}
 if(value.emissive)packColor(out,36,value.emissive,value.emissiveIntensity??1)
 out[40]=value.roughness??1;out[41]=value.metalness??0;out[42]=material.alphaTest;out[43]=value.aoMapIntensity??1
 out[44]=value.normalScale?.x??1;out[45]=value.normalScale?.y??1
 out[46]=value.envMapIntensity??1;out[47]=value.clearcoat??0
 const shaded=value.roughness!==undefined||material instanceof T.MeshLambertMaterial||material instanceof T.MeshPhongMaterial
 out[48]=(shaded?1:0)|(material.vertexColors?2:0)|(object.receiveShadow?4:0)|(material.premultipliedAlpha?8:0)|
  (value.flatShading?16:0)|(!material.transparent?32:0)|(material.side===T.DoubleSide?64:0)|
  (value.normalMapType===T.ObjectSpaceNormalMap?128:0)|(value.fog!==false?256:0)|(cloudLightMaterial(material)?512:0)
 out[50]=material.name==='Starship • rolled stainless steel'?1:material.name==='Starship • windward ceramic tiles'?2:
  material.name==='Starship • regeneratively cooled bell'?3:object.name==='Pressure hull, flight pods and armor'?4:
   material.name==='EVA • deck panels'||material.name==='EVA • wall plates'?5:
    material.name==='Aurora · pressure shell'?6:material.name==='Lyra · nacre composite'?7:hullFinishes.get(material.name)??0
 out[51]=value.clearcoatRoughness??0
 if(object instanceof T.Sprite){
  out[52]=object.center.x;out[53]=object.center.y;out[54]=value.rotation??0;out[55]=value.sizeAttenuation===false?0:1
 }
 for(const [index,name] of physicalMapKeys.entries()){
  const map=value[name]
  if(!map)continue
  out[49]+=1<<index
  if(map.matrixAutoUpdate)map.updateMatrix()
  const slot=56+8*index,matrix=map.matrix.elements
  out[slot]=matrix[0];out[slot+1]=matrix[3];out[slot+2]=matrix[6];out[slot+3]=map.channel
  out[slot+4]=matrix[1];out[slot+5]=matrix[4];out[slot+6]=matrix[7]
 }
 const frost=tankFrost(material)
 if(frost){
  out[surfaceEffects]=frost.upperStage?1:2
  out[surfaceEffects+1]=frost.amount.value
 }
 out[surfaceEffects+2]=value.bumpScale??1
 return out
}
