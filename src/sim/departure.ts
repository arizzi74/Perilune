import {V,v,tangent,delta,clamp,cross,TAU,RAD} from './math'
import {B,Ephemeris,Id,Key,radius,parentOf,circular} from './world'
import {Craft,Thrust} from './ship'
import {Instruments} from './telemetry'
import {elements} from './orbit'

export const coast=(dir:V,up:V)=>({dir:dir.clone().normalize(),up,acc:0})
// Velocity at a known point on the outgoing hyperbola with the specified
// excess velocity vector at infinity. Work in the plane defined by r and v∞.
export function departure(mu:number,p:V,excess:V){
 const r=p.length(),n=p.clone().divideScalar(r)
 const w=excess.length(),asymptote=excess.clone().divideScalar(w)
 const c=clamp(asymptote.dot(n),-1,1),sn=Math.sqrt(1-c*c)
 const tangentSpeed=(w*sn+Math.sqrt((w*sn)**2+4*(1-c)*mu/r))*.5
 const radial=w*c+mu*sn/(r*Math.max(.0001,tangentSpeed))
 return tangent(asymptote,n).multiplyScalar(tangentSpeed).addScaledVector(n,radial)
}

export function departureTime(s:Craft,d:Instruments,e:Ephemeris,desired:(t:number)=>V){
 const orbit=elements(d.b,s.p,s.u)
 let best=Infinity,when=0,burn=v()
 if(orbit.e>.15||orbit.pe<10000||!Number.isFinite(orbit.period))return {best,when,burn}
 // Find the orbital phase that minimizes the vector change, including the cost
 // of an out-of-plane departure. The finite burn straddles the ideal impulse.
 for(let i=0;i<256;i++){
  const wait=100+i*orbit.period/256
  const nu=wait*TAU/orbit.period
  const p=s.p.clone().applyAxisAngle(orbit.normal,nu)
  const u=s.u.clone().applyAxisAngle(orbit.normal,nu)
  const aim=departure(d.b.mu,p,desired(e.time+wait))
  const dv=aim.clone().sub(u)
  const cost=dv.length()
  if(cost>=best||aim.dot(p)<0&&elements(d.b,p,aim).pe<10000)continue
  best=cost;when=e.time+wait;burn=dv
 }
 return {best,when,burn}
}

// Track delivered impulse in inertial coordinates, including errors accumulated
// while the vehicle slews. Only the flight integrator can change the velocity.
export class Burn{
 remain=v()
 last=0
 constructor(public planned:V){this.remain=planned.clone()}
 begin(s:Craft,dv=this.planned){this.remain.copy(dv);this.last=s.impulse}
 deliver(s:Craft,d:Instruments,dt:number){
  this.remain.addScaledVector(s.forward,-(s.impulse-this.last))
  this.last=s.impulse
  const left=this.remain.length()
  if(left<.012)return null
  const dir=this.remain.clone().normalize()
  const acc=s.forward.dot(dir)>.999988?Math.min(s.available,-Math.expm1(-left/s.exhaust)*s.exhaust/dt):0
  return {dir,up:d.n,acc}
 }
}
export function duration(s:Craft,change:number){
 return -Math.expm1(-change/s.exhaust)*s.exhaust/s.available
}
export function impulseAtCenter(s:Craft,d:Instruments,desired:V,time:number){
 const theta=time*d.tangential/d.r
 const p=s.p.clone().applyAxisAngle(d.normal,theta)
 const u=s.u.clone().applyAxisAngle(d.normal,theta)
 return departure(d.b.mu,p,desired).sub(u)
}

type Phase='parking'|'injection'|'escape'|'coast'|'correct'
export class EarthReturn{
 phase:Phase='parking'
 label='Earth return'
 rate=1
 error=''
 interface=false
 private start=0
 private center=0
 private burn=new Burn(v())
 private corrections=[Infinity,170e6,78e6,30e6,12e6,7.8e6]
 private index=0
 private lastTime=0
 constructor(s:Craft,d:Instruments,e:Ephemeris){
  const best=departureTime(s,d,e,t=>this.desired(t,e))
  if(!Number.isFinite(best.best)){this.error='Return requires a nearly circular lunar orbit.';return}
  if(best.best>s.deltaV-440){this.error='Not enough Δv for a guided lunar return.';return}
  this.burn=new Burn(best.burn)
  this.center=best.when
  this.start=this.center-.54*duration(s,best.best)
 }
 private desired(t:number,e:Ephemeris){
  const luna=e.relative('moon','earth',t)
  const r=luna.p.length(),n=luna.p.clone().normalize()
  const peri=B.earth.r+42000
  const trans=Math.sqrt(2*B.earth.mu*peri/(r*(r+peri)))
  return tangent(luna.v,n).multiplyScalar(trans).addScaledVector(n,-410).sub(luna.v)
 }
 private corridor(s:Craft,d:Instruments){
  const b=B.earth,el=elements(b,s.p,s.u),angle=6.33*RAD
  const near=el.periDir.applyAxisAngle(el.normal,-angle*2)
  const goal=radius(b,near)+121920
  const potential=(r:number,n:V)=>b.mu/r*(1+.5*b.j2*(b.r/r)**2*(1-3*n.dot(b.pole)**2))
  const kinetic=d.vr*d.vr+2*(potential(goal,near)-potential(d.r,d.n))
  return Math.sqrt(Math.max(0,kinetic)/((d.r/(goal*Math.cos(angle)))**2-1))-d.tangential
 }
 get coasting(){return this.phase==='parking'||this.phase==='escape'||this.phase==='coast'}
 direct(s:Craft,d:Instruments,e:Ephemeris,dt:number):Thrust{
  if(this.phase==='parking'){
   const left=this.start-e.time
   this.rate=left>65?clamp(.24*left,420,14500):8
   this.label='Earth departure in '+Math.ceil(Math.max(0,left))+' s'
   if(left>0)return coast(this.burn.planned,d.n)
   const command=impulseAtCenter(s,d,this.desired(this.center,e),this.center-e.time)
   this.burn.begin(s,command);this.phase='injection'
  }
  if(this.phase==='injection'){
   this.rate=6;this.label='Trans-Earth injection'
   const thrust=this.burn.deliver(s,d,dt)
   if(thrust)return thrust
   this.phase='escape'
  }
  if(this.phase==='escape'){
   if(d.id==='moon'){
    this.rate=clamp(d.alt*.00049,55,5200)
    this.label='Departing lunar gravity'
    if(e.time>this.center+180000)this.error='Failed to leave lunar orbit.'
    return coast(s.u,d.n)
   }
   this.phase='coast'
  }
  if(d.id!=='earth'){
   this.error='Missed the Earth return corridor.'
   return coast(s.u,d.n)
  }
  const diff=this.corridor(s,d)
  const aim=d.pro.clone().multiplyScalar(diff<0?-1:1)
  if(this.phase==='correct'){
   this.label='Entry corridor correction'
   this.rate=7
   if(Math.abs(diff)>.043&&e.time<this.lastTime+45){
    if(aim.dot(s.forward)<.99996)return coast(aim,d.n)
    return {dir:aim,up:d.n,acc:Math.min(s.available,Math.abs(diff)/dt)}
   }
   this.phase='coast'
  }
  if(d.r<this.corrections[this.index]){
   this.index++;this.lastTime=e.time+dt
   this.phase='correct';this.rate=5
   return coast(aim,d.n)
  }
  this.rate=clamp((d.alt-125000)/Math.max(1,-d.vr)*.24,14,18000)
  this.label='Inbound to Earth'
  if(d.alt<560000){
   this.interface=true;s.shieldOpen=s.vehicle==='pl01'
   return coast(d.flow.clone().negate(),d.n)
  }
  if(d.vr>120||e.time-this.start>640000)this.error='Missed the Earth entry corridor.'
  return coast(this.index===this.corrections.length?s.u.clone().negate():aim,d.n)
 }
}
