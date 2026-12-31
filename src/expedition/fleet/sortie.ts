import {crewAtRisk,setRatePreservingPause} from './time'
import {eagleOffset} from './eagle-dimensions'
import type {Flight} from '../../sim/flight'
import {Craft} from '../../sim/ship'
import {vehicles,ascentStage} from '../../sim/vehicles'
import {B,circular,type Key} from '../../sim/world'
import {slot,JUNCTION} from '../../sim/warp'
import {instruments} from '../../sim/telemetry'
import {angularError,elements,lambert} from '../../sim/orbit'
import {Q,v,TAU,orient,cross,tangent,clamp,V,RAD} from '../../sim/math'
import {configure,avionicsDown} from '../survival'
import {type StationState,contactPose,relativePort} from './orbit'

export type DescentSite={world:Key,p:number[],q:number[],epoch:number}
type Phasing={stage:'wait'|'transfer'|'brake',arrival:number,wait:number}
export type SortieState={
 phase:'stack'|'released'|'jump'|'return'|'complete'
 epoch:number,radial:number[],normal:number[],radius:number,propellant:number
 transfer?:Phasing
}
const moon=B.moon
const parkedRadius=moon.r+100000
const vec=(x:unknown,n=3)=>Array.isArray(x)&&x.length===n&&x.every(Number.isFinite)
export function copySortie(m:SortieState){
 if(!vec(m.radial)||!vec(m.normal)||!(m.radius>moon.r&&m.radius<moon.soi&&m.propellant>=0&&m.propellant<=vehicles.apollo.propellant)
  ||!Number.isFinite(m.epoch)||!['stack','released','jump','return','complete'].includes(m.phase))return
 const transfer=m.transfer
 if(transfer&&(!['wait','transfer','brake'].includes(transfer.stage)||!Number.isFinite(transfer.arrival+transfer.wait)))return
 return {...m,radial:m.radial.slice(),normal:m.normal.slice(),transfer:transfer&&{...transfer}}
}
export function copyDescent(site:DescentSite){
 if(!vec(site.p)||!vec(site.q,4)||!Number.isFinite(site.epoch)||typeof site.world!=='string')return
 return {...site,p:site.p.slice(),q:site.q.slice()}
}
export function leftOnSurface(site:DescentSite,time:number){
 const b=B[site.world],spin=new Q().setFromAxisAngle(b.pole,(time-site.epoch)*b.spin)
 return {p:v().fromArray(site.p).applyQuaternion(spin),q:spin.multiply(new Q().fromArray(site.q))}
}
export function startSortie(f:Flight){
 const occupied=!!f.s.services?.enabled
 f.reset('moon','apollo')
 const {s}=f,a=slot('moon',100000,f.e,f.time,0)
 configure(s,occupied)
 // The lander is attached nose-to-nose in a low equatorial lunar orbit.
 s.place('moon',a.p,a.u,orient(a.u.clone().negate(),a.p))
 s.control='hold'
 s.payloadDelta=vehicles.eagle.dry+vehicles.eagle.propellant
 s.sortie={phase:'stack',epoch:f.time,radial:a.p.clone().normalize().toArray(),normal:moon.pole.toArray(),
  radius:parkedRadius,propellant:s.prop}
 f.d=instruments(s,f.e)
 return f.note('Lunar sortie · Apollo and Eagle joined','good')
}
function board(f:Flight,s:Craft){
 s.control='hold'
 f.s=s;f.d=instruments(s,f.e);f.actualRate=1;f.setTimeAuto()
 f.axes.setScalar(0);f.translation.setScalar(0);f.jetDemand.setScalar(0)
 f.result='';f.lastStatus=''
}
export const flip=new Q().setFromAxisAngle(v(0,1),Math.PI)
export function releaseEagle(f:Flight){
 const s=f.s,m=s.sortie
 if(!m||m.phase!=='stack'||s.vehicle!=='apollo'||s.primary!=='moon'||f.ap||s.burn||s.throttle||s.destroyed)return f.note('Coast in lunar orbit before releasing Eagle.','warn')
 const o=elements(moon,s.p,s.u)
 if(o.e>.01||o.inc>RAD||o.pe<70000||o.ap>140000)return f.note('Start from a near-circular equatorial lunar orbit at 100 km.','warn')
 m.phase='released';m.epoch=f.time
 m.radius=s.p.length();m.radial=o.unit.toArray();m.normal=o.normal.toArray();m.propellant=s.prop
 const lander=new Craft('eagle')
 lander.sortie=m
 lander.services=s.services
 // The target follows an ideal circular parking orbit with stationkeeping.
 // The player flies the full local gravity model throughout the mission.
 const c=parkedAt(m,f.time)
 lander.place('moon',c.p.clone().addScaledVector(c.pro,-9.16),c.u.clone().addScaledVector(c.pro,-.42),c.q)
 board(f,lander)
 return f.note('Eagle released · Apollo holding lunar orbit','good')
}
export function launchEagle(f:Flight,km=45,inc?:number){
 const old=f.s
 if(old.vehicle!=='eagle'||old.descent||!old.onGround||old.primary==='sun'||old.destroyed||f.ap)
  return f.note('Stage separation requires Eagle on the surface.','warn')
 if(avionicsDown(old))return f.note('Guidance offline. Restore the power bus or reset avionics.','warn')
 if(old.services?.enabled&&!old.services.health[0])return f.note('Repair propulsion before launching Eagle.','warn')
 const s=new Craft('eagle'),n=f.d.n
 s.place(old.primary,old.p.clone().addScaledVector(n,eagleOffset),old.u,old.q)
 s.descent={epoch:f.time,p:old.p.toArray(),q:old.q.toArray(),world:old.primary}
 s.services=old.services
 s.sortie=old.sortie
 s.prop=ascentStage.propellant
 s.onGround=true;s.control='hold';s.impulse=old.impulse
 // Keep the entire lander on the pad if the normal flight forecast
 // rejects the launch. The ascent stage has a separate propellant tank.
 const before=f.d
 f.s=s;f.d=instruments(s,f.e)
 const result=f.navigate('launch',s.primary as Exclude<Key,'sun'>,km,inc)
 if(!f.ap){f.s=old;f.d=before;return result}
 f.note('Stage separation · Descent stage left on '+before.b.name,'good')
 return result
}
function meanMotion(m:SortieState){return circular(moon,m.radius)/m.radius}
export function parkedAt(m:SortieState,time:number){
 const normal=v().fromArray(m.normal),n=v().fromArray(m.radial).applyAxisAngle(normal,(time-m.epoch)*meanMotion(m))
 const pro=cross(normal,n)
 return {p:n.clone().multiplyScalar(m.radius),u:pro.clone().multiplyScalar(circular(moon,m.radius)),q:orient(pro,n),n,normal,pro}
}
function berth(m:SortieState,time:number):StationState{
 const c=parkedAt(m,time)
 return {id:'csm',p:c.p.toArray(),u:c.u.toArray(),q:c.q.toArray(),assist:false,docked:false,
  cargo:0,supply:0,repaired:true,assembled:false}
}
function gate(m:SortieState,time:number){
 const c=parkedAt(m,time)
 // A point trailing the CSM on its circular orbit gives a safe approach
 // corridor and keeps the fast-jump endpoint exactly circular.
 const delta=-102/m.radius
 c.p.applyAxisAngle(c.normal,delta);c.u.applyAxisAngle(c.normal,delta)
 return c
}
function allowTransfer(f:Flight){
 const {s}=f
 if(s.rescue)return 'Board the rescue craft or end the drill before rendezvous.'
 if(!s.sortie||s.primary!=='moon'||s.vehicle!=='eagle'||s.onGround||s.destroyed||s.station||s.sortie.transfer||f.ap||f.jump||s.throttle||f.axes.lengthSq()||f.translation.lengthSq())
  return 'Coast in lunar orbit before rendezvous.'
 if(avionicsDown(s))return 'Restore avionics to enable rendezvous.'
 return ''
}
export function jumpToApollo(f:Flight){
 const why=allowTransfer(f)
 if(why)return f.note(why,'warn')
 const m=f.s.sortie!,goal=gate(m,f.time+JUNCTION)
 const result=f.navigate('warp','moon',undefined,undefined,{target:'moon',p:goal.p,u:goal.u})
 if(f.jump)m.phase='jump'
 return result
}
function finishTransfer(f:Flight,m:SortieState,jump:boolean){
 const s=f.s,t=berth(m,f.time)
 m.transfer=undefined;m.phase='return'
 setRatePreservingPause(f,1);f.setTimeAuto()
 s.control='hold';s.throttle=s.burn=0
 if(jump){s.q.copy(contactPose(s,t).aim);s.omega.setScalar(0)}
 const r=relativePort(s,t)
 if(r.gap<8||r.range>420||r.speed>1.8)return f.note('Outside the approach corridor. Use rendezvous to try again.','warn')
 s.station=t
 f.d=instruments(s,f.e)
 return f.note('Apollo acquired · Ready for docking','good')
}
export function boardApollo(f:Flight){
 const s=f.s,t=s.station,m=s.sortie
 if(s.vehicle!=='eagle'||!m||!t?.docked||t.id!=='csm'||s.destroyed)return f.note('Dock with Apollo before transferring the crew.','warn')
 const c=new Craft('apollo')
 c.place('moon',v().fromArray(t.p),v().fromArray(t.u),new Q().fromArray(t.q).multiply(flip))
 c.prop=m.propellant;c.services=s.services
 m.phase='complete';m.transfer=undefined;c.sortie=m
 c.descent=s.descent
 board(f,c)
 return f.note('Crew aboard Apollo · Eagle jettisoned','good')
}

// A lower parking orbit gains phase on the CSM. Aim just short of the
// opposite apsis so Lambert's transfer plane is well conditioned. The
// solver supplies velocity targets only. Every burn uses actual time,
// jet or main-engine force, maneuvering propellant and local gravity.
function opportunity(f:Flight,m:SortieState){
 const {s,time}=f,o=elements(moon,s.p,s.u)
 const target=gate(m,time),lead=angularError(s.p,target.p,target.normal)
 const a=.5*(o.a+m.radius),e=(m.radius-o.a)/(m.radius+o.a),M=Math.PI*.91
 const duration=M*Math.sqrt(a**3/moon.mu)
 let E=M
 for(let i=0;i<5;i++)E=M+e*Math.sin(E)
 const angle=2*Math.atan2(Math.sqrt(1+e)*Math.sin(E/2),Math.sqrt(1-e)*Math.cos(E/2))
 const gain=TAU/o.period-meanMotion(m)
 const offset=lead+duration*meanMotion(m)-angle
 const miss=Math.atan2(Math.sin(offset),Math.cos(offset))
 return {wait:(miss< -gain*24?miss+TAU:miss)/gain,duration,o}
}
export function phasingPlan(f:Flight){
 const m=f.s.sortie!
 const {wait,duration,o}=opportunity(f,m)
 const goal=gate(m,f.time+wait+duration)
 const departure=f.s.p.clone().applyAxisAngle(o.normal,wait*TAU/o.period)
 const u=f.s.u.clone().applyAxisAngle(o.normal,wait*TAU/o.period)
 const arc=lambert(departure,goal.p,duration,moon.mu,o.normal)
 const cost=arc?arc.departure.distanceTo(u)+arc.arrival.distanceTo(goal.u):Infinity
 const ready=Number.isFinite(wait+duration+cost)&&wait<220000&&o.pe>23000&&o.ap<m.radius-moon.r-16000&&o.e<.003&&o.normal.angleTo(goal.normal)<.004
 return {wait:Math.max(0,wait),duration,cost,ready}
}
export function phaseToApollo(f:Flight){
 const why=allowTransfer(f)
 if(why)return f.note(why,'warn')
 if(!f.s.available)return f.note('Restore propulsion or use the rendezvous jump.','warn')
 const plan=phasingPlan(f)
 if(!plan.ready)return f.note('Enter a lower, near-circular equatorial orbit between 30 and 65 km.','warn')
 if(plan.cost+32>f.s.deltaV)return f.note('Insufficient propellant for the calculated transfer.','warn')
 f.s.sortie!.transfer={stage:'wait',arrival:0,wait:plan.wait}
 f.s.control='hold';f.s.omega.setScalar(0)
 setRatePreservingPause(f,1)
 return f.note('Orbital phasing · Coasting to the transfer window')
}
export function abortPhasing(f:Flight,reason='Phasing stopped · Manual control'){
 const m=f.s.sortie
 if(!m?.transfer)return
 m.transfer=undefined;f.s.throttle=f.s.burn=0
 setRatePreservingPause(f,1);f.setTimeAuto()
 return f.note(reason,'warn')
}
function throttle(f:Flight,demand:V,h:number){
 const {s}=f,a=demand.length(),jets=s.spec.rcs/s.mass
 if(a<jets*.92){
  f.translation.copy(demand).applyQuaternion(s.q.clone().invert()).divideScalar(jets).clampLength(0,1)
  return
 }
 const aim=orient(demand,f.d.n)
 s.orient(h,v(),aim)
 if(s.forward.dot(demand)/a>.997)s.throttle=clamp(a/s.available)
}
function brake(f:Flight,m:SortieState,dt:number){
 const target=gate(m,f.time),s=f.s
 const relP=s.p.clone().sub(target.p),relU=s.u.clone().sub(target.u)
 const gravity=f.e.gravity('moon',s.p,s.u).addScaledVector(target.p,meanMotion(m)**2)
 // Cubic relative trajectory with zero final position and velocity error.
 const T=Math.max(.65,dt)
 return relP.multiplyScalar(-6/(T*T)).addScaledVector(relU,-4/T).sub(gravity)
}
function acceleration(f:Flight,m:SortieState,left:number){
 const goal=gate(m,m.transfer!.arrival)
 const arc=lambert(f.s.p,goal.p,left,moon.mu,moon.pole)
 if(!arc)return
 const dv=arc.departure.sub(f.s.u)
 if(dv.length()<.04)return v()
 return dv.multiplyScalar(1/.55)
}
export function advanceSortie(f:Flight,realDt:number,core:(h:number)=>void){
 const {s}=f,m=s.sortie!,t=m.transfer
 if(s.destroyed||f.paused)return
 if(!t){
  core(realDt)
  if(m.phase==='jump'&&!f.jump&&!f.ap&&!f.s.destroyed)finishTransfer(f,m,true)
  return
 }
 if(f.ap||f.jump||s.throttle||f.axes.lengthSq()||f.translation.lengthSq()||s.primary!=='moon'){
  const pilot=s.throttle
  abortPhasing(f);s.throttle=pilot
  return core(realDt)
 }
 let wall=Math.min(.5,realDt)
 while(wall>1e-7&&!f.paused&&!s.destroyed){
  if(avionicsDown(s)||!s.available||f.d.height<10000)return void abortPhasing(f,'Transfer stopped · Check vehicle and orbit.')
  if(t.stage==='wait'){
   const next=opportunity(f,m)
   if(!Number.isFinite(next.wait)||next.o.e>.02)return void abortPhasing(f,'No safe transfer window.')
   if(next.wait>3&&next.wait<=t.wait+3200){
    t.wait=next.wait
    f.rate=crewAtRisk(f)?1:Math.min(2000,Math.max(1,next.wait*.7/wall));f.autoTime=false
    s.control='prograde'
    core(wall)
    return
   }
   t.stage='transfer';t.arrival=f.time+next.duration
   f.note('Window open · Raising the orbit')
  }
  const left=t.arrival-f.time
  if(left<=.18){
   finishTransfer(f,m,false)
   return
  }
  if(left<160&&t.stage!=='brake'){
   t.stage='brake'
   f.note('Matching Apollo’s velocity')
  }
  const demand=t.stage==='brake'?brake(f,m,left):acceleration(f,m,left)
  if(!demand)return void abortPhasing(f,'Transfer solution lost.')
  if(t.stage==='transfer'&&demand.lengthSq()<1e-9){
   f.rate=crewAtRisk(f)?1:Math.min(200,Math.max(1,(left-159.9)/wall));f.autoTime=false
   core(wall)
   return
  }
  const factor=crewAtRisk(f)?1:t.stage==='transfer'?14:10
  const h=Math.min(t.stage==='transfer'?.18:.105,wall*factor,left)
  s.control='hold';f.rate=1;f.autoTime=false
  throttle(f,demand,h)
  core(h)
  f.translation.setScalar(0);s.throttle=0
  f.actualRate=crewAtRisk(f)?1:factor
  wall-=h/factor
 }
}
