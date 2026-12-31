import {Q,type V,clamp,mix,smooth,orient,v} from '../sim/math'
import {hullAttitude,type Craft} from '../sim/ship'
import {vehicles,type VehicleId} from '../sim/vehicles'
import type {Handover} from '../sim/handover'
import type {Tender} from '../sim/tender'
import type {Rig} from './rig'

const X=v(1),Y=v(0,1)
let reduced:MediaQueryList|undefined
function still(){
 return typeof matchMedia==='function'&&(reduced??=matchMedia('(prefers-reduced-motion: reduce)')).matches
}
function halfSize(id:VehicleId){
 const {length,beam}=vehicles[id]
 const x=id==='pl01'?8.1:Math.max(beam*.51,length*.12)
 return v(x,Math.max(x*.39,Math.min(length*.24,x)),length*.523)
}
type Volume=[centre:V,half:V]

// Fit two bodies in camera space. The centre includes the depth along
// the line of sight so a change of piloted origin cannot shift the zoom
// or frustum when the ship underneath the observer changes.
function frame(rig:Rig,alignment:Q,volume:Volume[],azimuth:number,angle:number,restore:number){
 const cam=rig.camera,normal=cam.position.clone(),orientation=cam.quaternion.clone()
 const fov=cam.fov,near=cam.near
 const yaw=azimuth+rig.yaw,pitch=clamp(angle+rig.pitch,-1.32,1.41)
 const boom=v(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
 const right=v(Math.cos(yaw),0,-Math.sin(yaw)),up=boom.clone().cross(right)
 const mid=(axis:V)=>{
  let min=Infinity,max=-Infinity
  for(const [center,r] of volume){
   const proj=center.dot(axis),span=Math.abs(r.x*axis.x)+Math.abs(r.y*axis.y)+Math.abs(r.z*axis.z)
   min=Math.min(min,proj-span);max=Math.max(max,proj+span)
  }
  return .5*(min+max)
 }
 const aim=right.clone().multiplyScalar(mid(right)).addScaledVector(up,mid(up)).addScaledVector(boom,mid(boom))
 const portrait=cam.aspect<1
 cam.fov=portrait?54:42
 const half=Math.tan(cam.fov*Math.PI/360)
 const a=half*cam.aspect*(portrait?.846:.817),b=half*(portrait?.68:.757)
 let range=0,floor=0
 const point=v()
 for(const [center,r] of volume){
  for(let i=0;i<8;i++){
   point.set(i&1?r.x:-r.x,i&2?r.y:-r.y,i&4?r.z:-r.z).add(center).sub(aim)
   const depth=point.dot(boom)
   floor=Math.max(floor,depth*1.2)
   range=Math.max(range,depth+Math.max(Math.abs(point.dot(right))/a,Math.abs(point.dot(up))/b))
  }
 }
 range=Math.max(floor,range*rig.zoom)
 cam.position.copy(aim).addScaledVector(boom,range).applyQuaternion(alignment)
 cam.quaternion.copy(alignment).multiply(orient(boom.negate(),Y))
 cam.near=Math.max(.07,range*.024)
 if(restore>0){
  const old=cam.position.length(),dest=normal.length()
  const swing=new Q().setFromUnitVectors(cam.position.clone().normalize(),normal.normalize())
  cam.position.applyQuaternion(new Q().slerp(swing,restore)).setLength(mix(old,dest,restore))
  cam.quaternion.slerp(orientation,restore)
  cam.fov=mix(cam.fov,fov,restore);cam.near=mix(cam.near,near,restore)
 }
}

export function tenderCamera(rig:Rig,s:Craft,t:Tender){
 if(rig.mode!=='chase'&&rig.mode!=='orbit')return
 const k=t.scale,at=t.elapsed,side=rig.mode==='orbit',portrait=rig.camera.aspect<1
 const tracking=1-smooth(at,119,145)
 const yaw=side?2.36:still()?-.34:.41-.92*smooth(at,2,63)+.25*smooth(at,60,117)
 const pitch=(side?.51:portrait?.47:.36)+(still()?0:.146*smooth(at,33,81))
 const tug:Volume=[t.position.clone().multiplyScalar(tracking).addScaledVector(X,3.2*k*tracking),v(9.9,3.1,14.65).multiplyScalar(k*tracking)]
 frame(rig,hullAttitude(s),[[v(),halfSize(s.vehicle)],tug],yaw,pitch,smooth(at,138,t.duration))
}

export function handoverCamera(rig:Rig,s:Craft,h:Handover){
 if(rig.mode!=='chase'&&rig.mode!=='orbit')return
 const at=h.elapsed,side=rig.mode==='orbit',portrait=rig.camera.aspect<1
 // Track the smaller hull from its own side once the two ships are
 // alongside. A tall ring or a broad bow can hide it on the far side.
 // Choose the flank using the original pair so boarding never flips it.
 const from=vehicles[h.from],to=vehicles[h.to]
 const arrivingSmaller=Math.max(to.beam,to.length)<Math.max(from.beam,from.length)
 const drift=still()?0:smooth(at,5,84)
 const arc=side?2.38+.44*drift:still()?-.34:.35-.89*drift+.31*smooth(at,91,126)
 const yaw=side===arrivingSmaller?arc:-arc
 const pitch=(portrait?.51:.38)+(side?.16:0)+.16*drift
 const weight=1-smooth(at,111,144)
 const other:Volume=[h.offset.clone().multiplyScalar(weight),halfSize(h.other.vehicle).multiplyScalar(weight)]
 const restore=Math.max(1-smooth(at,0,9),smooth(at,139,h.duration))
 frame(rig,s.q,[[v(),halfSize(s.vehicle)],other],yaw,pitch,restore)
}
