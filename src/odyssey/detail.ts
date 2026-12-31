import type {PerspectiveCamera} from 'three'
import {clamp,cross,mix,orient,RAD,smooth,tangent,v} from '../sim/math'
import type {Flight} from '../sim/flight'
import type {Surface} from '../view/surface'
import {atMonolith,inViewingOrbit} from './contact'
import {LUNAR_ECLIPSE} from './lunar-site'
import {lunarAge,lunarFace,swarmAge,ENCLOSURE,SECOND_SUN} from './state'

// The magnified views are still live. The surface camera rides in the
// landmark frame and the orbital telescope follows the actual Jovian limb.
export function detailFrame(cam:PerspectiveCamera,f:Flight,ground:Surface,yaw=0,pitch=0,zoom=1,quiet=false){
 if(!f.odyssey?.guided||f.ap||f.jump||f.s.destroyed||f.s.throttle||f.s.burn>.01)return false
 const age=swarmAge(f),phone=Math.max(.31,Math.min(1,cam.aspect))
 if(age>=0&&age<SECOND_SUN&&inViewingOrbit(f)){
  const s=f.s,aim=s.p.clone().normalize().negate(),pole=tangent(f.d.b.pole,aim)
  const half=Math.asin(clamp(f.d.b.r/s.p.length()))
  const scan=quiet?.5:smooth(age,9,38)
  const fire=quiet?.65:smooth(age,ENCLOSURE-.5,ENCLOSURE+5)
  const detail=quiet?.55:smooth(age,3,17)*(1-smooth(age,38,53))
  // Slide across the terminator as the descending streams meet. The
  // larger angular aperture at ignition leaves the corona in the shot.
  const pan=mix(-.43,.41,scan)*detail
  const side=cross(aim,pole)
  aim.addScaledVector(side,Math.tan(half*pan)).addScaledVector(pole,Math.tan(half*(.46-.49*scan)*detail)).normalize()
  cam.quaternion.copy(orient(aim,pole))
  cam.rotateZ(.09-scan*.17)
  const lens=Math.tan(half)*(.81-.47*detail+.19*fire)*zoom
  cam.rotateY(-yaw*Math.min(1,half*1.35))
  cam.rotateX(-pitch*Math.min(1,half*1.35))
  // The lens sits ahead of the ship to keep the near hull out of the cone.
  cam.position.set(0,0,-1).applyQuaternion(cam.quaternion).multiplyScalar(Math.max(s.spec.beam,s.spec.length)*1.5)
  cam.fov=clamp(2*Math.atan(lens/phone)/RAD,.0001,116)
 }else if(lunarAge(f)>=0&&atMonolith(f)){
  const monument=ground.monolith.group,signal=ground.monolith.signal
  if(!monument.visible||!signal)return false
  const age=lunarAge(f),face=lunarFace(f),track=quiet?0:smooth(age,1,11)
  const focus=quiet?1:smooth(age,.6,5.9)*(1-smooth(age,11.3,15.2))
  const target=v(LUNAR_ECLIPSE.x,LUNAR_ECLIPSE.y,face*LUNAR_ECLIPSE.z)
  if(signal.visible&&!quiet)target.lerp(signal.position,smooth(age,1.9,3.8)*(1-smooth(age,11.56,14.4)))
  target.lerp(v(0,20,face),1-focus)
  const bearing=clamp(.27-.55*track+yaw,-1.23,1.23)
  const height=clamp(-.18+track*.3-pitch,-.91,1.11)
  const radius=Math.max(9.8,(57-36*focus)*clamp(zoom,.48,2.1))
  // Orbit the answering face with the same screen-space drag direction.
  const eye=v(face*Math.sin(bearing)*Math.cos(height),Math.sin(height),face*Math.cos(bearing)*Math.cos(height))
   .multiplyScalar(radius).add(target)
  eye.z=face*Math.max(10,face*eye.z)
  const local=(p:typeof eye)=>p.applyQuaternion(monument.quaternion).add(monument.position)
  local(eye);local(target)
  eye.y=Math.max(eye.y,ground.surfaceHeight(eye.x,eye.z)+2.25)
  const layer=ground.group
  cam.quaternion.copy(layer.quaternion).multiply(orient(target.sub(eye),v(0,1)))
  cam.position.copy(eye).applyQuaternion(layer.quaternion).add(layer.position)
  cam.fov=2*Math.atan((.617-.184*focus)/Math.max(.4,phone))/RAD
 }else return false
 cam.near=.18;cam.far=230000
 cam.updateProjectionMatrix();cam.updateMatrixWorld()
 return true
}
