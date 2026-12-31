import {type DeepState,type WarpFactor,deepPosition,factors,validDeep} from '../expedition/deep/model'
import {B,Id,Key,Ephemeris,circular,availableDestination,limits,regionOf,systems,farVector,isCompact,all} from './world'
import {mapRegion} from './stellar-frame'
import {G0,V,v,cross,tangent,TAU} from './math'
import {VehicleId,vehicles,hullTide} from './vehicles'
import {vehicleClearance} from './carrier'
import {slot,tidalParking} from './warp'

// Relative position and tangent velocity at the instant the drive crosses.
// A regular orbit targets a catalog body. A chart point in open space can
// instead be referenced to the Sun, which isn't an autopilot destination.
export type MapJump={target:Id,p:V,u:V,frame?:Key,uncertainty?:number,deep?:DeepState,factor?:WarpFactor}

// Invert an orthographic projection by intersecting the line of sight with
// the reference plane. On a log chart, undo the radial scale afterwards.
export function mapOffset(x:number,y:number,right:V,up:V,depth:V,normal:V){
 const p=right.clone().multiplyScalar(x).addScaledVector(up,y)
 return p.addScaledVector(depth,-p.dot(normal)/depth.dot(normal))
}

function arrival(frame:Key,p:V,normal:V){
 const speed=circular(B[frame],Math.max(B[frame].r,p.length()))
 const dir=cross(normal,p)
 // A nearby moon can be out of the selected plane. Its radial direction
 // may coincide with the plane normal after changing reference frames.
 if(dir.lengthSq()<p.lengthSq()*1e-20)dir.copy(tangent(v(1),p.clone().normalize()))
 return {p:p.clone(),u:dir.normalize().multiplyScalar(speed)}
}

export function pointJump(target:Id,p:V,normal:V):MapJump{
 return {target,...arrival(target,p,normal)}
}

// Offset is relative to the chart origin, or the system barycentre on
// circumbinary charts. Pick the same gravity frame that the flight solver
// will use at the crossing. Never snap a point onto a preset orbit.
export function spaceJump(origin:Key,offset:V,normal:V,e:Ephemeris,time:number,barycentric=false):MapJump{
 const center=barycentric?v():e.predict(origin,time).p
 const pos=offset.clone().add(center)
 const region=mapRegion(origin,pos),focus=systems[region].focus
 const remote=region!==regionOf(origin)
 // Subtract the light-year displacement before adding metre-scale local
 // ephemeris terms. Stay entirely in the local frame for ordinary picks.
 if(remote)pos.copy(offset).sub(farVector(focus,origin)).add(center)
 const frame=e.nearest(pos,focus,time)
 const p=frame===origin&&!barycentric?offset:pos.sub(e.predict(frame,time).p)
 const orbit=frame!=='sun'&&p.length()<=B[frame].r+limits(frame).max*1000&&p.length()<B[frame].soi
 const j:MapJump={target:frame==='sun'?systems.sol.main:frame,...arrival(frame,p,normal)}
 if(!orbit)j.frame=frame
 // In extragalactic coordinates a single floating-point increment can
 // exceed a planet's diameter. A local chart still resolves that planet.
 if(remote)j.uncertainty=2*Number.EPSILON*offset.length()
 return j
}

export function minimumRadius(id:Key){
 const b=B[id]
 return b.r+Math.max(b.atmos,id==='sun'?50000000:limits(id).min*1000)
}

export function validMapJump(j:MapJump,e:Ephemeris,time:number,vehicle:VehicleId='pl01'){
 if(!availableDestination(j.target)||!Number.isFinite(time))return false
 if(j.deep)return j.frame==='sun'&&j.target===systems.sol.main&&validDeep(j.deep,true)&&
  (j.factor===undefined||factors.includes(j.factor))&&j.p.equals(deepPosition(j.deep))&&j.u.lengthSq()===0&&j.uncertainty===undefined
 const {target,p,u,uncertainty=0}=j,frame=j.frame??target
 const open=j.frame!==undefined
 if(frame!==target&&!(frame==='sun'&&target===systems.sol.main))return false
 const b=B[frame],r=p.length(),velocity=u.length()
 // The cube of radius is used by the flight integrator.
 if(!Number.isFinite(r**3)||!Number.isFinite(velocity))return false
 // Equatorial clearance protects a polar insertion at its first equator crossing.
 // A unit vector scaled to the exact minimum radius can round down by
 // one or two floating-point units when its length is measured again.
 const tolerance=4*Number.EPSILON*r
 if(!Number.isFinite(uncertainty)||uncertainty<0||r+tolerance<minimumRadius(frame)+uncertainty)return false
 if(!open&&(r-tolerance>b.r+limits(target).max*1000||r>=b.soi))return false
 if(isCompact(frame)&&hullTide(b.mu,r,vehicles[vehicle].length)>9*G0)return false
 if(frame!=='sun'&&r+tolerance<b.r+vehicleClearance(frame,vehicle)+uncertainty)return false
 const speed=circular(b,r)
 if(Math.abs(p.dot(u))>r*speed*1e-8)return false
 if(Math.abs(velocity/speed-1)>1e-8){
  // A named destination can use a specific retrograde injection to
  // counter tides. Validate both vectors at the crossing epoch.
  // No other speed is permitted for a point chosen by the pilot.
  if(open||!tidalParking(target,r-b.r))return false
  const expected=slot(target,r-b.r,e,time)
  if(p.distanceTo(expected.p)>r*1e-10||u.distanceTo(expected.u)>speed*1e-10)return false
 }
 const origin=e.predict(frame,time)
 const pos=p.clone().add(origin.p)
 if(open&&(mapRegion(frame,pos)!==regionOf(frame)||e.nearest(pos,frame,time)!==frame))return false
 // Reject an insertion inside another body's clearance zone, including a
 // margin for motion during the short coast immediately after the junction.
 const region=regionOf(frame)
 for(const id of region==='sol'?all:systems[region].members){
  if(id===frame)continue
  const other=B[id]
  const near=!open&&other.soi<b.soi?other.soi:minimumRadius(id)
  const zone=id==='sun'?near:Math.max(near,other.r+vehicleClearance(id,vehicle))
  const body=e.predict(id,time)
  if(body.p.distanceTo(pos)<zone+uncertainty+2*(body.v.sub(origin.v).length()+speed))return false
 }
 return true
}

export function randomMapJump(target:Id,e:Ephemeris,time:number,rand=Math.random,vehicle:VehicleId='pl01'):MapJump|null{
 const b=B[target],range=limits(target),min=Math.max(range.min,vehicleClearance(target,vehicle)/1000)
 if(min>range.max)return null
 for(let i=0;i<32;i++){
  // Sample solid angle uniformly and use a logarithmic altitude distribution
  // to make both close passes and distant views easy to find.
  const z=2*rand()-1,a=TAU*rand(),s=Math.sqrt(1-z*z)
  const n=v(s*Math.cos(a),z,s*Math.sin(a))
  const normal=tangent(b.pole,n).applyAxisAngle(n,rand()*TAU)
  const h=1000*min*(range.max/min)**rand()
  const point=pointJump(target,n.multiplyScalar(b.r+h),normal)
  if(validMapJump(point,e,time,vehicle))return point
 }
 return null
}
