import {type DeepState,type WarpFactor,isContact,copyDeep,deepPosition,deepSeparation,foldDuration} from '../expedition/deep/model'
import {isImperial} from '../imperium/orbits'
import {isSurveyPlanet,isSurveyStar} from './survey'
import {hostParkingFrame,hostSightline,orbitalLimb} from '../expedition/deep/orbit-view'
import {v,V,Q,delta,cross,tangent,orient,smooth,RAD} from './math'
import {B,Ephemeris,Id,Key,circular,radius,parentOf,exotic,isCompact,isGiant,luminous,isFrontier,regionOf,farVector} from './world'
import {Craft} from './ship'
// Initial states lie in the relevant moon's orbit plane. These place the other
// world above the local limb without changing apparent sizes.
export function startState(id:'earth'|'io',e:Ephemeris){
 const b=B[id],m=e.get(id==='earth'?'moon':'jupiter'),o=e.get(id)
 const d=delta(m.p,o.p).normalize(),u=delta(m.v,o.v)
 const normal=cross(d,u).normalize()
 const n=cross(d,normal).addScaledVector(d,id==='earth'?-.067:.073).normalize()
 if(id==='io'){
  n.applyAxisAngle(d,.89)
  normal.applyAxisAngle(d,.89)
 }
 const r=radius(b,n)+b.orbit,pro=cross(normal,n)
 return {p:n.clone().multiplyScalar(r),u:pro.clone().multiplyScalar(circular(b,r)),q:orient(pro,n)}
}
export function orbitAttitude(id:Key,pro:import('./math').V,n:import('./math').V){
 return orient(pro,isCompact(id)||luminous(id)?n.clone().applyAxisAngle(pro.clone().normalize(),-.68):n)
}
// A circular two-body start here can escape or hit the primary in much
// less than one turn. These speed ratios were selected by propagating
// unpowered trajectories in the simulator's full, time-dependent field.
// The position and velocity must rotate together with the parent.
export function tidalParking(id:Key,h:number):{parent:Key,factor:number,quarter?:boolean,far?:boolean}|undefined{
 if(id==='wasp12b'&&h>=30000000-.0001&&h<=36200000)return {parent:'wasp12',factor:1.094}
 if(id==='hde')return h<2.3e9-.0001?{parent:'cygnus',factor:1.080}:{parent:'cygnus',factor:h>4.1e9+.0001?.994:.996,far:true}
 if(id==='phobos'){
  if(h<=2400+.0001)return {parent:'mars',factor:1.096}
  if(h<=2670+.0001)return {parent:'mars',factor:1.106}
  return {parent:'mars',factor:1.002-.000045*h,quarter:true}
 }
 if(id==='amalthea')return {parent:'jupiter',factor:1.072}
 if(id==='deimos')return {parent:'mars',factor:1.022}
 if(id==='mimas')return {parent:'saturn',factor:1.022}
 if(id==='proteus')return {parent:'neptune',factor:1.022}
 if(id==='dimorphos'){
  if(h<=54+.0001)return {parent:'didymos',factor:1.09}
  if(h<=64+.0001)return {parent:'didymos',factor:1.076,far:true}
  return {parent:'didymos',factor:1.19-.0047*h,quarter:true}
 }
}
export function slot(id:Id,h:number,e:Ephemeris,t:number,inc?:number,scenic=true){
 const b=B[id]
 const parking=inc==null?tidalParking(id,h):undefined
 if(parking){
  const host=e.predict(parking.parent,t),local=e.predict(id,t)
  const n=delta(host.p,local.p).normalize(),pro=tangent(delta(local.v,host.v),n)
  // The highest Phobos and Dimorphos starts use quadrature to keep
  // apoapsis inside the small sphere of influence.
  if(parking.quarter){const old=n.clone();n.copy(pro);pro.copy(old).negate()}
  const away=parking.far||(!exotic(id)&&id!=='dimorphos'&&n.dot(delta(e.predict('sun',t).p,local.p))<0)
  if(away){n.negate();pro.negate()}
  const r=radius(b,n)+h
  return {p:n.clone().multiplyScalar(r),u:pro.clone().multiplyScalar(circular(b,r)*parking.factor),q:orbitAttitude(id,pro,n)}
 }
 if(exotic(id)){
  const axis=b.pole,r=b.r+h
  let n=v(1)
  if(isSurveyStar(id)){
   n=v(.98,id==='betapic'?.015:id==='hr8799'?.07:.15,.13).normalize()
   if(inc!=null)n=tangent(n,axis)
   const pro=cross(axis,n).normalize()
   if(inc!=null)pro.applyAxisAngle(n,inc*RAD)
   return {p:n.clone().multiplyScalar(r),u:pro.clone().multiplyScalar(circular(b,r)),q:orbitAttitude(id,pro,n)}
  }
  if(isImperial(id)&&inc==null){
   // Arrive just before the landing meridian on a prograde arc. A small
   // inclination frames the coast side of the illuminated hemisphere.
   n=e.axes(id).x.applyAxisAngle(axis,b.spin*(t-e.time)-1.12)
   const pro=cross(axis,n).applyAxisAngle(n,.127)
   return {p:n.clone().multiplyScalar(r),u:pro.clone().multiplyScalar(circular(b,r)),q:orient(pro,n)}
  }
  if(isSurveyPlanet(id)&&inc==null){
   const sight=scenic&&h>Math.max(26000,1.14*b.atmos)&&r<b.soi*.55?hostSightline(id):undefined
   if(sight){
    const {radial,velocity}=hostParkingFrame(sight,orbitalLimb(b.r,r,b.atmos,isGiant(id)))
    return {p:radial.clone().multiplyScalar(r),u:velocity.clone().multiplyScalar(circular(b,r)),
     q:orient(velocity,radial),scenic:true as const}
   }
   const dir=delta(e.predict(e.lightSource(id),t).p,e.predict(id,t).p).normalize()
   n=tangent(axis,dir).applyAxisAngle(dir,-.48).multiplyScalar(.99).addScaledVector(dir,.141).normalize()
   const pro=tangent(dir,n)
   return {p:n.clone().multiplyScalar(r),u:pro.clone().multiplyScalar(circular(b,r)),q:orient(pro,n)}
  }
  if(id==='kepler16b'&&inc==null){
   // The default orbit looks toward both suns on the same horizon.
   const pos=e.predict(id,t).p
   const dir=delta(e.predict('k16a',t).p,pos).normalize().add(delta(e.predict('k16dwarf',t).p,pos).normalize()).normalize()
   n=cross(dir,axis).multiplyScalar(.24).addScaledVector(axis,.96).addScaledVector(dir,.067).normalize()
   const pro=tangent(dir,n)
   return {p:n.clone().multiplyScalar(r),u:pro.clone().multiplyScalar(circular(b,r)),q:orient(pro,n)}
  }
  if(isFrontier(id)&&inc==null){
   // Arrive near the terminator, with the disk just above the limb.
   // Change the orbital plane, never the light source or its apparent size.
   const dir=e.predict(id,t).p.negate().normalize()
   const el=(id==='miller'?1:id==='mann'?7:8)*RAD
   const roll=(id==='miller'?10:id==='mann'?-15:23)*RAD
   n=tangent(axis,dir).applyAxisAngle(dir,roll).multiplyScalar(Math.cos(el)).addScaledVector(dir,Math.sin(el))
   const pro=tangent(dir,n)
   return {p:n.clone().multiplyScalar(r),u:pro.clone().multiplyScalar(circular(b,r)),q:orient(pro,n)}
  }
  if(isCompact(id)){
   const tilt=inc==null?(id==='gargantua'?.054:id==='quasar'?.445:id==='lich'?.21:.176):0
   n.set(Math.cos(tilt),Math.sin(tilt),0)
  }else{
   const sun=delta(e.predict(e.lightSource(id),t).p,e.predict(id,t).p)
   n=tangent(sun,axis).applyAxisAngle(axis,id==='kepler16b'?-1.5:id==='hde'?-2.65:-1.47)
  }
  const pro=cross(axis,n).normalize()
  if(inc!=null)pro.applyAxisAngle(n,inc*RAD)
  return {p:n.clone().multiplyScalar(r),u:pro.clone().multiplyScalar(circular(b,r)),q:orbitAttitude(id,pro,n)}
 }
 const star=delta(e.predict('sun',t).p,e.predict(id,t).p).normalize()
 const lit=tangent(star,b.pole)
 let a=lit.clone().applyAxisAngle(b.pole,-.82)
 if(id==='saturn'&&inc==null)a.addScaledVector(b.pole,-.185)
 if(id==='uranus'&&inc==null)a.addScaledVector(b.pole,.38)
 if(parentOf(id)!=='sun'){
  const planet=delta(e.predict(parentOf(id),t).p,e.predict(id,t).p).normalize()
  const edge=cross(planet,b.pole).normalize()
  const ns=[edge.clone().multiplyScalar(-1),edge].map(n=>n.addScaledVector(planet,.13).normalize())
  a=ns[0].dot(lit)>ns[1].dot(lit)?ns[0]:ns[1]
  if(a.dot(lit)<.16)a.addScaledVector(lit,.42).normalize()
 }
 const n=inc==null?a.normalize():tangent(a,b.pole),r=radius(b,n)+h
 const p=n.clone().multiplyScalar(r),pro=cross(b.pole,n).normalize()
 if(inc!=null)pro.applyAxisAngle(n,inc*RAD)
 return {p,u:pro.clone().multiplyScalar(circular(b,r)),q:orient(pro,n)}
}

// No superluminal trajectory is integrated. At the junction the two
// coordinate charts meet and the drive matches the destination velocity.
// A disengage before that instant leaves the ship on its departure orbit.
export const JUMP_DURATION=3.45
export const JUNCTION=JUMP_DURATION*.554
type Endpoint={frame?:Key,p:V,u:V,q?:Q,deep?:DeepState,factor?:WarpFactor,freeFall?:boolean,rendezvous?:boolean}
export class Jump{
 age=0
 readonly duration:number
 readonly junction:number
 readonly deep?:DeepState
 readonly factor?:WarpFactor
 readonly prism:number
 readonly startTime:number
 readonly arrival:ReturnType<typeof slot>
 readonly distance:number
 readonly freeFall:boolean
 readonly rendezvous:boolean
 private readonly keepAttitude:boolean
 readonly frame:Key
 readonly openSpace:boolean
 crossed=false
 get fraction(){return this.age/this.duration}
 get intensity(){return smooth(this.fraction,.01,.5)*smooth(this.fraction,1,.57)}
 get stage(){
  if(!this.crossed&&this.prism===3)return this.fraction<.23?'Charging field rings':'Contracting space'
  if(!this.crossed&&this.prism===4)return this.fraction<.23?'Energizing nacelles':'Warp field engaged'
  if(this.crossed&&!this.freeFall&&!this.rendezvous){
   if(this.prism===3)return 'Releasing the bubble'
   if(this.prism===4)return 'Warp field disengaging'
  }
  return this.crossed?(this.freeFall?'Beginning free fall':this.rendezvous?'Matching carrier orbit':this.openSpace?'Stabilizing flight':'Stabilizing orbit'):this.fraction<.23?'Linking coordinates':'Opening passage'
 }
 constructor(s:Craft,e:Ephemeris,public target:Id,public altitude:number,inc?:number,endpoint?:Endpoint,factor?:WarpFactor,scenic=true){
  this.startTime=e.time
  this.deep=endpoint?.deep&&copyDeep(endpoint.deep)
  this.factor=this.deep?endpoint?.factor:endpoint?undefined:factor
  this.prism=s.vehicle==='asterion'?3:s.vehicle==='enterprise'?4:s.vehicle==='lyra'?2:s.deep||this.deep||s.vehicle==='aurora'||this.factor?1:0
  this.duration=foldDuration(this.factor)
  this.junction=this.duration*.554
  const t=this.startTime+this.junction
  this.freeFall=!!endpoint?.freeFall
  this.rendezvous=!!endpoint?.rendezvous
  this.keepAttitude=!!endpoint?.q&&!this.freeFall
  this.frame=endpoint?.frame??target
  this.openSpace=endpoint?.frame!==undefined
  this.arrival=endpoint?{p:endpoint.p.clone(),u:endpoint.u.clone(),
   q:this.deep?orient(v(...this.deep.focus),v(0,1)):endpoint.q?.clone()??orbitAttitude(this.frame,endpoint.u,endpoint.p)}:slot(target,altitude,e,t,inc,scenic)
  const range=e.predict(this.frame,t).p.add(this.arrival.p).sub(s.absolute(e))
  if(regionOf(this.frame)!==regionOf(s.primary))range.add(farVector(this.frame,s.primary))
  this.distance=s.deep&&this.deep?deepSeparation(s.deep,this.deep):range.length()
 }
 private coast(s:Craft,e:Ephemeris,t:number){
  if(s.deep){
   s.deep.local=v(...s.deep.local).addScaledVector(s.u,t-e.time).toArray()
   s.p.copy(deepPosition(s.deep));e.at(t)
   return
  }
  // Continuous endpoint motion includes tidal gravity. A local timestep
  // keeps even the short-period compact-object orbits stable.
  while(e.time<t-1e-10){
   const h=Math.min(t-e.time,Math.max(.00005,Math.sqrt(s.p.length()**3/B[s.primary].mu)*.001),.25)
   s.u.addScaledVector(e.gravity(s.primary,s.p,s.u),h*.5)
   s.p.addScaledVector(s.u,h)
   e.at(e.time+h)
   s.u.addScaledVector(e.gravity(s.primary,s.p,s.u),h*.5)
  }
 }
 tick(s:Craft,e:Ephemeris,dt:number){
  this.age=Math.min(this.duration,this.age+dt)
  if(!this.crossed&&this.age>=this.junction){
   this.coast(s,e,this.startTime+this.junction)
   const {p,u,q}=this.arrival
   s.place(this.frame,p,u,q)
   if(this.deep){
    s.deep=copyDeep(this.deep);s.deep.entered=e.time;s.control='hold'
    if(isContact(this.deep.id))s.fieldLevel=0
   }
   this.crossed=true
  }
  // The destination frame holds the initial free-fall sample until the
  // transition ends. Its own proper-time clock then takes over. Even a
  // second of ordinary coasting would skip the entire Cygnus descent.
  if(!(this.crossed&&this.freeFall)){
   this.coast(s,e,this.startTime+this.age)
   if(this.crossed&&!this.keepAttitude&&!this.rendezvous&&!this.deep)s.q.copy(orbitAttitude(this.frame,s.u,s.p))
  }
  return this.age>=this.duration
 }
}
