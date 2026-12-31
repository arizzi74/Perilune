import type {Camera,Material,Matrix3,Matrix4,Object3D,Texture,Vector3} from 'three'
import type {Flight} from '../sim/flight'
import type {Celestial} from '../view/celestial'
import type {Scene} from 'three'
import type {Aperture} from '../view/fold'
import type {Gallery} from '../view/tesseract'

// This compact description travels in the same lazy chunk as each WGSL
// program. The build tool never ships a compiler into the flight client.
export interface GpuAttribute {
 name:string
 type:string
 size:number
 location:number
 columns:number
}
export interface GpuUniform {
 name:string
 type:string
 array?:boolean
 count:number
 offset:number
 stride:number
 rows:number
 columns:number
 kind:'float'|'int'|'uint'|'bool'
}
export interface GpuTexture {
 name:string
 type:string
 textureBinding:number
 samplerBinding:number|null
 vertex?:boolean
 fragment?:boolean
 samplerVertex?:boolean
 samplerFragment?:boolean
}
export interface Program {
 label:string
 vertex:string
 fragment:string
 attributes:GpuAttribute[]
 uniforms:GpuUniform[]
 uniformByteLength:number
 textures:GpuTexture[]
 points:boolean
}
export type NativeInput={view:GPUTextureView,sampler:GPUSampler}
export type ProgramLibrary=Record<string,()=>Promise<{default:Program}>>
export type Foreground={scene:Scene,camera:Camera}
export type VaultProbe={axis:Vector3,up:Vector3,origin:Vector3,weight:number,phase:number}
export interface Composition {
 aperture?:Aperture
 // Kilometre-scale geometry with an independent near/far pair, between
 // the astronomical sky and the camera-local spacecraft.
 orbital?:Foreground&{probe?:VaultProbe,occludesSky?:boolean}
 studio?:boolean
 panorama?:Scene
 gallery?:Gallery
 foreground?:Foreground
}
export interface FlightFrame extends Composition {
 photograph?:boolean
 flight:Flight
 sky:Celestial
 camera:Camera
 scene?:Scene
 dt:number
 quality:string
 cloudy:boolean
 metering:boolean
 glow:boolean
 ev:number
 width:number
 height:number
}
export type TextureResolver=(slot:GpuTexture,material:Material,source:Texture|null)=>NativeInput
export interface Builtins{
 modelMatrix:Matrix4
 modelViewMatrix:Matrix4
 viewMatrix:Matrix4
 projectionMatrix:Matrix4
 normalMatrix:Matrix3
 cameraPosition:Vector3
 gpuViewportSize:{x:number,y:number}
 [key:string]:unknown
}
export type GeometryObject=Object3D&{geometry:import('three').BufferGeometry,material:Material|Material[]}
