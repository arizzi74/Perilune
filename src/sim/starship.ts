import {RAD,clamp,smooth,tangent,up} from './math'
import type {Craft} from './ship'
import type {Instruments} from './telemetry'

// A dedicated landing load after the final Earth deorbit/corridor burn.
// The excess leaves the ship permanently. A spent tank is never topped up.
export const earthEntryReserve=75000
export function prepareStarshipEntry(s:Craft,d:Instruments){
 // On other worlds retain as much propellant as the landing engines can
 // carry at a nominal full-thrust to surface-weight ratio of 2.4.
 const gravity=d.b.mu/d.b.r**2
 const reserve=d.id==='earth'?earthEntryReserve:Math.max(earthEntryReserve,s.spec.thrust/(2.4*gravity)-s.dryMass)
 const surplus=Math.max(0,s.prop-reserve)
 s.prop-=surplus;s.offloaded+=surplus
}

// The ventral tiles face the oncoming air. The nose is raised above the
// flight path at high Mach, then settles into a horizontal belly descent.
export function bellyAttitude(d:Instruments){
 const flow=d.flow.clone().normalize(),down=flow.clone().negate()
 const alpha=(90-28*smooth(d.airspeed,180,1200))*RAD
 const across=tangent(d.n,flow)
 return {dir:across.multiplyScalar(Math.sin(alpha)).addScaledVector(flow,Math.cos(alpha)),up:down,acc:0}
}
export function tileExposure(s:Craft,d:Instruments){
 return clamp(-up(s.q).dot(d.flow)/Math.max(1,d.airspeed))
}

// Engineering estimates for a cylinder with a tapered nose and body flaps.
// Longitudinal and broadside projected areas change continuously in a flip.
export function starshipAero(s:Craft,d:Instruments,guided:boolean){
 const {flow,mach,n,pressure}=d
 const dir=flow.clone().normalize().negate()
 const axis=dir.dot(s.forward),side=Math.sqrt(Math.max(0,1-axis*axis))
 const area=Math.PI*(s.spec.beam*.5)**2
 const broadside=.93*s.spec.length*s.spec.beam
 const rise=smooth(mach,.66,1.3),relief=smooth(mach,1.3,4)
 const endCd=axis>0?.83+.36*rise+.19*relief:.27+.22*rise-.12*relief
 const sideCd=1.09+.36*rise-.11*relief
 const drag=(endCd*area*Math.abs(axis)+sideCd*broadside*side)*pressure/s.mass
 const acceleration=dir.clone().multiplyScalar(drag)
 if(mach>1.25&&side>.2&&axis<0){
  const maxLift=.36*drag*side*smooth(mach,1.25,2)
  if(guided){
   // Flap and bank authority is bounded by the current aerodynamic force.
   const target=-clamp(d.airspeed*.044,80,200)+110*smooth(d.airspeed,7100,10000)
   const lift=clamp((target-d.vr)*.09+d.gravity-d.tangential**2/d.r,-maxLift,maxLift)
   acceleration.addScaledVector(tangent(n,dir),lift)
  }else acceleration.addScaledVector(tangent(up(s.q),dir),maxLift)
 }
 return acceleration
}
