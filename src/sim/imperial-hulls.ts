import type {DuneVehicle,VehicleId} from './vehicles'
import {isDuneVehicle} from './vehicles'
import type {Flight} from './flight'
import {smooth,v,type V,type Q} from './math'
export {kiteStroke,kiteMotion} from './kite-flight'

// Estimated effective drag areas (Cd A, m²) broadside, belly-on and
// nose-first. The hover controller and the orbital integrator must agree
// about which way the hull faces, including during nozzle deployment.
const dragAreas:Record<DuneVehicle,[number,number,number]>={
 ornithopter:[18,36,4.2],lighter:[1380,3750,880],ixian:[103,348,49]
}
export function hullDrag(id:DuneVehicle,q:Q,flow:V,density:number,sound:number,mass:number){
 const speed=flow.length()
 if(!density||speed<.001)return v()
 const dir=flow.clone().divideScalar(speed).applyQuaternion(q.clone().invert())
 const [side,belly,nose]=dragAreas[id]
 const mach=speed/Math.max(1,sound)
 const area=(side*dir.x**2+belly*dir.y**2+nose*dir.z**2)*(1+.51*smooth(mach,.62,1.19)-.18*smooth(mach,1.34,4))
 return flow.clone().multiplyScalar(-.5*density*speed*area/mass)
}

// Centre of a clear, flat strip along the dorsal pressure shell, in metres.
// The hatch collar, repair mounts and the EVA safety line all use this datum.
export const serviceDeck={
 ornithopter:{roof:1.67,z:-.57,spacing:1.34,width:.59},
 lighter:{roof:13.6,z:-14,spacing:4.7,width:3.75},
 ixian:{roof:4.55,z:-5,spacing:2.74,width:1.79}
} as const

// Ground expeditions work in a local east/north frame. Keep the circular
// route past the pads clear regardless of landing azimuth.
export function shipExclusion(id:VehicleId){
 return isDuneVehicle(id)?id==='lighter'?61:id==='ixian'?27:16.5:id==='starship'?8.55:7.54
}

// Ventral nozzle centres and aperture radii. +Z points aft, +Y dorsal.
// With the suspensors engaged these map to (x, z, -y) in the thrust frame.
export function liftPorts(id:DuneVehicle){
 const [x,y,z,r]=id==='ornithopter'?[1.21,-1.34,2.77,.361]:
  id==='lighter'?[20.5,-11.65,29,4.14]:[5.2,-4.08,8.35,1.14]
 return [-x,x].flatMap(a=>[-z,z].map(b=>({x:a,y,z:b,r})))
}
