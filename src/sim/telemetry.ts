import {isImperial,worldOf} from '../imperium/orbits'
import {candidate,otherGiant} from './survey'
import {knownAir,galaxyPlanets} from '../expedition/galaxy/registry'
import {surveyWind} from './giants'
import {LIGHT,V,v,tangent,cross,delta,smooth,clamp,up as bodyUp} from './math'
import {B,isGiant,isFrontier,Ephemeris,radius,Key,circular,solid,isCompact,schwarzschild} from './world'
import {Craft,hullAttitude} from './ship'
import {starshipAero} from './starship'
import {hullDrag} from './imperial-hulls'
import {hullTide,isDuneVehicle} from './vehicles'
import {atmosphere,heatFlux} from './atmosphere'
import {heightAt,millerSeaRate} from './terrain'
export function instruments(s:Craft,e:Ephemeris){
 const id=s.primary,b=B[id],r=s.p.length(),n=s.p.clone().divideScalar(r)
 const base=radius(b,n),alt=r-base
 const axes=alt<46000&&solid(id)?e.axes(id):undefined
 const ground=axes?heightAt(id,n,base,axes,e.time)*(1-smooth(alt,32000,46000)):0
 const surfaceRate=axes&&id==='miller'?millerSeaRate(n,base,axes,e.time)*(1-smooth(alt,32000,46000)):0
 const water=id==='miller'||alt<28000&&ground===0&&(id==='earth'||id==='titan'||candidate(id))
 const contact=water?s.spec.floatHeight:s.spec.gearHeight
 const height=alt-ground-contact,vr=s.u.dot(n),speed=s.u.length()
 const east=tangent(cross(b.pole,n),n),north=cross(n,east)
 const spin=cross(b.pole,s.p).multiplyScalar(s.deep||isCompact(id)?0:b.spin)
 const rel=delta(s.u,spin),hor=rel.clone().addScaledVector(n,-vr)
 const horizontal=hor.length()
 const perp=s.u.clone().addScaledVector(n,-vr)
 const tangential=perp.length()
 const pro=tangential>1e-8?perp.divideScalar(tangential):east
 const air=atmosphere(id,alt)
 // Zonal flow relative to the rotating reference frame, tapered aloft.
 const lat=Math.asin(clamp(n.dot(b.pole),-1,1))
 const wind=id==='jupiter'?152*smooth(alt,240000,45000)*(1-.3*Math.cos(n.dot(b.pole)*38)):
  id==='saturn'?(390*Math.exp(-((lat/.28)**2))+91*Math.cos(23*lat))*smooth(alt,510000,100000):
  id==='uranus'?(-96*Math.cos(4.2*lat)+78*Math.sin(3*lat)**2)*smooth(alt,270000,42000):
  id==='neptune'?(-370*Math.cos(3.43*lat)-47*Math.cos(12*lat))*smooth(alt,230000,33000):
  id==='venus'?-95*smooth(alt,0,64000)*smooth(alt,120000,72000):
  id==='mars'?18*Math.cos(6*lat)*smooth(height,0,2500)*smooth(alt,74000,12000):
  id==='titan'?105*smooth(alt,0,110000)*smooth(alt,450000,245000):
  id==='kepler16b'?(92*Math.cos(lat*24+.57)+57*Math.sin(lat*53)+37*Math.cos(11*lat))*smooth(alt,430000,92000):
  otherGiant(id)&&air.pressure>0?surveyWind(id,lat)*smooth(air.pressure,.001,50):
  isImperial(id)&&b.atmos?(id==='arrakis'?38:id==='salusa'?46:worldOf(id).biome==='storm'?35:16)*Math.cos(3*lat)*smooth(height,0,3500)*smooth(alt,b.atmos*.65,24000):
  knownAir(id)?galaxyPlanets.get(id)!.wind*Math.cos(lat*5)*smooth(height,0,5500)*smooth(alt,b.atmos*.65,24000):
  isFrontier(id)?(id==='miller'?41:id==='mann'?56:23)*Math.cos(5*lat)*smooth(height,0,7500)*smooth(alt,b.atmos*.65,24000):0
 const flow=rel.clone().addScaledVector(east,-wind)
 const airspeed=flow.length(),mach=air.sound>0?airspeed/air.sound:0
 const pressure=.5*air.density*airspeed**2
 const gravity=s.deep?0:b.mu/(r*r)
 const ve=s.deep?0:circular(b,r)
 const normal=cross(n,pro)
 const span=clamp(s.shield,0,1)
 const heat=heatFlux(id,air.density,airspeed,s.vehicle==='starship'?4.5:.85+span*3.35)
 return {id,b,r,n,hullLength:s.spec.length,base,ground,water,surfaceRate,contact,height,alt,vr,speed,rel,spin,hor,horizontal,east,north,pro,normal,tangential,air,wind,flow,airspeed,mach,pressure,gravity,ve,heat}
}
export type Instruments=ReturnType<typeof instruments>
// Proper time along the ship's worldline per Schwarzschild coordinate second.
export function compactReadings(d:Instruments){
 const rs=schwarzschild(d.b.mu),lapse=Math.max(.0001,1-rs/d.r)
 const clockRatio=Math.sqrt(Math.max(0,lapse-(d.tangential/LIGHT)**2-(d.vr/LIGHT)**2/lapse))
 return {radiusRs:d.r/rs,clockRatio,tideMS2:hullTide(d.b.mu,d.r,d.hullLength)}
}
export function flightVelocity(s:Craft,d:Instruments){
 if(d.b.atmos>0&&d.alt<d.b.atmos)return d.flow
 return d.height<15000?d.rel:s.u
}
export function aero(s:Craft,d:Instruments,guided=true){
 const {flow,airspeed,pressure,id,n,mach}=d
 if(pressure<1e-10)return v()
 if(s.vehicle==='starship')return starshipAero(s,d,guided)
 if(isDuneVehicle(s.vehicle))return hullDrag(s.vehicle,hullAttitude(s),flow,d.air.density,d.air.sound,s.mass)
 const dir=flow.clone().normalize().negate()
 const incidence=Math.max(0,dir.dot(s.forward))
 const crossArea=42+Math.abs(dir.dot(s.forward))*15+68*s.shield*incidence
 const cd=.83+.36*smooth(mach,.5,1.3)+.19*smooth(mach,1.3,4)
 const chuteArea=isGiant(id)?340:7700
 const k=pressure/s.mass
 let bodyDrag=crossArea*cd
 if(solid(id)&&id!=='earth'){
  // Model the tapered forebody and pods nose-first (28 m² projected area)
  // and a transonic drag rise, blending back to the blunt base at yaw.
  const nose=smooth(-dir.dot(s.forward),.85,1)*(1-s.gear)*(1-s.shield)
  const cdNose=.3+.24*smooth(mach,.65,1.08)-.13*smooth(mach,1.16,4.2)
  bodyDrag+=(28*cdNose-bodyDrag)*nose
 }
 const drag=dir.clone().multiplyScalar((bodyDrag+chuteArea*s.chute)*k)
 if((id==='earth'||isFrontier(id))&&s.shield>.2&&mach>1.3){
  // Blunt-body lift is bank-modulated to hold a shallow high-energy corridor.
  // The guidance allows a steeper descent once enough kinetic energy is shed.
  if(!guided){
   // A small centre-of-mass offset gives lift. With guidance off, rolling
   // rotates that lift vector and changes both range and crossrange.
   const bank=tangent(bodyUp(s.q),dir)
   drag.addScaledVector(bank,.27*drag.length()*s.shield*incidence)
   return drag
  }
  const up=tangent(n,dir)
  const target=-clamp(airspeed*.039,85,185)+125*smooth(airspeed,6500,9000)
  const lift=clamp((target-d.vr)*.11+d.gravity-d.tangential*d.tangential/d.r,-.31*drag.length(),.31*drag.length())
  drag.addScaledVector(up,lift*s.shield*incidence)
 }
 return drag
}
export function localWeight(d:Instruments){
 return d.ve*d.ve/d.r-d.tangential*d.tangential/d.r
}
