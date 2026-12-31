import {Quaternion,Vector3,type Camera} from 'three'
import type {Flight} from '../sim/flight'
import {smooth} from '../sim/math'
import {isGiant} from '../sim/world'
import type {FlightFrame} from './abi'

export const wakeLifetime=1.08
export const wakeCapacity=768

export function wakeAllowed(frame:Pick<FlightFrame,'flight'|'camera'|'scene'|'studio'|'aperture'|'gallery'|'foreground'>){
 const {flight,camera}=frame,{s}=flight
 return !!frame.scene&&!frame.studio&&!frame.aperture&&!frame.gallery&&!frame.foreground&&
  !flight.jump&&!flight.falling&&!s.destroyed&&!s.onGround&&!s.chuteStage&&
  (s.vehicle==='pl01'||s.vehicle==='starship')&&flight.actualRate<=12&&
  camera.position.lengthSq()<Math.pow(28*s.spec.length,2)
}

export function wakeSource(flight:Flight){
 const {s,d}=flight
 const pressure=Math.log10(Math.max(1,d.air.pressure))
 const confinement=smooth(pressure,0.8,4.7)
 const heat=smooth(Math.log10(Math.max(1,s.heat)),4.78,6.19)*smooth(d.airspeed,1150,4800)
 const density=smooth(Math.log10(Math.max(1e-10,d.air.density)),-6.8,-3.15)
 const engine=smooth(s.burn,.029,.66)
 if(heat>.026){
  return {entry:true,strength:heat*(.56+.44*density),confinement,
   tint:isGiant(d.id)?1.72:1,rate:645,speed:94+124*smooth(d.airspeed,1700,7950)}
 }
 return {entry:false,strength:engine*.72,confinement,tint:confinement*.73,
  rate:552,speed:(s.vehicle==='starship'?119:83)*(1-.26*confinement)}
}

// Positions are offsets from the ship in world axes; camera cuts never
// transport a parcel across the image. Clear the small history if the display
// resumes with a different camera, reference frame, or time discontinuity.
export class WakeClock{
 private flight?:Flight
 private ship?:Flight['s']
 private primary?:Flight['s']['primary']
 private serial=-1
 private time=0
 private clock=0
 private focal=0
 private eye=new Vector3()
 private direction=new Quaternion()
 private position=new Vector3()

 clear(){this.flight=undefined}

 step(flight:Flight,camera:Camera,dt:number){
  const {s,clock,time,startCount}=flight
  const elapsed=clock-this.clock
  const simulated=time-this.time
  const focal=camera.projectionMatrix.elements[5]
  const cut=this.eye.distanceToSquared(camera.position)>Math.pow(15+s.spec.length*.8,2)||
   Math.abs(this.direction.dot(camera.quaternion))<.952||Math.abs(focal-this.focal)>Math.abs(focal)*.29
  const displaced=Math.max(50,s.u.length()*Math.max(0,simulated)+75)
  const reset=this.flight!==flight||this.ship!==s||this.serial!==startCount||this.primary!==s.primary||cut||
   elapsed<0||elapsed>.43||simulated<-.00001||simulated>Math.max(1.25,elapsed*16)||
   this.position.distanceToSquared(s.p)>displaced*displaced
  this.flight=flight;this.ship=s;this.serial=startCount;this.primary=s.primary
  this.clock=clock;this.time=time;this.focal=focal
  this.position.copy(s.p);this.eye.copy(camera.position);this.direction.copy(camera.quaternion)
  const seconds=reset||flight.paused?0:Math.min(Math.max(0,dt),elapsed,.075)
  return {seconds,reset}
 }
}
