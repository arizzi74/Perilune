import {avionicsDown} from '../expedition/survival'
import type {Flight} from './flight'
import {Guidance} from './guidance'
import {clamp,v,type V} from './math'
import {elements} from './orbit'
import type {Craft,Thrust} from './ship'
import type {Instruments} from './telemetry'
import {isCompact,luminous,type Id} from './world'

// Seconds to ignition, and signed m/s in the primary-relative RTN frame.
// T is perpendicular to R, even when velocity has a radial component.
// https://ntrs.nasa.gov/api/citations/19930005605/downloads/19930005605.pdf#page=22
export type BurnOrder={delay:number,radial:number,along:number,normal:number}
type Phase='coast'|'align'|'burn'|'complete'|'failed'|'cancelled'
const size=(o:BurnOrder)=>Math.hypot(o.radial,o.along,o.normal)
const aligned=1-2e-10
const speed=(dv:number)=>dv.toFixed(dv<10?2:dv<100?1:0)+' m/s'
const countdown=(t:number)=>t<60?Math.ceil(t)+' s':t<3600?Math.ceil(t/60)+' min':(t/3600).toFixed(1)+' h'
const radialTrack=(d:Instruments)=>!(d.tangential>Math.max(1e-6,d.speed*1e-8))
// A 40 m orbit at Dimorphos can have more clearance in time than a
// 400 km orbit at Earth. Bound travel including rotation and free fall.
const clearanceTime=(d:Instruments)=>d.height/(d.speed+Math.abs(d.b.spin)*d.b.r+Math.sqrt(2*d.gravity*d.height))
export function burnDelayLimit(f:Flight){
 return Math.min(86400,elements(f.d.b,f.s.p,f.s.u).period)
}
function unavailable(s:Craft,d:Instruments){
 if(s.destroyed)return 'Restart the flight before planning a burn.'
 if(s.station)return 'Leave the docking approach before planning a burn.'
 if(s.rescue)return 'Complete or end the rescue before planning a burn.'
 if(s.sortie?.transfer||s.sortie?.phase==='stack')return 'Finish separation or orbital phasing first.'
 if(s.onGround||s.chuteStage||d.height<=0||d.alt<d.b.atmos)return 'Plan a burn in space, above the atmosphere.'
 if(luminous(d.id)||isCompact(d.id))return 'Plan a local burn around a planet, moon or asteroid.'
 if(avionicsDown(s))return 'Restore power and avionics to enable guidance.'
 if(s.services?.enabled&&s.services.danger>0)return 'Stabilize crew systems before burning.'
 if(!s.prop)return 'No propellant remaining.'
 if(!(s.available>0))return 'Restore engine thrust before burning.'
 return ''
}
export function validateBurn(f:Flight,o:BurnOrder):string{
 const {s,d}=f
 if(!o||![o.delay,o.radial,o.along,o.normal].every(Number.isFinite))return 'Enter a finite number in every field.'
 if(f.viperLaunchProgress!==undefined)return 'Wait for catapult release before planning a burn.'
 if(f.jump||f.plunge||f.tesseract||f.lap)return 'Return to orbital flight before planning a burn.'
 const why=unavailable(s,d)
 if(why)return why
 if(f.ap||f.viperReturning||s.throttle||f.axes.lengthSq()||f.translation.lengthSq())return 'Cut thrust and disengage guidance first.'
 if(radialTrack(d))return 'A radial trajectory has no stable orbital plane.'
 const limit=burnDelayLimit(f)
 if(!(o.delay>=0&&o.delay<=limit))return 'Choose a delay from 0 to '+Math.floor(limit)+' s.'
 const dv=size(o)
 if(dv<.01)return 'Request at least 0.01 m/s of Δv.'
 if(!(dv<=s.deltaV))return 'Insufficient propellant for this burn.'
 return ''
}
export function startBurn(f:Flight,order:BurnOrder):string{
 const why=validateBurn(f,order)
 if(why)return why
 const g=new Guidance('orbit',f.s.primary as Id,f.d.alt)
 const plan=g.burnPlan=new BurnPlan(f,order)
 f.cancel(true)
 g.stage='coast';g.autoRate=plan.rate;g.status=plan.status
 f.guidance=g;f.paused=false;f.result='';f.lastStatus=''
 f.note('Maneuver armed · '+speed(plan.total),'good')
 return ''
}

// Keep this object as a receipt after Flight releases guidance. The worker
// and the live flight use exactly the same finite pulses and cutoff states.
export class BurnPlan{
 phase:Phase='align'
 error=''
 status=''
 rate=1
 readonly order:Readonly<BurnOrder>
 readonly total:number
 readonly start:number
 ignition=NaN
 cutoff=NaN
 ignitionP?:V
 ignitionU?:V
 cutoffP?:V
 cutoffU?:V
 delivered=0
 remaining:number
 private readonly primary:Id
 private readonly alignTime:number
 private readonly due:number
 private axis=v()
 private up=v()
 private lastPulse=0
 constructor(f:Flight,o:BurnOrder){
  this.order={...o};this.primary=f.s.primary as Id
  this.total=this.remaining=size(o)
  this.start=f.time;this.due=this.start+o.delay
  this.alignTime=Math.PI/f.s.spec.slew+4
  this.pending(o.delay)
 }
 private pending(wait:number){
  this.phase=wait>this.alignTime?'coast':'align'
  this.rate=clamp(wait*.55,4,30000)
  this.status=wait>.05?'Ignition in '+countdown(wait)+' · '+speed(this.total):'Aligning · '+speed(this.total)
 }
 stop(reason=''){
  if(this.phase==='complete'||this.phase==='failed'||this.phase==='cancelled')return
  this.phase=reason?'failed':'cancelled'
  this.error=reason;this.status=reason||'Burn cancelled'
 }
 private target(d:Instruments){
  const {radial,along,normal}=this.order
  return this.axis.copy(d.n).multiplyScalar(radial).addScaledVector(d.pro,along).addScaledVector(d.normal,normal).normalize()
 }
 // At full thrust the acceleration rises as the propellant drains. Once
 // the vehicle reaches its acceleration limit the force falls with mass.
 private duration(s:Craft){
  const a=s.available,cap=s.spec.accelLimit,e=s.exhaust
  const toLimit=e*Math.log(cap/a)
  return this.remaining<=toLimit?-e*Math.expm1(-this.remaining/e)/a:
   e*(1/a-1/cap)+(this.remaining-toLimit)/cap
 }
 private pulse(s:Craft,dt:number){
  const a=s.available,cap=s.spec.accelLimit,e=s.exhaust
  const toLimit=e*(1/a-1/cap)
  // Craft.impulseFor integrates constant force over one step. Use the
  // equivalent mean force if throttling starts partway through this step.
  const limit=dt<=toLimit?Infinity:e*Math.log(cap/a)+(dt-toLimit)*cap
  return Math.min(a,-e*Math.expm1(-Math.min(this.remaining,limit)/e)/dt)
 }
 slowOrbit(d:Instruments){
  return this.phase==='coast'&&!d.b.atmos&&d.height<2000&&clearanceTime(d)>60
 }
 // Land exactly on the requested ignition epoch, including at high warp.
 // The last step is shortened to the remaining rocket-equation impulse.
 maxStep(s:Craft,d:Instruments,time:number){
  const wait=this.due-time
  const coast=clamp(.003*Math.sqrt(d.r**3/d.b.mu),.01,60)
  const approach=d.height<70?.025:Infinity
  if(wait>this.alignTime+.001)return Math.min(wait-this.alignTime,coast,this.slowOrbit(d)?.04*clearanceTime(d):approach)
  if(wait>1e-6)return Math.min(.09,wait,approach)
  const duration=this.duration(s)
  // A tiny requested impulse may last microseconds. The attitude servo
  // still needs ordinary steps until the engine is aligned.
  if(duration<.06&&this.phase!=='burn'&&this.target(d).dot(s.forward)<aligned)return Math.min(.06,approach)
  return Math.max(.00001,Math.min(this.phase==='burn'?clamp(duration*.008,.06,.65):.06,duration,approach))
 }
 direct(s:Craft,d:Instruments,time:number,dt:number):Thrust{
  const halt=(message:string)=>{this.stop(message);return {dir:s.forward,up:d.n,acc:0}}
  if(d.id!==this.primary)return halt('Burn stopped · Left the original sphere of influence.')
  const why=unavailable(s,d)
  if(why)return halt(why)
  if(this.phase!=='burn'){
   if(radialTrack(d))return halt('The orbital plane is undefined.')
   if(s.deltaV<this.total)return halt('Insufficient propellant at ignition.')
   const wait=this.due-time
   if(wait< -this.alignTime)return halt('Unable to align for the maneuver.')
   this.pending(wait)
   const aim=this.target(d)
   // A radial maneuver needs a roll reference independent of its own axis.
   this.up.copy(Math.abs(this.order.radial)>.8*this.total?d.pro:d.n)
   if(wait>1e-6||s.forward.dot(aim)<aligned){
    // Track the rotating frame through the slew servo's first-order lag.
    // At ignition the requested vector is recomputed from actual telemetry.
    const lead=d.tangential/d.r*dt/(-Math.expm1(-5*dt))
    return {dir:aim.applyAxisAngle(d.normal,lead),up:this.up.applyAxisAngle(d.normal,lead),acc:0}
   }
   this.phase='burn';this.ignition=this.lastPulse=time
   this.ignitionP=s.p.clone();this.ignitionU=s.u.clone()
  }
  if(time-this.lastPulse>this.alignTime)return halt('Burn stopped · Lost thrust alignment.')
  const duration=this.duration(s)
  this.rate=clamp(duration/10,2,160)
  this.status='Burn · '+speed(this.remaining)+' · '+countdown(duration)
  return {dir:this.axis,up:this.up,acc:this.pulse(s,dt)}
 }
 // Count the actual rocket-equation impulse along the fixed inertial axis.
 // Gravity and tides continue to change velocity through Flight.step.
 afterStep(s:Craft,time:number,dv:number){
  if(s.primary!==this.primary){this.stop('Burn stopped · Left the original sphere of influence.');return}
  if(!dv)return
  this.lastPulse=time;this.delivered+=dv
  this.remaining=Math.max(0,this.total-this.delivered)
  if(this.remaining>1e-8)return
  this.cutoff=time;this.cutoffP=s.p.clone();this.cutoffU=s.u.clone()
  this.phase='complete';this.status='Burn complete · '+speed(this.delivered)
 }
}
