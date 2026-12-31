import {clamp,smooth,v} from './math'
import type {Craft} from './ship'

// Relative coordinates in metres in the receiving hull's frame. The tug
// station-keeps with that hull while both continue along the same orbit.
// Only the amount delivered through the coupler changes the ship state.
export class Tender{
 readonly duration=150
 readonly port=v()
 readonly position=v()
 readonly scale:number
 readonly reserve:number
 readonly station:number
 readonly intake=v()
 elapsed=0
 constructor(s:Craft){
  const {length,beam,propellant}=s.spec
  this.reserve=Math.max(0,propellant-s.prop)
  this.scale=Math.max(.74,Math.cbrt(propellant/215000),length/90,beam/94)
  this.station=beam*.5+14.25*this.scale
  this.port.set(beam*.205,0,0)
  this.move()
 }
 // A normal-to-hull final approach keeps the boom clear of protrusions.
 // Tangential drift is arrested first. Reversing this sequence after
 // uncoupling buys clearance before the tug accelerates past the bow.
 private move(){
  const t=this.elapsed,k=this.scale
  const trail=1-smooth(t,0,37),ahead=smooth(t,121,161)
  const closing=1-smooth(t,3,43),away=smooth(t,117,154)
  const lift=7.6*trail+10.2*ahead
  this.position.set(this.station+k*(28*closing+52*away),k*lift,k*(58*trail-74*ahead))
  this.intake.copy(this.position)
  this.intake.x-=6.14*k
 }
 get phase(){
  return this.elapsed<43?'Approach':this.elapsed<50?'Connecting':this.elapsed<110?'Refuelling':
   this.elapsed<117?'Disconnecting':'Departure'
 }
 get range(){return this.position.length()}
 get progress(){return this.elapsed/this.duration}
 get transfer(){return smooth(this.elapsed,50,110)}
 get coupling(){return smooth(this.elapsed,43,50)*(1-smooth(this.elapsed,110,117))}
 step(s:Craft,dt:number){
  if(dt>0&&Number.isFinite(dt)&&this.elapsed<this.duration){
   const prior=this.transfer
   this.elapsed=clamp(this.elapsed+dt,0,this.duration)
   this.move()
   const delivered=(this.transfer-prior)*this.reserve
   if(delivered>0){
    const limit=s.spec.propellant
    s.prop=Math.min(limit,s.prop+delivered)
    if(limit-s.prop<limit*1e-10)s.prop=limit
   }
  }
  return this.elapsed>=this.duration
 }
}
