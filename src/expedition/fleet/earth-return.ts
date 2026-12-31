import {Burn,coast,departureTime,duration,impulseAtCenter} from '../../sim/departure'
import {v,tangent,clamp} from '../../sim/math'
import {B,type Ephemeris} from '../../sim/world'
import type {Craft,Thrust} from '../../sim/ship'
import type {Instruments} from '../../sim/telemetry'

// Kestrel has no heat shield. Target a high Earth orbit and brake on a
// finite arc near periapsis. This has no atmospheric or parachute phase.
export const recoveryHeight=36000000
const goal=B.earth.r+recoveryHeight
function corridor(r:number,vr:number){
 // Energy and angular momentum for a conic tangent to the target radius.
 return Math.sqrt((vr*vr+2*B.earth.mu*(1/goal-1/r))/((r/goal)**2-1))
}
type Phase='parking'|'injection'|'escape'|'trim'|'coast'|'approach'|'capture'
export class OrbitalReturn{
 phase:Phase='parking'
 label='Earth orbit return'
 rate=1
 error=''
 captured=false
 private start=0
 private center=0
 private burn=new Burn(v())
 private trims=[Infinity,172e6,83e6,53e6]
 private index=0
 constructor(s:Craft,d:Instruments,e:Ephemeris){
  const best=departureTime(s,d,e,t=>this.desired(t,e))
  if(!Number.isFinite(best.best)){this.error='Return requires a nearly circular lunar orbit.';return}
  if(best.best>s.deltaV-1790||s.available<1){this.error='Not enough thrust or Δv for a powered Earth capture.';return}
  this.burn=new Burn(best.burn)
  this.center=best.when
  this.start=this.center-.54*duration(s,best.best)
  if(this.start<e.time+65){
   const period=2*Math.PI*Math.sqrt(d.r**3/d.b.mu)
   this.start+=period;this.center+=period
  }
 }
 private desired(time:number,e:Ephemeris){
  const moon=e.relative('moon','earth',time)
  const n=moon.p.clone().normalize(),vr=-410
  return tangent(moon.v,n).multiplyScalar(corridor(moon.p.length(),vr)).addScaledVector(n,vr).sub(moon.v)
 }
 get coasting(){return this.phase==='parking'||this.phase==='escape'||this.phase==='coast'||this.phase==='approach'}
 direct(s:Craft,d:Instruments,e:Ephemeris,dt:number):Thrust{
  if(s.deltaV<120||!s.available){
   this.error='Return stopped to protect the maneuvering reserve.'
   return coast(s.forward,d.n)
  }
  if(this.phase==='parking'){
   const left=this.start-e.time
   this.rate=left>65?clamp(.24*left,300,14500):8
   this.label='Earth orbit departure in '+Math.ceil(Math.max(0,left))+' s'
   if(left>0)return coast(this.burn.planned,d.n)
   this.burn.begin(s,impulseAtCenter(s,d,this.desired(this.center,e),this.center-e.time))
   this.phase='injection'
  }
  if(this.phase==='injection'){
   this.rate=18;this.label='Trans-Earth injection'
   const thrust=this.burn.deliver(s,d,dt)
   if(thrust)return thrust
   this.phase='escape'
  }
  if(this.phase==='escape'){
   if(d.id==='moon'){
    this.rate=clamp(d.alt*.00049,64,5200)
    this.label='Departing lunar gravity'
    if(e.time>this.center+180000)this.error='Failed to leave lunar orbit.'
    return coast(s.u,d.n)
   }
   this.phase='coast'
  }
  if(d.id!=='earth'||e.time-this.start>640000){
   this.error='Missed the Earth orbit corridor.'
   return coast(s.u,d.n)
  }
  if(this.phase==='coast'&&d.r<this.trims[this.index]){
   this.index++;this.phase='trim'
  }
  if(this.phase==='trim'){
   this.rate=16;this.label='Targeting Earth periapsis'
   const change=corridor(d.r,d.vr)-d.tangential
   const aim=d.pro.clone().multiplyScalar(change<0?-1:1)
   if(Math.abs(change)>.07){
    if(!Number.isFinite(change)||Math.abs(change)>s.deltaV-1420){
     this.error='Insufficient propellant for correction and Earth capture.'
     return coast(s.forward,d.n)
    }
    if(aim.dot(s.forward)<.99996)return coast(aim,d.n)
    return {dir:aim,up:d.n,acc:Math.min(s.available,Math.abs(change)/dt)}
   }
   this.phase=this.index===this.trims.length?'approach':'coast'
  }
  const brake=d.pro.clone().negate()
  if(this.phase==='coast'){
   this.rate=clamp((d.r-goal)/Math.max(1,-d.vr)*.24,32,18000)
   this.label='Inbound to high Earth orbit'
   if(d.vr>120)this.error='Missed the Earth orbit corridor.'
   return coast(brake,d.n)
  }
  const dv=d.tangential-d.ve,weight=d.gravity-d.tangential**2/d.r
  if(this.phase==='approach'){
   this.label='Approaching Earth periapsis'
   const remaining=-d.vr/Math.max(.09,-weight)
   if(remaining>duration(s,Math.max(0,dv))*.37){
    this.rate=clamp(remaining*.12,21,1300)
    return coast(brake,d.n)
   }
   this.phase='capture'
  }
  // Radial feedback keeps the ship on the high side of the atmosphere
  // throughout the long braking burn, then hands off to orbit maintenance.
  this.label='High Earth orbit capture';this.rate=18
  const error=goal-d.r,radial=clamp(weight+error/10000-d.vr/50,-.53*s.available,.53*s.available)
  const along=clamp(-dv*.63+.5*d.vr*d.tangential/d.r,-Math.sqrt(Math.max(0,s.available**2-radial**2)),.5*s.available)
  if(Math.abs(dv)<1&&Math.abs(d.vr)<3&&Math.abs(error)<1200){
   this.captured=true;return coast(d.pro,d.n)
  }
  const a=v().addScaledVector(d.pro,along).addScaledVector(d.n,radial),acc=a.length()
  return {dir:a.normalize(),up:d.n,acc}
 }
}
