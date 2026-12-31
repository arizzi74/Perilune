import type {Flight} from '../sim/flight'
import type {VehicleId} from '../sim/vehicles'
import {clamp,cross,orient,Q,tangent} from '../sim/math'
import {B,circular} from '../sim/world'
import {placeSurface} from '../expedition/sites'
import {LUNAR_SITE} from './lunar-site'
import {SECOND_SUN} from './state'

export function stageMoon(f:Flight,vehicle:VehicleId='pl01'){
 const {lat,lon,epoch}=LUNAR_SITE
 if(!placeSurface(f,'moon',lat,lon,vehicle,epoch))return false
 f.odyssey={chapter:'landing',since:f.time,guided:true}
 return true
}

// A real circular initial velocity in the double-transit window. Nothing
// locks the pilot to the camera path or moves the craft during the spectacle.
export function stageSwarm(f:Flight,vehicle:VehicleId='pl01',ageSeconds=0){
 f.reset('jupiter',vehicle)
 const b=B.jupiter,axis=b.pole,r=b.r*4.12
 const n=tangent(f.e.sunDir('jupiter'),axis).applyAxisAngle(axis,.78).addScaledVector(axis,.31).normalize()
 const pro=cross(axis,n).normalize()
 // Coast tangentially while looking slightly across the limb. This keeps
 // the disc visible through the bridge window as well as over the engines.
 const pole=tangent(axis,n)
 const look=n.clone().negate().addScaledVector(pro,.115).addScaledVector(pole,-.09).normalize()
 const attitude=orient(look,pole).premultiply(new Q().setFromAxisAngle(look,.5))
 f.s.place('jupiter',n.clone().multiplyScalar(r),pro.clone().multiplyScalar(circular(b,r)),attitude)
 f.s.control='hold'
 f.rebaseOrbit()
 f.target='jupiter'
 f.odyssey={chapter:'jupiter',since:f.time-(Number.isFinite(ageSeconds)?clamp(ageSeconds,0,SECOND_SUN):0),guided:true}
 return true
}
