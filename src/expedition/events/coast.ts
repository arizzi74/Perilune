import type {Flight} from '../../sim/flight'
import {elements} from '../../sim/orbit'
import {isCompact,luminous} from '../../sim/world'
import {alarm,survival} from '../survival'
import {forecastHorizon} from './geometry'

// A preview never calls these functions on the live flight. Coasting
// keeps the normal orbit integrator, fuel, heat and crew systems active.
export function coastReason(f:Flight,until:number){
 const {s,d}=f
 if(!Number.isFinite(until)||until<=f.time)return 'This event time has passed.'
 if(until>f.time+forecastHorizon)return 'Live coasting covers the next seven days.'
 if(s.destroyed||f.jump||f.ap||f.plunge||f.lap||f.tesseract)return 'Finish the current flight sequence first.'
 if(f.carrier)return 'Return to the carrier before a long coast.'
 if(s.station||s.sortie||s.rescue||s.rescued?.abandoned)return 'Finish station, sortie or rescue operations before coasting.'
 if(s.throttle>0||s.burn>0||f.axes.lengthSq()||f.translation.lengthSq()||s.omega.lengthSq()>1e-7)
  return 'Cut thrust and stabilize the ship first.'
 const h=survival(f)
 if(h){
  const warning=alarm(h)
  if(warning||h.danger>0)return 'Check crew systems · '+(warning||'Resolve the ship alert before coasting.')
 }
 if(s.onGround)return ''
 if(s.chuteStage||d.alt<d.b.atmos||isCompact(d.id)||luminous(d.id))return 'Move into a stable planetary orbit first.'
 const {pe,ap}=elements(d.b,s.p,s.u)
 if(!(pe>d.b.atmos+Math.min(35000,d.b.orbit*.23)&&ap+d.b.r<d.b.soi*.44))
  return 'Choose a bound orbit clear of the surface and atmosphere.'
 return ''
}

// Sample a free orbit on the same cadence in the worker and in live
// flight. A frame's wall time changes how many samples are displayed,
// never the shape of the predicted trajectory. Bound each crew update
// well inside the emergency grace period, even at 10,000×.
export function observationStep(f:Flight){
 // Space samples by about two ordinary free-flight integration steps.
 const spacing=f.s.onGround?60:Math.max(.25,Math.min(60,.008*Math.sqrt(f.d.r**3/f.d.b.mu)))
 return survival(f)?Math.min(15,spacing):spacing
}
export function advanceSample(f:Flight,seconds:number,rate=10000){
 f.setRate(rate)
 const span=Math.min(.5*f.actualRate,seconds),end=f.time+span
 // Stopping partway through a normal step shifts the following gravity
 // kicks. Use half steps near a planet so repeated stops still resolve
 // the transit of a tiny distant disk. This uses Flight's usual forces.
 const pieces=f.s.onGround?1:Math.min(4,Math.ceil(span/(.002*Math.sqrt(f.d.r**3/f.d.b.mu))))
 const h=survival(f),count=h?.count
 for(let left=pieces;left>0;left--){
  const before=f.time
  f.advance(Math.min(.5,(end-before)/(left*Math.max(1,f.actualRate))))
  if(!(f.time>before)||f.s.destroyed||f.rate!==rate||h&&(h.count!==count||alarm(h)))break
 }
}

export class EventCoast{
 private origin
 private complete=false
 private allowance=0
 private rate:number
 private step:number
 constructor(private f:Flight,readonly until:number){
  const reason=coastReason(f,until)
  if(reason)throw new Error(reason)
  this.origin=f.s.primary
  this.step=observationStep(f)
  this.rate=Math.min(10000,Math.max(this.step*10,(until-f.time)/10))
 }
 get done(){return this.complete}
 stop(){
  if(!this.complete)this.f.setRate(1)
  this.f.paused=true;this.complete=true
 }
 advance(dt:number){
  const f=this.f
  if(this.complete)return ''
  const stop=(message:string)=>{this.stop();return message}
  const reason=coastReason(f,this.until)
  if(reason)return stop(reason)
  if(f.s.primary!==this.origin)return stop('Coast stopped after changing orbital frame.')
  if(!(dt>0&&Number.isFinite(dt)))return ''
  const h=survival(f)
  f.setRate(this.rate)
  this.allowance+=Math.min(.2,dt)*f.actualRate
  for(let i=0;i<128;i++){
   const before=f.time,remaining=this.until-before
   // Stop at the first new crew incident, even before a critical alert.
   const incident=h&&!f.s.onGround&&h.next>h.age?h.next-h.age:Infinity
   const slice=Math.min(this.step,remaining,Math.max(.001,incident),f.actualRate*.5)
   if(this.allowance<slice)break
   const count=h?.count
   advanceSample(f,slice,this.rate)
   this.allowance-=f.time-before
   if(f.s.destroyed)return stop(f.s.destroyed)
   if(!(f.time>before)||f.s.primary!==this.origin)return stop('Coast stopped after a change in flight conditions.')
   if(h&&(h.count!==count||alarm(h)||h.danger>0))
    return stop('Crew alert · '+(alarm(h)||h.lastAlarm||'Check crew systems')+' · Flight paused.')
   if(f.time>=this.until-.0005)return stop('Flight paused at the observation time.')
   const problem=coastReason(f,this.until)
   if(problem)return stop(problem)
  }
  return ''
 }
}
