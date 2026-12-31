import {Vector3,Matrix4,Quaternion} from 'three'
export {Vector3 as V,Quaternion as Q,Matrix4}
export const PI=Math.PI, TAU=2*PI, RAD=PI/180, G0=9.80665, LIGHT=299792458
export const clamp=(n:number,a=0,b=1)=>Math.max(a,Math.min(n,b))
export const mix=(a:number,b:number,k:number)=>a+(b-a)*k
export const smooth=(x:number,a=0,b=1)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)}
export const v=(x=0,y=0,z=0)=>new Vector3(x,y,z)
export const forward=(q:Quaternion)=>v(0,0,-1).applyQuaternion(q)
export const up=(q:Quaternion)=>v(0,1,0).applyQuaternion(q)
export const right=(q:Quaternion)=>v(1,0,0).applyQuaternion(q)
export const delta=(to:Vector3,from:Vector3)=>to.clone().sub(from)
export const cross=(a:Vector3,b:Vector3)=>v().crossVectors(a,b)
export function tangent(a:Vector3,n:Vector3){
  const proj=a.clone().addScaledVector(n,-a.dot(n))
  if(proj.lengthSq()<1e-14)return cross(n,Math.abs(n.y)<.98?v(0,1):v(1)).normalize()
  return proj.normalize()
}
export function orient(f:Vector3,u:Vector3){
  const z=f.clone().normalize().negate()
  const y=tangent(u,z)
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(cross(y,z),y,z))
}
export function pole(ra:number,dec:number){
 return v(Math.cos(ra*RAD)*Math.cos(dec*RAD),Math.sin(dec*RAD),-Math.sin(ra*RAD)*Math.cos(dec*RAD))
}
export const wrap=(t:number)=>((t%TAU)+TAU)%TAU
export function seeded(seed:number){
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967296}
}
