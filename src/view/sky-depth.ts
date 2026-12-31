import type {Vector3,Vector4} from 'three'

export const catalogueOrder=-90
const near=50,span=-catalogueOrder-near-.5

// Sky objects are painted back to front. Preserve the local linear scale
// and its slope at 50 Gm, then approach the catalogue without crossing it.
export function solarOrder(distance:number){
 const depth=distance/1e9
 if(depth<=near)return -depth
 const excess=depth-near
 return -near-span*(excess/(span+excess))
}

export type ForegroundLamp={r:number;ray:Vector3;size:number}

// The stellar sky is drawn first. A nearer photosphere clips each later
// surface using its world-space unit direction and sine of angular radius.
export function foregroundDisc(uniform:Vector4,lamp:ForegroundLamp|undefined,distance:number){
 if(!lamp||lamp.r>=distance){uniform.set(0,0,0,0);return}
 const {x,y,z}=lamp.ray
 uniform.set(x,y,z,lamp.size)
}
