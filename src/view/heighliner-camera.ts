import {Q,v,forward,clamp,mix,smooth,TAU} from '../sim/math'
import {B} from '../sim/world'
import {toBore,type LinerFrame,clearRadius,halfBore} from '../sim/heighliner'
import type {PerspectiveCamera,Vector3} from 'three'

// Find the field angle occupied by a limb along one view axis.
function limb(x:number,z:number,r:number){
 const theta=Math.atan2(x,-z),edge=Math.asin(clamp(r/Math.hypot(x,z)))
 return [Math.tan(theta-edge),Math.tan(theta+edge)]
}

// Compose the exterior from its actual extent and the planet's tangent
// cone. This is calculated only on entering the view or changing aspect.
// Dolly and orbit gestures remain independent of the framing calculation.
export function exteriorComposition(frame:LinerFrame,aspect:number){
 const {id}=frame
 const roll=mix(-1.11,-.16,smooth(aspect,.75,1.58))
 const pose=exteriorRotation(frame,0,0)
 const offset=forward(pose).multiplyScalar(-31000)
 const planet=frame.p.clone().negate().sub(offset)
 const radius=B[id].r*(id==='saturn'?2.21:id==='uranus'?1.16:1.04)
 const turn=new Q().setFromAxisAngle(v(0,0,1),roll)
 const point=v()
 let half=0
 for(let iteration=0;iteration<3;iteration++){
  const inv=pose.clone().multiply(turn).invert()
  const p=planet.clone().applyQuaternion(inv)
  let [x0,x1]=limb(p.x,p.z,radius)
  let [y0,y1]=limb(p.y,p.z,radius)
  // Sample the lip and the two widest collars independently. A bounding
  // sphere around a long cylinder would leave large empty margins.
  for(const z of [-12000,-10500,-5900,5900,10500,12000]){
   const r=Math.abs(z)===12000?5500:6400
   for(let i=0;i<32;i++){
    const a=TAU*i/32
    point.set(r*Math.cos(a),r*Math.sin(a),z).applyQuaternion(frame.q).sub(offset).applyQuaternion(inv)
    x0=Math.min(x0,-point.x/point.z);x1=Math.max(x1,-point.x/point.z)
    y0=Math.min(y0,-point.y/point.z);y1=Math.max(y1,-point.y/point.z)
   }
  }
  half=Math.max((x1-x0)*.56/aspect,(y1-y0)*(aspect<1?.75:.655))
  if(iteration<2)turn.multiply(new Q().setFromUnitVectors(v(0,0,-1),v((x0+x1)*.5,(y0+y1)*.5,-1).normalize()))
 }
 return {id,aspect,turn,half}
}
export function exteriorRotation(frame:LinerFrame,yaw:number,pitch:number){
 return frame.q.clone().multiply(new Q().setFromAxisAngle(v(0,1),-2.59-yaw))
  .multiply(new Q().setFromAxisAngle(v(1),-.16-pitch))
}

// Prevent a long chase boom from poking through a wall when a carrier
// rolls close to a rib. Swing the view along the inner face and keep the
// vessel at the same point on the screen. This never changes flight pose.
export function clearChaseBoom(cam:PerspectiveCamera,frame:LinerFrame,ship:Vector3){
 const eye=toBore(frame,ship.clone().add(cam.position))
 const radius=Math.hypot(eye.x,eye.y),limit=clearRadius-105
 if(radius<limit)return
 const origin=toBore(frame,ship)
 const axial=Math.min(Math.abs(eye.z),Math.abs(origin.z))
 if((eye.z*origin.z>0&&axial>=halfBore+4000)||Math.hypot(origin.x,origin.y)>clearRadius)return
 const scale=mix(limit/radius,1,eye.z*origin.z>0?smooth(axial,halfBore,halfBore+4000):0)
 const change=v(eye.x*(scale-1),eye.y*(scale-1),0).applyQuaternion(frame.q)
 const before=cam.position.clone().normalize()
 cam.position.add(change)
 cam.quaternion.premultiply(new Q().setFromUnitVectors(before,cam.position.clone().normalize()))
}
