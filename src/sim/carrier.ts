import {V,v,right,G0} from './math'
import {Craft} from './ship'
import {B,Ephemeris,Id,limits,isCompact,luminous,regionOf,jumpClearance} from './world'
import {instruments,Instruments} from './telemetry'
import {elements} from './orbit'
import {vehicles,VehicleId,hullTide,vacuumHull,type CarrierId,type WarpShip} from './vehicles'
import {collisionIn} from './carrier-collision'
import {Jump,JUNCTION} from './warp'

export const podOffset=385
const auroraPort=v(146,-8,-39)
const berthOffset=(c:Craft)=>c.vehicle==='aurora'?auroraPort.length():podOffset
export function carrierAltitude(id:Id,vehicle:CarrierId|'lyra'|'viper'|WarpShip='galactica'){
 // Include a bound on relief for the smaller irregular asteroids.
 const b=B[id],spec=vehicles[vehicle],hull=spec.gearHeight
 const tide=isCompact(id)?Math.ceil(Math.cbrt(2*b.mu*spec.length/(9*G0))-b.r):0
 return Math.max(tide,b.atmos+hull,hull+100+Math.min(1000,limits(id).min*820))
}
export function vehicleClearance(id:Id,vehicle:VehicleId){
 // The map and the orbit form share the same 9 g gradient constraint as
 // propagation. Round outward to the metre, never inside the loss radius.
 if(isCompact(id)){
  const b=B[id],threshold=Math.cbrt(2*b.mu*vehicles[vehicle].length/(9*G0))-b.r
  if(threshold>limits(id).min*1000)return Math.ceil(threshold)
 }
 if(vacuumHull(vehicle))return carrierAltitude(id,vehicle)
 // The long lobes extend up to 18 m above Dimorphos' nominal radius.
 // Keep clearance for another jump even over the tallest lobe.
 if(vehicle==='starship'&&id==='dimorphos')return vehicles.starship.gearHeight+18+jumpClearance(id)+1
 return 0
}
export function parkingAltitude(id:Id,vehicle:VehicleId){
 return Math.max(B[id].orbit,vehicleClearance(id,vehicle))
}

export function portPosition(c:Craft){
 if(c.vehicle==='aurora')return auroraPort.clone().applyQuaternion(c.q).add(c.p)
 return c.p.clone().addScaledVector(right(c.q),podOffset)
}
export function unsafeDeployment(c:Craft,d:Instruments,craft='lander'){
 if(isCompact(d.id)||luminous(d.id))return 'Move into a planetary orbit to deploy the '+craft+'.'
 const offset=berthOffset(c)
 if(d.height<5000||d.alt<d.b.atmos+5000||d.r+offset>d.b.soi)
  return 'Move to a higher orbit with at least 5 km of clearance.'
 const orbit=elements(d.b,c.p,c.u)
 if(!Number.isFinite(orbit.period)||orbit.e>=1||orbit.pe<d.b.atmos+5000||orbit.ap+d.b.r+offset>d.b.soi)
  return 'Establish a stable orbit clear of the surface and atmosphere.'
 return ''
}
export function undock(c:Craft,lander:Craft){
 c.payloadDelta-=lander.mass
 c.control='hold'
 c.burn=0
 c.omega.setScalar(0)
 lander.place(c.primary,portPosition(c),c.u,c.q)
 lander.control='hold'
 // A purely outboard pulse crosses back through the hull a quarter
 // orbit later. Give the lander radial and along-track drift as well
 // when departing a prograde carrier. Charge all three thruster pairs.
 const e=lander.spec.rcsIsp*G0
 // On a very small asteroid even a 20 cm/s push can exceed escape speed.
 const speed=Math.min(.2,.02*c.u.length())
 const push=v(1,.8,-.6).normalize(),axes=push.manhattanLength()
 const dt=-Math.expm1(-speed*axes/e)*lander.mass*e/(lander.spec.rcs*axes)
 lander.u.add(lander.translate(push,dt))
}
export function dock(c:Craft,lander:Craft){
 // Inelastic capture conserves momentum, and expended propellant stays spent.
 c.u.lerp(lander.u,lander.mass/(c.mass+lander.mass))
 c.payloadDelta+=lander.mass
 c.control='hold'
}
export function relativeCarrier(c:Craft|undefined,s:Craft,e:Ephemeris,velocity:boolean){
 if(!c||regionOf(c.primary)!==regionOf(s.primary))return Infinity
 const separation=velocity?c.u.clone().sub(s.u):c.p.clone().sub(s.p)
 if(c.primary!==s.primary){
  const first=e.get(c.primary),second=e.get(s.primary)
  separation.add(velocity?first.v:first.p).sub(velocity?second.v:second.p)
 }
 return separation.length()
}
export function carrierStepLimit(c:Craft){
 return Math.max(.002,.004*Math.sqrt(c.p.length()**3/B[c.primary].mu))
}
// Share the same time boundaries as the piloted craft. The carrier keeps
// its inertial attitude and receives the same gravity and tidal terms.
export function coastCarrier(c:Craft,e:Ephemeris,dt:number,startAcceleration:V){
 c.updateDriveHeat(dt)
 c.u.addScaledVector(startAcceleration,dt*.5)
 c.p.addScaledVector(c.u,dt)
 c.u.addScaledVector(e.gravity(c.primary,c.p,c.u),dt*.5)
 c.rebase(e)
 const b=B[c.primary],r=c.p.length()
 if(isCompact(c.primary)&&hullTide(b.mu,r,c.spec.length)>9*G0){
  c.destroyed='Carrier lost to tidal forces at '+b.name
  return
 }
 const hull=c.spec.gearHeight
 if(r<b.r+Math.max(46000,b.atmos+hull)){
  const d=instruments(c,e)
  if(d.height<=0||d.b.atmos&&d.alt<d.b.atmos+hull)c.destroyed='Carrier lost at '+b.name
 }
}

// Propagate an independent copy to the instant the dimensional jump crosses.
// This target follows the actual carrier orbit, including local tides.
function predictCarrier(carrier:Craft,ephemeris:Ephemeris,seconds:number){
 const e=new Ephemeris(),c=new Craft(carrier.vehicle)
 e.restore(ephemeris.snapshot())
 c.place(carrier.primary,carrier.p,carrier.u,carrier.q)
 const end=e.time+seconds
 while(e.time<end-1e-8){
  const step=Math.min(end-e.time,.125,carrierStepLimit(c))
  const a=e.gravity(c.primary,c.p,c.u)
  e.at(e.time+step)
  coastCarrier(c,e,step,a)
  if(c.destroyed||c.primary!==carrier.primary)return
 }
 return {c,e}
}
// Only the two coast arcs are physical. A map jump may pass from one
// side of Galactica to the other, but cannot emerge inside the hull.
export function unsafeCarrierArrival(carrier:Craft,e:Ephemeris,jump:Jump,vehicle:VehicleId='pl01'){
 if(carrier.primary!==jump.frame)return false
 const predicted=predictCarrier(carrier,e,JUNCTION)
 if(!predicted)return false
 const lander=new Craft(vehicle),{p,u,q}=jump.arrival
 lander.place(jump.frame,p,u,q)
 return collisionIn(predicted.c,lander,jump.duration-JUNCTION)!==undefined
}
export function rendezvousPoint(carrier:Craft,ephemeris:Ephemeris,seconds:number){
 const predicted=predictCarrier(carrier,ephemeris,seconds)
 if(!predicted)return
 const {c,e}=predicted
 if(unsafeDeployment(c,instruments(c,e)))return
 const p=portPosition(c).addScaledVector(right(c.q),30)
 if(e.nearest(p.clone().add(e.get(c.primary).p),c.primary)!==c.primary)return
 return {p,u:c.u,q:c.q,rendezvous:true}
}
