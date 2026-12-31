import {type Flight} from '../../sim/flight'
import {type Craft,type Thrust} from '../../sim/ship'
import {v} from '../../sim/math'
import {contactApertureRadius,contactAxis,contactCantorHalfDepth,contactCantorRadius,contactGateHalfDepth,contactLocalPoint,
 contactRadius,contactWorldPoint,inContactAperture,type ContactVector} from './contact-geometry'
import {deepPreset,isContact,responseDelay,responseLength,type DeepState} from './model'
import {flyDeep} from './flight'

export {responseDelay,responseLength} from './model'
export const outboundLimit=3200
export const arrivalSpeed=121
export const contactRange=95000
export function shipClearance(s:Craft){
 return .5*Math.hypot(s.spec.length,s.spec.beam)+12
}
// Analytic swept test against the two cylindrical envelopes. Even a very
// high time compression cannot carry the hull through a ring between samples.
export function contactSweep(start:ContactVector,end:ContactVector,clearance:number){
 const [x,y,z]=contactLocalPoint(start)
 const [u,w,h]=contactLocalPoint(end)
 const dx=u-x,dy=w-y,dz=h-z,travel=dx*dx+dy*dy
 const at=(t:number)=>Math.hypot(x+t*dx,y+t*dy)
 const slab=(depth:number,inner:number,outer:number)=>{
  let a=0,b=1
  if(Math.abs(dz)<1e-10){
   if(Math.abs(z)>=depth)return false
  }else{
   const i=(depth-z)/dz,j=(-depth-z)/dz
   a=Math.max(0,Math.min(i,j));b=Math.min(1,Math.max(i,j))
   if(b<a)return false
  }
  const k=travel?Math.max(a,Math.min(b,-(x*dx+y*dy)/travel)):a
  return at(k)<outer&&Math.max(at(a),at(b))>inner
 }
 if(slab(contactCantorHalfDepth+clearance,-1,contactCantorRadius+clearance)||
   slab(contactGateHalfDepth+clearance,contactApertureRadius-clearance,contactRadius+clearance))return 'collision'
 if(z>=0&&h<0&&inContactAperture([x-dx*z/dz,y-dy*z/dz,0],clearance))return 'passed'
 return 'clear'
}
export function gateCrossingTime(start:ContactVector,end:ContactVector,t:number,dt:number){
 const a=contactLocalPoint(start)[2],b=contactLocalPoint(end)[2]
 return t+dt*a/(a-b)
}
export function blockedByChoir(s:Craft,dt:number){
 const d=s.deep
 if(!d||!isContact(d.id))return false
 return contactSweep(d.local,v(...d.local).addScaledVector(s.u,dt).toArray(),shipClearance(s))==='collision'
}
export function contactProgress(d:DeepState,time:number){
 return d.answer==null?0:Math.min(1,Math.max(0,(time-d.answer)/responseLength))
}
export function signal(f:Flight){
 const d=f.s.deep
 if(!d||!isContact(d.id)||f.jump||f.s.destroyed)return f.note('Coast near the Choir Gate to transmit.','warn')
 if(Math.hypot(...d.local)>contactRange)return f.note('Return to within 95 km of the Choir.','warn')
 if(d.pulse!=null&&f.time-d.pulse<responseDelay)return f.note('Listening for an echo')
 d.pulse=f.time
 d.answer??=f.time+responseDelay
 f.paused=false;f.setTimeAuto()
 return f.note('Beacon sent · Three pulses','good')
}
export function assistUnavailable(s:Craft){
 if(s.services?.enabled&&(s.services.health[3]<.25||s.services.battery<=0))return 'Guidance offline. Restore the power bus or reset avionics.'
 if(s.available<=0)return 'No thrust available. Restore the main engine before engaging passage assist.'
}
export function alignPassage(f:Flight,assisted=false){
 const d=f.s.deep,gate=deepPreset('gate')!
 if(!d||!isContact(d.id))return f.note('Approach the Choir Gate first.','warn')
 if(contactProgress(d,f.time)<1)return f.note(d.answer==null?'Send a beacon to the Choir first.':'Wait for the Choir to open the passage.','warn')
 if(f.s.destroyed||f.jump)return f.note('Coast near the Choir Gate first.','warn')
 const failure=assisted&&assistUnavailable(f.s)
 if(failure)return f.note(failure,'warn')
 if(assisted&&f.s.deltaV<arrivalSpeed+1)return f.note('Passage assist needs 122 m/s of propellant reserve.','warn')
 if(!f.jump&&v(...d.local).distanceTo(v(...gate.local))<.1&&f.s.u.length()<.001){
  f.cancel(true);f.paused=false;d.approach=assisted
  d.focus=gate.focus;d.look='choir'
  f.s.control='target'
  return f.note(assisted?'Auto passage · Follow the visitors':'Aligned · Thrust along the marked passage','good')
 }
 gate.approach=assisted
 return flyDeep(f,gate,9.9)
}
export function passageThrust(s:Craft,dt:number):Thrust{
 const dir=v(...contactAxis).negate()
 return {dir,up:v(0,1),acc:Math.min(6,s.available,Math.max(0,arrivalSpeed-s.u.dot(dir))/dt)}
}
export function pointAtGate(d:DeepState){
 const gaze=v(...d.local).negate()
 if(gaze.length()>1)d.focus=gaze.normalize().toArray()
 d.look='choir'
}
// The gate pilot follows a straight, obstacle-free chord, then cuts thrust.
// The ship keeps its outbound momentum until the pilot chooses a new course.
export function departGate(f:Flight){
 const d=f.s.deep
 if(!d||!isContact(d.id)||!d.passed||contactLocalPoint(d.local)[2]>-outboundLimit)return false
 if(d.approach){
  f.cancel(true)
  pointAtGate(d)
  f.note('Through the Choir · An escort has answered.','good')
 }
 return true
}
export function entryGuide(d:DeepState){
 const [x,y,z]=contactLocalPoint(d.local)
 return {x,y,z,offset:Math.hypot(x-3800,y),ahead:contactWorldPoint([3800,0,-outboundLimit])}
}
