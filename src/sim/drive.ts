import {LIGHT,clamp,smooth} from './math'
import {B,isCompact,regionOf,systems,type Ephemeris,type Key} from './world'
import {hasDedicatedDrive, type VehicleId} from './vehicles'
import {terrainHeightAllowance} from './terrain'
import {stellarRange} from './stellar-frame'
import {isContact} from '../expedition/deep/model'
import type {Craft} from './ship'
import {driveMultiples,validDriveLevel} from '../shared/drive-ranges.mjs'
export {driveMarks} from '../shared/drive-ranges.mjs'

// Local field translation is separate from the point-to-point jump. These are
// game limits for the field, in m/s, never additions to inertial velocity.
export const driveLimits=Object.freeze(driveMultiples.map((c:number,i:number)=>i===1?25_000:c*LIGHT))
export const validDrive=(id:VehicleId,level:number)=>validDriveLevel(level)&&(!level||hasDedicatedDrive(id))
// Map measured speed across five orders of magnitude to the high-range
// light and engine effects. A preset on standby emits neither.
export const fieldSurge=(speed:number)=>speed>10*LIGHT?clamp(Math.log10(speed/(10*LIGHT))/5):0
export function driveName(id:VehicleId,level:number){
 return id==='enterprise'?(level?'Warp':'Impulse'):(level?'Alcubierre':'Trim')
}
// A compact object's navigation chart reaches much farther than its
// exclusion zone. Keep the standard close orbits inside a common swept
// radius, while allowing transit to outer planets in the same chart.
export const innerExclusion=(id:Key)=>id==='miller'||id==='mann'
export function fieldLock(s:Craft){
 if(s.deep)return isContact(s.deep.id)?'Choir airspace':''
 return innerExclusion(s.primary)||isCompact(s.primary)&&s.p.length()<=fieldRadius(s,s.primary)?'Compact object':''
}
// Thermal regulation limits coil power even in completely empty space.
export const fieldHeat=(level:number,power:number)=>(.52+.3*Math.min(level,4))*power**2
const regulated=(heat:number)=>1-.68*smooth(heat,.72,1)
const supply=(s:Craft)=>s.services?.enabled?(s.services.battery>0?s.services.health[0]:0):1
function fieldPower(s:Craft){
 return s.throttle*supply(s)*regulated(s.driveHeat)
}
// Full-throttle cruise away from a proximity limit. At equilibrium the
// regulated power must produce exactly the heat that regulates it.
export function sustainedFieldPower(s:Craft,level:number){
 const available=supply(s)
 let low=0,high=available
 for(let i=0;i<32;i++){
  const power=(low+high)*.5
  if(power<available*regulated(fieldHeat(level,power)))low=power
  else high=power
 }
 return high
}
export function rampingField(s:Craft){
 return !s.deep&&s.fieldLevel>4&&s.fieldSpeed<driveLimits[s.fieldLevel]*fieldPower(s)
}
export function fieldRadius(s:Craft,id:Key){
 const b=B[id],margin=id==='sun'?5.1e7:isCompact(id)?Math.max(b.r*2,b.orbit*1.1):Math.min(25_000,b.r*.04)
 // An elongated asteroid can extend well outside its mean radius. Keep
 // its terrain inside the swept sphere even before a primary change.
 const clearance=Math.max(b.atmos+margin,terrainHeightAllowance(id)+Math.min(margin,1000))
 return Math.max(b.r,b.b)+clearance+s.spec.gearHeight
}
export function fieldLimit(s:Craft,e:Ephemeris,dt=.033,dir=s.forward,maxSpeed=Infinity){
 return ceiling(s,e,dt,dir,maxSpeed,fieldPower(s))
}
function ceiling(s:Craft,e:Ephemeris,dt:number,dir:typeof s.forward,maxSpeed:number,power:number){
 if(!s.fieldLevel||!validDrive(s.vehicle,s.fieldLevel)||fieldLock(s))return 0
 const requested=maxSpeed>0?Math.min(maxSpeed,driveLimits[s.fieldLevel]*power):0
 if(s.deep||!requested)return requested
 // Let the bubble expand rapidly on a clear heading. Exponential growth
 // per simulated second gives the same outward ramp at 30 and 120 fps.
 const center=e.get(s.primary),boost=s.fieldLevel>4
 const growth=boost?32:s.fieldLevel===4?15:6
 const escape=dt>0?Math.expm1(dt*growth)/dt:growth
 let limit=requested
 function allow(id:Key){
  const body=e.get(id)
  const x=(body.p.x-center.p.x)-s.p.x,y=(body.p.y-center.p.y)-s.p.y,z=(body.p.z-center.p.z)-s.p.z
  const radius=fieldRadius(s,id)
  const range=Math.hypot(x,y,z),gap=range-radius
  if(gap<=0){limit=0;return}
  const vx=s.u.x+(center.v.x-body.v.x),vy=s.u.y+(center.v.y-body.v.y),vz=s.u.z+(center.v.z-body.v.z)
  const drift2=vx*vx+vy*vy+vz*vz
  // Near a small, fast-moving body, inertial drift alone can carry the
  // ship past closest approach within a single substep. Keep the extra
  // displacement inside the clearance of that entire coasting segment.
  if(drift2*dt*dt>.25*gap*gap){
   const time=clamp((x*vx+y*vy+z*vz)/drift2,0,dt)
   const space=Math.hypot(x-vx*time,y-vy*time,z-vz*time)-radius
   limit=Math.min(limit,.85*Math.max(0,space)/dt)
  }
  const approach=Math.min(1.5,.4/dt)
  if(limit<=approach*gap)return
  if(!boost&&gap<25_000){limit=Math.min(limit,approach*gap);return}
  const miss=Math.hypot(y*dir.z-z*dir.y,z*dir.x-x*dir.z,x*dir.y-y*dir.x)
  // A moon many radii off course shouldn't pull the field back down as
  // we pass. Keep the full ramp inside two radii of the flight line.
  let rate=escape*Math.max(1,miss/(2*radius))**2
  if(dir.x*x+dir.y*y+dir.z*z>0){
   // Sweep the entire ray against each body's clearance sphere, including
   // moons belonging to other primaries. Inflate for relative motion in
   // this step. The cross product stays useful even light-years away when
   // subtracting two squared ranges would erase the body's whole disk.
   const drift=Math.sqrt(drift2)*dt
   if(miss<=radius+drift+16*Number.EPSILON*range){
    // At most 40% of the remaining gap per integration step on a
    // collision course, tapering to the original fine approach control.
    rate=boost?1.5+10.5*smooth(gap,25_000,Math.max(250_000,radius*.25)):1.5
    rate=Math.min(rate,.4/dt)
   }
  }
  limit=Math.min(limit,rate*gap)
 }
 const system=systems[regionOf(s.primary)]
 if(system.focus==='sun')allow('sun')
 for(const id of system.members)allow(id)
 if(dt>0&&limit>0){
  const distance=limit*dt
  const reach=stellarRange(s.primary,s.absolute(e),dir,distance)
  if(reach<distance)limit=reach/dt
 }
 return Math.max(0,limit)
}
export function fieldStep(s:Craft,e:Ephemeris,dt:number,dir=s.forward,maxSpeed=Infinity){
 // At high time acceleration a cruise step can span an entire thermal
 // time constant. Sweep once for the cold drive, then integrate the
 // regulator more finely without exceeding that same safe distance.
 const n=Math.max(1,Math.ceil(dt/2)),h=dt/n
 const limit=ceiling(s,e,dt,dir,maxSpeed,n>1?s.throttle*supply(s):fieldPower(s))
 let distance=0
 for(let i=0;i<n;i++){
  const power=fieldPower(s),demand=power*driveLimits[s.fieldLevel]
  const speed=limit>0?Math.min(limit,demand):0
  s.fieldSpeed=speed
  // Coils remain biased even when proximity restricts translation.
  s.burn=speed>0?clamp(power*Math.pow(speed/demand,.125)):0
  s.updateDriveHeat(h,s.burn)
  distance+=speed*h
 }
 return distance
}
