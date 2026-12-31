import {Craft} from './ship'
import {vehicles,type VehicleId} from './vehicles'
import {smooth,v} from './math'

// SI metres. The PL-01's swept tips extend beyond its nominal beam.
// Reserve clearance even for a ship whose roll places the entire lateral
// approach in the radial direction of the orbit.
function envelope(from:VehicleId,to:VehicleId){
 const a=vehicles[from],b=vehicles[to]
 const width=(id:VehicleId)=>id==='pl01'?8.1:vehicles[id].beam*.54
 const size=Math.max(a.length,a.beam,b.length,b.beam)
 const berth=width(from)+width(to)+Math.max(9,size*.067)
 const cross=18+size*.46,along=30+size*.83,above=4+size*.084
 return {size,berth,cross,along,above}
}
export function handoverClearance(from:VehicleId,to:VehicleId){
 const {size,berth,cross,along,above}=envelope(from,to)
 return Math.ceil(Math.hypot(berth+cross,along,above)+size*.85)
}

// A guided secondary ship matches the active orbit. Its offset is in the
// active craft's local axes. Both hulls hold the same inertial attitude.
export class Handover{
 readonly from:VehicleId
 readonly duration=160
 readonly offset=v()
 private readonly path:ReturnType<typeof envelope>
 elapsed=0
 aboard=false
 other:Craft
 constructor(s:Craft,readonly to:VehicleId){
  this.from=s.vehicle
  this.path=envelope(this.from,to)
  this.other=new Craft(to)
  this.move()
  this.other.place(s.primary,this.offset.clone().applyQuaternion(s.q).add(s.p),s.u,s.q)
  this.other.control='hold'
 }
 get phase(){
  return this.elapsed<62?'Approach':this.elapsed<73?'Formation':!this.aboard?'Transferring':
   this.elapsed<108?'Aboard':'Departure'
 }
 get progress(){return this.elapsed/this.duration}
 get ready(){return !this.aboard&&this.elapsed>=98}
 get range(){return this.offset.length()}
 private move(){
  const {berth,cross,along,above}=this.path
  if(this.aboard){
   const out=smooth(this.elapsed,108,165),drift=smooth(this.elapsed,115,171)
   this.offset.set(-berth-cross*out,-above*drift,along*drift)
  }else{
   const approach=1-smooth(this.elapsed,2,62),drift=1-smooth(this.elapsed,0,55)
   this.offset.set(berth+cross*approach,above*drift,along*drift)
  }
 }
 step(dt:number){
  if(Number.isFinite(dt)&&dt>0){
   this.elapsed=Math.min(this.duration,this.elapsed+dt)
   this.move()
  }
  return this.aboard&&this.elapsed>=this.duration
 }
 // Commit between gravity steps, while relative speed is exactly zero.
 // Only the piloted origin changes. Reversing the relative displacement
 // keeps both spacecraft at the same inertial positions across the cut.
 board(s:Craft){
  if(!this.ready||s.vehicle!==this.from)return s
  const next=this.other
  next.place(s.primary,this.offset.clone().applyQuaternion(s.q).add(s.p),s.u,s.q)
  next.control='hold'
  this.other=s
  this.aboard=true
  this.move()
  return next
 }
}
