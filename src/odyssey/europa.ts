import type {PerspectiveCamera} from 'three'
import {placeSurface} from '../expedition/sites'
import type {Flight} from '../sim/flight'
import {clamp,orient,Q,RAD,smooth,tangent} from '../sim/math'
import {heightAt} from '../sim/terrain'
import type {VehicleId} from '../sim/vehicles'
import {SECOND_SUN,swarmAge} from './state'

// Northern ice, with clear sightlines to both suns. At this epoch Sol is
// just above the ridges and the new star subtends about twelve degrees.
const site={lat:67.9128,lon:-57.3339,epoch:146000}

export function stageEuropa(f:Flight,vehicle:VehicleId='pl01'){
 if(!placeSurface(f,'europa',site.lat,site.lon,vehicle,site.epoch))return false
 if(f.s.vehicle==='pl01'){
  f.s.q.premultiply(new Q().setFromAxisAngle(f.d.n,.63))
  f.rebaseOrbit()
 }
 f.odyssey={chapter:'jupiter',since:f.time-SECOND_SUN,guided:true}
 f.target='jupiter'
 return true
}

export function onEuropa(f:Flight){
 return f.s.primary==='europa'&&f.s.onGround&&!f.s.destroyed&&!f.jump&&swarmAge(f)>=SECOND_SUN
}

// The epilogue uses the rotating local frame of the real landing site.
// Aim at the actual Jovian bearing, with a separate boom around the craft
// so the pilot can drag the view or walk away into the same landscape.
export function europaCamera(cam:PerspectiveCamera,f:Flight,still=false,yaw=0,pitch=0,zoom=1){
 if(!f.odyssey?.guided||!onEuropa(f)||f.ap)return false
 const {s,d}=f,n=d.n,star=s.relative(f.e,'jupiter').normalize()
 const altitude=Math.asin(clamp(star.dot(n),-1,1))
 if(altitude<.09||altitude>.4)return false
 const pan=still?0:smooth(swarmAge(f)-SECOND_SUN,0,17)
 const aspect=cam.aspect,phone=1-smooth(aspect,.58,1.22)
 const vertical=(.313+.032*phone)/Math.max(.34,Math.min(aspect,1))
 const horizontal=vertical*Math.min(2.2,aspect)
 // Preserve a gap between the smaller solar disc and the parked hull.
 const offset=clamp(.243,Math.atan(horizontal*.436),Math.atan(horizontal*(.601-.072*phone)))-.015*pan
 const near=smooth(zoom,.46,.96)
 const side=Math.atan(horizontal*(.27+.232*near-.128*phone))
 const span=Math.max(s.spec.length,s.spec.beam)
 // At nearly square aspects the small sun crosses the noses of vertical
 // landers. Raise the eye and pull back just through that crossing.
 const upright=s.vehicle==='pl01'||s.vehicle==='starship'||s.vehicle==='eagle'
 const crossing=upright?smooth(aspect,.86,1.05)*(1-smooth(aspect,1.23,4/3)):0
 const range=span*(3.74-.92*phone-.238*pan)*(1+.47*crossing)*clamp(zoom,.49,3.35)
 const incline=.086-.062*phone+.009*pan-.036*crossing
 const frame=Math.atan(vertical*(.15+.088*near+.038*phone+.10*crossing))
 const slope=clamp(frame-incline-pitch,-1.34,1.34)
 const reach=range*Math.cos(slope),depth=Math.cos(side)*reach
 const look=tangent(star,n).applyAxisAngle(n,offset+yaw)
 const boom=look.clone().applyAxisAngle(n,side)
 cam.position.copy(boom).multiplyScalar(-reach)
 // A downward drag cannot bury the lens in a slope. Sample the relief at
 // the camera, including the curvature of this small moon on wide shots.
 const normal=cam.position.clone().add(s.p).normalize()
 const ground=heightAt('europa',normal,d.base,f.e.axes('europa'),f.time)-d.ground-.5*reach*reach/d.base
 const lens=Math.max(d.contact+depth*Math.tan(slope),ground+Math.max(3,span*.077))
 cam.position.addScaledVector(n,lens-d.contact)
 const elevation=clamp(frame+Math.atan2(d.contact-lens,depth),-1.42,1.42)
 look.multiplyScalar(Math.cos(elevation)).addScaledVector(n,Math.sin(elevation))
 cam.quaternion.copy(orient(look,n))
 cam.fov=2*Math.atan(vertical)/RAD
 cam.near=.23;cam.far=230000
 cam.updateProjectionMatrix();cam.updateMatrixWorld()
 return true
}
