import type {PerspectiveCamera} from 'three'
import {clamp,mix,orient,Q,smooth,v} from '../sim/math'
import type {PortFlight} from './approach'
import {stalk} from './worm-path'

const up=v(0,1)
// Eye, horizon and heading are in the same tangent frame as the parked
// hull. The long lens sees a distant breach behind the ship. Crane over
// the vessel while the animal is under the dunes, then circle its neck.
export function huntCamera(cam:PerspectiveCamera,p:PortFlight,still:boolean,yaw=0,pitch=0,zoom=1){
 const h=p.hunt!,d=h.diameter,t=h.age
 const scale=d/156,beam=d>220?4.2:d>172?1.95:1
 const b=stalk(t,d)
 const portrait=clamp(1/cam.aspect,1,2.52)
 const press=smooth(t,.54,7.44),crane=smooth(t,11.44,18.86)
 const crest=smooth(t,18.96,21.5),pan=smooth(t,21.72,26.67)
 const advance=smooth(t,22.94,28.46),depart=smooth(t,27,31)
 const wide=smooth(t,7.8,14)
 const turn=still?0:.14-.018*press+.52*crane+.5*crest+1.23*pan+.16*depart
 const extend=1+.39*(portrait-1)
 const longLens=(54+27*press-20*wide)*beam*extend
 const close=mix(.59,.16,crest)*d
 const arm=mix(longLens,close,crane)+(3.53*pan+.36*advance)*d*extend
 const bow=(5.18+.95*press+3.09*wide)*beam
 const lift=mix(0,Math.max(0,b.height)*.85,smooth(t,19.1,21.9))*(1-pan)
 const height=mix(bow,d*(1.07-.20*crest)*extend,crane)+lift+(d*.49*pan-d*.98*advance)
 const angle=turn+clamp(yaw,-1.7,1.7)*crane
 const shake=still?0:(.0011*smooth(t,2,6)*(1-smooth(t,7,12))+.006*smooth(t,15.2,19.5)*(1-smooth(t,20.25,22.48))+.0015*pan*(1-depart))
 const roll=shake*(Math.sin(17*t)+.64*Math.sin(29*t))
 const eye=v(-Math.sin(angle)*arm,height,-Math.cos(angle)*arm)
 const focus=v(b.x*pan*.56,pan*d*(.84-.5*depart),b.z*pan*.56)
 // A wide, fixed vantage for reduced motion. Two stable shots preserve
 // both the view across the dunes and sight down the open mouth.
 if(still){
  if(t<13.2)eye.set(0,5*beam,-88*beam*extend)
  else eye.set(-.84*d*extend,2.68*d*extend,-.27*d*extend)
 }
 // Check intervening ridges before committing to a low-angle track.
 // Sample in the same chart used for the craft's gear contact.
 if(t<18.2){
  const c=Math.cos(h.bearing),s=Math.sin(h.bearing)
  const dx=eye.x*c+eye.z*s,dz=eye.z*c-eye.x*s
  const samples=Math.min(48,Math.ceil(Math.hypot(dx,dz)/3))
  let top=eye.y
  for(let i=1;i<=samples;i++){
   const k=i/samples,x=p.p.x+dx*k,z=p.p.z+dz*k
   const y=Math.max(p.ground(x,z),p.heightAt?.(x,z)??-Infinity)
   top=Math.max(top,(y-p.p.y+.8)/k+2)
  }
  eye.y=mix(Math.min(top,eye.y+90),eye.y,smooth(t,12.25,18.16))
 }
 const look=focus.sub(eye).normalize()
 if(!still&&t<17.94){
  const crest=v(b.x,Math.max(0,b.height)*.45,b.z).sub(eye).normalize()
  look.lerp(crest,.456*smooth(t,10.66,13.71)*smooth(t,17.92,16.98)).normalize()
 }
 const openAz=(still?0:.022)+.17*clamp(b.x/Math.max(1,b.z),-.24,.24)
 const openPitch=.032+.006*press-.081*wide-.48*Math.max(0,Math.atan2(eye.y-bow,arm))*(1-smooth(t,9.81,12.34))
 const sky=v(Math.sin(openAz),openPitch,Math.cos(openAz)).normalize()
 const wideShot=still?Number(t>=13.2):smooth(t,10.85,14.18)
 sky.lerp(look,wideShot).normalize()
 const frame=p.horizon.clone().multiply(new Q().setFromAxisAngle(up,h.bearing))
 const tilt=clamp(pitch,-.62,.62)+shake*(Math.sin(21.33*t)+.37*Math.cos(38.56*t))
 const head=orient(sky,up)
 cam.position.copy(eye).applyQuaternion(frame)
 cam.quaternion.copy(frame).multiply(head)
 if(!still)cam.rotateZ(roll)
 cam.rotateX(-tilt)
 if(yaw&&!still)cam.rotateY(-yaw*(1-crane))
 const prime=still?41:44-15.5*press+31*wide
 let fov=still?t<13.2?prime:60:mix(prime,65,crane)-19.56*pan+2.5*depart
 fov+=Math.min(1,portrait-1)*(still?18:22)
 cam.fov=clamp(fov*zoom,18,106)
 cam.near=.23*scale;cam.far=160000
 cam.updateProjectionMatrix();cam.updateMatrixWorld()
}
