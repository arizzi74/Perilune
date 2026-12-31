import type {PerspectiveCamera} from 'three'
import type {Flight} from '../sim/flight'
import {clamp,cross,forward,orient,right,smooth,tangent,up,RAD} from '../sim/math'
import {B} from '../sim/world'
import {novaShockAt} from './nova-model'
import {swarmAge,ENCLOSURE} from './state'

// A camera boom around the real hull. The shot keeps the limb, a double
// transit and the vehicle in view. Yaw, pitch and zoom are still the pilot's.
export function jovianCamera(cam:PerspectiveCamera,f:Flight,still=false,yaw=0,pitch=0,zoom=1){
 const {s}=f
 if(!f.odyssey?.guided||f.odyssey.chapter!=='jupiter'||s.primary!=='jupiter'||
  s.onGround||s.destroyed||f.ap||s.deep||f.jump||s.p.length()<1.55*B.jupiter.r)return false
 const age=swarmAge(f),fire=age-ENCLOSURE,aspect=cam.aspect,minor=Math.min(1,aspect)
 const bloom=still?0:smooth(fire,-5,4)*(1-smooth(fire,13,35))
 const draw=still?0:smooth(age,0,45)*(1-smooth(fire,-5,4))
 const pan=still?0:smooth(age,3,58)
 const shock=still?0:novaShockAt(fire,s.p.length())
 const subject=s.p.clone().normalize().negate(),pole=tangent(B.jupiter.pole,subject)
 const side=cross(subject,pole),phone=clamp((1.06-aspect)/.6)
 const angle=Math.asin(clamp(B.jupiter.r/s.p.length()))
 const angular=2*Math.atan(Math.tan(angle)*1.46)/RAD
 // The tighter shot ends before breakout. Open back out for the ejecta.
 const aperture=clamp(angular+4-10*draw+13*bloom,24,91)
 const half=Math.tan(aperture*RAD/2)/minor
 const fov=clamp(2*Math.atan(half)/RAD,18,118),h=Math.tan(fov*RAD/2)
 const offsetX=(.117-.077*pan)*(1-.9*phone)*Math.min(aspect,1.9)
 const offsetY=.045+.115*phone+.025*bloom
 const aim=subject.addScaledVector(side,-offsetX*h).addScaledVector(pole,-offsetY*h)
 cam.quaternion.copy(orient(aim,pole))
 cam.rotateZ(.106-.176*pan+shock*.003*Math.sin(fire*19))
 cam.rotateY(-yaw);cam.rotateX(-pitch+shock*.0015*Math.sin(fire*27))
 const span=Math.max(s.spec.length,s.spec.beam)
 const extent=(.32-.09*draw-.074*bloom+.018*pan)*(1-.1*phone)
 const range=span*zoom/(extent*2*h*minor)
 const x=(-.535+.105*pan+.118*phone)*Math.min(aspect,1.88)
 const y=-.46+.035*pan-.012*phone
 cam.position.copy(forward(cam.quaternion)).addScaledVector(right(cam.quaternion),h*x)
  .addScaledVector(up(cam.quaternion),h*y).multiplyScalar(-range)
 cam.near=Math.max(.08,range*.018);cam.far=Math.max(230000,range*3)
 cam.fov=fov;cam.updateProjectionMatrix();cam.updateMatrixWorld()
 return true
}
