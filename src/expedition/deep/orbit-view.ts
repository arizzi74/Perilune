import {clamp,cross,tangent,v,type V} from '../../sim/math'
import {galaxyAddress,isGalaxyPlanet} from '../galaxy/ids'
import {systemAt} from '../galaxy/model'
import {lightYear,toInertial} from '../galaxy/spatial'
import {externalHost} from './systems'

// Keep the sight lines in the same inertial frames as the host sky. A
// nearby landmark gives two systems an off-centre view across their disks.
const landmarks:Record<string,readonly [number,number,number]>={
 triangulum:[.065,.009,.112],
 lmc:[.325,.004,-.193],
 whirlpool:[-.815,.076,.538],
}
// Rotate the parking plane around the sight line to keep the limb near
// the sunlit side at the chart epoch, without turning away from the host.
const arrivalRoll:Record<string,number>={whirlpool:1.12,centaurus:.30,sombrero:.21,m87:-.24}
type HostSightline={direction:V,roll:number}
const sightings=new Map<number,HostSightline>()
export function hostSightline(id:string):HostSightline|undefined{
 if(!isGalaxyPlanet(id))return
 const address=galaxyAddress(id)!
 const cached=sightings.get(address)
 if(cached)return cached
 const host=externalHost(address)
 if(!host)return
 const point=host.center.clone(),feature=landmarks[host.id]
 if(feature){
  const axis=host.axis
  const east=cross(Math.abs(axis.y)<.96?v(0,1):v(1),axis).normalize()
  const north=cross(east,axis)
  point.addScaledVector(east,feature[0]*host.radius).addScaledVector(axis,feature[1]*host.radius)
   .addScaledVector(north,feature[2]*host.radius)
 }
 const direction=point.sub(toInertial(systemAt(address).pos).divideScalar(lightYear)).normalize()
 const sight={direction,roll:arrivalRoll[host.id]??0}
 sightings.set(address,sight)
 return sight
}

export function orbitalLimb(radius:number,distance:number,atmosphere:number,giant:boolean){
 const opticalRadius=radius+atmosphere*(giant?.32:.14)
 return Math.acos(clamp(opticalRadius/distance))
}

export function hostParkingFrame({direction,roll}:HostSightline,limb:number){
 const north=tangent(v(0,1),direction).applyAxisAngle(direction,roll)
 const bearing=cross(direction,north)
 const elevation=clamp(limb*.64,.112,.244)-limb
 const radial=north.multiplyScalar(Math.cos(elevation)).addScaledVector(direction,Math.sin(elevation))
 const velocity=tangent(bearing.addScaledVector(direction,.26),radial)
 return {radial,velocity}
}
