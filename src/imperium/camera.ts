import type {Flight} from '../sim/flight'
import type {Rig} from '../view/rig'
import {v,Q,type V,orient,clamp,smooth,mix} from '../sim/math'
import {hullAttitude} from '../sim/ship'
import {padX} from './districts'
import {siteFrame,localPoint,type PortFlight} from './approach'
import {worldOf,isImperial} from './orbits'
import {isDuneVehicle} from '../sim/vehicles'
import {groundHeight} from './terrain'
const X=v(1),Y=v(0,1),Z=v(0,0,1)
let still:MediaQueryList|undefined
type LocalLens=Pick<PortFlight,'p'|'id'|'world'|'heightAt'|'yaw'|'bank'|'lighting'|'panorama'|'frame'>&Partial<Pick<PortFlight,'ground'|'horizon'>>
// Sweep the camera arm in local metres. The eye and the ship can both
// clear a steep parapet while the sight line between them crosses it.
function clearArm(boom:V,p:LocalLens,padding:number){
 const span=Math.hypot(boom.x,boom.z)
 const steps=clamp(Math.ceil(span/3),1,320)
 const dx=boom.z*2/Math.max(.1,span),dz=-boom.x*2/Math.max(.1,span)
 for(let i=1;i<=steps;i++){
  const t=i/steps,x=p.p.x+boom.x*t,z=p.p.z+boom.z*t
  const bounds=p.heightAt
  const roof=bounds?Math.max(bounds(x,z),bounds(x+dx,z+dz),bounds(x-dx,z-dz),bounds(x+dz,z-dx),bounds(x-dz,z+dx)):-Infinity
  const top=Math.max(p.ground?.(x,z)??groundHeight(x,z,p.world),roof)
  boom.y=Math.max(boom.y,(top-p.p.y)/t+padding)
 }
}
// All offsets are in metres relative to the pilot's inertial position.
// Keep the wheel and drag gestures live through final approach and contact.
export function imperialCamera(rig:Rig,f:Flight,_dt:number,p:LocalLens|undefined=f.port){
 if(!p||rig.weather||rig.mode==='target')return false
 const cam=rig.camera,s=f.s,portrait=cam.aspect<1
 const hull=s.vehicle==='ornithopter',barge=s.vehicle==='lighter'
 const distance=(hull?41:barge?207:91)*Math.max(1,1/cam.aspect)**.83*rig.zoom
 const altitude=p.p.y-s.spec.gearHeight-(p.ground?.(p.p.x,p.p.z)??0)
 const low=smooth(altitude,0,200)
 const horizon=p.horizon??p.frame
 const yaw=p.yaw+rig.yaw
 const turn=new Q().setFromAxisAngle(Y,yaw)
 if(rig.first){
  cam.near=.12
  cam.position.set(0,hull?.65:barge?11.8:2.4,hull?-6.65:barge?-35:-14.8).applyQuaternion(hullAttitude(s))
  cam.quaternion.copy(hullAttitude(s))
  cam.rotateY(-rig.yaw);cam.rotateX(-rig.pitch-.115*low)
  cam.fov=clamp((portrait?88:69)*rig.zoom,34,105)
 }else if(f.port?.lift){
  // The lens and every point along the boom stay inside the cylindrical
  // lift. Aim from the rim for a heavy lighter, closer for a small Kite.
  const freight=f.port.lift,z=s.spec.length
  const side=rig.mode==='orbit'&&!rig.trackingApproach&&!p.panorama
  const steady=typeof matchMedia==='function'&&(still??=matchMedia('(prefers-reduced-motion: reduce)')).matches
  if(rig.trackingApproach&&!steady&&f.port.range<7){
   // Track parallel with the lift to uncover the workings below its rim.
   // Azimuth is interpolated, not the chord between camera stations. This
   // holds the flying eye outside the lighter's wide rear engine units.
   const d=freight.depth,across=smooth(d,32,355),around=smooth(d,369,665)
   const returnToBow=smooth(d,559,856),dock=smooth(d,808,960)
   const az=-.146-1.99*across+.44*around+1.345*returnToBow+.17*dock+rig.yaw
   const radius=barge?96:clamp((61+14*across-11*around-7*returnToBow-7*dock)*rig.zoom,48,98)
   const altitude=barge?52+39*across-15*around-27*returnToBow-5*dock:
    18+40*across-12*around-25*returnToBow-6*dock
   const boom=v(Math.sin(az)*radius-p.p.x,altitude-p.p.y,Math.cos(az)*radius-p.p.z)
   cam.position.copy(boom).applyQuaternion(horizon)
   const down=.044+.383*across-.19*around-.20*returnToBow-.106*dock+(barge?.063:0)
   const bearing=.101+.524*across-.323*around-.189*returnToBow-.059*dock
   cam.quaternion.copy(horizon).multiply(new Q().setFromAxisAngle(Y,rig.yaw-bearing))
    .multiply(new Q().setFromAxisAngle(X,clamp(-down-rig.pitch,-1.49,1.49)))
   cam.fov=clamp((portrait?barge?99:77:barge?66:54)*Math.sqrt(rig.zoom),38,107)
   cam.near=.23;cam.far=160000
   cam.updateProjectionMatrix();cam.updateMatrixWorld()
   return true
  }
  const angle=rig.yaw+(side?1.13:p.panorama?-.42:barge?.22:.104)
  const reach=clamp((portrait?distance*1.27:distance*1.12),Math.max(28,z*.9),99)
  const reveal=steady?0:smooth(freight.depth,96,260)*(1-smooth(freight.depth,318,946))
  const pitch=clamp((barge?.29:.166)+rig.pitch+reveal*(barge?.394:.57),-.32,1.52)
  const boom=v(Math.sin(angle)*reach*Math.cos(pitch)-p.p.x,reach*Math.sin(pitch),Math.cos(angle)*reach*Math.cos(pitch)-p.p.z)
  const setback=Math.hypot(boom.x,boom.z)
  boom.y=Math.max(2.4,boom.y,Math.sqrt(Math.max(0,z*z*.53-setback*setback)))
  if(setback<1e-4)boom.z=1e-4
  cam.position.copy(boom).applyQuaternion(horizon)
  const tilt=((portrait?.246:.156)-.073*reveal)*(1-smooth(pitch,1.,1.5))
  cam.quaternion.copy(horizon).multiply(orient(boom.negate().normalize(),Y)).multiply(new Q().setFromAxisAngle(X,tilt))
  cam.fov=clamp((portrait?barge?102:74:barge?66:48)*Math.sqrt(rig.zoom),38,108)
  cam.near=.23
 }else if(rig.trackingApproach&&rig.mode==='orbit'&&f.port){
  // A single tracking arc. Its pace comes from the actual descent, so
  // a hover or pause holds the shot and a climb can reverse it. Never
  // reposition the vehicle or alter guidance to hit a camera mark.
  const steady=typeof matchMedia==='function'&&(still??=matchMedia('(prefers-reduced-motion: reduce)')).matches
  const settle=smooth(altitude,0,116)
  const rise=smooth(altitude,58,704)
  const high=smooth(altitude,621,1810)
  const pass=steady?0:rise*(1-high)
  const swing=steady?.14:.18*high+.31*settle-1.6*pass-.115
  const slope=steady?.27:.098+.324*high-.14*pass+.131*settle
  const inclination=clamp(slope+rig.pitch,-1.23,1.465)
  const arm=distance*(steady?2.16:1.75+1.06*high+.88*pass+.58*settle)
  // Keep the port in sight above the wings on narrow screens. A wide
  // oblique shot can otherwise put the palace outside a phone's view.
  // Restore the lateral tracking arc as we descend past the ridgeline.
  const framing=mix(portrait?.78:1,Math.min(1,cam.aspect*.57),high)
  const boom=v(0,0,arm).applyAxisAngle(X,-inclination)
   .applyAxisAngle(Y,yaw+swing*framing)
  clearArm(boom,p,Math.max(1.7,arm*.029))
  cam.position.copy(boom).applyQuaternion(horizon)
  const pose=orient(boom.negate().normalize(),Y)
  // Keep the wings clear of the lower third. Frame the sunset and the
  // architecture above a settling craft, or leave space ahead in profile.
  const tilt=steady?.09:mix(.129,.066,settle)+.035*high-.092*pass
  pose.multiply(new Q().setFromAxisAngle(Y,(portrait?.035:.132)*pass))
  pose.multiply(new Q().setFromAxisAngle(X,tilt*(portrait?1.32:1)))
  cam.quaternion.copy(horizon).multiply(pose)
  cam.fov=(portrait?55:33)+(steady?1:6*high-3.1*pass+2.56*settle)
  cam.near=Math.max(.31,arm*.078)
 }else if(p.panorama&&rig.mode==='orbit'){
  // Place the eye on the far side of the craft. Aim off the star's
  // centre to preserve the silhouette and allow free camera movement.
  const sun=f.e.sunDir(p.id).applyQuaternion(horizon.clone().invert())
  const forward=p.lighting==='storm'||p.id==='arrakis'&&p.lighting==='day'
  const azimuth=p.lighting==='night'||forward?0:Math.atan2(-sun.x,-sun.z)
  const offset=forward?0:portrait?.132:.32
  const pitch=clamp(rig.pitch+mix(.074,.042,low),-1.05,1.27)
  const far=distance*1.43
  const boom=v(0,0,far).applyAxisAngle(X,-pitch).applyAxisAngle(Y,azimuth+offset+rig.yaw)
  clearArm(boom,p,far*.041)
  cam.position.copy(boom).applyQuaternion(horizon)
  const pose=orient(boom.negate().normalize(),Y).multiply(new Q().setFromAxisAngle(X,portrait?.17:.151))
  cam.quaternion.copy(horizon).multiply(pose)
  cam.fov=portrait?63:forward?48:39
  cam.near=far*.04
 }else{
  const side=rig.mode==='orbit'
  const far=side?distance*1.75:distance
  const reveal=f.guidance?.arrival?smooth(altitude,2300,8800):0
  const down=side?.28:mix(.144,.392,low)+reveal*.42
  const incline=clamp(down+rig.pitch,-1.23,1.485)
  const boom=v(0,0,far).applyAxisAngle(X,-incline)
  if(side)boom.applyAxisAngle(Y,.89)
  else if(reveal>0)boom.applyAxisAngle(Y,reveal*.275)
  boom.applyQuaternion(turn)
  clearArm(boom,p,Math.max(1.7,far*.034))
  cam.position.copy(boom).applyQuaternion(horizon)
  const dir=boom.clone().negate().normalize()
  const yawBias=side?0:mix(.174,.126,low)
  const pose=orient(dir,Y).multiply(new Q().setFromAxisAngle(X,yawBias))
  pose.multiply(new Q().setFromAxisAngle(Z,p.bank*.136))
  cam.quaternion.copy(horizon).multiply(pose)
  cam.fov=clamp((portrait?57:47)+Math.max(0,1-cam.aspect)*4,43,69)
  cam.near=Math.max(.24,boom.length()*.065)
 }
 cam.far=Math.max(160000,distance*6)
 cam.updateProjectionMatrix();cam.updateMatrixWorld()
 return true
}

// Let the camera acquire the same port framing as the guidance computer.
// A spherical interpolation of the boom avoids flying through the hull.
export function acquisitionCamera(rig:Rig,f:Flight,dt:number){
 const id=f.s.primary,g=f.guidance
 if(!g||f.jump||f.port||rig.weather||rig.mode==='target'||f.d.alt>17500||
    !isImperial(id)||!isDuneVehicle(f.s.vehicle)||!g.arrival&&g.mode!=='launch'&&g.mode!=='orbit')return
 const frame=siteFrame(f.e,id),p=localPoint(f.s.p,frame,f.d.base)
 const blend=(1-smooth(f.d.alt,2900,17500))*(1-smooth(Math.hypot(padX(id,p.x),p.z),6400,16000))
 if(blend<1e-6)return
 const c=rig.camera,old=c.position.clone(),q=c.quaternion.clone()
 const fov=c.fov,near=c.near
 imperialCamera(rig,f,dt,{p,id,frame,world:worldOf(id),yaw:0,bank:0,lighting:'day',panorama:false})
 if(rig.first)c.position.lerp(old,1-blend)
 else{
  const distance=mix(old.length(),c.position.length(),blend)
  const turn=new Q().setFromUnitVectors(old.normalize(),c.position.clone().normalize())
  c.position.copy(old).applyQuaternion(new Q().slerp(turn,blend)).multiplyScalar(distance)
 }
 c.quaternion.slerp(q,1-blend)
 c.fov=mix(fov,c.fov,blend);c.near=mix(near,c.near,blend)
 c.updateProjectionMatrix();c.updateMatrixWorld()
}
