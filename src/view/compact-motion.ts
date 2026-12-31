import {inboundRay,localVelocity} from '../expedition/gravity/model'
import type {Flight} from '../sim/flight'
import {clamp,orient,Q,smooth,V} from '../sim/math'
import {isCompact} from '../sim/world'

// Ease only the operator's switch. Velocity and direction always come from
// the current sample, including after a seek or a time-lapse frame.
export class CompactMotion{
 private ship?:Flight['s']
 private primary=''
 private mix=0
 step(f:Flight,dt:number,enabled:boolean){
  if(this.ship!==f.s||this.primary!==f.d.id)this.mix=+enabled
  this.ship=f.s
  this.primary=f.d.id
  if(!isCompact(f.d.id)||f.falling||f.jump)this.mix=0
  else this.mix=clamp(this.mix+(enabled?1:-1)*clamp(dt,0,.08)/.36)
  return this.beta(f,enabled)
 }
 beta(f:Flight,enabled:boolean){
  if(!isCompact(f.d.id)||f.falling||f.jump)return
  const strength=this.ship===f.s&&this.primary===f.d.id?smooth(this.mix):+enabled
  if(strength>0)return localVelocity(f.d).multiplyScalar(strength)
 }
}

// Invert the shader's observer-to-sky transform. Rotate the complete
// optical basis so a near-polar view cannot roll over as boost changes.
export function trackCompact(source:V,pole:V,beta?:V){
 const pose=orient(source,pole)
 if(!beta)return pose
 const line=source.clone().normalize()
 const apparent=inboundRay(line,beta.clone().negate()).direction
 return pose.premultiply(new Q().setFromUnitVectors(line,apparent))
}
