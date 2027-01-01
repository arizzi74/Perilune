import {V,v,Q,G0,clamp,orient,forward,delta} from './math'
import {VehicleId,vehicles,ascentStage,hasDedicatedDrive,isDuneVehicle} from './vehicles'
import type {SortieState,DescentSite} from '../expedition/fleet/sortie'
import type {Habitat} from '../expedition/survival'
import type {StationState} from '../expedition/fleet/orbit'
import type {DeepState} from '../expedition/deep/model'
import type {RescueManifest,RescueState} from '../expedition/fleet/rescue'
import {B,circular,Ephemeris,Id,Key,radius,regionOf,systems,farVector,isCompact} from './world'
import {mapRegion} from './stellar-frame'
import {fieldHeat} from './drive'
const standard=vehicles.pl01
export const DRY=standard.dry,PROPELLANT=standard.propellant,ISP=standard.isp,EXHAUST=ISP*G0,THRUST=standard.thrust
// Nominal moments per kg for a 20 m fuselage and twin outboard engine pods.
// Translational jets are fed from the propellant budget at lower efficiency.
export const INERTIA=standard.inertia
export const RCS_FORCE=standard.rcs,RCS_EXHAUST=standard.rcsIsp*G0
export const GEAR_HEIGHT=standard.gearHeight,FLOAT_HEIGHT=standard.floatHeight
export const rates=[1,5,20,100,500,2000,10000,50000]
export type Attitude='hold'|'free'|'prograde'|'retrograde'|'target'|'radial'|'normal'|'antinormal'|'nadir'
export type Thrust={dir:V,up:V,acc:number}
// The flight quaternion follows the direction of thrust. As the legs
// deploy, the suspensor lattice takes over from the axial thrusters.
// Afloat, the feet retract but the hull stays level on its keel.
export function hullAttitude(s:Craft){
 const pose=s.q.clone()
 if(isDuneVehicle(s.vehicle))pose.multiply(new Q().setFromAxisAngle(v(1),-Math.PI*.5*(s.onGround?1:s.gear)))
 return pose
}
export class Craft{
 deep?:DeepState
 services?:Habitat
 station?:StationState
 rescue?:RescueState
 rescued?:RescueManifest
 sortie?:SortieState
 descent?:DescentSite
 primary:Key='earth'
 p=v()
 u=v()
 q=new Q()
 omega=v()
 prop:number
 // The carrier loses the mass of a detached craft until recovery.
 payloadDelta=0
 offloaded=0
 constructor(public vehicle:VehicleId='pl01'){
  this.prop=this.spec.propellant
  if(vehicle==='asterion')this.fieldLevel=1
 }
 get spec(){return this.vehicle==='eagle'&&this.descent?ascentStage:vehicles[this.vehicle]}
 get dryMass(){return this.spec.dry+this.payloadDelta}
 get exhaust(){return this.spec.isp*G0}
 control:Attitude='prograde'
 throttle=0
 burn=0
 driveHeat=0
 fieldLevel=0
 fieldSpeed=0
 peakHeat=0
 heat=0
 skin=290
 ablation=0
 load=0
 peakG=0
 chute=0
 chuteStage=0
 pilotTime=0
 windPhase=0
 chutesSpent=false
 deployChutes(){
  if(this.vehicle!=='pl01'||this.chutesSpent||this.chuteStage)return
  this.shieldOpen=false;this.chuteStage=1;this.pilotTime=0
 }
 releaseChutes(){
  if(this.chuteStage)this.chutesSpent=true
  this.chuteStage=0;this.chute=0;this.pilotTime=0
 }
 gear=0
 gearDown=false
 shield=0
 shieldOpen=false
 onGround=false
 destroyed=''
 impulse=0
 get mass(){return this.dryMass+this.prop}
 get available(){
  const capacity=this.services?.enabled?this.services.health[0]*(this.services.battery>0?1:0):1
  const thermal=this.vehicle==='aurora'?1-.56*clamp((this.driveHeat-.65)/.35):1
  return this.prop>0?Math.min(this.spec.thrust*capacity*thermal/this.mass,this.spec.accelLimit):0
 }
 get deltaV(){return Math.log(this.mass/this.dryMass)*this.exhaust}
 place(id:Key,pos:V,speed:V,orientation?:Q){
  this.deep=undefined
  if(isCompact(id))this.fieldLevel=0
  this.windPhase=0
  this.primary=id;this.p.copy(pos);this.u.copy(speed);this.q.copy(orientation||orient(speed,pos))
  this.omega.set(0,0,0);this.control='prograde';this.throttle=0;this.burn=0;this.fieldSpeed=0
  this.onGround=false;this.destroyed=''
 }
 get forward(){return forward(this.q)}
 absolute(e:Ephemeris){return this.p.clone().add(e.get(this.primary).p)}
 relative(e:Ephemeris,to:Key,time=e.time){
  const target=time===e.time?e.get(to):e.predict(to,time)
  const local=delta(target.p,e.get(this.primary).p)
  // Cancel the chart-scale translation before adding the local ephemeris.
  return regionOf(to)===regionOf(this.primary)?local.sub(this.p):farVector(to,this.primary).sub(this.p).add(local)
 }
 relativeVelocity(e:Ephemeris,to:Key,time=e.time){
  const target=time===e.time?e.get(to):e.predict(to,time)
  return delta(target.v,e.get(this.primary).v).sub(this.u)
 }
 rebase(e:Ephemeris){
  const local=this.absolute(e)
  const region=mapRegion(this.primary,local)
  const crossed=region!==regionOf(this.primary)
  if(crossed){
   // The chart origins are fixed in the same inertial axes. Translate the
   // position once. Only the velocity of the moving primary changes.
   this.p.sub(farVector(systems[region].focus,this.primary))
   local.copy(this.p).add(e.get(this.primary).p)
  }
  const k=e.nearest(local,crossed?systems[region].focus:this.primary)
  if(k===this.primary)return
  const old=e.get(this.primary),next=e.get(k)
  this.p.add(delta(old.p,next.p));this.u.add(delta(old.v,next.v))
  this.primary=k
 }
 // Body axes torques in manual mode. Servo slews are rate-limited.
 orient(dt:number,axes:V,lock?:Q,jetDemand?:V){
  const {inertia,arm,rollArm,angularAccel,maxRate,slew,rcsIsp,rcs}=this.spec
  const viper=this.vehicle==='viper'
  jetDemand?.setScalar(0)
  if(dt<=0)return
  if(this.services?.enabled&&(this.services.health[3]<.25||this.services.battery<=0))lock=undefined
  if(lock&&!viper){
   const angle=this.q.angleTo(lock)
   this.q.rotateTowards(lock,Math.min(slew*dt,angle*(1-Math.exp(-dt*5))))
   this.omega.set(0,0,0)
   return
  }
  const rcsExhaust=rcsIsp*G0
  const turning=axes.lengthSq()>0
  if(this.prop>0&&(lock||turning||this.control!=='free'&&this.omega.lengthSq()>1e-10)){
   let change:V
   if(viper){
    // Both steering and dampers apply a real jet couple. No attitude lock
    // can slew the fighter without thrust or snap an existing rate to zero.
    const limit=v(arm,arm,rollArm).divide(inertia).multiplyScalar(dt*rcs/this.mass)
    let desired=axes.clone().clampScalar(-1,1).multiplyScalar(maxRate)
    if(lock){
     const error=this.q.clone().invert().multiply(lock)
     const axis=v(error.x,error.y,error.z).multiplyScalar(error.w<0?-1:1)
     const angle=2*Math.atan2(axis.length(),Math.abs(error.w))
     // Match the tracking lag used in the guidance lead, within the
     // physical torque budget, across both short and long timesteps.
     desired=axis.setLength(Math.min(slew,-Math.expm1(-5*dt)*angle/dt))
    }else if(this.control==='free')desired=this.omega.clone().add(axes.clone().clampScalar(-1,1).multiply(limit)).clampScalar(-maxRate,maxRate)
    change=desired.sub(this.omega).clamp(limit.clone().negate(),limit)
    jetDemand?.copy(change).divide(limit)
   }else{
    const command=this.omega.clone().addScaledVector(axes,dt*angularAccel)
    if(this.control!=='free')command.multiplyScalar(Math.exp(-dt*(turning?2.45:5.7)))
    change=command.clampLength(0,maxRate).sub(this.omega)
    jetDemand?.copy(change).multiplyScalar(1/(dt*angularAccel))
   }
   const angularImpulse=change.clone().multiply(inertia)
   const equivalent=(Math.abs(angularImpulse.x)+Math.abs(angularImpulse.y))/arm+Math.abs(angularImpulse.z)/rollArm
   const needed=this.mass*(-Math.expm1(-equivalent/rcsExhaust))
   const fraction=needed>0?Math.min(1,this.prop/needed):1
   jetDemand?.multiplyScalar(fraction)
   this.omega.addScaledVector(change,fraction)
   this.prop=Math.max(0,this.prop-needed*fraction)
  }
  if(this.omega.lengthSq()<1e-10){this.omega.setScalar(0);return}
  // Torque-free rigid-body drift. Advance around the midpoint angular velocity,
  // then carry the same inertial angular momentum into the new body basis.
  const momentum=this.omega.clone().multiply(inertia)
  const derivative=v().crossVectors(momentum,this.omega).divide(inertia)
  const mid=this.omega.clone().addScaledVector(derivative,.5*dt)
  const speed=mid.length(),rotation=new Q().setFromAxisAngle(mid.divideScalar(speed),dt*speed)
  this.q.multiply(rotation).normalize()
  this.omega.copy(momentum).applyQuaternion(rotation.invert()).divide(inertia)
 }
 translate(command:V,dt:number){
  if(this.vehicle==='viper')command=command.clone().clampScalar(-1,1)
  const axes=command.manhattanLength()
  if(!axes||!this.prop)return v()
  const exhaust=this.spec.rcsIsp*G0
  const dm=Math.min(this.prop,axes*this.spec.rcs*dt/exhaust)
  const dv=exhaust*Math.log(this.mass/(this.mass-dm))/axes
  this.prop-=dm
  return command.clone().multiplyScalar(dv).applyQuaternion(this.q)
 }
 updateDriveHeat(dt:number,power=0){
  const field=hasDedicatedDrive(this.vehicle)
  if(dt<=0||!field&&this.vehicle!=='aurora')return
  // The long-range windings share the full 10 c power stage. A cold
  // coil can sustain a one-light-year sprint at the highest setting.
  const equilibrium=field?(this.fieldSpeed?fieldHeat(this.fieldLevel,power):0):2.1*power**2
  this.driveHeat=clamp(equilibrium+(this.driveHeat-equilibrium)*Math.exp(-dt/(field?58:155)))
 }
 // Return delta v actually delivered over this step, including propellant exhaustion.
 impulseFor(acc:number,dt:number){
  this.fieldSpeed=0
  const force=this.mass*clamp(acc,0,this.available)
  const exhaust=this.exhaust
  const dm=Math.min(this.prop,dt*force/exhaust)
  const dv=exhaust*Math.log(this.mass/(this.mass-dm))
  this.burn=dm*exhaust/(dt*this.spec.thrust)
  this.updateDriveHeat(dt,this.burn)
  this.prop-=dm;this.impulse+=dv
  return dv
 }
}
