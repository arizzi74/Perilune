import {v,clamp,cross,tangent,TAU} from './math'
import {Craft,Thrust} from './ship'
import {Instruments} from './telemetry'

export const inclination=(d:Instruments)=>Math.acos(clamp(d.normal.dot(d.b.pole),-1,1))
export function planeCost(d:Instruments,goal:number){
 return 2*d.tangential*Math.sin(Math.abs(inclination(d)-goal)*.5)
}

// First moment of delivered impulse. The burn begins this long before the
// node so its velocity-weighted centre is close to the equatorial crossing.
// Account for falling mass and the vehicle's longitudinal acceleration cap.
function leadTime(speed:number,s:Craft){
 const cap=s.spec.accelLimit,initial=s.available
 if(initial>=cap||speed<.1)return speed/(2*initial)
 const change=Math.min(speed,s.exhaust*Math.log(cap/initial))
 const k=s.exhaust/initial,delta=-Math.expm1(-change/s.exhaust)
 const integral=k*(change-s.exhaust*delta)
 const coast=speed-change
 return (integral+coast*k*delta+coast*coast/(2*cap))/speed
}

export class PlaneTurn{
 status='Align for plane change'
 rate=3
 complete=false
 error=''
 burning=false
 coasting=true
 private sign=1
 private clock=0
 private progress=0
 private node=v()
 private noNode=false
 private expected=0
 private left=v()
 private last=0
 constructor(public goal:number,s:Craft,d:Instruments){
  const dv=planeCost(d,goal)
  if(dv>s.deltaV-1||!s.available){
   this.error='Plane change needs about '+(dv/1000).toFixed(2)+' km/s of Δv.'
   return
  }
  const lead=leadTime(dv,s),align=Math.max(16,Math.PI/s.spec.slew+4)
  const speed=d.tangential/d.r
  this.node.crossVectors(d.b.pole,d.normal)
  // Equatorial orbits intersect every possible node. Pick a point ahead
  // with enough time for the complete attitude slew and half of the burn.
  this.noNode=this.node.length()<.00033
  if(this.noNode){
   this.expected=lead+align
   this.node.copy(tangent(d.n,d.b.pole)).applyAxisAngle(d.normal,speed*this.expected)
  }else{
   this.node.normalize()
   let angle=Math.atan2(this.node.dot(d.pro),this.node.dot(d.n))
   if(angle<0)angle+=TAU
   if(angle>Math.PI){angle-=Math.PI;this.sign=-1}
   if(angle/speed<lead+align){angle+=Math.PI;this.sign*=-1}
   this.node.multiplyScalar(this.sign)
   this.expected=angle/speed
  }
 }
 direct(s:Craft,d:Instruments,dt:number):Thrust{
  const {n,normal,b,r,tangential}=d
  this.clock+=dt
  if(!this.burning){
   if(!this.noNode)this.node.crossVectors(b.pole,normal).normalize().multiplyScalar(this.sign)
   const ascending=cross(b.pole,this.node).normalize()
   const desired=ascending.multiplyScalar(Math.cos(this.goal)).addScaledVector(b.pole,this.sign*Math.sin(this.goal))
   const current=cross(normal,this.node).normalize()
   this.left.copy(desired).sub(current).multiplyScalar(tangential)
   const dv=this.left.length()
   if(dv>s.deltaV||!s.available){this.error='Insufficient propellant at the orbital node.';return {dir:d.pro,up:n,acc:0}}
   let angle=Math.atan2(this.node.dot(d.pro),this.node.dot(n))
   if(angle<-.1)angle+=TAU
   const sec=this.noNode?this.expected-this.clock:angle*r/tangential
   const remaining=sec-leadTime(dv,s)
   if(this.clock>this.expected*1.6+65)this.error='Orbital node missed.'
   this.rate=clamp(remaining*.38,3,20000)
   this.status=remaining>15?'Equator crossing in '+Math.round(sec)+' s':'Align for plane change'
   const aim=this.left.clone().normalize()
   if(remaining>0||aim.dot(s.forward)<.999997&&remaining> -4)return {dir:aim,up:n,acc:0}
   this.burning=true;this.coasting=false;this.last=s.impulse;this.progress=0
  }
  this.progress+=dt
  this.rate=8;this.status='Changing inclination'
  this.left.addScaledVector(s.forward,-(s.impulse-this.last))
  this.last=s.impulse
  const impulse=this.left.length()
  if(impulse<.002||!Number.isFinite(impulse)){
   this.complete=true
   if(!Number.isFinite(impulse))this.error='Invalid plane change.'
   return {dir:d.pro,up:n,acc:0}
  }
  if(this.progress>Math.max(610,s.spec.propellant*s.exhaust/s.spec.thrust+90))this.error='Plane change timed out.'
  const aim=this.left.clone().normalize()
  const force=-s.exhaust*Math.expm1(-impulse/s.exhaust)/dt
  return {dir:aim,up:n,acc:s.forward.dot(aim)>.999997?Math.min(s.available,force):0}
 }
}

