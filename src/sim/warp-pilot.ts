import {driveLimits,fieldLock,fieldRadius,innerExclusion,validDrive} from './drive'
import {B,circular,isCompact,regionOf,systems,type Ephemeris,type Id,type Key} from './world'
import type {Craft,Thrust} from './ship'
import {clamp,cross,delta,RAD,smooth,tangent,v,type V} from './math'
import {slot,tidalParking} from './warp'
import type {Instruments} from './telemetry'

export const warpLevel=(s:Craft)=>s.fieldLevel>=2?s.fieldLevel:driveLimits.length-1
export function warpConstraint(s:Craft,id:Id,altitude:number,level:number){
 if(!level||!validDrive(s.vehicle,level))return 'Continuous warp requires Asterion or Enterprise-D.'
 if(s.deep)return 'Use Jump to return to a stellar chart before engaging orbital warp.'
 if(fieldLock(s)||isCompact(id)||innerExclusion(id))return 'Use Jump inside a compact object’s field exclusion zone.'
 const min=fieldRadius(s,id)-B[id].r
 if(altitude<=min+10)return 'Warp needs an orbit above '+Math.ceil((min+10)/1000).toLocaleString('en-US')+' km at '+B[id].name+'.'
 if(!s.onGround&&s.p.length()<=fieldRadius(s,s.primary)+1)return 'Climb above the field clearance limit before engaging warp.'
 return ''
}

// The pilot steers a translating bubble, never calling a jump, placement or
// clock reset. Manual field steering carries the original inertial frame.
// Guided warp also eases the frame into the destination's orbital motion as
// the bubble closes. This frame match, like the field itself, is fictional.
export class WarpCruise{
 engaged=false
 complete=''
 error=''
 status='Aligning for warp'
 rate=8
 maxStep=.1
 range=Infinity
 private initialDistance=0
 get progress(){return this.complete?1:this.initialDistance?clamp(1-this.range/this.initialDistance):0}
 speedLimit=0
 readonly direction=v()
 private rendezvous?:{epoch:number,normal:V,axis:V,speed:number}
 private velocity=v()
 private elapsed=0
 private pace=0
 private closest=Infinity
 private lastProgress=0
 constructor(public target:Id,public altitude:number,public level:number,public inc?:number){}
 private get radius(){return B[this.target].r+this.altitude}
 private solution(s:Craft,e:Ephemeris,relative:V){
  const id=this.target,b=B[id],r=this.radius
  // Choose the near side once, then follow that orbit, including the
  // small body's special stable parking arc if one is needed.
  if(!this.rendezvous&&relative.length()<r*5&&regionOf(s.primary)===regionOf(id)){
   const parking=this.inc==null&&tidalParking(id,this.altitude)?slot(id,this.altitude,e,e.time):undefined
   const near=relative.clone().negate().normalize()
   const n=parking?parking.p.clone().normalize():this.inc==null&&b.b===b.r?near:tangent(near,b.pole)
   const tilt=this.inc??(id==='saturn'?17:id==='uranus'?26:0)
   const pro=parking?parking.u.clone().normalize():tangent(cross(b.pole,n),n).applyAxisAngle(n,tilt*RAD)
   this.rendezvous={normal:n,axis:cross(n,pro).normalize(),epoch:e.time,speed:parking?parking.u.length():circular(b,r)}
  }
  const goal=this.rendezvous
  this.velocity.setScalar(0)
  if(!goal)return relative
  const n=goal.normal.clone().applyAxisAngle(goal.axis,(e.time-goal.epoch)*goal.speed/r)
  this.velocity.crossVectors(goal.axis,n).multiplyScalar(goal.speed)
  return relative.addScaledVector(n,r)
 }
 // Turn onto a tangent when the direct path crosses a protected sphere.
 // Include moons and the star even outside their spheres of influence.
 // The independent field governor still checks every metre of each step.
 private steer(s:Craft,e:Ephemeris){
  const aim=this.direction,system=systems[regionOf(s.primary)],origin=e.get(s.primary).p
  const ray=v(),side=v()
  let closest=this.range
  const avoid=(id:Key)=>{
   ray.subVectors(e.get(id).p,origin).sub(s.p)
   const along=ray.dot(aim)
   if(along<=0||along>closest)return
   const floor=fieldRadius(s,id),distance=ray.length()
   // Aim around a fixed shoulder. A margin shrinking with the current
   // altitude would produce a tightening spiral at some frame rates.
   const margin=id===this.target?Math.min(floor*.12,(this.radius-floor)*.48):floor*.16
   const safe=floor+margin
   if(side.crossVectors(ray,aim).lengthSq()>=safe*safe)return
   closest=along
   ray.normalize()
   const turn=tangent(aim,ray)
   const inward=distance<=safe?-.24:Math.sqrt(Math.max(0,1-(safe/distance)**2))
   aim.copy(turn).multiplyScalar(Math.sqrt(1-inward*inward)).addScaledVector(ray,inward)
  }
  if(system.focus==='sun')avoid('sun')
  for(const id of system.members)avoid(id)
 }
 direct(s:Craft,d:Instruments,e:Ephemeris,dt:number):Thrust{
  this.elapsed+=dt
  const line=this.solution(s,e,s.relative(e,this.target))
  this.range=line.length()
  if(!this.initialDistance)this.initialDistance=this.range
  const positionTolerance=clamp(this.radius*2e-8,.08,4)
  const speedTolerance=clamp(this.velocity.length()*1e-5,.002,.25)
  const residual=delta(this.velocity,s.u)
  if(this.rendezvous&&s.primary===this.target&&this.range<positionTolerance&&residual.length()<speedTolerance){
   this.complete='Warp complete · '+B[this.target].name+' orbit'
   return {dir:s.forward,up:d.n,acc:0}
  }
  if(!s.services?.enabled||s.services.battery>0&&s.services.health[0]>.01){
   if(this.range<this.closest*.999){this.closest=this.range;this.lastProgress=this.elapsed}
   // Do not mistake winding around a planet or a prolonged departure
   // turn for a stalled drive.
   if(this.engaged&&this.elapsed-this.lastProgress>150+this.range/driveLimits[this.level]*.2)
    this.error='Unable to clear the flight path. Warp disengaged.'
  }else this.error='Field power unavailable.'
  this.direction.copy(line).normalize()
  if(!this.direction.lengthSq())this.direction.copy(s.forward)
  this.steer(s,e)
  if(!this.engaged&&s.forward.dot(this.direction)>.997){
   this.engaged=true
   this.lastProgress=this.elapsed
  }
  if(!this.engaged){
   if(this.elapsed>180)this.error='Cannot align for warp. Stabilize the ship first.'
   return {dir:this.direction,up:d.n,acc:0}
  }
  const limit=driveLimits[this.level],seconds=this.range/limit
  const close=!!this.rendezvous
  const away=s.p.length()/limit
  // Coarse integration only in empty space. A chart entry, a turn
  // around a planet, and the final velocity match all use fine steps.
  const approach=Math.min(away,seconds)
  this.maxStep=close?clamp(seconds*.01,1/60,.5):clamp(approach*.16,1/120,60)
  this.pace=Math.max(this.pace,seconds/14)
  this.rate=clamp(Math.min(this.pace,seconds*1.6,away*10,close?60:50000),1,50000)
  this.speedLimit=Math.min(limit,this.range*Math.min(.39/dt,close?3.5:9))
  this.status=close?'Warp · Matching orbit':'Warp · '+B[this.target].name
  s.throttle=1
  const facing=close&&this.velocity.lengthSq()?this.direction.clone().lerp(this.velocity.clone().normalize(),1-smooth(this.range/this.radius,0,.8)).normalize():this.direction
  return {dir:facing,up:d.n,acc:0}
 }
 // Change rest frames only while an actual field displacement is taking
 // place. Gravity is integrated normally on both sides of this step.
 match(s:Craft,e:Ephemeris,dt:number){
  if(!this.engaged||!s.fieldSpeed)return
  const gap=s.relativeVelocity(e,this.target)
  // At low presets the destination itself can be faster than the field.
  // Match bulk drift during cruise, then wind in the local orbital speed.
  if(!this.rendezvous&&this.range>Math.max(1e8,this.radius*20)&&driveLimits[this.level]>1e6)return
  if(this.rendezvous){
   const {axis,speed}=this.rendezvous
   gap.add(this.velocity.clone().applyAxisAngle(axis,dt*speed/this.radius))
  }
  const rate=this.rendezvous?2+7*(1-smooth(this.range/this.radius,.01,.9)):driveLimits[this.level]>1e6?6:.55
  s.u.addScaledVector(gap,-Math.expm1(-rate*dt))
 }
}
