import {V,v,clamp} from './math'
import {B,circular,Ephemeris,grav,pairGravity,Key,radius,exotic,systems,regionOf,perturbers} from './world'
import {Craft,Thrust} from './ship'
import {Instruments} from './telemetry'
import {archiveAcceleration} from './survey-paths'

// A two-impulse estimate is only the starting point. The pilot flies each burn
// under finite thrust and corrects for gravity, oblateness and the actual burn duration.
export function hohmann(s:Craft,d:Instruments,h:number){
 const r=d.r,goal=d.base+h,b=d.b
 const first=d.ve*Math.sqrt(2*goal/(r+goal))
 const second=circular(b,goal)*(1-Math.sqrt(2*r/(r+goal)))
 const v1=d.pro.clone().multiplyScalar(first).sub(s.u)
 const half=Math.PI*Math.sqrt(((goal+r)/2)**3/b.mu)
 return {v1,second,half,total:v1.length()+Math.abs(second)}
}

function perturbing(id:Key):Key[]{
 // Match Miller's isolated planet-centered chart in Ephemeris.gravity.
 if(id==='miller')return []
 if(exotic(id))return systems[regionOf(id)].members.filter(k=>k!==id)
 return perturbers[id]
}
// Newton shooting in the local orbital plane for a specified arrival time.
// The terminal residuals are height above the reference ellipsoid and radial
// speed. Each trial is propagated independently of the live vehicle.
function correction(s:Craft,d:Instruments,e:Ephemeris,end:number,h:number){
 const id=d.id,b=d.b,tides=perturbing(id)
 // On a very eccentric descent, targeting altitude at a fixed instant
 // becomes ill-conditioned when the trial reaches periapsis early or late.
 // Instead solve for the actual minimum radius and time of radial reversal.
 const descending=d.r>1.55*(d.base+h)
 const horizon=descending?end+.65*(end-e.time):end
 const velocity=s.u.clone()
 const a=v(),q=v(),l=v()
 function trial(add:V,eps:number){
  const u=velocity.clone().addScaledVector(add,eps),x=s.p.clone()
  let t=e.time
  const forces=()=>{
   grav(b,x,a,t)
   const pos=e.predict(id,t).p
   const frame=archiveAcceleration(id,t,l)
   if(frame)a.sub(frame)
   for(const tide of tides){
    const dp=e.predict(tide,t).p.negate().add(pos)
    if(!frame){pairGravity(B[tide],b,dp,l,q,t);a.sub(l)}
    a.add(grav(B[tide],dp.add(x),q,t))
   }
  }
  forces()
  for(let i=0;t<horizon-1e-6&&i<8200;i++){
   const k=Math.min(horizon-t,.0036*Math.sqrt(x.length()**3/b.mu),80)
   const prev=descending?x.dot(u)/x.length():0
   u.addScaledVector(a,.5*k);x.addScaledVector(u,k)
   t+=k;forces()
   u.addScaledVector(a,.5*k)
   if(descending){
    const r=x.length(),vr=u.dot(x)/r
    if(prev<0&&vr>=0){
     const dt=k*vr/(vr-prev),n=x.addScaledVector(u,-dt).normalize()
     return [r-.5*dt*vr-radius(b,n)-h,t-dt-end]
    }
    if(r<.05*b.b)break
   }else if(x.length()<.8*b.b)break
  }
  const r=x.length(),n=x.divideScalar(r)
  return [r-radius(b,n)-h,descending?t-end:u.dot(n)]
 }
 const step=.006
 for(let iteration=0;iteration<5;iteration++){
  const [dh,dv]=trial(d.n,0)
  if(Math.abs(dh)<1&&Math.abs(dv)<.003)break
  const [h1,v1]=trial(d.n,step),[h2,v2]=trial(d.pro,step)
  const a=h1-dh,b=h2-dh,c=v1-dv,f=v2-dv
  const det=a*f-b*c
  if(!Number.isFinite(det)||Math.abs(det)<.00001)break
  const v=step/det
  const adjustment=d.n.clone().multiplyScalar(v*(b*dv-f*dh)).addScaledVector(d.pro,v*(c*dh-a*dv))
  velocity.add(adjustment.clampLength(0,200))
 }
 return velocity.sub(s.u)
}

type Phase='align'|'depart'|'coast'|'trim'|'adjust'|'insertion'
export class ApsisTransfer{
 phase:Phase='align'
 error=''
 status=''
 rate=1
 complete=false
 private start=0
 private arrive=0
 private prograde=1
 private trimAt=0
 private trims=0
 private lastImpulse=0
 private remainder=v()
 private waitTime=0
 constructor(public height:number,s:Craft,d:Instruments){
  const plan=hohmann(s,d,height)
  if(plan.total>s.deltaV-2)this.error='Orbit change needs about '+(plan.total/1000).toFixed(2)+' km/s of Δv.'
  this.prograde=Math.sign(height-d.alt)||1
 }
 get coasting(){return this.phase==='coast'}
 get burning(){return this.phase==='depart'||this.phase==='adjust'}
 private begin(s:Craft,dv:V){
  this.lastImpulse=s.impulse;this.remainder.copy(dv)
 }
 direct(s:Craft,d:Instruments,e:Ephemeris,dt:number):Thrust{
  const time=e.time,up=d.n,dir=d.pro.clone().multiplyScalar(this.prograde)
  const idle=(aim=dir)=>({dir:aim.clone().normalize(),up,acc:0})
  if(this.phase==='align'){
   const plan=hohmann(s,d,this.height)
   this.rate=4;this.status=this.prograde>0?'Raise apoapsis':'Lower periapsis'
   const aim=plan.v1.clone().normalize()
   if(aim.dot(s.forward)<.99996&&plan.v1.length()>.002)return idle(aim)
   this.start=time
   const secs=s.exhaust*(-Math.expm1(-plan.v1.length()/s.exhaust))/s.available
   this.arrive=time+plan.half+secs*.54
   this.trimAt=time+.135*plan.half
   this.begin(s,plan.v1);this.phase='depart'
  }
  if(this.burning){
   this.rate=this.phase==='depart'?10:4
   if(this.phase==='adjust')this.status='Trim transfer orbit'
   this.remainder.addScaledVector(s.forward,-(s.impulse-this.lastImpulse))
   this.lastImpulse=s.impulse
   const left=this.remainder.length()
   if(left>.002){
    const aim=this.remainder.clone().normalize()
    return {dir:aim,up,acc:s.forward.dot(aim)>.999997?Math.min(s.available,-Math.expm1(-left/s.exhaust)*s.exhaust/dt):0}
   }
   this.phase='coast'
  }
  if(this.phase==='coast'){
   const remaining=this.arrive-time
   const insertion=Math.abs(d.ve-d.tangential)
   const lead=insertion/(2*Math.max(s.available,1))
   this.rate=clamp(remaining*.38,5,Math.min(45000,(this.arrive-this.start)/8))
   this.status='Coast · '+Math.max(0,Math.ceil(remaining))+' s to insertion'
   if(remaining<=lead+.5){
    this.complete=true;this.rate=4;this.phase='insertion'
    return idle()
   }
   if(time>=this.trimAt){
    this.phase='trim'
    this.rate=4
    this.waitTime=0
    this.remainder.copy(correction(s,d,e,this.arrive,this.height))
   }
   return idle()
  }
  if(this.phase==='trim'){
   this.status='Check transfer orbit'
   this.waitTime+=dt
   const aim=this.remainder.clone().normalize()
   if(this.remainder.length()>.003&&s.forward.dot(aim)<.99999&&this.waitTime<15)return idle(aim)
   this.trims++
   this.trimAt=this.trims>1?Infinity:this.start+(this.arrive-this.start)*.65
   const dv=correction(s,d,e,this.arrive,this.height)
   if(dv.length()>s.deltaV||!Number.isFinite(dv.length()))this.error='Insufficient propellant for correction.'
   if(dv.length()>.002){
    this.phase='adjust';this.begin(s,dv)
    return idle(dv)
   }
   this.phase='coast'
  }
  return idle()
 }
}
