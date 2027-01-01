import type {Flight} from '../sim/flight'
import type {Craft,Thrust} from '../sim/ship'
import type {Stage} from '../sim/guidance'
import type {Instruments} from '../sim/telemetry'
import type {Ephemeris} from '../sim/world'
import {clamp,cross,delta,orient,v,wrap,type V} from '../sim/math'
import {portFrame} from './site'

type Frame=ReturnType<typeof portFrame>
type State={p:V,u:V,a:V}
export const FINAL_SECONDS=47
const local=(A:Frame,n:V)=>v(n.dot(A.x),n.dot(A.y),n.dot(A.z))
const world=(A:Frame,n:V)=>A.x.clone().multiplyScalar(n.x).addScaledVector(A.y,n.y).addScaledVector(A.z,n.z)

// The final profile is measured in the turning frame of pad 10B. Feet
// cross the deck at 0.85 m/s. Do not stop or set onGround in guidance.
// Stretch the braking arc for the two low thrust-to-mass vehicles.
// Scale velocity and acceleration with time, keeping deck speed fixed.
const stretch=(s:Craft)=>s.vehicle==='eagle'?4.5:s.vehicle==='starship'?1.85:1
function terminal(s:Craft,time:number,contact:number):State{
 const scale=stretch(s),t=time/scale
 const u=Math.max(0,t),q=u*u,k=q*u
 return {
  p:v(-.032*k,contact+.85*time+.29*q+.065*k,.005*k),
  u:v(.096*q,-.58*u-.195*q,-.015*q).divideScalar(scale).add(v(0,-.85)),
  a:v(-.192*u,t>0?.58+.39*u:0,.03*u).divideScalar(scale*scale)
 }
}
function inertial(A:Frame,w:V,ref:State){
 const p=world(A,ref.p).add(A.center),rel=world(A,ref.u),spin=cross(w,p)
 return {p,u:rel.clone().add(spin),a:world(A,ref.a).addScaledVector(cross(w,rel),2).add(cross(w,spin))}
}

// Position, velocity and acceleration continuous at both ends of a
// finite burn, starting with the actual state at the ignition point.
function arc(from:State,to:State,D:number){
 const p=from.p,u=from.u.clone().multiplyScalar(D),a=from.a.clone().multiplyScalar(.5*D*D)
 const dp=delta(to.p,p).sub(u).sub(a)
 const du=to.u.clone().multiplyScalar(D).sub(u).addScaledVector(a,-2)
 const da=to.a.clone().multiplyScalar(D*D).addScaledVector(a,-2)
 const j=dp.clone().multiplyScalar(10).addScaledVector(du,-4).addScaledVector(da,.5)
 const k=dp.clone().multiplyScalar(-15).addScaledVector(du,7).sub(da)
 const l=dp.multiplyScalar(6).addScaledVector(du,-3).addScaledVector(da,.5)
 return (t:number):State=>{
  const r=clamp(t/D),q=r*r,b=q*r
  return {
   p:p.clone().addScaledVector(u,r).addScaledVector(a,q).addScaledVector(j,b).addScaledVector(k,b*r).addScaledVector(l,b*q),
   u:u.clone().addScaledVector(a,2*r).addScaledVector(j,3*q).addScaledVector(k,4*b).addScaledVector(l,5*b*r).divideScalar(D),
   a:a.clone().multiplyScalar(2).addScaledVector(j,6*r).addScaledVector(k,12*q).addScaledVector(l,20*b).divideScalar(D*D)
  }
 }
}
export function padOffset(s:Craft,e:Ephemeris){
 const A=portFrame(e.axes('moon'))
 return local(A,delta(s.p,A.center))
}
export function onPad(s:Craft,e:Ephemeris){
 if(s.primary!=='moon'||!s.onGround)return false
 const p=padOffset(s,e)
 return Math.hypot(p.x,p.z)<58
}

export class SeleneApproach {
 remaining=FINAL_SECONDS
 status='Selene · Braking burn'
 rate=2.3
 stage:Stage='brake'
 error=''
 private final=FINAL_SECONDS
 private transfer?:ReturnType<typeof arc>
 private duration=0
 private wait=0
 private started=false
 constructor(private readonly joinAt?:number){}
 // Reacquire the approach only inside its braking envelope. Match the
 // rotating pad by position and velocity, never by the flight clock.
 static acquire(s:Craft,d:Instruments,e:Ephemeris){
  if(d.id!=='moon'||d.alt>9000)return
  const A=portFrame(e.axes('moon')),p=local(A,delta(s.p,A.center))
  const u=local(A,d.rel)
  let lo=0,hi=FINAL_SECONDS*stretch(s)
  for(let i=0;i<20;i++){
   const t=(lo+hi)/2
   if(terminal(s,t,d.contact).p.y<p.y)lo=t
   else hi=t
  }
  const ref=terminal(s,hi,d.contact)
  if(hi<1.6&&!s.gearDown||ref.p.distanceTo(p)>Math.min(31,.29*hi+1.6)||
   ref.u.distanceTo(u)>Math.min(12,.65*hi+1.25)||s.forward.dot(A.y)<.64)return
  return hi
 }
 get maxStep(){return this.wait>2?Math.min(1,this.wait):this.remaining>this.final?.12:.04}
 get onFinal(){return this.started&&this.remaining<=this.final}
 private phase(stage:Stage,rate:number,text:string){
  this.stage=stage;this.rate=rate;this.status=text
 }
 enter(s:Craft,d:Instruments,e:Ephemeris){
  if(this.started)return
  this.started=true
  this.final=FINAL_SECONDS*stretch(s)
  if(this.joinAt!==undefined){
   this.remaining=this.joinAt
   this.stage=this.joinAt<9.3?'touchdown':this.joinAt<37?'powered':'brake'
   return
  }
  const A=portFrame(e.axes('moon'))
  if(s.vehicle==='eagle'&&d.alt>150000){
   this.error='Lower Eagle to a 45–150 km lunar orbit for fuel reserve.'
   return
  }
  const D=this.duration=s.vehicle==='eagle'?775:clamp(230*Math.sqrt(d.alt/1e5),188,345)*stretch(s)
  const lead=((d.horizontal+212/stretch(s))*D*.5+3322)/d.r
  const angularSpeed=d.horizontal/d.r
  this.wait=wrap(Math.atan2(d.pro.dot(A.y),d.n.dot(A.y))-lead)/angularSpeed
  this.remaining=this.final+D+this.wait
  if(s.primary!=='moon'||s.onGround||d.alt<45000||d.alt>225000||
     Math.abs(d.vr)>55||Math.abs(d.horizontal/d.ve-1)>.035||Math.abs(d.normal.dot(A.y))>.05||
     d.pro.dot(d.east)<.97){
    this.error='Select a low, eastbound Moon orbit near the equator for Selene.'
  }
  this.phase('coast',this.wait>500?350:40,'Selene · Approach window')
 }
 direct(s:Craft,d:Instruments,e:Ephemeris,dt:number):Thrust{
  this.enter(s,d,e)
  const A=portFrame(e.axes('moon')),w=d.b.pole.clone().multiplyScalar(d.b.spin)
  if(this.wait>0){
   this.wait=Math.max(0,this.wait-dt)
   this.remaining=this.final+this.duration+this.wait
   const dir=A.x.clone().negate().addScaledVector(A.y,-.24).normalize()
   this.phase('coast',this.wait>500?350:40,'Selene · Ignition in '+Math.ceil(this.wait)+' s')
   return {dir,up:cross(A.z,dir),acc:0}
  }
  const t=this.remaining
  if(t>this.final&&!this.transfer){
   const initial={p:local(A,delta(s.p,A.center)),u:local(A,d.rel),a:v(-1600/this.duration,-3)}
   this.transfer=arc(initial,terminal(s,this.final,d.contact),this.duration)
  }
  const ref=t>this.final?this.transfer!(this.duration+this.final-t):terminal(s,t,d.contact)
  const target=inertial(A,w,ref)
  // PD feedback steers a gimballed engine. The normal integrator applies
  // gravity, thrust limits, propellant consumption and surface contact.
  const miss=delta(target.p,s.p),drift=delta(target.u,s.u)
  const force=target.a.sub(e.gravity('moon',s.p,s.u)).addScaledVector(miss,.64).addScaledVector(drift,1.58)
  const acc=force.length()
  if(miss.length()>5000||t< -4)this.error='Selene · Approach lost. Manual control'
  s.gearDown=t<36.7
  if(t>this.final)this.phase('deorbit',14,'Selene · Powered approach')
  else if(t>37)this.phase('brake',2.3,'Selene · Braking burn')
  else if(t>16)this.phase('powered',2.8,s.gear<.98?'Selene · Gear deploying':'Selene · Gear down')
  else if(t>9.3)this.phase('powered',1.5,'Pad 10B · Descent')
  else this.phase('touchdown',1,'Pad 10B · Final approach')
  this.remaining-=dt
  // Orient the cabin crown west through the field of view of the tower.
  return {dir:force.normalize(),up:cross(A.z,force),acc}
 }
}

export function stageFinal(f:Flight){
 const {e,s,d}=f,A=portFrame(e.axes('moon'))
 const {p,u,a}=inertial(A,d.b.pole.clone().multiplyScalar(d.b.spin),terminal(s,FINAL_SECONDS*stretch(s),s.spec.gearHeight))
 s.place('moon',p,u,orient(a.sub(e.gravity('moon',p,u)),A.x.negate()))
 s.gearDown=false;s.gear=0;s.control='hold'
 f.rebaseOrbit()
}
