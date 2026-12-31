import type {Flight} from '../../sim/flight'
import {clamp,Q,RAD,v} from '../../sim/math'
import {adapter,closingLimit,relativePort,stations} from './orbit'

// Fixed-axis inspection camera, set back into the approach tunnel. The
// orbiter looks up through the bay. Rotating the ship moves the sight, so
// a bad attitude cannot be hidden by an automatic look-at.
export function portPose(f:Flight,aspect:number,zoom=1){
 const s=f.s,t=s.station!,r=relativePort(s,t)
 const q=s.q.clone()
 if(s.vehicle==='shuttle')q.multiply(new Q().setFromAxisAngle(v(1),Math.PI/2))
 const setback=t.id==='csm'?1.76:2.55
 const eye=adapter(s).applyQuaternion(s.q).add(v(0,0,setback).applyQuaternion(q))
 const port=v().fromArray(t.p).sub(s.p).add(v(0,0,stations[t.id].port).applyQuaternion(r.q))
 const direction=port.sub(eye).applyQuaternion(q.clone().invert())
 const distance=Math.max(0,r.gap)
 const span=(t.id==='csm'?1.75:2.43)+Math.sqrt(distance)*.2+distance*.124
 const lens=clamp(zoom*span/(distance+setback)/Math.min(1,aspect),.068,1.94)
 const z=Math.max(.001,-direction.z)
 const x=direction.x/(z*lens*aspect),y=-direction.y/(z*lens)
 return {eye,q,fov:2*Math.atan(lens)/RAD,r,x,y,behind:direction.z>=0}
}

// Recommended speed for the training model, including its finite RCS
// braking authority. Capture uses the magnitude of the relative velocity,
// including lateral drift, so a safe axial speed alone is insufficient.
export function portGuide(f:Flight,r:ReturnType<typeof relativePort>){
 const s=f.s,closure=Math.max(0,r.gap),acceleration=s.prop?s.spec.rcs/s.mass:0
 const aligned=r.offset<=.32&&r.angle<6*RAD&&s.omega.length()<.05
 const aim=r.angle>5*RAD||r.offset>.32+.08*Math.max(0,closure-2)
 const limit=aim?0:closingLimit(acceleration,closure)
 const danger=closure<1.1&&r.speed>.25||r.closing>limit+.095
 const label=!s.prop?'NO RCS':danger?'BRAKE':r.angle>=6*RAD||s.omega.length()>=.05?'ATTITUDE':aim?'CENTER':
  r.closing<-.02?'OPENING':closure<.72&&aligned&&r.speed<=.25&&r.closing>=0?'CAPTURE':r.closing<.005?'HOLD':'APPROACH'
 return {limit,danger,aligned,label}
}

// Resolve the shortest rotation toward the desired attitude in the ship’s
// own control axes. This also handles the Orbiter's upward-facing camera.
export function steeringCue(f:Flight,r:ReturnType<typeof relativePort>){
 const q=f.s.q.clone().invert().multiply(r.aim)
 const sign=q.w<0?-1:1
 const x=q.x*sign,y=q.y*sign,z=q.z*sign
 if(Math.abs(x)>Math.max(Math.abs(y),Math.abs(z)))return x>0?
  {label:'PITCH UP',key:'S',touch:'STICK ↓'}:{label:'PITCH DOWN',key:'W',touch:'STICK ↑'}
 if(Math.abs(y)>Math.abs(z))return y>0?
  {label:'YAW LEFT',key:'A',touch:'STICK ←'}:{label:'YAW RIGHT',key:'D',touch:'STICK →'}
 return z>0?{label:'ROLL LEFT',key:'Q',touch:'ROLL LEFT'}:{label:'ROLL RIGHT',key:'E',touch:'ROLL RIGHT'}
}
