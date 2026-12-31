import {G0,LIGHT,V,orient,v} from './math'
import type {Craft} from './ship'
import {hullTide,vehicles} from './vehicles'
import {B,Ephemeris} from './world'

export type HoleId='quasar'|'cygnus'|'gargantua'

// Timelike Schwarzschild geodesic, E = 1, L = 0. The jump inserts us on
// the inward trajectory of a particle released from rest at infinity.
// Integrating dr/dτ = -c √(Rs/r) gives τ left = 2 Rs (r/Rs)^(3/2) / (3c),
// including inside the horizon. See Griest, Physics 161, lecture 10 §10.1.
// https://courses.physics.ucsd.edu/2010/Winter/physics161/p161.27jan10.pdf
export class Plunge{
 readonly duration=52
 readonly horizonAge=32
 readonly startRs:number
 readonly endRs:number
 readonly arrival
 private readonly outward:V
 private readonly horizonToCenter:number
 private readonly slope:number
 private readonly bend:number
 private epoch?:number
 private elapsed=0
 constructor(readonly id:HoleId,outward=v(Math.cos(.32),Math.sin(.32),0),public span:number=vehicles.pl01.length){
  const b=B[id]
  // Start the full vehicle below the failure threshold. For the stellar
  // black hole a longer hull needs a more distant insertion.
  const safe=Math.ceil(Math.cbrt(2*b.mu*span/(3*G0))/b.r)
  this.startRs=Math.max(id==='cygnus'?270:12,safe)
  // Stop at finite radius after hull loss. No physics at the singularity.
  this.endRs=id==='cygnus'?.01:.0003
  this.horizonToCenter=2*b.r/(3*LIGHT)
  this.slope=Math.log(this.startRs)/this.horizonAge
  const inside=this.duration-this.horizonAge
  this.bend=(-Math.log(this.endRs)-this.slope*inside)/inside**3
  if(!(outward.lengthSq()>0&&Number.isFinite(outward.lengthSq())))throw Error('Invalid plunge direction')
  this.outward=outward.clone().normalize()
  const inward=this.outward.clone().negate()
  this.arrival={
   p:this.outward.clone().multiplyScalar(b.r*this.startRs),
   u:inward.clone().multiplyScalar(LIGHT/Math.sqrt(this.startRs)),
   q:orient(inward,b.pole)
  }
 }
 get age(){return this.elapsed}
 get fraction(){return this.age/this.duration}
 get crossed(){return this.age>=this.horizonAge}
 get done(){return this.age>=this.duration}
 // Playback samples logarithmic radius to show the final plunge in both
 // systems. The added cubic keeps the rate and its derivative continuous
 // through the horizon. Physical time comes from the geodesic above.
 get radiusRs(){
  if(this.age===0)return this.startRs
  if(this.done)return this.endRs
  const t=this.age-this.horizonAge
  return Math.exp(-this.slope*t-this.bend*Math.max(0,t)**3)
 }
 get remaining(){return this.horizonToCenter*this.radiusRs**1.5}
 get toHorizon(){return this.remaining-this.horizonToCenter}
 get properTime(){return this.horizonToCenter*this.startRs**1.5-this.remaining}
 get rate(){
  const t=Math.max(0,this.age-this.horizonAge)
  return this.done?0:1.5*this.remaining*(this.slope+3*this.bend*t*t)
 }
 // After the simulated 9 g structural limit, follow a virtual test particle.
 get tideMS2(){return hullTide(B[this.id].mu,B[this.id].r*this.radiusRs,this.span)}
 get hullLost(){return this.tideMS2>=9*G0}
 tick(s:Craft,e:Ephemeris,realDt:number){
  if(this.done||realDt<=0||!Number.isFinite(realDt))return this.done
  this.span=s.spec.length
  this.epoch??=e.time
  this.elapsed=Math.min(this.duration,this.age+realDt)
  // Prevent a one-frame delay at exact boundaries due to accumulated roundoff.
  if(this.age<this.horizonAge&&this.horizonAge-this.age<1e-10)this.elapsed=this.horizonAge
  if(this.duration-this.age<1e-10)this.elapsed=this.duration
  const x=this.radiusRs
  s.p.copy(this.outward).multiplyScalar(B[this.id].r*x)
  // Here u is the derivative of areal radius with respect to observer time.
  // It can exceed c inside and must never be shown as local physical speed.
  s.u.copy(this.outward).multiplyScalar(-LIGHT/Math.sqrt(x))
  s.burn=0;s.throttle=0;s.load=0;s.heat=0
  // Anchor at insertion to avoid accumulating clock error in slow motion.
  e.at(this.epoch+this.properTime)
  return this.done
 }
}
