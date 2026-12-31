import {crewAtRisk,setRatePreservingPause} from './time'
import type {Flight} from '../../sim/flight'
import type {Craft} from '../../sim/ship'
import {Q,v,cross,orient,tangent,RAD} from '../../sim/math'
import {B,circular} from '../../sim/world'
import {instruments} from '../../sim/telemetry'
import {vehicles,type VehicleId} from '../../sim/vehicles'
import {avionicsDown,configure,serviceShip} from '../survival'

// Representative approaches at mission epoch, not live station ephemerides.
// NASA ISS orbit and dimensions https://www.nasa.gov/international-space-station/space-station-facts-and-figures/
// Gateway reference 9:2 NRHO https://ntrs.nasa.gov/citations/20240008729
// Near the north pole we approximate the initial Gateway state by the
// osculating ellipse with those apsidal radii, then use full game gravity.
// No long-term NRHO stationkeeping or operational port assignments.
export const stations={
 iss:{name:'International Space Station',short:'ISS',world:'earth',orbit:'400 km · 51.6°',port:25.5,mass:420000,
  supply:2800,part:'Coolant pump',module:'Biology lab',detail:'Approach the forward adapter of the research complex above Earth.'},
 gateway:{name:'Lunar Gateway',short:'Gateway',world:'moon',orbit:'Polar · 1,660 km low point',port:11.5,mass:40000,
  supply:5400,part:'Power converter',module:'Logistics module',detail:'Fly alongside a proposed lunar outpost near the low point of its elongated orbit.'},
 csm:{name:'Apollo CSM',short:'Apollo',world:'moon',orbit:'100 km',port:5.515,mass:30250,
  supply:0,part:'',module:'',detail:'Return the crew to their command module.'},
 wheel:{name:'Aster Station',short:'Aster',world:'mars',orbit:'600 km · 17°',port:28,mass:2400000,
  supply:68000,part:'Spin bearing',module:'Transfer hub',detail:'Visit a fictional rotating settlement. Dock at its stationary spindle above Mars.'}
} as const
export type StationId=keyof typeof stations
export const stationIds=['iss','gateway','wheel'] as const
export function isStation(id:string):id is typeof stationIds[number]{return stationIds.some(station=>station===id)}
export type StationState={
 id:StationId,p:number[],u:number[],q:number[],docked:boolean,assist:boolean,
 cargo:number,supply:number,repaired:boolean,assembled:boolean
}
function tuple(x:unknown,n:number){
 return Array.isArray(x)&&x.length===n&&x.every(Number.isFinite)
}
export function copyStation(t:StationState){
 if((!isStation(t.id)&&t.id!=='csm')||!tuple(t.p,3)||!tuple(t.u,3)||!tuple(t.q,4)||Math.abs(1-Math.hypot(...t.q))>1e-5||
  !(t.supply>=0&&t.supply<=stations[t.id].supply&&Number.isFinite(t.supply))||
  !(t.cargo>=0&&t.cargo<=900&&Number.isFinite(t.cargo))||
  ![t.assist,t.docked,t.repaired,t.assembled].every(x=>typeof x==='boolean'))return
 return {...t,p:t.p.slice(),u:t.u.slice(),q:t.q.slice()}
}
// The target is inertially stabilized over the short approach. Positive
// local Z points OUT of its port. The orbiter's port is on top of its bay.
export function adapter(s:Craft){
 if(s.vehicle==='shuttle')return v(0,4.1,-3.3)
 if(s.vehicle==='pl01')return v(0,-.38,-10.2)
 return v(0,0,-s.spec.length*.5)
}
export function contactPose(s:Craft,t:StationState){
 const q=new Q().fromArray(t.q),aim=q.clone()
 if(s.vehicle==='shuttle')aim.multiply(new Q().setFromAxisAngle(v(1),-Math.PI/2))
 const centre=v().fromArray(t.p).add(v(0,0,stations[t.id].port).applyQuaternion(q)).sub(adapter(s).applyQuaternion(aim))
 return {centre,aim,q}
}
export function relativePort(s:Craft,t:StationState){
 const {centre,aim,q}=contactPose(s,t)
 const error=s.p.clone().sub(centre).applyQuaternion(q.clone().invert())
 const velocity=s.u.clone().sub(v().fromArray(t.u)).applyQuaternion(q.clone().invert())
 const angle=aim.angleTo(s.q)
 return {error,velocity,angle,closing:-velocity.z,offset:Math.hypot(error.x,error.y),gap:error.z,
  speed:velocity.length(),range:error.length(),centre,aim,q}
}
export function stationVehicle(id:VehicleId):VehicleId{return id==='galactica'?'pl01':id}
export function startStation(f:Flight,id:StationId,vehicle=f.s.vehicle){
 if(id==='csm')return
 const config=stations[id],primary=config.world,b=B[primary],survival=!!f.s.services?.enabled
 f.reset(primary,stationVehicle(vehicle));f.setRate(1);configure(f.s,survival)
 const {s,e}=f,axis=b.pole
 const n=tangent(e.sunDir(primary),axis).applyAxisAngle(axis,id==='iss'?.86:id==='gateway'?-.99:.96)
 const normal=axis.clone().applyAxisAngle(n,(id==='iss'?51.6:17)*RAD)
 let pro=cross(normal,n)
 let r=b.r+(id==='iss'?400000:600000),speed=circular(b,r)
 if(id==='gateway'){
  pro=n.clone().negate()
  n.copy(axis)
  r=3400000
  speed=Math.sqrt(b.mu*(2/r-2/(r+70000000)))
 }
 const q=orient(pro.clone().addScaledVector(n,id==='gateway'?-1.42:id==='wheel'?-.5:-.24),n)
 const cargo=Math.min(900,Math.round(s.spec.dry*.022))
 const t:StationState={id,p:n.multiplyScalar(r).toArray(),u:pro.multiplyScalar(speed).toArray(),
  q:q.toArray(),docked:false,assist:false,cargo,supply:config.supply,repaired:false,assembled:false}
 s.station=t
 // Leave some ullage to accept propellant. Service cargo contributes mass.
 s.prop-=Math.min(s.spec.propellant*.12,t.supply*.6)
 s.payloadDelta=cargo
 const {centre,aim}=contactPose(s,t)
 const offset=v(3.2,-1.7,(id==='gateway'?76:id==='wheel'?153:109)+s.spec.length*.38)
 s.place(primary,centre.add(offset.applyQuaternion(q)),v().fromArray(t.u),aim)
 s.control='hold'
 f.d=instruments(s,e)
 return f.note(config.short+' approach · '+vehicles[s.vehicle].name+' carrying '+cargo+' kg','good')
}

export function setAssist(f:Flight,enabled:boolean){
 const {s}=f,t=s.station
 if(!t||t.docked||s.destroyed)return
 if(enabled){
  if(avionicsDown(s))return f.note('Restore avionics to enable approach assist.','warn')
  if(!s.prop)return f.note('Approach requires maneuvering propellant.','warn')
  if(f.jump||f.ap||s.throttle)return f.note('Cut thrust and cancel guidance before docking.','warn')
  setRatePreservingPause(f,1);s.control='hold'
 }
 t.assist=enabled
 return f.note(enabled?'Approach assist · Manual input takes control':'Manual docking')
}
export function endApproach(f:Flight){
 const {s}=f,t=s.station
 if(!t||s.destroyed)return
 if(t.docked)return f.note('Undock before ending the approach.','warn')
 // End target tracking without refueling or discarding undelivered cargo.
 // This leaves the actual orbit intact for free flight or a rescue drill.
 s.station=undefined
 f.setTimeAuto();f.actualRate=1
 return f.note(stations[t.id].short+' approach ended · Coasting')
}
export type StationJob='fuel'|'deliver'|'repair'|'assemble'|'service'|'undock'
export function stationJob(f:Flight,action:StationJob){
 const s=f.s,t=s.station
 if(!t?.docked||s.destroyed)return f.note('Dock to use station services.','warn')
 const station=stations[t.id]
 if(t.id==='csm'&&action!=='undock')return f.note('Transfer the crew to the command module.')
 switch(action){
  case 'deliver':
   if(!t.cargo)return f.note('Manifest already unloaded.')
   const kg=t.cargo
   s.payloadDelta-=kg;t.cargo=0
   return f.note('Delivered '+kg+' kg to '+station.short,'good')
  case 'repair':
   if(t.cargo)return f.note('Unload replacement parts first.','warn')
   if(t.repaired)return f.note('Station systems online.')
   t.repaired=true
   return f.note(station.part+' replaced · Assembly power available','good')
  case 'assemble':
   if(!t.repaired)return f.note('Restore station systems first.','warn')
   if(t.assembled)return f.note('Assembly complete.')
   t.assembled=true
   return f.note('Installed '+station.module+' at '+station.short,'good')
  case 'fuel':
   const amount=Math.max(0,Math.min(s.spec.propellant-s.prop,t.supply))
   s.prop+=amount;t.supply-=amount
   return f.note(amount>0?'Transferred '+amount.toLocaleString('en-US',{maximumFractionDigits:1})+' kg of propellant':!t.supply?'Station tanks empty.':'Tanks already full.',amount?'good':'info')
  case 'service':
   serviceShip(s);s.ablation=0
   return f.note('Hull serviced · Stores replenished','good')
  case 'undock':
   t.docked=t.assist=false
   setRatePreservingPause(f,1)
   // Port springs impart 0.42 m/s of relative speed. Give the station
   // the complementary momentum, including any transfer of stores.
   const fraction=s.mass/(s.mass+stationMass(t))
   const release=v(0,0,.42).applyQuaternion(new Q().fromArray(t.q))
   s.u.addScaledVector(release,1-fraction)
   t.u=v().fromArray(t.u).addScaledVector(release,-fraction).toArray()
   s.control='hold'
   f.d=instruments(s,f.e)
   return f.note('Undocked · Moving away at 0.42 m/s')
 }
}
function stationMass(t:StationState){
 const config=stations[t.id]
 return config.mass+t.supply-t.cargo
}
type Port=ReturnType<typeof relativePort>
// Shared by approach assist and the independent inspection-camera cue.
export function closingLimit(acceleration:number,gap:number){
 return Math.min(5,.12+Math.max(0,gap-.75)*.32,Math.sqrt(1.05*acceleration*Math.max(0,gap)))
}
function steer(f:Flight,dt:number,r:Port){
 const {s}=f
 const acceleration=s.spec.rcs/s.mass
 const aligned=r.angle<5*RAD&&r.offset<.32+Math.max(0,r.gap-2)*.08
 const holdOff=aligned?0:Math.min(7,Math.max(0,r.gap)+.15)
 const aim=r.error.clone();aim.z-=holdOff
 // Brake well before contact. The final 75 cm are flown at 12 cm/s.
 const target=aim.multiplyScalar(-1)
 for(const axis of ['x','y','z'] as const){
  const gap=Math.abs(target[axis]),inbound=axis==='z'&&target.z<0&&aligned
  const speed=inbound?closingLimit(acceleration,gap):Math.min(5,gap*.54,Math.sqrt(1.05*acceleration*gap))
  target[axis]=Math.sign(target[axis])*speed
 }
 // Include velocity mismatch and rotate into the real thruster axes.
 const desired=target.sub(r.velocity).applyQuaternion(r.q)
 s.control='hold'
 s.orient(dt,v(),r.aim)
 f.translation.copy(desired).applyQuaternion(s.q.clone().invert()).divideScalar(acceleration*Math.max(.19,dt)).clampLength(0,1)
}
function attach(f:Flight,t:StationState){
 const {s}=f,{centre,aim}=contactPose(s,t)
 s.p.copy(centre);s.u.fromArray(t.u);s.q.copy(aim);s.omega.setScalar(0)
 s.burn=s.throttle=0;s.control='hold'
 f.d=instruments(s,f.e)
}
function capture(f:Flight,t:StationState,r:Port){
 if(r.gap>.16||r.closing<0)return
 const {s}=f
 if(r.angle<6*RAD&&r.offset<=.32&&r.speed<=.25&&s.omega.length()<.05){
  const fraction=s.mass/(s.mass+stationMass(t))
  t.u=v().fromArray(t.u).lerp(s.u,fraction).toArray()
  t.docked=true;t.assist=false
  attach(f,t)
  f.note('Docked at '+stations[t.id].name,'good')
 }else if(r.gap<=.03){
  // Abort at the approach keep-out plane. This is a training interlock,
  // not a structural collision simulation or a certified docking envelope.
  t.assist=false;s.control='hold';s.burn=s.throttle=0
  s.p.addScaledVector(v(0,0,1).applyQuaternion(r.q),.06-r.gap)
  s.u.fromArray(t.u).add(v(0,0,.55).applyQuaternion(r.q))
  f.d=instruments(s,f.e)
  f.note('Capture rejected · Align within 0.32 m and approach below 0.25 m/s.','warn')
 }
}
export function advanceStation(f:Flight,realDt:number,core:(dt:number)=>void){
 const {s}=f,t=s.station!
 if(f.paused||s.destroyed)return
 const frame=stations[t.id].world
 if(f.ap||f.jump||s.primary!==frame||s.onGround||s.p.distanceToSquared(v().fromArray(t.p))>5000**2){
  s.station=undefined
  return core(realDt)
 }
 // Integrate both bodies at the same time and in the same primary frame.
 // During capture force 1×. Approach assist can take 5× via its own HUD.
 const checkAssist=()=>{
  if(!t.assist)return
  if(!s.prop||avionicsDown(s)){
   t.assist=false
   f.note('Approach stopped · '+(!s.prop?'Maneuvering propellant exhausted':'Restore avionics to enable assist.'),'warn')
  }else if(f.translation.lengthSq()||f.axes.lengthSq()||s.throttle)setAssist(f,false)
 }
 checkAssist()
 let boost=t.assist&&f.rate>=5&&!crewAtRisk(f)
 f.rate=1;f.autoTime=false
 for(let left=Math.min(.5,realDt);left>1e-8&&!s.destroyed&&!f.paused;){
  const scale=boost?5:1,h=Math.min(left*scale,.08)
  const alarm=s.services?.lastAlarm
  if(t.docked){
   s.control='hold';s.burn=s.throttle=0;f.axes.setScalar(0);f.translation.setScalar(0)
  }else if(t.assist)steer(f,h,relativePort(s,t))
  const p=v().fromArray(t.p),u=v().fromArray(t.u),a=f.e.gravity(frame,p,u),start=f.time
  core(h)
  if(t.assist)f.translation.setScalar(0)
  if(s.destroyed||f.s!==s||s.station!==t||f.time<=start)return
  const dt=f.time-start
  u.addScaledVector(a,.5*dt)
  p.addScaledVector(u,dt)
  u.addScaledVector(f.e.gravity(frame,p,u),.5*dt)
  p.toArray(t.p);u.toArray(t.u)
  if(t.docked)attach(f,t)
  else capture(f,t,relativePort(s,t))
  // Power may fail during a step. Stop the automatic thrusters before
  // calculating another pulse, even within the same accelerated frame.
  checkAssist()
  if(!t.assist||crewAtRisk(f)||s.services?.lastAlarm&&s.services.lastAlarm!==alarm)boost=false
  left-=h/scale
 }
 if(boost)f.rate=f.actualRate=5
}
