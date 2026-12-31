import type {Craft,Thrust} from './ship'
import type {Ephemeris} from './world'
import type {Instruments} from './telemetry'
import {clamp,cross,delta,Q,TAU,v,type V} from './math'
import {elements,lambert} from './orbit'
import {approachZ,fromBore,frameVelocity,linerFrame,linerRadius,toBore,type PortId} from './heighliner'

// Rendezvous happens outside the planet-facing mouth. Approach the
// centreline from well clear of the hull and match a moving point 10 km
// ahead of the lip. The passage field has no role in the orbital transfer.
export const gateMission=(mode:string)=>mode==='heighliner'||mode==='gate-jump'
const outer=(id:PortId)=>clamp(linerRadius(id)*.008,75000,122000)
const opposite=new Q().setFromAxisAngle(v(0,1),Math.PI)
const station=(id:PortId,time:number)=>{
 const a=linerFrame(id,time),p=fromBore(a,v(0,0,outer(id)))
 return {p,u:frameVelocity(a,p),q:a.q}
}
// A jump inserts at the outer approach, with room for a powered closing
// manoeuvre. The normal jump coast runs on both sides of the junction.
export function gateInsertion(id:PortId,t:number,s:Craft){
 const point=station(id,t)
 const v0=Math.sqrt(.64*(s.spec.rcs/s.mass)*(outer(id)-approachZ))
 point.u.add(v(0,0,-v0).applyQuaternion(point.q))
 return point
}
type Arc={start:number,end:number,normal:V,cost:number,braking:number,aim:V}

// Predict departure slots on the current osculating ellipse. This cheap
// two-body prediction is used only for the search, never to move a ship.
function releases(s:Craft,d:Instruments){
 const o=elements(d.b,s.p,s.u)
 if(!Number.isFinite(o.period)||o.e>.92||o.param<=0)return
 const {e,a,normal,periDir,period}=o
 const offset=Math.atan2(Math.sqrt(1-e*e)*Math.sin(o.trueAnomaly),e+Math.cos(o.trueAnomaly))
 const mean=offset-e*Math.sin(offset)
 const side=cross(normal,periDir)
 const speed=Math.sqrt(d.b.mu/o.param)
 function state(wait:number){
  const m=mean+wait*TAU/period
  let E=m
  for(let k=0;k<8;k++)E-=(E-e*Math.sin(E)-m)/(1-e*Math.cos(E))
  const x=Math.cos(E)-e,y=Math.sqrt(1-e*e)*Math.sin(E),r=1-e*Math.cos(E)
  const p=periDir.clone().multiplyScalar(a*x).addScaledVector(side,a*y)
  const u=periDir.clone().multiplyScalar(-speed*y/r).addScaledVector(side,speed*(e+x/r))
  return {p,u}
 }
 return {period,state}
}

// Search both orbital phase and transfer time. Minimise manoeuvre cost
// including plane change at the arrival burn, rejecting arcs through
// atmosphere or solid ground. Centre the initial burn on the selected slot.
function intercept(s:Craft,d:Instruments,id:PortId,t:number):Arc|undefined{
 const orbit=releases(s,d)
 if(!orbit||s.available<=0)return
 const r=linerRadius(id)
 const H=Math.PI*Math.sqrt(((d.r+r)*.5)**3/d.b.mu)
 const gatePeriod=TAU*Math.sqrt(r**3/d.b.mu)
 const maxWait=Math.min(orbit.period*3.1,gatePeriod*.93)
 const step=orbit.period/32
 const near=Math.abs(d.r-r)/r<.28
 let best:Arc|undefined,score=Infinity
 const safety=d.b.r+Math.max(3000,d.b.atmos+3000)
 const slew=Math.PI/s.spec.slew+2
 const consider=(wait:number,flight:number)=>{
  if(wait<0||wait>maxWait||flight<H*.04||flight>H*1.6)return
  const dep=orbit.state(wait)
  const end=t+wait+flight
  const goal=station(id,end)
  const arc=lambert(dep.p,goal.p,flight,d.b.mu,d.normal)
  if(!arc)return
  const burn=arc.departure.sub(dep.u)
  const dv=burn.length(),brake=arc.arrival.distanceTo(goal.u)
  const cost=dv+brake
  const value=cost+(flight+wait)*.022*d.ve/orbit.period
  if(!Number.isFinite(value)||value>=score)return
  const seconds=s.exhaust*(-Math.expm1(-dv/s.exhaust))/s.available
  if(wait<seconds*.5+slew||seconds>flight*.6)return
  const out=dep.u.add(burn)
  const shape=elements(d.b,dep.p,out)
  if(!Number.isFinite(shape.pe)||shape.e>=1||shape.a*(1+shape.e)>=d.b.soi*.998)return
  const inbound=dep.p.dot(out)<0,leaving=goal.p.dot(arc.arrival)>0
  if((inbound||leaving)&&shape.param/(1+shape.e)<safety)return
  if(brake>s.available*flight*.53)return
  best={start:t+wait-seconds*.5,end,normal:shape.normal,cost,braking:brake,aim:burn.normalize()}
  score=value
 }
 for(let wait=step;wait<=maxWait;wait+=step){
  for(let k=near?2:10;k<=28;k++)consider(wait,H*k/21)
 }
 // Refine only around the best grid point. A small angular error on the
 // departure side can otherwise cost hundreds of metres per second.
 for(let level=0;level<4&&best;level++){
  const pending:Arc=best
  const dv=Math.max(0,pending.cost-pending.braking)
  const mid=pending.start-t+s.exhaust*(-Math.expm1(-dv/s.exhaust))/(2*s.available)
  const unit=Math.pow(.33,level+1)
  for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++)consider(mid+a*step*unit,pending.end-t-mid+b*H*unit/21)
 }
 return best
}

type Leg='window'|'burn'|'coast'|'trim'|'brake'|'align'|'close'
export class GateApproach{
 leg:Leg='window'
 ready=false
 negative=false
 rate=1
 error=''
 status=''
 range=Infinity
 speed=0
 cost=0
 attitude?:Q
 readonly jets=v()
 readonly nozzles=v()
 private arc?:Arc
 private check=0
 private deadline=Infinity
 private lastArc?:V
 private started=0
 private cutoff=0
 private alignUntil=0
 private hold?:V
 constructor(readonly id:PortId,s:Craft,d:Instruments,e:Ephemeris){
  const frame=linerFrame(id,e.time),local=toBore(frame,s.p)
  this.range=s.p.distanceTo(frame.p)
  this.speed=s.u.distanceTo(frameVelocity(frame,s.p))
  if(this.range<350000&&this.speed<Math.sqrt(s.available*Math.max(this.range,50000))*1.6){
   this.negative=local.z<0
   const z=Math.abs(local.z)
   const drift=Math.hypot(local.x,local.y)
   const toward=delta(s.u,frameVelocity(frame,s.p)).applyQuaternion(frame.q.clone().invert())
   const safe=2*.65*s.spec.rcs/s.mass
   if(z<20000&&drift>7000){
    // Leave the vicinity of the outer hull on the same side of the
    // cylinder before turning onto the axis.
    this.hold=v(local.x,local.y,0).normalize().multiplyScalar(Math.max(15000,drift))
    this.hold.z=(this.negative?-1:1)*42500
    this.leg='brake'
   }else if(z>16000&&drift<55000&&this.speed**2<safe*Math.max(3000,z-approachZ,drift)+2&&
    (z>approachZ||toward.z*(this.negative?-1:1)>-3))this.leg='close'
   else this.leg='brake'
   this.status='Match Heighliner orbit'
   this.deadline=e.time+120000
   return
  }
  const arc=this.arc=intercept(s,d,id,e.time)
  if(!arc){this.error='No safe transfer from this orbit. Choose Jump approach.';return}
  this.cost=arc.cost
  if(s.deltaV<arc.cost+Math.min(135,.035*arc.cost)){
   this.error='Transfer needs at least '+(this.cost/1000).toFixed(2)+' km/s of Δv. Choose Jump approach.'
   return
  }
  this.deadline=arc.end+120000
  this.status='Heighliner departure window'
 }
 maxStep(d:Instruments,t:number){
  const natural=clamp(d.r/d.ve*.006,.35,75)
  const coast=this.leg==='window'?this.arc!.start-t:this.leg==='coast'?this.check-t:0
  if(coast>0)return Math.min(natural,coast)
  if(this.leg==='close')return this.range>38000?1.6:this.range>22200?.45:.12
  if(this.leg==='align'||this.leg==='brake')return this.range>160000?.7:.21
  return this.leg==='burn'?.49:.34
 }
 private target(s:Craft,d:Instruments,e:Ephemeris,dt:number):Thrust{
  const time=e.time,arc=this.arc!
  const idle=(dir:V)=>({dir,acc:0,up:d.n})
  if(this.leg==='window'){
   const t=arc.start-time
   if(t>.0001){
    this.rate=clamp(t*.95,35,Math.max(1200,t/2))
    this.status='Waiting for departure'
    return idle(arc.aim)
   }
   this.leg='burn'
   this.cutoff=s.impulse+arc.cost-arc.braking
  }
  if(this.leg==='burn'){
   // An efficient raising arc can be almost exactly 180 degrees long.
   // Solving Lambert again inside the departure burn makes its transfer
   // plane ill-conditioned as the vehicle flies across that line. Hold
   // the planned inertial vector to cutoff, using delivered impulse.
   const remaining=this.cutoff-s.impulse
   if(remaining>.03){
    this.rate=clamp(remaining/s.available*.54,10,180)
    this.status='Heighliner transfer burn'
    return {dir:arc.aim,up:d.n,acc:Math.min(s.available,s.exhaust*(-Math.expm1(-remaining/s.exhaust))/dt)}
   }
   this.leg='coast';this.lastArc=arc.aim
   this.check=time+Math.min(d.r/d.ve*.31,(arc.end-time)*.12)
  }
  if(this.leg==='coast'&&time<this.check-.001){
   this.rate=clamp((this.check-time)*1.24,240,9000)
   this.status='Coast to Heighliner'
   return idle(this.lastArc??d.pro)
  }
  const tgo=arc.end-time
  const frame=linerFrame(this.id,time)
  const goal=station(this.id,arc.end)
  const relative=delta(s.u,frameVelocity(frame,s.p))
  const range=delta(fromBore(frame,v(0,0,outer(this.id))),s.p)
  const a=Math.max(s.available,.01)
  if(this.leg==='coast'){this.leg='trim';this.started=time}
  const timing=relative.length()/(1.31*a)
  const align=2.9/s.spec.slew+4
  if(tgo<=Math.max(60,timing+align+48)||range.length()<Math.max(8000,this.speed**2/(1.29*a))){
   this.leg='align';this.alignUntil=time+align
   return this.final(s,d,e,dt)
  }
  const shot=lambert(s.p,goal.p,tgo,d.b.mu,arc.normal)
  if(!shot){
   this.check=time+2;this.leg='coast'
   return idle(d.pro)
  }
  const miss=shot.departure.sub(s.u),dv=miss.length()
  if(!Number.isFinite(dv)||dv>Math.max(1.7*this.cost,2*s.deltaV)){
   this.error='Transfer diverged. Choose Jump approach.'
   return idle(d.pro)
  }
  // Corrections solve again from the actual integrated trajectory. Skip
  // a needless slew when a perturbation is below the trim threshold.
  if(dv<.27||time-this.started>align+Math.max(18,arc.braking*.25/a)){
   this.leg='coast'
   this.check=time+clamp(tgo*.23,5,Math.max(5,tgo-arc.braking/(1.22*a)-align-57))
   this.lastArc=goal.u.clone().sub(shot.arrival).normalize()
   this.rate=180
   return idle(this.lastArc)
  }
  const aim=miss.divideScalar(dv)
  this.rate=clamp(dv/a*.42,18,125)
  this.status='Correct intercept'
  return {dir:aim,up:d.n,acc:Math.min(a*.98,dv*.96/dt)}
 }
 private final(s:Craft,d:Instruments,e:Ephemeris,dt:number):Thrust{
  const frame=linerFrame(this.id,e.time),sign=this.negative?-1:1
  const relative=delta(s.u,frameVelocity(frame,s.p))
  const local=toBore(frame,s.p)
  const basis=this.negative?frame.q.clone().multiply(opposite):frame.q
  const target=this.hold??v(0,0,(this.leg==='close'?approachZ:outer(this.id))*sign)
  const distance=delta(target,local).applyQuaternion(frame.q)
  const R=Math.max(.001,distance.length()),normal=distance.clone().divideScalar(R)
  const speed=relative.length(),closing=normal.dot(relative)
  const acc=Math.max(.01,s.available)
  const approach={dir:v(0,0,-1).applyQuaternion(basis),acc:0,up:v(0,1).applyQuaternion(basis)}
  const w=frame.w
  const drift=e.gravity(this.id,s.p,s.u).sub(cross(w,cross(w,s.p))).addScaledVector(cross(w,relative),-2)
  if(this.leg==='align'){
   this.rate=16;this.status='Align for braking'
   if(e.time<this.alignUntil&&closing>0&&R>Math.max(250,speed*speed/(1.34*acc)))
    return {dir:relative.normalize().negate(),acc:0,up:d.n}
   this.leg='brake'
  }
  if(this.leg==='brake'){
   this.rate=clamp(Math.max(speed/acc,R/Math.max(1,speed))*.27,7,160)
   this.status='Match gate velocity'
   if(speed<7&&R<1100){
    if(this.hold){this.hold=undefined;return approach}
    this.leg='close'
    return this.final(s,d,e,dt)
   }
   // Cubic intercept in the rotating frame. Limit acceleration and
   // continuously remove velocity error from the remaining braking arc.
   const run=Math.max(1.2,Math.min(
    Math.sqrt(6*R/(.5*acc)),2*R/Math.max(.01,closing)))
   const command=distance.multiplyScalar(6/(run*run)).addScaledVector(relative,-4/run).sub(drift)
   const amount=command.length()
   if(amount<1e-6)return approach
   return {dir:command.divideScalar(amount),acc:Math.min(amount,acc),up:d.n}
  }
  // Fly the last leg nose-first on translation jets, using the real
  // vehicle's nozzle force and specific impulse. Account for Coriolis,
  // centrifugal acceleration and the primary's time-varying gravity.
  this.status=R>8000?'Approach gate':R>200?'Line up with mouth':'Station keeping'
  this.attitude=basis
  const power=s.spec.rcs/s.mass
  const limit=Math.min(Math.sqrt(.74*power*R),R*.18)
  const desired=normal.multiplyScalar(limit)
  const correction=desired.sub(relative).multiplyScalar(Math.min(.43,.88/dt)).sub(drift)
  this.jets.copy(correction).clampLength(0,power*.94)
  this.rate=R>700?clamp(R/Math.max(limit,2)/4.5,9,360):R>12?clamp(R/Math.max(limit,.4)/2.8,3,85):4
  this.ready=R<.8&&speed<.18&&s.q.angleTo(basis)<.014
  return approach
 }
 direct(s:Craft,d:Instruments,e:Ephemeris,dt:number){
  this.jets.setScalar(0);this.nozzles.setScalar(0)
  const frame=linerFrame(this.id,e.time)
  this.range=s.p.distanceTo(frame.p)
  this.speed=s.u.distanceTo(frameVelocity(frame,s.p))
  if(d.id!==this.id||!s.prop||s.available<1e-6||e.time>this.deadline){
   this.error=d.id!==this.id?'Left the gate’s orbital region.':!s.prop?'Propellant exhausted':'Gate approach interrupted. Choose Jump approach.'
   return {dir:d.pro,acc:0,up:d.n}
  }
  return this.leg==='close'||this.leg==='align'||this.leg==='brake'?this.final(s,d,e,dt):this.target(s,d,e,dt)
 }
}
