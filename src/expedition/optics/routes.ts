import {B,circular,type Ephemeris} from '../../sim/world'
import {RAD,v,V,tangent,cross,clamp} from '../../sim/math'
import type {MapJump} from '../../sim/map-jump'
import {JUNCTION} from '../../sim/warp'

export const passNames={aurora:'Aurora',polar:'Sunlit pole',sunrise:'Orbital sunrise'} as const
export type ScenicPass=keyof typeof passNames
export const isScenicPass=(x:string):x is ScenicPass=>Object.hasOwn(passNames,x)
// WMM2025 centred dipole at geocentric latitude 80.79° N, 72.76° W.
// Longitude is positive towards the east in the planet texture frame.
const gmLat=RAD*80.79,gmLon=-RAD*72.76
export const magneticPole=v(Math.cos(gmLat)*Math.cos(gmLon),Math.sin(gmLat),Math.cos(gmLat)*Math.sin(gmLon))
export function magneticAxis(e:Ephemeris,dt=0){
 const {x,y,z}=e.axes('earth'),p=magneticPole
 return x.multiplyScalar(p.x).addScaledVector(y,p.y).addScaledVector(z,p.z).applyAxisAngle(y,dt*B.earth.spin)
}
export function scenicPass(e:Ephemeris,which:ScenicPass,dt=JUNCTION):MapJump{
 const b=B.earth,sun=e.sunDir('earth')
 let n:V,pro:V
 if(which==='sunrise'){
  // Start seconds before orbital dawn. The flight is prograde with the
  // Sun ahead, grazing the atmospheric limb just as the jump finishes.
  const west=cross(sun,b.pole).normalize()
  const dip=Math.acos(b.r/(b.r+420000))+.008
  n=west.multiplyScalar(Math.cos(dip)).addScaledVector(sun,-Math.sin(dip))
  pro=tangent(sun,n)
 }else{
  const pole=magneticAxis(e,dt)
  if((pole.dot(sun)>0)===(which==='aurora'))pole.negate()
  const dip=(which==='aurora'?30.2:18)*RAD
  // In polar summer the time of day changes slowly. Keep the day
  // pass on the sunward meridian even near either equinox.
  n=tangent(sun,pole).multiplyScalar((which==='aurora'?-1:1)*Math.sin(dip)).addScaledVector(pole,Math.cos(dip))
  pro=which==='aurora'?tangent(pole,n).applyAxisAngle(n,.21):cross(pole,n).normalize()
 }
 const r=b.r+420000
 return {target:'earth',p:n.multiplyScalar(r),u:pro.multiplyScalar(circular(b,r))}
}
export function magneticLatitude(e:Ephemeris,direction:V){
 return Math.asin(clamp(magneticAxis(e).dot(direction),-1,1))/RAD
}
