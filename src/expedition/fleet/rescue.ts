import {setRatePreservingPause} from './time'
import type {Flight} from '../../sim/flight'
import {Q,v,clamp} from '../../sim/math'
import {Craft} from '../../sim/ship'
import {isCompact} from '../../sim/world'
import {vehicles,vehicleIds,isCarrier,carrierName,type VehicleId} from '../../sim/vehicles'
import {configure} from '../survival'
import {hatch} from '../eva/motion'

// A free-flying training target with the pilot's ship held inertially.
// Integrate relative metres in that nonrotating frame. This retains hatch
// precision even when the primary body is many AU away. The second Dragon
// mirrors the lead's approach at a second adapter on the starboard gallery.
// NASA operations use up to four crew. Six seats are specific to this drill.
// https://www.nasa.gov/humans-in-space/spaceships-and-rockets/commercial-crew-spacecraft/
export const seats=6,standOff=16,dorsalPort=vehicles.dragon.length*.5
export const rescueAttitude=new Q().setFromAxisAngle(v(1),-Math.PI/2)
export const companionOffset=v(-10,0,2.4)
export type RescueState={
 status:'standby'|'closing'|'latched'
 p:number[],u:number[],jets:number[],prop:number,crew:number
}
export type RescueManifest={
 vehicle:VehicleId,crew:number,eva:boolean,epoch:number
 // The old ship remains visible on an unpowered coast after handover.
 abandoned?:{p:number[],u:number[],q:number[],gear:number}
}
const tuple=(x:unknown,n=3)=>Array.isArray(x)&&x.length===n&&x.every(Number.isFinite)
const crewOk=(n:number)=>Number.isInteger(n)&&n>=1&&n<=seats*2
export function copyRescue(t:RescueState,host?:Craft):RescueState|undefined{
 if(!['standby','closing','latched'].includes(t.status)||!tuple(t.p)||!tuple(t.u)||!tuple(t.jets)||
   !(t.prop>=0&&t.prop<=vehicles.dragon.propellant)||!crewOk(t.crew)||
   Math.hypot(...t.p)>600||Math.hypot(...t.u)>2)return
 const p=t.p.slice()
 if(host){
  // An older model may have placed the hatch lower on the shell.
  // A locked capsule stays attached. An approaching one stays outside.
  const dock=rescuePort(host).add(v(0,dorsalPort))
  if(t.status==='latched')dock.toArray(p)
  else p[1]=Math.max(dock.y,p[1])
 }
 return {...t,p,u:t.u.slice(),jets:t.jets.slice()}
}
export function copyManifest(t:RescueManifest):RescueManifest|undefined{
 if(!vehicleIds.includes(t.vehicle)||!crewOk(t.crew)||typeof t.eva!=='boolean'||!Number.isFinite(t.epoch))return
 const a=t.abandoned
 const m:RescueManifest={vehicle:t.vehicle,eva:t.eva,crew:t.crew,epoch:t.epoch}
 if(a&&tuple(a.p)&&tuple(a.u)&&tuple(a.q,4)&&Math.abs(1-Math.hypot(...a.q))<1e-5&&Number.isFinite(a.gear))
  m.abandoned={p:[...a.p],u:[...a.u],q:[...a.q],gear:clamp(a.gear)}
 return m
}
export function crewCount(s:Craft){
 return s.services?.crew??(isCarrier(s.vehicle)?12:s.vehicle==='starship'?6:2)
}
export function rescueBlock(f:Flight){
 const {s,d}=f
 if(s.rescue)return 'A rescue is in progress.'
 if(s.destroyed||f.plunge||f.tesseract)return 'Crew transfer requires an active flight.'
 if(f.jump||f.lap||f.ap||s.throttle||s.burn>.001)return 'Cut thrust and disengage guidance before the drill.'
 if(s.station)return 'Open docking details and end the approach before requesting a rescue.'
 if(s.sortie?.phase==='stack')return 'Release Eagle before requesting a rescue.'
 if(s.sortie?.transfer)return 'Stop orbital phasing before requesting a rescue.'
 if(f.carrier)return 'Return the lander to '+carrierName(f.carrier.vehicle)+' before starting this drill.'
 if(s.onGround||d.alt<d.b.atmos+150||d.height<Math.max(150,s.spec.length))
  return 'Enter a clear orbit above the terrain and atmosphere.'
 if(isCompact(d.id))return 'Rescue training requires an orbit outside compact object systems.'
 if(s.omega.length()>.001)return 'Stop the ship’s rotation before the drill.'
 if(!crewOk(crewCount(s)))return 'Crew size exceeds the rescue capacity.'
 return ''
}
export function rescueHatch(s:Craft){
 return v().fromArray(s.rescue!.p).sub(v(0,dorsalPort))
}
export function rescuePort(s:Craft){return hatch(s.vehicle).add(v(0,1.08))}
export function rescueGap(s:Craft){return rescueHatch(s).distanceTo(rescuePort(s))}
export function beginRescue(f:Flight){
 const why=rescueBlock(f)
 if(why)return f.note(why,'warn')
 const s=f.s,crew=crewCount(s)
 setRatePreservingPause(f,1);f.axes.setScalar(0);f.translation.setScalar(0)
 s.control='hold';s.omega.setScalar(0)
 s.rescue={status:'standby',crew,prop:vehicles.dragon.propellant,jets:[0,0,0],
  p:rescuePort(s).add(v(0,dorsalPort+standOff)).toArray(),u:[0,0,0]}
 return f.note('Rescue craft on station · Training · '+(crew>seats?'Two Dragons':'Dragon')+' at '+standOff+' m','good')
}
export function dockRescue(f:Flight){
 const t=f.s.rescue
 if(t?.status!=='standby'||f.s.destroyed)return
 t.status='closing';setRatePreservingPause(f,1)
 return f.note('Rescue craft approaching · Keep clear of the airlock')
}
export function endRescue(f:Flight){
 if(!f.s.rescue)return
 f.s.rescue=undefined
 f.setTimeAuto()
 return f.note('Rescue drill ended · Crew aboard '+f.s.spec.name)
}
export function boardRescue(f:Flight,viaEva=false){
 const old=f.s,t=old.rescue
 if(!t||old.destroyed||t.status!==(viaEva?'standby':'latched'))return
 const next=new Craft('dragon'),h=old.services
 const q=old.q.clone().multiply(rescueAttitude)
 const offset=v().fromArray(t.p).applyQuaternion(old.q)
 const release=v(0,.44).applyQuaternion(old.q)
 next.place(old.primary,old.p.clone().add(offset),old.u.clone().add(v().fromArray(t.u).applyQuaternion(old.q)).add(release),q)
 next.control='hold';next.prop=t.prop
 const cabin=configure(next,true)!
 // Each rescue module has independent stores for six seats and three
 // days at 0.84 kg O2 per person/day before recovery. Exposure, ongoing
 // storms and the crew's physiological state survive a change of module.
 cabin.crew=Math.min(seats,t.crew)
 cabin.supply=cabin.oxygen=seats*3*.84
 cabin.parts=2
 if(h){
  const {age,danger,storm,exposure,count,next,alarms}=h
  Object.assign(cabin,{age,danger,storm,exposure,count,next,alarms})
 }
 cabin.enabled=!!h?.enabled
 next.rescued={vehicle:old.vehicle,crew:t.crew,eva:viaEva,epoch:f.time,abandoned:{
  p:old.p.toArray(),u:old.u.toArray(),q:old.q.toArray(),gear:old.gear}}
 old.rescue=undefined
 f.takeRescue(next)
 return f.note('Crew rescued · '+t.crew+' aboard '+(t.crew>seats?'two Dragons · Flying lead':'Dragon')+' · '+old.spec.name+' abandoned','good')
}
export function advanceRescue(f:Flight,realDt:number,core:(dt:number)=>void){
 const {s,e}=f,t=s.rescue!
 if(f.paused||s.destroyed)return
 const target=new Craft('dragon')
 target.prop=t.prop;target.q.copy(rescueAttitude)
 const p=v().fromArray(t.p),u=v().fromArray(t.u)
 const port=rescuePort(s).add(v(0,dorsalPort))
 const inverse=s.q.clone().invert()
 const towards=port.clone()
 if(t.status==='standby')towards.y+=standOff
 s.control='hold';s.throttle=0
 f.axes.setScalar(0);f.translation.setScalar(0)
 f.rate=1;f.autoTime=false
 for(let left=Math.min(.5,realDt);left>1e-8&&!s.destroyed&&s.rescue;){
  const dt=Math.min(.08,left);left-=dt
  if(t.status==='latched'){core(dt);continue}
  const a=e.gravity(s.primary,p.clone().applyQuaternion(s.q).add(s.p),u.clone().applyQuaternion(s.q).add(s.u))
   .sub(e.gravity(s.primary,s.p,s.u)).applyQuaternion(inverse)
  const error=towards.clone().sub(p)
  const speed=Math.min(.83,Math.sqrt(.093*error.length()),.086+error.length()*.28)
  const aim=error.clampLength(0,speed).sub(u).multiplyScalar(3.8).sub(a)
   .multiplyScalar(target.mass/target.spec.rcs).applyQuaternion(rescueAttitude.clone().invert()).clampLength(0,1)
  const impulse=target.translate(aim,dt).addScaledVector(a,dt)
  aim.toArray(t.jets);t.prop=target.prop
  p.addScaledVector(u,dt).addScaledVector(impulse,.5*dt);u.add(impulse)
  if(t.status==='closing'&&p.distanceTo(port)<.12&&u.length()<.23){
   p.copy(port);u.setScalar(0);t.jets.fill(0);t.status='latched'
   f.note('Rescue craft docked · Crew transfer available','good')
  }
  p.toArray(t.p);u.toArray(t.u)
  core(dt)
  if(!t.prop||s.onGround||f.d.alt<f.d.b.atmos||p.distanceTo(port)>standOff+1||p.y<port.y-.01){
   s.rescue=undefined;f.setTimeAuto()
   f.note('Rescue drill interrupted · Formation lost','warn')
  }
 }
}
export function advanceAbandoned(f:Flight,dt:number,core:(dt:number)=>void){
 const {s,e}=f,m=s.rescued!,wreck=m.abandoned!,frame=s.primary,time=f.time
 const p=v().fromArray(wreck.p),u=v().fromArray(wreck.u),a=e.gravity(frame,p,u)
 const jump=!!f.jump
 core(dt)
 const h=f.time-time
 if(jump||s.primary!==frame||f.time-m.epoch>75||h>3){m.abandoned=undefined;return}
 u.addScaledVector(a,.5*h)
 p.addScaledVector(u,h).toArray(wreck.p)
 u.addScaledVector(e.gravity(frame,p,u),.5*h).toArray(wreck.u)
}
