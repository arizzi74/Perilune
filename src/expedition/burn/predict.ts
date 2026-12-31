import {Flight,type Snapshot} from '../../sim/flight'
import {startBurn,type BurnOrder} from '../../sim/burn'
import {elements} from '../../sim/orbit'
import {instruments} from '../../sim/telemetry'
import {B,luminous,radius,solid,type Body,type Key} from '../../sim/world'
import {clamp,cross,TAU,v,type V} from '../../sim/math'
import {heightAt} from '../../sim/terrain'
import {saturnBandAt} from '../../sim/saturn-rings'
import {vacuumHull} from '../../sim/vehicles'

export type BurnPoint=[x:number,y:number,z:number]
export type BurnRequest={id:number,seed:Snapshot,order:BurnOrder}
export type BurnRisk='none'|'impact'|'entry'|'escape'|'soi'|'rings'
export type BurnOrbit={
 pe:number,ap:number,inc:number,e:number,a:number,period:number,normal:BurnPoint,
 path:BurnPoint[],periapsis?:BurnPoint,apoapsis?:BurnPoint
}
export type BurnPrediction={
 id:number,body:Key,start:number,ignition:number,cutoff:number,
 deltaV:number,delivered:number,remaining:number,propellantUsed:number,propellantLeft:number,
 peakHeat:number,peakLoad:number,current:BurnOrbit,after:BurnOrbit,
 risk:BurnRisk,error:string,advisory:string,
 primary:Pick<Body,'name'|'r'|'b'|'color'|'atmos'>&{pole:BurnPoint},
 ship:BurnPoint,coast:BurnPoint[],burn:BurnPoint[],
 ignitionPoint?:BurnPoint,cutoffPoint?:BurnPoint,riskPoint?:BurnPoint,
 riskTime?:number,closestAltitude?:number,closestPoint?:BurnPoint
}
// Coordinates are in the original primary's inertial frame, in metres.
// start is the mission epoch. Ignition and cutoff are elapsed seconds
// relative to start. Inclinations are radians above the local equator.
const point=(p:V):BurnPoint=>[p.x,p.y,p.z]
type Hazard={risk:BurnRisk,advisory:string,riskPoint?:BurnPoint}
const safe=():Hazard=>({risk:'none',advisory:''})
const wrap=(angle:number)=>(angle%TAU+TAU)%TAU

// Convert true anomaly to time since periapsis, solely to rotate terrain
// under the indicated two-body conic. The burn itself is always stepped
// by Flight. Near e = 1 use the continuous parabolic limit (Barker).
function passage(nu:number,e:number,param:number,mu:number){
 const k=Math.sqrt(param**3/mu)
 if(Math.abs(e-1)<1e-6){
  const d=Math.tan(nu/2)
  return .5*k*(d+d**3/3)
 }
 if(e<1){
  const E=Math.atan2(Math.sqrt(1-e*e)*Math.sin(nu),e+Math.cos(nu))
  return k*(E-e*Math.sin(E))/(1-e*e)**1.5
 }
 const H=Math.asinh(Math.sqrt(e*e-1)*Math.sin(nu)/(1+e*Math.cos(nu)))
 return k*(e*Math.sinh(H)-H)/(e*e-1)**1.5
}

function trace(f:Flight,p:V,u:V){
 const b=f.d.b,el=elements(b,p,u)
 const {e,a,inc,period,pe,ap,param,normal,periDir,trueAnomaly:start}=el
 const orbit:BurnOrbit={e,a,inc,period,pe,ap,normal:point(normal),path:[point(p)]}
 const result=(hazard:Hazard)=>({orbit,hazard})
 if(!Number.isFinite(e)||!normal.lengthSq()||param<1e-8)return result(safe())
 const transverse=cross(normal,periDir)
 const outwardLimit=e>=1?Math.min(b.soi,Math.max(b.r*4,p.length()*3)):b.soi
 const leaves=e>=1||e>0&&param/(1-e)>outwardLimit
 // Stop at the first *future* sphere crossing. A positive escape
 // velocity can have a periapsis behind the current spacecraft.
 const exit=leaves?Math.acos(clamp((param/outwardLimit-1)/e,-1,1)):0
 const span=leaves?Math.max(0,exit-start):TAU
 const at=(t:number)=>{
  const nu=start+t,c=Math.cos(nu)
  return periDir.clone().multiplyScalar(c).addScaledVector(transverse,Math.sin(nu))
   .multiplyScalar(param/Math.max(1e-15,1+e*c))
 }
 // Include both turning points and the exact equator crossings. The
 // second set of samples resolves a narrow apoapsis on eccentric ellipses.
 const angles=new Set<number>([span])
 const mark=(nu:number)=>{
  const t=wrap(nu-start)
  if(t<=span+1e-10)angles.add(t)
  return t
 }
 const low=mark(0),high=mark(Math.PI)
 const node=cross(b.pole,normal)
 const coplanar=node.lengthSq()<1e-14
 if(!coplanar){
  const nu=Math.atan2(node.dot(transverse),node.dot(periDir))
  mark(nu);mark(nu+Math.PI)
 }
 const count=Math.max(16,Math.ceil(span*56))
 for(let i=1;i<count;i++)angles.add(span*i/count)
 if(e>.75&&e<1){
  const scale=Math.sqrt(1-e*e)
  for(let i=0;i<180;i++){
   const E=i*TAU/180
   mark(Math.atan2(scale*Math.sin(E),Math.cos(E)-e))
  }
 }
 const axes=f.e.axes(b.id),reference=passage(start,e,param,b.mu)
 const ground=solid(b.id),contact=f.d.contact
 // A rotating mountain or an irregular asteroid can extend above the
 // reference ellipsoid. This is a geometric warning, not a landing solve.
 const clearance=(q:V,t:number)=>{
  const r=q.length(),n=q.clone().divideScalar(r),base=radius(b,n)
  const alt=r-base
  if(b.atmos>0)return alt-b.atmos
  if(!ground||alt>46000)return alt-contact
  let dt=passage(start+t,e,param,b.mu)-reference
  if(dt<0&&Number.isFinite(period))dt+=period
  if(!Number.isFinite(dt))return alt-contact
  const x=axes.x.clone().applyAxisAngle(axes.y,(dt*b.spin)%TAU)
  const h=heightAt(b.id,n,base,{x,y:axes.y,z:cross(axes.y,x)},f.time+dt)
  return alt-h-contact
 }
 let prior=0,ring:Hazard|undefined
 for(const t of [...angles].sort((a,b)=>a-b)){
  const q=at(t)
  if(clearance(q,t)<=0){
   let lo=prior,hi=t
   for(let i=0;i<20;i++){
    const m=(lo+hi)*.5
    if(clearance(at(m),m)>0)lo=m
    else hi=m
   }
   const edge=point(at(hi))
   orbit.path.push(edge)
   return result(b.atmos>0?
    {risk:'entry',advisory:'The projected path enters the atmosphere. Drag changes the orbit after entry.',riskPoint:edge}:
    {risk:'impact',advisory:'The projected path intersects the surface. Raise periapsis before committing.',riskPoint:edge})
  }
  if(t===low)orbit.periapsis=point(q)
  if(t===high)orbit.apoapsis=point(q)
  if(!ring&&b.id==='saturn'&&(coplanar||Math.abs(q.dot(b.pole))<.1)){
   const band=saturnBandAt(q.length()/1000)
   if(band)ring={risk:'rings',advisory:'The path crosses Saturn’s '+band.name+' ring. Particle impacts are not modeled.',riskPoint:point(q)}
  }
  if(t>0)orbit.path.push(point(q))
  prior=t
 }
 if(ring)return result(ring)
 if(e>=1)return result({risk:'escape',advisory:'Escape trajectory relative to '+b.name+'. The preview covers this primary only.'})
 if(leaves)return result({risk:'soi',advisory:'The path leaves the sphere of influence of '+b.name+' before reaching apoapsis.',riskPoint:orbit.path.at(-1)})
 return result(safe())
}

function append(points:BurnPoint[],p:V){
 const last=points.at(-1)
 if(!last||last[0]!==p.x||last[1]!==p.y||last[2]!==p.z)points.push(point(p))
 if(points.length>=1025){
  for(let i=1;i<=512;i++)points[i]=points[2*i]
  points.length=513
 }
}

const duration=(t:number)=>{
 const seconds=Math.round(t),m=Math.floor(seconds/60)
 return m>=60?Math.floor(m/60)+' h '+m%60+' min':m?m+' min '+seconds%60+' s':seconds+' s'
}

// Absolute simulation time and position in the starting primary's inertial
// frame. On a sphere crossing, body names the *new* primary.
export type ParkingEvent={
 kind:'entry'|'impact'|'thermal'|'soi'|'carrier',body:Key,time:number,p:V
}

// The same physical pass backs both charts. Sampling never advances the
// pilot's flight or the forecast's arrival state. No conic extrapolation
// can generate an event here.
function checkPass(cut:Flight,horizon:number,samples:number,sample?:(state:Flight)=>void,path?:BurnPoint[]){
 const f=Flight.branch(cut.snapshot()),{s}=f,b=f.d.b
 const epoch=f.time,prev=v(),stellar=luminous(b.id)
 const atmosphere=b.atmos+(b.atmos&&vacuumHull(s.vehicle)?s.spec.gearHeight:0)
 // Flight applies the solar cutoff 50,000 km above the Sun. The other
 // stellar heat limits are at the photosphere, independent of landing gear.
 const limit=stellar?(b.id==='sun'?5e7:0):atmosphere
 const clearance=()=>stellar||atmosphere?f.d.alt-limit:f.d.height
 let low=f.d.alt,lowest=point(s.p),ring:Hazard|undefined
 let contactSteps=0
 const done=(event?:ParkingEvent)=>({event,elapsed:f.time-epoch,end:s.p,atmosphere,low,lowest,ring})
 sample?.(f)
 for(let i=0;i<samples&&f.time-epoch<horizon;i++){
  const d=f.d,z=clearance(),before=f.time
  const step=clamp(.0039*Math.sqrt(d.r**3/b.mu),.01,80)
  const dt=Math.min(step,Math.max(.25,1.08*z/Math.max(1,-d.vr)),epoch+horizon-before)
  prev.copy(s.p)
  if(!atmosphere&&d.height<2000&&d.gravity<.01&&d.speed<5&&!f.carrier&&!s.sortie&&!s.services?.enabled){
   // A slow asteroid orbit may spend hours below the 70 m touchdown
   // threshold. Use the same vacuum kick–drift–kick and rotating
   // terrain, without advancing the cockpit servo at 40 Hz.
   const {e}=f
   const h=Math.min(dt,.024/Math.abs(b.spin),Math.max(.025,.08*d.height/Math.max(.001,d.speed+b.r*Math.abs(b.spin))))
   s.u.addScaledVector(e.gravity(b.id,s.p,s.u),h*.5)
   s.p.addScaledVector(s.u,h)
   e.at(before+h)
   s.u.addScaledVector(e.gravity(b.id,s.p,s.u),h*.5)
   s.rebase(e)
   f.d=instruments(s,e)
  }else{
   // Keep the 25 ms contact steps bounded on an unusually long skim.
   if(d.height<70&&(contactSteps+=Math.ceil(Math.min(.5,dt)/.025))>2800)break
   const rate=d.height<70?1:d.height<2000?20:200
   // A crew alarm may have changed the rate since the previous sample.
   if(f.rate!==rate)f.setRate(rate)
   f.advance(dt/rate)
  }
  if(s.primary!==b.id){
   // Bring both ends back into one inertial frame. The first state
   // after a moon encounter is expressed relative to a different body.
   const end=s.relative(f.e,b.id).negate()
   let lo=0,hi=1
   // A single step near a hot Jupiter can span hundreds of kilometres.
   // Resolve that interval down to the same metre scale as a small moon.
   for(let j=0;j<24;j++){
    const k=(lo+hi)*.5,t=before+(f.time-before)*k
    const p=prev.clone().lerp(end,k).add(f.e.predict(b.id,t).p)
    if(f.e.nearest(p,b.id,t)===b.id)lo=k
    else hi=k
   }
   return done({kind:'soi',body:s.primary,p:prev.lerp(end,hi),time:before+(f.time-before)*hi})
  }
  const next=clearance()
  if(next<=0||s.onGround){
   const k=z>0?clamp(z/(z-next)):0
   const edge=prev.lerp(s.p,k)
   if(stellar||atmosphere)edge.setLength(radius(b,edge.clone().normalize())+limit)
   return done({kind:stellar?'thermal':atmosphere?'entry':'impact',body:b.id,p:edge,time:before+(f.time-before)*k})
  }
  if(s.destroyed==='Collision with Galactica'){
   return done({kind:'carrier',body:b.id,p:s.p,time:f.time})
  }
  if(f.time===before||s.destroyed)break
  sample?.(f)
  if(!path)continue
  if(!ring&&b.id==='saturn'){
   const a=prev.dot(b.pole),c=s.p.dot(b.pole)
   if(a*c<=0||Math.abs(c)<.1){
    const node=prev.lerp(s.p,a===c?1:clamp(a/(a-c)))
    const band=saturnBandAt(node.length()/1000)
    if(band)ring={risk:'rings',advisory:'The path crosses Saturn’s '+band.name+' ring. Particle impacts are not modeled.',riskPoint:point(node)}
   }
  }
  if(f.d.alt<low){low=f.d.alt;lowest=point(s.p)}
  if(i%3===0)append(path,s.p)
 }
 return done()
}

// Resolve strong tides only where they materially affect local parking.
// The ratio controls worker cost, it does not certify lower orbits as safe.
export function needsParkingPass(f:Flight){
 return !f.ap&&!f.jump&&!f.plunge&&!f.s.onGround&&!f.s.destroyed&&!f.s.throttle&&f.d.r>=.30*f.d.b.soi
}

// The nominal circular time remains finite even when the instantaneous
// two-body estimate is hyperbolic. Limit this worker preview to 2.2 such
// periods, five days or 6,400 samples. Copy vectors in the callback because
// each step reuses the detached craft. The returned event ends the arc.
export function parkingPass(cut:Flight,sample?:(state:Flight)=>void){
 const period=TAU*Math.sqrt(cut.d.r**3/cut.d.b.mu)
 return checkPass(cut,Math.min(2.2*period,432000),6400,sample).event
}

export function parkingWarning(cut:Flight,event:ParkingEvent){
 const name=cut.d.b.name,dt=event.time-cut.time
 const hazard=event.kind==='soi'?'leaves '+name+' for the sphere of influence of '+B[event.body].name:
  event.kind==='thermal'?'reaches the stellar thermal limit at '+name:
  event.kind==='entry'?'enters the atmosphere of '+name:
  event.kind==='carrier'?'collides with Galactica near '+name:'strikes the surface of '+name
 const time=duration(dt<3600?dt:Math.round(dt/60)*60).replaceAll(' ','\u00a0')
 return 'If you coast, the ship '+hazard+' about '+time+' after arrival.'
}

// The ellipse reported in the burn table is instantaneous. Beyond the
// bounded physical pass it remains a geometric warning only.
function burnPass(cut:Flight,result:BurnPrediction){
 const el=result.after,path=[point(cut.s.p)]
 const {event,elapsed,end,atmosphere,low,lowest,ring}=checkPass(cut,Math.min(1.015*el.period,172800),3200,undefined,path)
 if(event){
  if(event.kind==='soi'&&el.e>=1&&result.risk==='escape')return
  const {kind,p,time}=event
  const eta=duration(time-result.start)
  append(path,p)
  el.path=path
  // The osculating apsides need not lie on this truncated arc.
  delete el.apoapsis;delete el.periapsis
  result.risk=kind==='soi'||kind==='entry'?kind:'impact'
  result.riskTime=time-result.start;result.riskPoint=point(p)
  result.advisory=kind==='soi'?'The path leaves '+cut.d.b.name+' and enters the sphere of influence of '+B[event.body].name+'.':
   kind==='carrier'?'The predicted path hits Galactica. Adjust the burn.':
   kind==='entry'?vacuumHull(cut.s.vehicle)?'Atmosphere contact in about '+eta+'. Raise periapsis.':
    'Atmospheric entry in about '+eta+'. Drag changes the path after entry.':
   'Surface contact in about '+eta+'. Raise periapsis before committing.'
  return
 }
 if(elapsed<el.period)return
 result.closestAltitude=low
 if(result.risk==='entry'||result.risk==='impact'){
  // Show the actual clear pass instead of a conic ending at a false
  // contact. Preserve the two-body Pe and Ap numbers in the table.
  append(path,end)
  el.path=path
  delete el.periapsis;delete el.apoapsis
  result.closestPoint=lowest
  delete result.riskPoint
  result.risk='none'
  result.advisory='The first simulated orbit clears '+(atmosphere?'the atmosphere':'the terrain')+'. The two-body periapsis is lower.'
 }
 if(ring)Object.assign(result,ring)
 else if(result.risk==='rings'){
  delete result.riskPoint
  Object.assign(result,safe())
 }
}

// The baseline never mutates the active flight. This branch includes
// rotational control, carried craft, thermal state and optional services.
export function predictBurn({id,seed,order}:BurnRequest):BurnPrediction{
 const f=Flight.branch(seed),s=f.s,body=s.primary,b=f.d.b,start=f.time
 const {name,r,b:polar,color,atmos}=b
 const ship=point(s.p),current=trace(f,s.p,s.u).orbit
 const result:BurnPrediction={
  id,body,start,ship,current,after:current,ignition:NaN,cutoff:NaN,deltaV:Math.hypot(order.along,order.radial,order.normal),
  delivered:0,remaining:s.deltaV,propellantUsed:0,propellantLeft:s.prop,peakHeat:0,peakLoad:0,
  primary:{name,r,b:polar,color,atmos,pole:point(b.pole)},
  coast:[ship],burn:[],error:'',...safe()
 }
 result.error=startBurn(f,order)
 const plan=f.guidance?.burnPlan
 if(result.error||!plan)return result
 s.peakHeat=0;s.peakG=0
 let previous=f.time
 for(let i=0;i<24000&&f.ap&&!s.destroyed;i++){
  // Rate changes prompted by a live crew warning should not consume
  // the worker's entire sample budget. Actual failures still stop AP.
  if(!f.autoTime)f.setTimeAuto()
  // Keep the delayed coast smooth at very high time compression.
  const interval=plan.phase==='coast'?clamp(.035*Math.sqrt(f.d.r**3/b.mu)/Math.max(1,plan.rate),.001,.143):.143
  f.advance(interval)
  if(plan.ignitionP&&!result.ignitionPoint){
   result.ignitionPoint=point(plan.ignitionP)
   append(result.coast,plan.ignitionP)
   append(result.burn,plan.ignitionP)
  }
  if(s.primary!==body||f.time===previous)break
  previous=f.time
  append(result.ignitionPoint?result.burn:result.coast,plan.cutoffP??s.p)
 }
 result.ignition=plan.ignition-start
 result.cutoff=plan.cutoff-start
 result.delivered=plan.delivered
 result.remaining=s.deltaV
 result.propellantUsed=seed.body.prop-s.prop
 result.propellantLeft=s.prop
 result.peakHeat=s.peakHeat
 result.peakLoad=s.peakG
 if(s.destroyed||plan.phase!=='complete'||s.primary!==body||!plan.cutoffP||!plan.cutoffU){
  result.error=s.destroyed||plan.error||f.result||(s.primary!==body?'The maneuver left the original sphere of influence.':'The burn did not finish within the prediction window.')
  return result
 }
 result.cutoffPoint=point(plan.cutoffP)
 const {orbit,hazard}=trace(f,plan.cutoffP,plan.cutoffU)
 result.after=orbit
 Object.assign(result,hazard)
 burnPass(f,result)
 return result
}
