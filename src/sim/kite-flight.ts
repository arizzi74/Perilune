import type {Flight} from './flight'
import {clamp,mix,smooth,TAU} from './math'

// Span, leading edge, trailing edge and spar thickness, in metres.
export const sections=[
 [.32,-.13,.14,.123],[1.22,-.31,.48,.109],[2.12,-.439,.758,.095],
 [4.57,-.47,.85,.084],[8.85,-.411,.857,.067],[12.25,-.28,.725,.052],
 [13.02,-.209,.64,.04],[13.49,-.072,.421,.036],[13.81,.161,.308,.024]
]
export const kiteSpan=sections[sections.length-1][0]
export const strokeAngle=.207
export const bladeScale=(pair:number)=>1-.032*Math.max(0,pair-1)

// Nominal crank rate. The four opposed pairs drive through separate
// eccentrics on the same shaft, so load changes must preserve phase.
export const kiteStroke=TAU*14.25
export type KiteStand='idle'|'test'
export function kiteBench(power:number,fold=0,idle=false){
 const run=smooth(power,0,.49)
 const amplitude=(idle?.105:0)+(idle?.895:1)*Math.sqrt(run)
 return {fold,amplitude:amplitude*(1-smooth(fold,.045,.45)),
  hz:mix(6.7,15.7,Math.sqrt(run)),bank:0,flare:0}
}

export function kiteMotion({s,d,jump,port}:Flight,test=0){
 return kiteDrive(s,d,port?.bank??0,Math.max(test,jump?.intensity??0))
}
export function kiteDrive(s:Flight['s'],d:Flight['d'],roll:number,test=0){
 // Supersonic flow progressively sweeps the wings back. In vacuum they
 // stay locked in the selected position, even under full rocket thrust.
 const air=smooth(d.air.density,.001,.064)
 const transonic=air*smooth(d.mach,.75,1.08)
 const parking=s.onGround?1:s.gear*(1-smooth(d.height,.14,5.6))
 const fold=Math.max(test,parking,transonic)
 const thrust=clamp(s.burn),load=clamp((s.load??0)*.62)
 const bank=clamp(roll,-.7,.7)
 const slow=smooth(d.mach,.73,.11)
 const near=1-smooth(d.height,9,47)
 const flare=near*slow*smooth(-d.vr,.2,7)
 const climb=slow*smooth(d.vr,.7,16)
 const effort=clamp(.65*Math.sqrt(thrust)+.52*load+.28*climb+.23*flare+.19*Math.abs(bank))
 // At useful dynamic pressure the foils can glide. Easing off the
 // throttle unloads them, but in a hover the drive must keep working.
 const glide=smooth(d.pressure,1200,5200)*(1-smooth(effort,.05,.45))*(1-near)
 const fast=smooth(d.mach,.32,.82)
 const hz=kiteStroke/TAU-1.6+4.25*effort-1.7*fast-4.9*glide
 const running=air*(1-smooth(fold,.045,.45))*(1-smooth(d.mach,.78,.97))
 const travel=(.8+.2*effort)*(1-.91*glide)*(1-.42*fast)
 // Limit peak transverse speed at the 13.81 m tip. Reserve part of
 // the local sonic margin for forward travel and elastic tip lag.
 const tipSpeed=(d.air.sound||340)*Math.sqrt(Math.max(0,.84**2-d.mach**2))
 const limit=tipSpeed/(TAU*hz*kiteSpan*strokeAngle)
 const amplitude=s.destroyed||s.prop===0?0:running*Math.min(travel,limit)
 return {fold,amplitude,hz,bank,flare:flare*amplitude}
}
export type KiteMotion=ReturnType<typeof kiteMotion>

// Use elapsed flight time instead of a frame counter. A second draw of
// the same instant (reflections, a paused camera pan) holds both the
// angle and the duration of the last exposure.
export class KiteCrank{
 private time=-1
 private speed=0
 private phase=0
 private owner?:object
 private frame=1/60
 advance(owner:object,clock:number,hz:number){
  const dt=clock-this.time
  if(this.owner!==owner||dt<0){
   this.phase=TAU*((clock*hz)%1)
   this.frame=1/60
  }else if(dt>0){
   this.phase=(this.phase+Math.PI*(this.speed+hz)*dt)%TAU
   this.frame=mix(this.frame,clamp(dt,1/180,.1),1-Math.exp(-dt*21))
  }
  this.time=clock;this.owner=owner;this.speed=hz
  // Longer virtual shutters near and beyond Nyquist replace the
  // backwards, strobing stroke that a short exposure would otherwise show.
  const rate=this.frame*hz
  return {phase:this.phase,exposure:TAU*mix(.79*rate,.985,smooth(rate,.22,.71))}
 }
}
