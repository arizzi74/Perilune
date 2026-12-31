import type {PerspectiveCamera} from 'three'
import {clamp,cross,mix,orient,smooth,tangent} from '../sim/math'
import type {Flight} from '../sim/flight'
import {shipExclusion} from '../sim/imperial-hulls'
import {lunarDistance,lunarTarget} from './lunar-site'

// A low, oblique view across the parked craft. Earth is on the other side
// of the slab in a wide view, above the craft when space is tight. Leave
// every airborne camera, cockpit and EVA control to the normal flight rig.
export function lunarCamera(cam:PerspectiveCamera,f:Flight,age:number,still=false,yaw=0,pitch=0,zoom=1){
 const {s,d}=f
 if(!s.onGround||s.destroyed||f.jump||d.id!=='moon'||f.odyssey?.guided===false)return false
 const distance=lunarDistance(f)
 if(distance<29||distance>235)return false
 const base=lunarTarget(f)!,n=d.n
 const forward=tangent(base,n)
 const narrow=cam.aspect<1.23
 const phone=clamp(1/cam.aspect-1,0,1.56)
 const span=Math.max(s.spec.length,s.spec.beam)
 const scale=Math.max(.87,span/20)
 const rise=still?0:smooth(age,0,8)*(1-smooth(age,11,16))
 const travel=still?0:smooth(age,.1,11)*(1-smooth(age,11,16))
 const arm=(narrow?53+12*phone:42)*scale
 const shift=(narrow?-27-3*phone:23)+travel*(narrow?-1.35:1.55)
 const side=shift*scale*(narrow?1:clamp(cam.aspect/1.57,.82,1))
 // The two broad freight decks mask the low eclipse from the usual aft
 // angle. Move to the side and frame both the bow and the glass.
 const lighter=s.vehicle==='lighter',freight=lighter||s.vehicle==='ixian'
 const bearing=freight?-(lighter?1.24:.56)-.023*travel:Math.atan2(side,arm)
 const range=Math.hypot(arm,side)*(freight?Math.max(1,.46/cam.aspect):1)
 const length=range*(1-.058*rise)*clamp(zoom,.54,3.35)
 const look=forward.clone().applyAxisAngle(n,bearing+yaw)
 const lift=clamp((freight?.145:0)-pitch,-1.23,1.23)
 const height=d.contact+.49+rise*1.52
 const lens=Math.max(2.6,height+length*Math.sin(lift))
 let horizontal=Math.max(freight?shipExclusion(s.vehicle)+2:1,length*Math.cos(lift))
 // Dragging the boom through the slab stops it at the visible face.
 const hit=-base.dot(look),depth=lens-d.contact-base.dot(n)
 if(hit>0&&depth<53){
  const miss=Math.abs(base.dot(cross(look,n)))
  if(miss<14)horizontal=Math.min(horizontal,hit-Math.sqrt(196-miss*miss))
 }
 cam.position.copy(look).multiplyScalar(-horizontal).addScaledVector(n,lens-d.contact)
 const offAxis=freight?Math.atan2(range*Math.sin(bearing),range*Math.cos(bearing)+.39*distance):
  Math.atan2(side,arm+distance)+(narrow?-.111:-.026)
 const horizon=forward.clone().applyAxisAngle(n,offAxis+yaw)
 const incline=clamp(Math.atan2(.45*base.dot(n)+9.6,arm+distance),.014,.077)
 const angle=clamp(incline+Math.atan2(height-lens,horizontal)+.011*rise,-1.39,1.39)
 const direction=horizon.multiplyScalar(Math.cos(angle)).addScaledVector(n,Math.sin(angle))
 cam.quaternion.copy(orient(direction,n))
 cam.fov=mix(narrow?53+6*phone:45,narrow?51+6*phone:44,rise)
 cam.near=.23;cam.far=230000
 cam.updateProjectionMatrix();cam.updateMatrixWorld()
 return true
}
