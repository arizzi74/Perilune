import {clamp,Q,smooth,v,G0} from '../sim/math'
import type {Flight} from '../sim/flight'
import type {Group} from 'three'
import type {Surface} from './surface'

// These are display seconds, like the waves and the recorded camera.
// Saved or preset sites start afloat and have no incoming impulse.
export function splashAge(f:Flight){
 return f.splash?Math.max(0,f.clock-f.splash.clock):10
}
export const collarRadius=(age:number)=>4.67+1.29*smooth(age,0,.61)
export const splashRate=(gravity:number)=>Math.sqrt(clamp(gravity/G0,.16,4))

// Sample the same metre-scale displacement as the water shader. Average
// across the buoyancy ring, which cannot follow each short chop crest.
// Only the model moves. Contact, HUD and the EVA origin stay at the datum.
export class Buoyancy{
 private inverse=new Q()
 private tilt=new Q()
 private origin=v()
 private up=v()
 private readonly reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
 pose(f:Flight,sea:Pick<Surface,'group'|'body'|'surfaceHeight'>,hull:Group){
  const {s,d}=f,t=splashAge(f),reduced=this.reduced?.matches
  hull.position.setScalar(0)
  hull.quaternion.copy(s.q)
  const settle=smooth(t,.02,.93)
  const rate=splashRate(d.gravity)
  const impulse=clamp((f.splash?.speed??0)/(4.6*rate),0,.53)
  let heave=-impulse*Math.exp(-2.27*rate*t)*Math.sin(4.6*rate*t)*(reduced?.35:1)
  // Miller's kilometre-scale tidal face already sets altitude and the
  // surface-normal attitude in the physics layer. Do not apply it twice.
  if(d.id!=='miller'&&sea.group.visible&&sea.body===d.id){
   const {x,y,z}=this.origin.copy(sea.group.position).negate().applyQuaternion(this.inverse.copy(sea.group.quaternion).invert())
   const r=4.8,left=sea.surfaceHeight(x-r,z),right=sea.surfaceHeight(x+r,z)
   const back=sea.surfaceHeight(x,z+r),front=sea.surfaceHeight(x,z-r)
   const mean=(left+right+front+back)*.25+d.contact-y
   heave+=clamp(mean,-.72,.72)*settle*(reduced?.61:.91)
   const up=this.up.set(left-right,0,front-back).multiplyScalar(.5/r).clampLength(0,.068)
   up.multiplyScalar(settle*(reduced?.38:.89));up.y=1
   up.normalize().applyQuaternion(sea.group.quaternion)
   hull.quaternion.premultiply(this.tilt.setFromUnitVectors(d.n,up))
   // Rock about the collar, leaving its centre above the contact point.
   hull.position.subVectors(up,d.n).multiplyScalar(s.spec.floatHeight)
  }
  hull.position.addScaledVector(d.n,heave)
 }
}
