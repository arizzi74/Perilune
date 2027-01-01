import {onPad,SeleneApproach,stageFinal} from '../selene/approach'
import {validOdyssey,type Odyssey} from '../odyssey/state'
import {jovianParkingKm,lunarParking,approachParking,networkPort,lunarRoute,parkAtJupiter,routeConstraint,viaEarth,viaJupiter} from './propulsion'
import {Tender} from './tender'
import {WarpCruise,warpConstraint,warpLevel} from './warp-pilot'
import {driveName,driveMarks,fieldLock,fieldStep,rampingField,validDrive} from './drive'
import {rockContact} from './field-contact'
import {Liners,PassagePilot,isPort,readLinks,linerClearance,linerFrame,linerRadius,linerSweep,transport,toBore,halfBore,approachZ,clearRadius,type PortId} from './heighliner'
import {assistUnavailable,blockedByChoir,contactProgress,contactSweep,gateCrossingTime,departGate,passageThrust,shipClearance} from '../expedition/deep/encounter'
import {type WarpFactor,copyDeep,deepName,deepPosition,foldDuration,isContact} from '../expedition/deep/model'
import {clockRate} from '../expedition/gravity/model'
import {isSurvey,otherGiant} from './survey'
import {ensureGalaxyBody} from '../expedition/galaxy/install'
import {HULL_LIMIT,PRESSURE_LOSS,buoyancy} from './columns'
import {avionicsDown,configure,updateServices} from '../expedition/survival'
import {advanceStation,copyStation} from '../expedition/fleet/orbit'
import {advanceRescue,advanceAbandoned,copyManifest,copyRescue} from '../expedition/fleet/rescue'
import {recoveryHeight} from '../expedition/fleet/earth-return'
import {advanceSortie,copySortie,copyDescent,launchEagle} from '../expedition/fleet/sortie'
import {V,v,Q,orient,forward,cross,tangent,delta,clamp,smooth,G0,RAD,LIGHT} from './math'
import {GiantId,Id,Key,B,AU,hasAir,isGiant,Ephemeris,circular,radius,orbitHeight,OuterId,exotic,canLand,isCompact,isHole,luminous,rocky,regionOf,solid,jumpClearance,destinations,parentOf,systems,limits} from './world'
import {Craft,Attitude,rates,Thrust} from './ship'
import {VehicleId,vehicles,isDuneVehicle,hasDedicatedDrive,hullTide,canLandVehicle,isCarrier,carrierName,vacuumHull} from './vehicles'
import {bellyAttitude,prepareStarshipEntry,tileExposure} from './starship'
import {vehicleClearance,carrierStepLimit,coastCarrier,parkingAltitude,unsafeDeployment,undock,dock,portPosition,relativeCarrier,rendezvousPoint,unsafeCarrierArrival} from './carrier'
import {carrierImpact,collisionIn} from './carrier-collision'
import {VIPER_LAUNCH,viperRailPose,viperRailProgress,viperRecoveryAttitude,viperRecoveryGate,viperRecoveryPosition,viperReturnGate,viperReturnJets} from './viper'
import {Instruments,aero,instruments,flightVelocity} from './telemetry'
import {heightAt,millerSeaRate,incomingCrestDirection,millerSeaNormal} from './terrain'
import {liftValid} from '../imperium/lift'
import {districtFor,nearestDistrict,type DistrictId} from '../imperium/districts'
import {sandLoss} from '../imperium/hunt'
import {capturePort,leavePort,type PortFlight} from '../imperium/approach'
import {imperialBody,isImperial} from '../imperium/orbits'
import {isFrontier,isMassiveHole,outerIds} from './catalog'
import {canTransfer} from './jovian'
import {gateMission,gateInsertion} from './liner-approach'
import {Guidance,Mission} from './guidance'
import {Jump,JUNCTION,slot,startState,orbitAttitude,tidalParking} from './warp'
import {MapJump,validMapJump} from './map-jump'
import {HoleId,Plunge} from './plunge'
import {Tesseract} from './tesseract'
import {thermal,ablationRate} from './atmosphere'
import {EntryRecord} from './record'
export type Scenario=Id|'earth-entry'|'jupiter-entry'|`${GiantId}-storm`
export const soundings=destinations.filter(isGiant)
export const sondes=(current:Key):GiantId[]=>current.startsWith('mw')&&isGiant(current)?[...soundings,current]:soundings
function galaxyStorm(scenario:string){
 if(!scenario.startsWith('mw')||!scenario.endsWith('-storm'))return
 const id=scenario.slice(0,-6)
 if(ensureGalaxyBody(id)&&isGiant(id))return id
}
// Higher escape speeds make the usual small-moon fuel margin inadequate.
export const checkPoweredDescent=(id:Id,deltaV:number)=>deltaV<3980||!hasAir(id)&&(isSurvey(id)||id==='mercury'&&deltaV<5200)
const stormStarts=soundings.map(id=>`${id}-storm` as const)
// A bookmark may select a starting orbit. It can never confirm a jump,
// engine burn, landing or horizon crossing.
const startingOrbits:readonly Scenario[]=[...destinations,...stormStarts]
export function startingScenario(query:string):Scenario{
 const body=new URLSearchParams(query).get('start')?.toLowerCase()
 if(body&&(imperialBody(body)||ensureGalaxyBody(body)))return body
 if(body&&galaxyStorm(body))return body as Scenario
 return startingOrbits.find(id=>id===body)??'earth'
}
export const TRANSIT_START=12900 // 12:35 TDB on the epoch date.
export type Propulsion='conventional'|'warp'|'jump'|'heighliner'
export type Course={mode:Mission,target:Id,km:number,inc?:number,vehicle?:VehicleId,factor?:WarpFactor,propulsion?:Propulsion,fieldLevel?:number,refuel?:boolean}
export function vehicleForScenario(scenario:Scenario,vehicle:VehicleId):VehicleId{
 if(scenario.endsWith('-storm')||scenario==='jupiter-entry')return 'pl01'
 if(scenario==='earth-entry')return canLandVehicle(vehicle,true)?vehicle:'pl01'
 const id=scenario as Id
 if(vehicleClearance(id,vehicle)>limits(id).max*1000)return 'pl01'
 return vehicle
}
function pack(s:Craft){
 const {p,q,u,omega,...body}=s
 if(s.services)body.services={...s.services,health:[...s.services.health]}
 if(s.deep)body.deep=copyDeep(s.deep)
 if(s.station)body.station=copyStation(s.station)
 if(s.rescue)body.rescue=copyRescue(s.rescue)
 if(s.rescued)body.rescued=copyManifest(s.rescued)
 if(s.sortie)body.sortie=copySortie(s.sortie)
 if(s.descent)body.descent=copyDescent(s.descent)
 return {p:p.toArray(),q:q.toArray(),u:u.toArray(),omega:omega.toArray(),body}
}
function unpack(state:ReturnType<typeof pack>){
 const s=Object.assign(new Craft(state.body.vehicle),state.body)
 if(s.services)s.services={...s.services,health:[...s.services.health]}
 if(s.deep)s.deep=copyDeep(s.deep)
 if(s.station)s.station=copyStation(s.station)
 if(s.rescue)s.rescue=copyRescue(s.rescue,s)
 if(s.rescued)s.rescued=copyManifest(s.rescued)
 if(s.sortie)s.sortie=copySortie(s.sortie)
 if(s.descent)s.descent=copyDescent(s.descent)
 s.p.fromArray(state.p);s.q.fromArray(state.q)
 s.u.fromArray(state.u);s.omega.fromArray(state.omega)
 return s
}
export type Snapshot=ReturnType<Flight['snapshot']>
export type Note={text:string,kind:'info'|'warn'|'good',time:number}
export const playbackRates=[.25,.5,1,2,4]
// Schwarzschild acceleration depends on velocity as well as position. Evaluate both
// at the same Runge–Kutta stages to avoid artificial energy gain when
// advancing months of coordinate time during a single orbit.
function coastMassiveHole(s:Craft,e:Ephemeris,dt:number){
 const {p,u}=s,h=dt/2
 const a1=e.gravity(s.primary,p,u)
 const v2=u.clone().addScaledVector(a1,h)
 const a2=e.gravity(s.primary,p.clone().addScaledVector(u,h),v2)
 const v3=u.clone().addScaledVector(a2,h)
 const a3=e.gravity(s.primary,p.clone().addScaledVector(v2,h),v3)
 const v4=u.clone().addScaledVector(a3,dt)
 const a4=e.gravity(s.primary,p.clone().addScaledVector(v3,dt),v4)
 p.addScaledVector(u,dt/6).addScaledVector(v2,dt/3).addScaledVector(v3,dt/3).addScaledVector(v4,dt/6)
 u.addScaledVector(a1,dt/6).addScaledVector(a2,dt/3).addScaledVector(a3,dt/3).addScaledVector(a4,dt/6)
}
export class Flight{
 e=new Ephemeris()
 s=new Craft()
 liners=new Liners()
 port?:PortFlight
 private sandStart?:Snapshot
 restartHunt(call:boolean){
  if(this.s.destroyed!==sandLoss||!this.sandStart)return false
  if(!this.resumeSnapshot(this.sandStart)||!this.port)return false
  this.paused=false
  if(call)this.port.makeNoise()
  return true
 }
 arrakisSite:DistrictId='shield'
 carrier?:Craft
 private docked?:Craft
 private berthedViper?:Craft
 private viperRail?:number
 viperReturning=false
 private viperJets=v()
 private sweep={start:v(),end:v(),attitude:new Q()}
 d:Instruments
 target:Id='moon'
 scenario:Scenario='earth'
 axes=v()
 translation=v()
 jetDemand=v()
 // The input stick stays neutral under guidance. Render and sonify the
 // thruster demand actually applied in the ship’s local frame.
 get translationDemand(){return this.viperReturning?this.viperJets:this.guidance?.rendezvous?.nozzles??this.translation}
 paused=false
 autoTime=true
 rate=1
 actualRate=1
 guidance?:Guidance
 pending?:Course
 jump?:Jump
 plunge?:Plunge
 tesseract?:Tesseract
 playback=1
 lap?:{start:number,end:number,rate:number}
 private reference=v()
 clock=0
 // Path length of this continuous field run, independent of which
 // body's reference frame is active. Only displayed while under power.
 fieldDistance=0
 shipTime=0
 clockLag=0
 private began=0
 startCount=0
 odyssey?:Odyssey
 surfaceStart=false
 surfacePoint?:{id:Id,lat:number,lon:number,epoch?:number}
 record=new EntryRecord()
 events:Note[]=[]
 lastStatus=''
 lastContact=0
 // Visual contact cue on the same clock as the sea. The flight recorder
 // retains it, while loading a checkpoint resumes with a settled hull.
 splash?:Readonly<{clock:number,speed:number}>
 result=''
 event?:(note:Note)=>void
 course?:(course:Course)=>void
 private forecasting=false
 snapshot(){
  const port=this.port
  const squall=port?.landed&&port.lighting==='storm'?
   {at:port.stormClock,origin:nearestDistrict(port.id,port.stormX).id}:undefined
  return {ephemeris:this.e.snapshot(),...(this.seleneLander&&this.s.vehicle==='pl01'?{seleneLander:true}:{}),...(this.odyssey?{odyssey:{...this.odyssey}}:{}),...pack(this.s),...(port?.lift?{freight:port.lift.save()}:{}),...(squall?{squall}:{}),...(this.arrakisSite!=='shield'?{arrakisSite:this.arrakisSite}:{}),linerLinks:{...this.liners.links},...(this.gateTarget?{linerTarget:this.gateTarget}:{}),carrier:this.carrier&&pack(this.carrier),
   docked:this.docked&&pack(this.docked),...(this.berthedViper?{berthedViper:pack(this.berthedViper)}:{}),
   ...(this.viperRail!==undefined?{viperRail:this.viperRail}:{}),scenario:this.scenario,target:this.target,began:this.began,shipTime:this.shipTime,clockLag:this.clockLag}
 }
 // Restore only the simulation state. UI callbacks and the live flight
 // identity must survive, and a restored coast starts paused.
 resumeSnapshot(state:Snapshot){
  if(state.seleneLander!==undefined&&(state.seleneLander!==true||state.body.vehicle!=='pl01'))return false
  if(state.odyssey!==undefined&&!validOdyssey(state.odyssey,state.ephemeris.time))return false
  if(state.linerTarget!==undefined&&(!isPort(state.linerTarget)||state.linerTarget!==state.target))return false
  if(state.linerLinks!==undefined&&!readLinks(state.linerLinks))return false
  if(state.body.onGround&&vacuumHull(state.body.vehicle))return false
  if(!validDrive(state.body.vehicle,state.body.fieldLevel??0))return false
  const next=Flight.branch(state)
  if(state.viperRail!==undefined){
   const {carrier:c,s,viperRail:age}=next
   if(c?.vehicle!=='galactica'||s.vehicle!=='viper'||s.primary!==c.primary||age===undefined||
    !Number.isFinite(age)||age<0||age>=VIPER_LAUNCH.seconds||s.gearDown||s.throttle||s.omega.lengthSq())return false
   const pose=viperRailPose(c,age)
   if(s.p.distanceTo(pose.p)>.005||s.u.distanceTo(pose.u)>.005||s.q.angleTo(pose.q)>.0001)return false
  }
  if(!next.s.spec||next.s.destroyed||!Number.isFinite(next.d.height+next.d.speed+next.s.prop+next.elapsed)||
   next.s.prop<0||next.s.prop>next.s.spec.propellant||Math.abs(1-next.s.q.length())>.001||next.d.r<=0)return false
  // A parked craft below the Ix landing circle needs an elevator at the
  // same depth. Reject a missing or inconsistent mechanism before reset.
  if(state.freight===undefined&&next.s.onGround&&next.s.primary==='ix'&&next.d.ground===0&&next.d.height<-.025)return false
  if(state.freight!==undefined&&(!liftValid(state.freight)||!next.s.onGround||!isDuneVehicle(next.s.vehicle)||next.s.primary!=='ix'||
   !capturePort(next,'ix',true,undefined,state.freight)))return false
  this.reset('earth',next.s.vehicle)
  this.e=next.e;this.s=next.s;this.d=next.d;this.target=next.target;this.scenario=next.scenario;this.began=next.began;this.liners=next.liners
  this.carrier=next.carrier;this.docked=next.docked
  this.berthedViper=next.berthedViper;this.viperRail=next.viperRail
  this.shipTime=next.shipTime;this.clockLag=next.clockLag
  this.seleneLander=next.seleneLander
  this.odyssey=next.odyssey
  this.arrakisSite=next.arrakisSite
  this.reference.copy(this.d.n);this.paused=true;this.s.throttle=0
  this.s.fieldSpeed=0;this.s.burn=0;this.fieldDistance=0
  if(fieldLock(this.s))this.s.fieldLevel=0
  if(next.port)this.port=next.port
  else if(this.s.onGround&&isDuneVehicle(this.s.vehicle)&&isImperial(this.s.primary))capturePort(this,this.s.primary,true,state.squall)
  return true
 }
 static branch(state:Snapshot){
  for(const key of [state.body.primary,state.target,state.carrier?.body.primary,state.docked?.body.primary,state.berthedViper?.body.primary]){
   if(key)ensureGalaxyBody(key)
  }
  const f=new Flight()
  f.forecasting=true
  f.e.restore(state.ephemeris)
  if(validOdyssey(state.odyssey,f.time))f.odyssey={...state.odyssey}
  f.liners.links=readLinks(state.linerLinks)??f.liners.links
  if(isPort(state.linerTarget)&&state.linerTarget===state.target)f.liners.target=f.liners.beacon=state.linerTarget
  f.s=unpack(state)
  f.seleneLander=!!state.seleneLander
  f.arrakisSite=districtFor('arrakis',state.arrakisSite).id
  f.carrier=state.carrier&&unpack(state.carrier)
  f.docked=state.docked&&unpack(state.docked)
  f.berthedViper=state.berthedViper&&unpack(state.berthedViper)
  f.viperRail=state.viperRail
  f.scenario=state.scenario;f.target=state.target;f.began=state.began
  f.shipTime=state.shipTime??f.elapsed;f.clockLag=state.clockLag??0
  f.d=instruments(f.s,f.e)
  return f
 }
 constructor(which:Scenario='earth',vehicle:VehicleId='pl01'){
  this.d=instruments(this.s,this.e)
  this.reset(which,vehicle)
 }
 get time(){return this.e.time}
 get elapsed(){return this.time-this.began}
 get selected(){return B[this.target]}
 get tender(){return this.guidance?.tender}
 get handover(){return this.guidance?.handover}
 get hasBerthedShip(){return !!this.docked}
 get hasBerthedViper(){return this.s.vehicle==='galactica'||this.carrier?.vehicle==='galactica'&&this.s.vehicle!=='viper'}
 get gateTarget(){return this.liners.target===this.target?this.liners.target:undefined}
 get targetName(){return B[this.target].name+(this.gateTarget?' Heighliner':'')}
 targetVector(){
  const p=this.s.relative(this.e,this.target),gate=this.gateTarget
  return gate?p.add(linerFrame(gate,this.time).p):p
 }
 get distance(){return this.targetVector().length()}
 get ap(){return !!this.port?.auto||!!this.guidance||!!this.s.deep?.approach||!!this.liners.pilot?.auto}
 get falling(){return this.jump&&!this.jump.crossed?undefined:this.plunge}
 get orbitPeriod(){return 2*Math.PI*Math.sqrt(this.d.r**3/this.d.b.mu)}
 get lapRate(){return Math.min(400000,Math.max(1,Math.round(this.orbitPeriod/60000)*1000))}
 get orbitPhase(){
  const {pro,n}=this.d
  const angle=Math.atan2(-this.reference.dot(pro),this.reference.dot(n))
  return (angle*180/Math.PI+360)%360
 }
 // The primary still supplies an inertial frame in the space between
 // charts. It must not be presented as a local orbit after leaving it.
 get interstellar(){
  return !this.s.deep&&!this.jump&&this.d.r>Math.max(140*AU,systems[regionOf(this.s.primary)].span*1.35)
 }
 get phase(){
  if(this.tesseract)return 'Tesseract'
  if(this.s.destroyed)return 'Signal lost'
  if(this.viperRail!==undefined)return 'Catapult launch'
  if(this.handover)return 'Crew transfer'
  if(this.tender)return 'Refuelling'
  if(this.guidance?.cruise)return 'Warp'
  if(this.liners.pilot)return 'Heighliner'
  if(this.port)return this.port.status
  if(this.s.station?.docked)return 'Docked'
  if(this.s.rescue)return this.s.rescue.status==='latched'?'Docked':'Rescue'
  if(this.falling)return this.falling.crossed?'Inside horizon':'Free fall'
  if(this.s.onGround)return this.d.water?'Splashdown':'Landed'
  if(this.jump)return 'Jump'
  if(this.s.deep)return isContact(this.s.deep.id)?'First contact':'Intergalactic'
  if(this.interstellar)return 'Interstellar'
  if(this.s.chuteStage)return 'Parachute'
  if(this.d.heat>2e4)return 'Entry'
  if(this.d.b.atmos&&this.d.alt<this.d.b.atmos)return 'Atmosphere'
  if(this.s.primary==='sun')return 'Cruise'
  return 'Orbit'
 }
 note(text:string,kind:Note['kind']='info'){
  const item={text,kind,time:this.elapsed}
  this.events.unshift(item);this.events.length=Math.min(60,this.events.length)
  this.event?.(item)
  return text
 }
 reset(scenario:Scenario='earth',vehicle:VehicleId=this.s.vehicle,epoch=0){
  this.odyssey=undefined
  this.seleneLander=false;this.seleneMission=false
  this.port=undefined;this.sandStart=undefined
  this.arrakisSite='shield'
  this.liners=new Liners()
  this.guidance?.burnPlan?.stop()
  this.surfaceStart=false;this.surfacePoint=undefined;this.splash=undefined
  this.fieldDistance=0
  const generatedProbe=galaxyStorm(scenario)
  if(scenario.startsWith('mw')&&!generatedProbe&&!ensureGalaxyBody(scenario))scenario='earth'
  const selected=vehicleForScenario(scenario,vehicle)
  this.carrier=undefined;this.docked=undefined;this.berthedViper=undefined;this.viperRail=undefined
  this.viperReturning=false;this.viperJets.setScalar(0)
  this.scenario=scenario;this.began=scenario==='jupiter'?TRANSIT_START:0;this.clock=0;this.shipTime=0;this.clockLag=0;this.paused=false;this.autoTime=true;this.rate=1;this.actualRate=1
  this.startCount++;this.s=new Craft(selected);this.e=new Ephemeris();this.guidance=undefined;this.pending=undefined;this.jump=undefined
  this.record=new EntryRecord()
  this.plunge=undefined;this.tesseract=undefined;this.playback=1;this.lap=undefined
  this.events=[];this.result='';this.lastContact=0;this.lastStatus='';this.axes.set(0,0,0);this.translation.set(0,0,0);this.jetDemand.setScalar(0)
  const {s,e}=this
  const probe=generatedProbe??soundings.find(id=>scenario===id+'-storm')
  const id=probe??(scenario==='jupiter-entry'?'jupiter':scenario==='earth-entry'?'earth':scenario as Id)
  this.target=id==='earth'?'moon':id==='io'?'jupiter':id==='moon'?'earth':'jupiter'
  if(probe){
   // A reproducible state after the high-energy entry. Let the wind
   // model and local effective weight set drift and terminal speed.
   const b=B[id],axis=b.pole
   const n=tangent(e.sunDir(id),axis).applyAxisAngle(axis,-.84).addScaledVector(axis,id==='uranus'?.75:-.17).normalize()
   const p=n.clone().multiplyScalar(radius(b,n))
   s.place(id,p,cross(axis,p).multiplyScalar(b.spin))
   const t=instruments(s,e)
   s.u.sub(t.flow)
   const acc=Math.max(.1,t.gravity-s.u.lengthSq()/t.r)
   const sink=Math.sqrt(2*s.mass*acc/(t.air.density*(340+57*.83)))
   s.u.addScaledVector(n,-sink)
   s.chute=1;s.chuteStage=2;s.q.copy(orient(n,t.east.clone().negate()))
   this.target=id
  }else if(exotic(id)){
   if(epoch>0&&Number.isFinite(epoch)){
    this.began=epoch
    e.at(epoch)
   }
   const a=slot(id,parkingAltitude(id,s.vehicle),e,this.began)
   s.place(id,a.p,a.u,a.q)
   this.target=isImperial(id)?id:isSurvey(id)?(systems[regionOf(id)].focus===id?systems[regionOf(id)].main:systems[regionOf(id)].focus as Id):id==='kepler16b'?'k16a':id==='k16a'||id==='k16dwarf'?'kepler16b':id==='cygnus'?'hde':id==='hde'?'cygnus':id==='lich'?'draugr':rocky(id)?'lich':id
  }else if(scenario==='earth'||scenario==='io'){
   const a=startState(scenario,e)
   s.place(scenario,a.p,a.u,a.q)
  }else if(scenario==='jupiter'){
   // An equatorial orbit inside Io. Both Io and Europa lie on the sunward
   // side of Jupiter and their shadow cones intersect the 1-bar ellipsoid.
   e.at(this.began)
   const b=B.jupiter,r=b.r+144e6
   const n=tangent(e.sunDir('jupiter'),b.pole).applyAxisAngle(b.pole,.54)
   s.place('jupiter',n.clone().multiplyScalar(r),cross(b.pole,n).multiplyScalar(circular(b,r)))
  }else if(scenario!=='earth-entry'&&scenario!=='jupiter-entry'){
   if(epoch>0&&Number.isFinite(epoch)){
    this.began=epoch
    e.at(epoch)
   }
   const a=slot(id,parkingAltitude(id,s.vehicle),e,this.began);s.place(id,a.p,a.u,a.q)
   const parent=parentOf(id)
   this.target=parent==='sun'?id:parent
  }else {
   this.target=id
   const j=id==='jupiter',b=B[id],axis=b.pole
   const n=tangent(e.sunDir(id),axis).applyAxisAngle(axis,j?-1:-.87)
   const z=j?1028600:121920
   const p=n.clone().multiplyScalar(b.r+z)
   const angle=(j?-10.62:-1.64)*RAD
   const vel=cross(axis,n).multiplyScalar(Math.cos(angle)).addScaledVector(n,Math.sin(angle)).multiplyScalar(j?47130:7440)
   const ui=vel.clone().addScaledVector(cross(axis,p),b.spin)
   s.place(id,p,ui,orient(vel.clone().negate(),n))
   if(s.vehicle==='starship'){
    const initial=instruments(s,e)
    prepareStarshipEntry(s,initial)
    const belly=bellyAttitude(initial)
    s.q.copy(orient(belly.dir,belly.up))
   }else{s.shield=1;s.shieldOpen=true}
  }
  this.rebaseOrbit()
  if(probe||scenario.endsWith('entry'))this.navigate('entry',id)
  if(s.offloaded)this.note('Starship entry · 75 t landing propellant aboard')
  if(selected!==vehicle)this.note(probe||scenario.endsWith('entry')?
   vehicles[vehicle].name+' cannot fly this entry preset. Started in the PL-01.':
   'This orbit is too close for '+vehicles[vehicle].name+'. Started in the PL-01.')
 }
 seleneLander=false
 seleneMission=false
 startSelene(vehicle=this.s.vehicle,capsule=true){
  this.reset('moon',canLandVehicle(vehicle)?vehicle:'pl01')
  this.seleneLander=this.s.vehicle==='pl01'&&capsule
  stageFinal(this)
  return this.landAtSelene()
 }
 landAtSelene(){
  const {s,d,e}=this
  if(!canLandVehicle(s.vehicle)||s.vehicle==='eagle'&&s.descent)return this.note('Choose a lunar lander such as PL-01 or Eagle with its descent stage.','warn')
  if(s.destroyed||s.onGround||this.port||this.jump||this.plunge||s.station||s.rescue||s.sortie||this.inLiner||this.carrier||
     this.liners.pilot||avionicsDown(s)||!s.deep&&d.alt<d.b.atmos)return this.note('Selene requires a free flight in space.','warn')
  const joinAt=SeleneApproach.acquire(s,d,e)
  const descent=new SeleneApproach(joinAt)
  const reserve=joinAt!==undefined?Math.hypot(d.horizontal,d.vr)+1.8*joinAt+30:
   s.vehicle==='eagle'?2420:s.vehicle==='starship'?2400:2900
  if(s.deltaV<reserve)return this.note('Refuel before the approach to Selene.','warn')
  if(s.primary==='moon'){
   const g=new Guidance('land','moon',0)
   g.selene=descent;g.enter(s,d,e)
   if(g.error)return this.note(g.error,'warn')
   this.cancel(true);this.guidance=g;this.target='moon'
   this.liners.arrived=this.liners.beacon=this.liners.target=undefined
   this.paused=false;this.result='';this.lastStatus=''
  }else{
   const response=this.navigate('warp','moon',100,0)
   if(!this.jump||!this.guidance)return response
   this.guidance.mode='land'
   this.guidance.selene=descent
  }
  this.seleneMission=true;s.shieldOpen=false
  return this.note('Selene Terminal · Cleared to land on 10B','good')
 }
 rebaseOrbit(){
  this.d=instruments(this.s,this.e)
  this.reference.copy(this.d.n)
 }
 private get linerUnavailable(){
  const {s}=this
  if(this.port)return 'Return to orbit to board a Heighliner.'
  if(this.jump||this.plunge||this.tesseract||s.destroyed)return 'Return to normal flight before boarding a Heighliner.'
  if(s.station||s.rescue||s.sortie||s.rescued?.abandoned||this.carrier)return 'Finish the rendezvous or formation flight first.'
  if(s.onGround||!s.deep&&this.d.alt<this.d.b.atmos)return 'Reach orbit before boarding a Heighliner.'
  if(this.guidance||s.deep?.approach)return 'Disengage autopilot to change routes.'
 }
 get linerBlocked(){
  const unavailable=this.linerUnavailable
  if(unavailable)return unavailable
  const s=this.s
  if(this.liners.pilot?Math.abs(this.liners.pilot.p.z)<halfBore+linerClearance(s):this.inLiner)
   return 'Clear the tunnel before changing its destination.'
 }
 get inLiner(){
  const {s}=this,id=s.primary
  if(!isPort(id)||s.deep||Math.abs(this.d.r-linerRadius(id))>20000)return false
  const pos=toBore(linerFrame(id,this.time),s.p)
  return Math.abs(pos.z)<halfBore+linerClearance(s)&&Math.hypot(pos.x,pos.y)<clearRadius
 }
 // Only an explicit staging request moves the ship. Retuning a local
 // gate leaves an existing orbit, mission time and propellant untouched.
 chooseLiner(from:PortId,to:PortId,action:'link'|'approach'|'auto',at=0){
  const {s,liners}=this
  if(!isPort(from)||!isPort(to)||from===to||!['link','approach','auto'].includes(action))return false
  const reason=this.linerBlocked
  if(reason){this.note(reason,'warn');return false}
  if(action==='link'){
   if(from!==s.primary||s.deep)return false
   if(liners.pilot){
    if(liners.pilot.crossed)liners.pilot.reverse()
    liners.pilot.to=to
    // Drop the former route's automation without applying a braking
    // impulse. reverse() has already re-expressed the same inertial pose.
    this.pending=undefined;liners.pilot.auto=false
    s.throttle=0
    this.target=to
   }
   liners.connect(from,to)
   this.note(B[from].name+' Heighliner linked to '+B[to].name,'good')
   return true
  }
  this.cancel(true)
  liners.connect(from,to)
  liners.target=undefined
  const pilot=liners.pilot=new PassagePilot(from,to,action==='auto')
  this.result='';this.lastStatus='';this.surfaceStart=false;this.surfacePoint=undefined;this.splash=undefined
  this.startCount++;this.scenario=from;this.target=to
  this.axes.setScalar(0);this.translation.setScalar(0);this.jetDemand.setScalar(0)
  s.place(from,s.p,s.u,s.q)
  s.releaseChutes();s.gearDown=false;s.shieldOpen=false
  s.fieldLevel=0;s.control='hold'
  // Sample the film's 24 seconds of travel in bore coordinates only.
  // A bookmark starts at rest without advancing either clock or firing
  // thrusters. Keep the final orbit identical to a normal guided arrival.
  let arrived=false
  if(action==='approach'&&at>0&&at<=1){
   pilot.auto=true
   arrived=pilot.advance(24*at,s,this.axes,this.translation)
   pilot.stop()
   this.target=pilot.far
   liners.beacon=pilot.here
  }
  pilot.write(s,this.time)
  if(arrived)this.finishLiner(pilot.here)
  else this.d=instruments(s,this.e)
  this.reference.copy(this.d.n)
  this.paused=false
  return true
 }
 // Take the controls, resume guidance, or bring a ship just outside the
 // exit back through the same liner without resetting its position.
 guideLiner(auto=true){
  const {s,liners}=this
  if(this.jump||this.plunge||s.destroyed||s.deep||!isPort(s.primary))return false
  if(liners.pilot){
   if(liners.pilot.auto){liners.pilot.auto=false;this.pending=undefined}
   else{
    s.throttle=0;liners.pilot.auto=true
    this.paused=false
   }
   return true
  }
  if(this.linerUnavailable)return false
  const frame=linerFrame(s.primary,this.time),position=toBore(frame,s.p)
  if(Math.abs(position.z)>approachZ+4800||Math.hypot(position.x,position.y)>clearRadius-linerClearance(s)-80)return false
  this.cancel(true)
  s.fieldLevel=0
  liners.target=undefined
  const pilot=liners.pilot=new PassagePilot(s.primary,liners.links[s.primary],auto,position.z<0)
  pilot.acquire(frame,s)
  this.paused=false
  this.target=pilot.to
  liners.beacon=pilot.from;liners.arrived=undefined
  pilot.write(s,this.time)
  this.d=instruments(s,this.e)
  return true
 }
 holdLiner(){
  const pilot=this.liners.pilot
  if(!pilot)return
  this.cancel(true)
  pilot.write(this.s,this.time)
  this.d=instruments(this.s,this.e)
 }
 reverseLiner(){
  const pilot=this.liners.pilot
  if(!pilot)return this.guideLiner()
  this.holdLiner()
  pilot.reverse()
  this.target=pilot.far
  this.paused=false
  pilot.auto=true
  return true
 }
 releaseLiner(){
  const {s,liners}=this
  if(liners.pilot){
   // Each piloted half occupies the positive side in its own orbital
   // frame. Resolve the plane unambiguously on a precision stop.
   const pilot=liners.pilot
   if(Math.abs(pilot.p.z)<.0001){
    pilot.p.z=pilot.crossed?-.0001:.0001
    pilot.write(s,this.time)
    this.d=instruments(s,this.e)
   }
   this.cancel(true)
   liners.pilot=undefined
   this.reference.copy(this.d.n)
   s.control='hold'
  }
  liners.beacon=liners.arrived=undefined
 }
 private advanceLiner(pilot:PassagePilot,dt:number){
  const {s,liners}=this
  this.actualRate=1
  const before=pilot.here
  const end=pilot.advance(dt,s,this.axes,this.translation)
  if(!pilot.auto&&!end)this.pending=undefined
  this.e.at(this.time+dt)
  pilot.write(s,this.time)
  s.updateDriveHeat(dt)
  // These are deployment fractions. Neither propellant nor the separate
  // ablation budget is consumed by the transfer field.
  s.gear=Math.max(0,s.gear-dt*.6);s.shield=Math.max(0,s.shield-dt*.38)
  s.chute*=Math.exp(-dt/5)
  s.burn=0;s.fieldSpeed=0;s.load=0;s.heat=0
  this.d=instruments(s,this.e)
  if(before!==pilot.here){
   this.target=pilot.far
   this.reference.copy(this.d.n)
   liners.beacon=pilot.here
  }
  if(end){
   const id=pilot.here
   this.finishLiner(id)
   this.reference.copy(this.d.n)
   this.note('Heighliner clear · '+B[id].name+' orbit','good')
   const ticket=this.pending
   this.pending=undefined
   if(ticket?.propulsion==='heighliner'&&networkPort(ticket.target)===id&&(!ticket.vehicle||ticket.vehicle===s.vehicle)){
    this.target=ticket.target
    const next:Course|undefined=ticket.target!==id||ticket.mode==='land'||ticket.mode==='entry'?
     {...ticket,propulsion:'conventional',refuel:undefined}:undefined
    // Release occurs in the station's circular orbit, outside the bore.
    // The tender refuels the ship here before any final burn. The pilot
    // can interrupt delivery and cancel the remaining route at any time.
    if(ticket.refuel&&s.prop<s.spec.propellant-.001)this.beginSupply(next)
    else if(next)this.route(next)
   }
  }
 }
 // Authorized by orbital service or a passenger's reserved exit stop.
 beginSupply(onward?:Course){
  const s=this.s,g=new Guidance('orbit',s.primary as Id,this.d.alt)
  g.tender=new Tender(s)
  g.status='Supply tender · Approach';g.stage='coast';g.autoRate=8
  this.cancel(true)
  s.gearDown=false;s.shieldOpen=false
  this.guidance=g;this.paused=false;this.result=''
  this.pending=onward
  return this.note('Supply tender inbound · Hold orientation','good')
 }
 private finishLiner(id:PortId){
  const {s,liners}=this
  // The transfer field trims the small residual relative speed at
  // release. Use the actual radius, not the station's centre radius.
  const axis=linerFrame(id,this.time).w
  s.u.copy(cross(axis,s.p).normalize().multiplyScalar(circular(B[id],s.p.length())))
  s.throttle=0
  this.d=instruments(s,this.e)
  liners.pilot=undefined;liners.arrived=id;liners.beacon=id
 }
 get carrierDistance(){return relativeCarrier(this.carrier,this.s,this.e,false)}
 get carrierSpeed(){return relativeCarrier(this.carrier,this.s,this.e,true)}
 get carrierPortDistance(){
  const c=this.carrier
  if(this.s.vehicle==='viper')return this.viperRecoveryDistance
  return c&&c.primary===this.s.primary?portPosition(c).distanceTo(this.s.p):Infinity
 }
 private get dockingBlocked(){
  const s=this.s
  if(this.liners.pilot||this.inLiner)return 'Clear the Heighliner before deploying a flight pod.'
  if(s.deep)return 'Enter a local orbit before operating the flight pod.'
  if(s.rescue)return 'End the rescue drill before using the flight pod.'
  if(s.destroyed||this.plunge)return 'Start a new flight.'
  if(this.ap||this.jump||this.lap||s.onGround||s.throttle||this.axes.lengthSq()||this.translation.lengthSq())
   return 'Coast in orbit with engines and guidance off.'
  if(s.omega.length()>(s.vehicle==='viper'?.04:.0001))return 'Stabilize rotation first.'
  return ''
 }
 get landerUnavailable(){
  if(!isCarrier(this.s.vehicle))return 'Deploy a PL-01 from Aurora or Battlestar Galactica.'
  return this.dockingBlocked||unsafeDeployment(this.s,this.d)
 }
 get canDeployLander(){return !this.landerUnavailable}
 get recoveryUnavailable(){
  const c=this.carrier
  if(!c||c.destroyed||this.s.vehicle!=='pl01')return 'No carrier awaiting recovery.'
  if(this.dockingBlocked)return this.dockingBlocked
  if(this.s.primary!==c.primary||this.carrierPortDistance>100)return 'Move to within 100 m of the starboard flight pod.'
  if(this.carrierSpeed>1)return 'Match '+carrierName(c.vehicle)+'’s velocity to within 1 m/s.'
  return ''
 }
 get canRecoverLander(){return !this.recoveryUnavailable}
 private jumpBlocked(dt=JUNCTION){
  const {s,d}=this
  if(blockedByChoir(s,dt))return 'Clear the Choir ring before you engage the drive.'
  // The drive coasts physically until the junction. Reserve room for that
  // descent, including radial acceleration after cutting the engines.
  const inward=Math.max(0,d.ve**2-d.tangential**2)/d.r
  const drop=Math.max(0,-d.vr)*dt+.5*inward*dt**2
  const airMargin=vacuumHull(s.vehicle)&&d.b.atmos?s.spec.gearHeight:0
  if(s.onGround||d.height<jumpClearance(d.id)+drop||d.alt<d.b.atmos+airMargin+drop||
     isCompact(d.id)&&hullTide(d.b.mu,d.r-drop,s.spec.length)>9*G0)
   return 'Jump requires clearance above the surface and atmosphere.'
  if(this.carrier&&collisionIn(this.carrier,s,dt)!==undefined)return 'Steer clear of '+carrierName(this.carrier.vehicle)+' before jumping.'
  return ''
 }
 get rendezvousUnavailable(){
  const {s,carrier:c}=this
  if(!c||s.vehicle!=='pl01'||c.destroyed)return 'No carrier awaiting rendezvous.'
  if(s.onGround)return 'Launch into orbit before a rendezvous jump.'
  if(this.dockingBlocked)return this.dockingBlocked
  if(this.canRecoverLander)return 'Already near the flight pod. Recover the lander.'
  const blocked=this.jumpBlocked()
  if(blocked)return blocked
  if(s.chuteStage)return 'Gain clearance above the surface and atmosphere first.'
  if(unsafeDeployment(c,instruments(c,this.e)))return carrierName(c.vehicle)+' is outside a safe rendezvous orbit.'
  return ''
 }
 get canRendezvous(){return !this.rendezvousUnavailable}
 rendezvousCarrier(){
  const why=this.rendezvousUnavailable
  if(why)return this.note(why,'warn')
  const c=this.carrier!,target=c.primary as Id
  const berth=rendezvousPoint(c,this.e,JUNCTION)
  if(!berth)return this.note('Unable to verify a safe approach to '+carrierName(c.vehicle)+'.','warn')
  const height=berth.p.length()-B[target].r
  this.cancel(true)
  this.target=target;this.paused=false;this.result='';this.lastStatus=''
  this.jump=new Jump(this.s,this.e,target,height,undefined,berth)
  this.guidance=new Guidance('warp',target,height)
  this.guidance.status=this.jump.stage
  return this.note('Rendezvous jump · '+carrierName(c.vehicle)+'’s starboard pod','good')
 }
 private board(s:Craft){
  configure(s,!!this.s.services?.enabled)
  this.setTimeAuto();this.actualRate=1
  this.s=s;this.d=instruments(s,this.e);this.reference.copy(this.d.n)
  this.jetDemand.setScalar(0)
  this.result='';this.lastStatus=''
 }
 // Commit an accepted launch from the recovery pad. Keep the vehicle,
 // flight identity, route history and both clocks on this same voyage.
 rejoinAscent(next:Flight,lag:number){
  const elapsed=next.time-this.time
  this.e.restore(next.e.snapshot())
  Object.assign(this.s,next.s)
  this.board(this.s)
  this.shipTime+=elapsed-lag;this.clockLag+=lag
  this.axes.setScalar(0);this.translation.setScalar(0)
  this.surfaceStart=false;this.surfacePoint=undefined;this.splash=undefined
  this.lastContact=0;this.paused=false
 }
 takeRescue(next:Craft){
  this.docked=undefined
  this.axes.setScalar(0);this.translation.setScalar(0)
  this.board(next)
 }
 deployLander(){
  const why=this.landerUnavailable
  if(why)return this.note(why,'warn')
  const lander=this.docked??new Craft()
  this.carrier=this.s;this.docked=undefined
  undock(this.carrier,lander)
  this.board(lander)
  return this.note('PL-01 deployed · '+carrierName(this.carrier.vehicle)+' holding orbit','good')
 }
 recoverLander(){
  const why=this.recoveryUnavailable
  if(why)return this.note(why,'warn')
  const c=this.carrier!
  dock(c,this.s)
  this.docked=this.s;this.carrier=undefined
  this.board(c)
  return this.note('PL-01 recovered · Aboard '+carrierName(c.vehicle),'good')
 }
 get viperLaunchProgress(){return this.viperRail===undefined?undefined:viperRailProgress(this.viperRail)}
 get viperLaunchCountdown(){return this.viperRail===undefined?undefined:Math.max(0,VIPER_LAUNCH.readySeconds-this.viperRail)}
 get viperLaunchUnavailable(){
  if(this.s.vehicle!=='galactica')return 'Launch the Viper from Battlestar Galactica.'
  return this.dockingBlocked||unsafeDeployment(this.s,this.d,'Viper')
 }
 get canLaunchViper(){return !this.viperLaunchUnavailable}
 launchViper(){
  const why=this.viperLaunchUnavailable
  if(why)return this.note(why,'warn')
  const carrier=this.s,ship=this.berthedViper??new Craft('viper')
  const {p,u,q}=viperRailPose(carrier,0)
  ship.place(carrier.primary,p,u,q)
  ship.control='hold';ship.gearDown=false;ship.gear=0;ship.load=0
  carrier.payloadDelta-=ship.mass
  carrier.control='hold';carrier.burn=0;carrier.omega.setScalar(0)
  this.carrier=carrier;this.berthedViper=undefined
  this.viperRail=0;this.paused=false
  this.board(ship)
  return this.note('Viper ready · Starboard catapult','good')
 }
 get viperRecoveryDistance(){
  const c=this.carrier
  return c?.vehicle==='galactica'&&c.primary===this.s.primary?viperRecoveryPosition(c).distanceTo(this.s.p):Infinity
 }
 get viperRecoveryUnavailable(){
  const {s,carrier:c}=this
  if(s.vehicle!=='viper'||c?.vehicle!=='galactica'||c.destroyed)return 'No Galactica recovery pod in this flight.'
  if(this.viperRail!==undefined)return 'Wait for catapult release.'
  return this.dockingBlocked||viperRecoveryGate(c,s)
 }
 get canRecoverViper(){return !this.viperRecoveryUnavailable}
 recoverViper(){
  const why=this.viperRecoveryUnavailable
  if(why)return this.note(why,'warn')
  const carrier=this.carrier!
  this.cancelViperReturn(true)
  dock(carrier,this.s)
  this.berthedViper=this.s;this.carrier=undefined
  this.board(carrier)
  return this.note('Viper recovered · Aboard Galactica','good')
 }
 setViperGear(down:boolean){
  const {s}=this
  if(s.vehicle!=='viper'||this.viperRail!==undefined||s.destroyed||this.jump)return
  if(!down)this.cancelViperReturn(true)
  s.gearDown=down
  return this.note(down?'Recovery gear lowering':'Recovery gear retracting')
 }
 get viperReturnUnavailable(){
  const {s,carrier:c}=this
  if(s.vehicle!=='viper'||c?.vehicle!=='galactica'||c.destroyed)return 'No Galactica recovery pod in this flight.'
  if(this.viperRail!==undefined)return 'Wait for catapult release.'
  if(this.ap||this.jump||this.plunge||s.destroyed||s.throttle||this.axes.lengthSq()||this.translation.lengthSq())
   return 'Coast with engines and guidance off to begin recovery.'
  return viperReturnGate(c,s)
 }
 get canReturnViper(){return !this.viperReturnUnavailable&&!this.viperReturning}
 returnViper(){
  if(this.viperReturning)return 'Viper recovery assist is active.'
  const why=this.viperReturnUnavailable
  if(why)return this.note(why,'warn')
  this.viperReturning=true;this.s.gearDown=true;this.s.control='hold';this.paused=false
  this.setTimeAuto()
  return this.note('Recovery assist · Manoeuvring to the starboard pod','good')
 }
 cancelViperReturn(quiet=false){
  if(!this.viperReturning)return
  this.viperReturning=false;this.viperJets.setScalar(0)
  if(!quiet)return this.note('Recovery assist off · Manual control')
 }
 // Speed up the physical orbit for one period. The current model uses
 // Schwarzschild coordinate time, for which circular Ω² = GM/r³.
 watchOrbit(){
  if(!isMassiveHole(this.d.id)||this.jump||this.plunge||this.s.destroyed||this.ap)return this.note('Coast in orbit around 3C 273 or Gargantua first.','warn')
  if(this.s.throttle||this.axes.lengthSq()||this.translation.lengthSq()||this.s.omega.lengthSq()>1e-6)
   return this.note('Cut thrust and stabilize rotation first.','warn')
  if(this.lap){
   this.setRate(1)
   return this.note('Orbit time-lapse stopped')
  }
  const period=this.orbitPeriod
  const rate=this.lapRate
  this.setRate(1)
  this.lap={start:this.time,end:this.time+period,rate}
  this.actualRate=rate
  return this.note('Watching one orbit of '+this.d.b.name)
 }
 setPlayback(x:number){
  if(this.plunge&&(!this.plunge.done||this.tesseract)&&playbackRates.includes(x)){
   this.playback=x;this.actualRate=this.plunge.rate*x
  }
 }
 enterHorizon(id:HoleId){
  if(!isHole(id))return this.note('Select a black hole.','warn')
  return this.navigate('warp',id,undefined,undefined,new Plunge(id,undefined,this.s.spec.length))
 }
 setRate(x:number){
  if(this.plunge||!Number.isFinite(x))return
  if(this.liners.pilot)x=1
  if(this.s.rescue)x=1
  this.lap=undefined
  this.autoTime=false
  this.rate=clamp(x,1,50000)
  this.paused=false
  if(this.s.destroyed)return
  this.actualRate=this.suggestRate()
 }
 setTimeAuto(){
  this.lap=undefined;this.autoTime=true;this.rate=1
 }
 select(id:Id){
  if(this.gateTarget&&!this.liners.pilot&&!this.liners.arrived)this.liners.beacon=undefined
  this.liners.target=undefined
  this.target=id
  return this.note(B[id].name+' targeted')
 }
 selectGate(id:Id){
  if(!isPort(id))return this.note('No Heighliner at '+B[id].name+'.','warn')
  this.target=this.liners.target=this.liners.beacon=id
  return this.note(this.targetName+' targeted')
 }
 cancel(quiet=false){
  if(this.falling)return this.note('Free fall is one-way. Choose a new flight to restart.','warn')
  this.plunge=undefined
  this.cancelViperReturn(true)
  const was=this.ap||this.jump
  this.liners.pilot?.stop()
  this.port?.hold()
  if(this.s.deep?.approach)this.s.deep.approach=false
  this.guidance?.burnPlan?.stop(avionicsDown(this.s)?'Avionics offline.':'')
  this.guidance=undefined;this.pending=undefined;this.jump=undefined
  this.s.throttle=0;this.s.burn=0;this.s.fieldSpeed=0;this.fieldDistance=0;this.s.control='hold'
  this.setTimeAuto();this.actualRate=1
  if(was&&!quiet)return this.note('Autopilot off · Manual control')
  return 'Manual control'
 }
 setAttitude(mode:Attitude){
  if(this.port)return this.note('Use the local flight controls to steer or switch to free flight.')
  if(this.liners.pilot)return this.note('Use the Heighliner controls or leave the guidance field.')
  if(this.s.rescue)return this.note('Hold attitude during a rescue drill.','warn')
  if(this.plunge)return this.note('Free fall uses camera controls.','warn')
  if(this.jump)return 'Wait for the jump to finish.'
  if(this.viperRail!==undefined)return 'Wait for catapult release.'
  this.cancelViperReturn(true)
  if(this.ap)this.cancel(true)
  this.s.control=mode
  return this.note('Attitude · '+(mode==='free'?'Free rotation':mode))
 }
 setParachutes(open:boolean){
  const {s,d}=this
  if(s.vehicle!=='pl01')return this.note(s.spec.name+' has no parachute.','warn')
  if(s.destroyed||s.onGround||this.ap)return this.note('Parachute controls require manual flight.','warn')
  if(s.chutesSpent)return this.note('Parachutes already released. No spare canopy.','warn')
  if(open===!!s.chuteStage)return this.note(open?'Parachutes already deployed.':'Parachutes stowed.')
  if(!open){
   s.releaseChutes()
   return this.note('Parachutes released')
  }
  if(d.air.density<=.001)return this.note('Air too thin for parachutes.','warn')
  if(d.mach>=1||d.pressure>(isGiant(d.id)?80000:25000))return this.note('Slow down before deploying parachutes.','warn')
  s.deployChutes()
  return this.note(isGiant(d.id)?'Pilot parachute deploying':'Drogue parachutes deploying')
 }
 setDrive(level:number){
  const {s}=this
  if(this.liners.pilot)return this.note('Leave the guidance field before changing drives.','warn')
  if(!hasDedicatedDrive(s.vehicle)||!validDrive(s.vehicle,level))return this.note('Drive unavailable.','warn')
  if(this.jump||this.plunge||s.destroyed||this.ap)return this.note('Select propulsion in manual flight.','warn')
  if(level&&fieldLock(s))return this.note(fieldLock(s)+' · Use '+driveName(s.vehicle,0),'warn')
  this.setThrottle(0)
  s.fieldLevel=level
  return this.note(driveName(s.vehicle,level)+(level?' · '+driveMarks[level]:' engines')+' ready')
 }
 setThrottle(amount:number){
  if(this.jump||this.plunge||this.s.destroyed||this.s.station?.docked||this.s.rescue||this.viperRail!==undefined)return
  if(amount>0)this.cancelViperReturn(true)
  if(this.port){this.port.power(amount);this.s.throttle=this.port.speed;return}
  if(this.liners.pilot)this.liners.pilot.auto=false
  else if(this.ap)this.cancel(true)
  this.s.throttle=clamp(amount);this.setTimeAuto()
  if(!this.s.throttle&&hasDedicatedDrive(this.s.vehicle)){this.s.burn=0;this.s.fieldSpeed=0;this.fieldDistance=0}
 }
 // Navigation separates propulsion from the activity at the destination.
 // A launch or powered rendezvous can have one queued continuation, which
 // is dropped on any manual intervention, fault or change of ship.
 route(course:Course):string{
  if(this.viperRail!==undefined)return this.note('Wait for catapult release.','warn')
  const {s}=this,{target,km,inc,mode,propulsion,vehicle,factor}=course
  if(!propulsion)return this.navigate(mode,target,km,inc,undefined,factor)
  if(target.startsWith('mw')&&!ensureGalaxyBody(target))return this.note('Unknown Milky Way destination.','warn')
  const refused=routeConstraint(this,course)
  if(refused)return this.note(refused,'warn')
  const next={...course,vehicle:vehicle??s.vehicle}
  const station=gateMission(mode),descent=mode==='land'||mode==='entry'
  const queue=(leg:Mission,id:Id,after:Course|undefined,height?:number,tilt?:number)=>{
   const previous=this.guidance
   const response=this.navigate(leg,id,height,tilt,undefined,factor)
   if(this.guidance&&this.guidance!==previous&&after)this.pending=after
   return response
  }
  if(s.onGround&&s.primary!=='sun'&&(s.primary!==target||propulsion!=='conventional'||station)){
   return queue('launch',s.primary,next)
  }
  if(propulsion==='warp')return this.warpTo(next)
  if(propulsion==='heighliner'){
   const source=networkPort(s.primary),exit=networkPort(target),pilot=this.liners.pilot
   if(!source||!exit)return this.note('No connection for this route.','warn')
   if(source!==s.primary){
    if(source==='earth')return queue('return-orbit',source,next)
    return queue('transfer',source,next, (linerRadius(source)-B[source].r)/1000)
   }
   if(!pilot&&approachParking(this))return queue('orbit',source,next,(linerRadius(source)-B[source].r)/1000)
   if(pilot){
    if(!this.chooseLiner(source,exit,'link')||!this.guideLiner())return this.note('Cannot change passage here.','warn')
    this.pending=next
   }else{
    const previous=this.guidance
    const response=queue('heighliner',source,next)
    if(!this.guidance||this.guidance===previous)return response
    this.liners.connect(source,exit)
   }
   return this.note((pilot?'Flying through ':'Approaching ')+B[source].name+' Heighliner · '+B[exit].name+' exit','good')
  }
  if(propulsion==='jump'){
   if(station)return this.navigate('gate-jump',target)
   // Even a jump to another point over this same world must use the
   // junction. A local landing follows the jump under engine guidance.
   if(descent&&s.primary!==target)return this.navigate(mode,target,km,undefined,undefined,factor)
   return queue('warp',target,descent?{...next,propulsion:'conventional'}:undefined,km,inc)
  }
  if(propulsion!=='conventional')return this.note('No connection for this route.','warn')
  if(s.primary===target)return this.navigate(station?'heighliner':mode,target,km,inc)
  if(lunarParking(this,target))return queue('orbit','earth',next,420)
  if(viaEarth(this,target))return queue('return-orbit','earth',next)
  if(viaJupiter(this,target))return queue('transfer','jupiter',next,jovianParkingKm)
  if(parkAtJupiter(this,target))return queue('orbit','jupiter',next,jovianParkingKm)
  if(lunarRoute(this,target)&&(descent||mode==='return'))return this.navigate('return',target)
  const after=station||descent?{...next,mode:station?'heighliner' as const:mode}:undefined
  if(lunarRoute(this,target))return queue('return-orbit',target,after??(Math.abs(km*1000-recoveryHeight)>1?next:undefined))
  return queue('transfer',target,after,km)
 }
 private warpTo(course:Course):string{
  const {s}=this,{target,inc,mode}=course
  const altitude=orbitHeight(target,course.km),level=course.fieldLevel??warpLevel(s)
  const blocked=warpConstraint(s,target,altitude,level)
  if(blocked)return this.note(blocked,'warn')
  if(s.station||s.rescue||s.sortie||s.rescued?.abandoned||this.carrier)return this.note('Finish the rendezvous or formation flight first.','warn')
  if(this.inLiner||this.liners.pilot)return this.note('Leave the Heighliner before engaging warp.','warn')
  if(altitude<vehicleClearance(target,s.vehicle))return this.note('Choose a higher orbit for this ship.','warn')
  const g=new Guidance('orbit',target,altitude,inc)
  g.cruise=new WarpCruise(target,altitude,level,inc)
  g.status=g.cruise.status;g.stage='coast'
  this.cancel(true)
  this.liners.beacon=this.liners.arrived=this.liners.target=undefined
  this.target=target;this.guidance=g;this.paused=false;this.result='';this.lastStatus=''
  s.gearDown=false;s.shieldOpen=false;s.releaseChutes();s.fieldLevel=level
  if(mode==='land'||mode==='entry'||gateMission(mode))this.pending={...course,mode:gateMission(mode)?'heighliner':mode,propulsion:'conventional'}
  this.course?.({...course,fieldLevel:level})
  return this.note('Warp to '+B[target].name+' · '+driveMarks[level]+' limit','good')
 }
 navigate(mode:Mission,target:Id=this.target,km?:number,inc?:number,arrivalState?:MapJump|Plunge,factor?:WarpFactor):string{
  if(target.startsWith('mw')&&!ensureGalaxyBody(target))return this.note('Unknown Milky Way destination.','warn')
  const {s,e,d}=this
  const dest=B[target]
  const reject=(why:string)=>this.note(why,'warn')
  if(this.viperRail!==undefined)return reject('Wait for catapult release.')
  const gate=gateMission(mode)
  if(gate){
   if(!isPort(target))return reject('No Heighliner at '+dest.name+'.')
   if(this.port||s.onGround||!s.deep&&d.alt<d.b.atmos)return reject('Reach orbit before approaching a Heighliner.')
   if(s.station||s.rescue||s.sortie||s.rescued?.abandoned||this.carrier)return reject('Finish the rendezvous or formation flight first.')
   if(this.inLiner)return reject('Clear the tunnel before setting an approach.')
  }
  if(this.port){
   if(this.port.hunt?.committed)return reject('Too late to lift off.')
   if(this.port.lift)return reject('Return the freight lift to the surface before launch.')
   if(mode==='land'&&this.port.id===target&&!s.onGround){this.port.guide();this.paused=false;return this.note('Descending to '+this.port.site,'good')}
   if((mode==='launch'||mode==='orbit')&&this.port.id===target){
    const p=this.port
    leavePort(this)
    const result=this.navigate(mode,target,km,inc,arrivalState,factor)
    if(!this.guidance){this.port=p;p.write(s,e);this.d=instruments(s,e)}
    return result
   }
   return reject('Switch to free flight before setting a course.')
  }
  if(this.liners.pilot)return reject('Finish the crossing or release the Heighliner controls first.')
  if(s.destroyed)return reject('Restart the flight before setting a course.')
  if(s.onGround&&vacuumHull(s.vehicle))return reject(s.spec.name+' requires orbital clearance.')
  if(s.rescue)return reject('Board the rescue craft or end the drill before setting a course.')
  if(s.station?.docked)return reject('Undock from the station before setting a course.')
  if(s.sortie?.transfer)return reject('Stop orbital phasing before setting a new course.')
  if(s.sortie?.phase==='stack')return reject('Release Eagle before setting a course.')
  if(s.vehicle==='eagle'&&s.onGround&&!s.descent&&(mode==='launch'||mode==='orbit')&&target===s.primary)
   return launchEagle(this,km,inc)
  if(s.vehicle==='eagle'&&s.descent&&['land','entry','return','launch'].includes(mode)&&!s.onGround)
   return reject('Eagle’s ascent stage has no landing gear.')
  if(avionicsDown(s))return reject('Guidance offline. Restore the power bus or reset avionics.')
  if(this.jump)return reject('The jump drive is already engaged.')
  if(this.plunge)return reject('Free fall is one-way. Choose a new flight to restart.')
  if(arrivalState&&(mode!=='warp'||s.onGround||inc!=null))return reject('Custom jumps require a departure in space.')
  let plunge=arrivalState instanceof Plunge?arrivalState:undefined
  const point=arrivalState instanceof Plunge?undefined:arrivalState
  if(plunge&&(plunge.id!==target||plunge.age||!isHole(target)))return reject('Invalid free-fall trajectory.')
  if(plunge&&plunge.span!==s.spec.length)plunge=new Plunge(plunge.id,plunge.arrival.p,s.spec.length)
  const floor=vehicleClearance(target,s.vehicle)
  const blocked=()=>reject(isCompact(target)?'Tidal forces exceed this hull’s limit. Choose a higher orbit.':
   isCarrier(s.vehicle)?'Too close for '+carrierName(s.vehicle)+'. Choose a higher orbit or deploy the PL-01.':
   'Too close for '+s.spec.name+'. Choose an orbit at least '+floor+' m above '+dest.name+'.')
  if(point&&(point.target!==target||!validMapJump(point,e,e.time+JUNCTION,s.vehicle))){
   if(floor&&point.target===target&&point.p.length()<dest.r+floor)return blocked()
   return reject('Choose a safe point in the orbital map.')
  }
  if(isCarrier(s.vehicle)&&['land','entry','return','launch'].includes(mode))return reject(carrierName(s.vehicle)+' stays in orbit. Deploy the PL-01 lander first.')
  const orbitalReturn=mode==='return-orbit'||s.vehicle==='nuclear'&&mode==='return'
  if(!orbitalReturn&&!canLandVehicle(s.vehicle,!!dest.atmos)&&['land','entry','return','launch'].includes(mode))
   return reject(s.spec.name+(canLandVehicle(s.vehicle)?' can land on airless bodies only.':' supports orbital operations only.'))
  if(s.vehicle==='starship'&&(mode==='land'||mode==='entry')&&isGiant(target))return reject('Giant-planet sounding requires a PL-01. Choose a storm preset or start a PL-01 flight.')
  if(mode==='land'&&isGiant(target))return reject(dest.name+' has no solid surface. Select atmospheric entry.')
  if(mode==='land'&&!canLand(target))return reject(rocky(target)?'A landing here requires more propellant than the ship can carry.':dest.name+' has no accessible landing site. Choose an orbit.')
  if(mode==='entry'&&!dest.atmos)return reject(dest.name+' has no atmosphere for entry guidance.')
  if(mode==='launch'&&!canLand(target))return reject('No launch site here.')
  if((mode==='return'||orbitalReturn)&&(s.primary!=='moon'||target!=='earth'))return reject('Earth return departs lunar orbit.')
  if(mode==='transfer'&&!canTransfer(s.primary,target))return reject('No direct powered transfer from '+d.b.name+' to '+dest.name+'.')
  if(mode==='launch'&&(!s.onGround||s.primary!==target))return reject('Launch from your current landing site.')
  const fromSurface=s.onGround&&target!==s.primary&&s.primary!=='earth'
  if(s.onGround&&s.primary==='earth')return reject('Earth recovery complete. Choose a new flight.')
  if(s.onGround&&!fromSurface&&!['orbit','launch'].includes(mode))return reject('Already on the surface. Choose launch or a different destination.')
  // The orbit controller is calibrated for conventional planetary speeds.
  // Local compact-object retargeting uses the same discrete jump as an
  // interstellar insertion. Powered manual control remains available there.
  const retarget=mode==='orbit'&&exotic(target)&&(isCompact(target)||luminous(target))&&s.primary===target
  const starshipReturn=s.vehicle==='starship'&&target==='earth'&&['land','entry','return'].includes(mode)
  const poweredLanding=starshipReturn||(mode==='land'||mode==='entry')&&target!=='earth'&&canLand(target)
  const powered=gate||fromSurface||orbitalReturn||mode==='return'||mode==='transfer'||poweredLanding||mode==='orbit'&&s.primary===target&&!retarget||mode==='launch'
  if(!s.prop&&powered)return reject('No propellant remaining.')
  const insertion=gate&&isPort(target)&&(mode==='gate-jump'||target!==s.primary)?gateInsertion(target,e.time+JUNCTION,s):undefined
  const endpoint=insertion??(plunge?{...plunge.arrival,freeFall:true}:point)
  const alt=orbitalReturn?recoveryHeight:endpoint?endpoint.p.length()-B[point?.frame??target].r:km==null&&s.vehicle!=='pl01'?parkingAltitude(target,s.vehicle):orbitHeight(target,km)
  if(!endpoint&&(alt<floor||floor>limits(target).max*1000))return blocked()
  if(!plunge&&isCompact(target)&&hullTide(dest.mu,dest.r+alt,s.spec.length)>9*G0)
   return reject('Tidal forces exceed this hull’s limit. Choose a higher orbit.')
  if(inc!=null){
   if(!Number.isFinite(inc)||inc<0||inc>180)return reject('Use an inclination from 0 to 180 degrees.')
   if(!['orbit','warp','launch'].includes(mode))return reject('Set inclination on an orbit request.')
  }
  const course:Course={mode,target,km:alt/1000,inc,vehicle:s.vehicle}
  if(factor)course.factor=factor
  const warp=!fromSurface&&(retarget||mode==='gate-jump'||mode==='warp'||(target!==s.primary&&mode!=='transfer'&&mode!=='return'&&!orbitalReturn))
  const blockedDeparture=warp&&this.jumpBlocked(foldDuration(point?.deep?point.factor:endpoint?undefined:factor)*.554)
  if(blockedDeparture)return reject(blockedDeparture)
  const jump=warp?new Jump(s,e,target,alt,inc,endpoint,factor,mode==='warp'||mode==='orbit'):undefined
  if(jump&&this.carrier&&unsafeCarrierArrival(this.carrier,e,jump,s.vehicle))
   return reject('Jump arrival intersects '+carrierName(this.carrier!.vehicle)+'. Choose a clear point or use rendezvous.')
  const leaving=mode==='launch'||s.onGround&&mode==='orbit'
  const marginalLanding=starshipReturn?s.deltaV<(mode==='return'?2400:1200):poweredLanding&&checkPoweredDescent(target,s.deltaV)
  // A local automatic retarget can require reversing direction and flying
  // to a specific longitude, even for an apparently small height change.
  const retrograde=mode==='orbit'&&!warp&&inc==null&&!exotic(target)&&s.deltaV<3980&&tidalParking(target,alt)
  // Finite burns and the closing leg on translation jets can exceed
  // a two-impulse estimate. Check limited tanks before leaving orbit.
  const gateCheck=gate&&(!warp||s.deltaV<1600*s.spec.isp/s.spec.rcsIsp)
  if((gateCheck||fromSurface||inc!=null&&!warp||leaving&&(hasAir(s.primary)||s.deltaV<3980)||marginalLanding||retrograde)&&!this.forecasting){
   // Test the launch and the arrival as a single trip. Running a branch keeps
   // the ship on the pad when a later burn would exhaust the tanks.
   const trial=Flight.branch(this.snapshot())
   trial.navigate(mode,target,km,inc,undefined,factor)
   for(let i=0,limit=mode==='entry'&&isGiant(target)?13500:5100;i<limit&&trial.ap;i++)trial.advance(.143)
   const result=trial.events[0],terminal=isGiant(target)&&mode==='entry'&&trial.s.destroyed===PRESSURE_LOSS
   if(trial.ap)return reject(gate?'Unable to confirm a safe rendezvous. Choose a closer orbit.':'Unable to verify this flight plan.')
   if(gate&&!trial.liners.pilot){
    if(result?.kind==='warn'&&!result.text.includes('Propellant exhausted'))return reject(result.text)
    return reject(warp?'Not enough propellant for the final gate approach.':'Not enough propellant for a safe rendezvous. Choose Jump approach.')
   }
   if(!terminal&&(trial.s.destroyed||result?.kind==='warn')){
    const why=result?.text||trial.s.destroyed
    if(!why.includes('Propellant exhausted'))return reject(why)
    if(fromSurface)return reject('Not enough propellant for launch and arrival.')
    return reject(marginalLanding?'Not enough propellant for a safe landing.':'Not enough propellant to reach this orbit.')
   }
  }
  const g=fromSurface?new Guidance('launch',s.primary as Id,parkingAltitude(s.primary as Id,s.vehicle)):new Guidance(mode,target,alt,inc)
  g.arrakisSite=this.arrakisSite
  if(!warp){
   g.enter(s,d,e)
   if(g.error)return reject(g.error)
  }
  this.cancel(true)
  this.liners.arrived=undefined
  this.liners.beacon=this.liners.target=gate&&isPort(target)?target:undefined
  if(gate){s.gearDown=false;s.shieldOpen=false;s.fieldLevel=0;s.releaseChutes()}
  this.target=target;this.guidance=g;this.paused=false;this.result='';this.lastStatus=''
  if(jump){
   s.gearDown=false;s.shieldOpen=false;s.releaseChutes()
   this.plunge=plunge;this.playback=1
   this.jump=jump
   g.status=jump.stage
   this.actualRate=1
  }
  if(fromSurface)this.pending=course
  // The map and free-fall previews already use the exact insertion state.
  if(!arrivalState)this.course?.(course)
  if(gate)return this.note((warp?'Jump approach · ':'Rendezvous · ')+this.targetName,'good')
  if(plunge)return this.note('Jumping to '+dest.name+' · Free fall','good')
  const arrival=mode==='entry'?', then enter its atmosphere':mode==='land'?', then land':''
  if(fromSurface)return this.note('Launching from '+d.b.name+' for '+dest.name+arrival,'good')
  if(point?.deep)return this.note('Opening passage · '+deepName(point.deep.id),'good')
  if(point?.frame)return this.note('Jump to open space','good')
  if(warp)return this.note('Jump to '+dest.name+arrival,'good')
  return this.note((mode==='return'||orbitalReturn?'Lunar return to ':mode==='transfer'?'Transfer to ':mode==='land'?'Landing on ':mode==='entry'?'Entering atmosphere of ':leaving?'Launching from ':'Establishing orbit around ')+dest.name,'good')
 }
 private finish(message:string,failed=false){
  const next=this.pending,plan=this.guidance?.burnPlan,ship=this.s
  if(failed)plan?.stop(message)
  this.cancel(true);this.s.control=this.s.deep||this.s.onGround||plan?'hold':'prograde'
  this.note(message,failed?'warn':'good')
  if(!next||failed||this.s.onGround)return
  if(plan){
   // A launch may intentionally chain a jump. A local burn may only hand
   // its own PL-01 to entry guidance at the body where the burn completed.
   if(plan.phase!=='complete'||this.s!==ship||this.ap||next.mode!=='entry'||
    next.target!==ship.primary||next.vehicle!=='pl01'||ship.vehicle!=='pl01')return
   this.navigate('entry',next.target,next.km)
  }else if(!next.vehicle||next.vehicle===ship.vehicle)this.route(next)
 }
 private fail(why:string){
  if(!this.forecasting&&this.record.active)this.record.observe(this.elapsed,this.d,this.s,true)
  this.guidance?.burnPlan?.stop(why)
  this.cancel(true)
  this.liners.pilot=undefined
  this.s.destroyed=why;this.result=why;this.paused=true;this.note(why,'warn')
 }
 private lock(mode:Attitude,d:Instruments){
  if(this.s.deep){
   if(mode==='target')return orient(v(...this.s.deep.focus),v(0,1))
   if(mode==='prograde'||mode==='retrograde'){
    if(this.s.u.lengthSq()<1e-8)return
    return orient(this.s.u.clone().multiplyScalar(mode==='retrograde'?-1:1),v(0,1))
   }
  }
  switch(mode){
   case 'prograde':return exotic(d.id)?orbitAttitude(d.id,flightVelocity(this.s,d),d.n):orient(flightVelocity(this.s,d),d.n)
   case 'retrograde':return orient(flightVelocity(this.s,d).clone().negate(),d.n)
   case 'target':return orient(this.targetVector(),d.n)
   case 'radial':return orient(d.n,d.east.clone().negate())
   case 'nadir':return orient(d.n.clone().negate(),d.east)
   case 'normal':return orient(d.normal,d.n)
   case 'antinormal':return orient(d.normal.clone().negate(),d.n)
  }
 }
 private suggestRate(){
  const {s,d,guidance:g}=this
  if(this.liners.pilot||this.port)return 1
  if(this.viperRail!==undefined)return 1
  if(this.viperReturning)return this.viperRecoveryDistance<80?1:this.autoTime?5:Math.min(5,this.rate)
  if(s.services?.enabled&&s.services.danger>0)return 1
  if(this.jump||this.axes.lengthSq()||this.translation.lengthSq())return 1
  if(g?.handover||g?.tender)return this.autoTime?8:Math.min(this.rate,12)
  if(g?.cruise)return this.autoTime?g.cruise.rate:Math.min(this.rate,Math.max(g.cruise.rate,5))
  if(s.throttle>0)return 1
  if(s.deep?.approach)return this.autoTime?5:Math.min(20,this.rate)
  if(this.lap)return this.lap.rate
  const value=this.autoTime&&g?g.autoRate:this.rate
  if(isCompact(d.id)||luminous(d.id))return Math.min(value,Math.max(1,Math.floor(Math.sqrt(d.r**3/d.b.mu)*.95)))
  if(s.onGround&&!g)return Math.min(500,value)
  if(!g&&s.omega.lengthSq()>.00001)return Math.min(20,value)
  if(g?.solar?.coasting)return value
  if(g?.burnPlan?.slowOrbit(d))return value
  if(d.height<50&&!isGiant(d.id))return Math.min(value,1)
  if(d.height<2000&&!isGiant(d.id))return Math.min(value,20)
  if(this.autoTime&&g&&otherGiant(d.id)&&d.air.pressure>2e4){
   // A massive planet can cross cloud layers in seconds of wall time.
   // Slow automatic playback there while retaining manual speed control.
   const relative=d.gravity/24.8
   return Math.min(value,clamp((d.air.pressure>1.8e6?190:72)/relative,3,420))
  }
  if(d.pressure>1||d.alt<d.b.atmos)return Math.min(value,isGiant(d.id)&&d.air.pressure>1.8e6?500:100)
  if(d.alt<d.b.atmos+40000&&d.vr<0)return Math.min(value,200)
  if((g?.tour?.phase==='window'||g?.transfer?.phase==='window')&&d.height>25000)return value
  if(d.alt<600e3)return Math.min(value,2000)
  return value
 }
 // Skipping is only offered after a confirmed one-way insertion. Evaluate
 // the same analytic trajectory, even when the presentation is skipped.
 skipToTesseract(){
  const p=this.falling
  if(!p||p.id!=='gargantua'||this.jump||this.tesseract)return
  this.paused=false
  this.advanceFall(p.duration-p.age,true)
 }
 private advanceFall(dt:number,skip=false){
  const p=this.plunge!,inside=p.crossed,lost=p.hullLost
  const remaining=p.duration-p.age
  const done=p.tick(this.s,this.e,dt)
  this.d=instruments(this.s,this.e)
  this.actualRate=p.rate*this.playback
  if(!skip&&!inside&&p.crossed)this.note('Event horizon crossed','good')
  if(!skip&&!lost&&p.hullLost)this.note('Tidal limit exceeded · Observer view','warn')
  if(!done)return
  this.s.destroyed='End of free fall';this.result=this.s.destroyed
  if(p.id==='gargantua'){
   this.tesseract=new Tesseract()
   this.tesseract.advance(dt-remaining)
  }else{
   this.paused=true;this.note(this.result)
  }
 }
 advance(realDt:number){
  const before=this.time,ratio=clockRate(this.d),special=!!(this.falling||this.jump)
  if(this.s.rescue)advanceRescue(this,realDt,h=>this.advanceCore(h))
  else if(this.s.rescued?.abandoned)advanceAbandoned(this,realDt,h=>this.advanceCore(h))
  else if(this.s.station)advanceStation(this,realDt,h=>this.advanceCore(h))
  else if(this.s.sortie)advanceSortie(this,realDt,h=>this.advanceCore(h))
  else this.advanceCore(realDt)
  const delta=this.time-before
  if(delta>0){
   // During free fall the engine already advances by proper time. Treat
   // a dimensional jump as having no additional differential aging.
   const rate=special?1:(ratio+clockRate(this.d))*.5
   this.shipTime+=delta*rate
   this.clockLag+=delta*(1-rate)
  }
 }
 private advanceCore(realDt:number){
  if(!this.s.services?.enabled)return this.fly(realDt)
  let observed=this.time
  const service=(flush=false)=>{
   const delta=this.time-observed
   if(delta<=0||!flush&&delta<10)return
   observed=this.time
   const failure=updateServices(this,delta)
   if(failure)this.fail(failure)
  }
  this.fly(realDt,service)
  service(true)
 }
 private fly(realDt:number,service?:(flush?:boolean)=>void){
  if(this.paused)return
  if(this.tesseract){
   this.tesseract.advance(Math.min(.5,realDt)*this.playback)
   return
  }
  if(this.s.destroyed)return
  this.clock+=realDt
  let realLeft=Math.min(.5,realDt)
  if(this.port){
   this.actualRate=1
   if(this.port.hunt&&!this.sandStart)this.sandStart=this.snapshot()
   this.port.advance(this,realLeft)
   if(!this.port?.hunt)this.sandStart=undefined
   if(this.port?.hunt?.finished)this.fail(sandLoss)
   return
  }
  if(this.liners.pilot){this.advanceLiner(this.liners.pilot,realLeft);return}
  if(this.jump){
   const crossed=this.jump.crossed
   const carrier=this.carrier,start=this.time
   const a=carrier&&this.e.gravity(carrier.primary,carrier.p,carrier.u)
   const complete=this.jump.tick(this.s,this.e,realLeft)
   this.s.updateDriveHeat(this.time-start)
   if(a)this.advanceCarrier(this.time-start,a)
   if(!crossed&&this.jump.crossed)this.reference.copy(this.jump.arrival.p).normalize()
   if(complete){
    const {openSpace,rendezvous}=this.jump
    this.jump=undefined;this.d=instruments(this.s,this.e)
    if(this.plunge){
     this.guidance=undefined
     this.s.control='hold'
     this.actualRate=this.plunge.rate*this.playback
     this.note('Free fall · '+this.d.b.name)
     return
    }
    if(this.s.deep){
     const through=!!this.s.deep.approach
     this.finish(through?'Auto passage · Follow the visitors':'Passage complete · '+deepName(this.s.deep.id))
     this.s.deep.approach=through
     return
    }
    if(rendezvous){
     const matched=this.carrier&&this.carrierPortDistance<=100&&this.carrierSpeed<=1
     this.finish(matched?'Rendezvous complete · Recover the lander to board':'Carrier approach lost. Match position and velocity.',!matched)
     this.s.control='hold'
     return
    }
    const g=this.guidance!
    if(g.mode==='orbit'||g.mode==='warp')g.complete=openSpace?'Jump complete · Open space':'Jump complete · '+B[this.s.primary].name+' orbit'
    else g.enter(this.s,this.d,this.e)
    if(g.error)this.finish(g.error,true)
    else if(g.complete)this.finish(g.complete)
    else this.note('Jump complete · '+B[this.s.primary].name+' orbit','good')
   }else {this.d=instruments(this.s,this.e);if(this.guidance)this.guidance.status=this.jump.stage}
   return
  }
  if(this.plunge){
   this.advanceFall(realLeft*this.playback)
   return
  }
  if((this.axes.lengthSq()>0||this.translation.lengthSq()>0)&&!this.s.onGround){
   if(this.ap)this.cancel()
   this.cancelViperReturn(true)
   this.lap=undefined
   if(this.axes.lengthSq()&&this.s.control!=='free')this.s.control='hold'
   this.rate=1
  }
  let steps=0
  while(realLeft>1e-8&&steps++<720&&!this.s.destroyed&&!this.jump){
   this.actualRate=this.suggestRate()
   const carrier=this.carrier,burn=this.guidance?.burnPlan
   // A high-rate frame can span many minutes. Sample active life support
   // along the coast so an eclipse or an alarm cannot pass in one frame.
   const dt=Math.min(realLeft*this.actualRate,this.maxStep(),carrier?carrierStepLimit(carrier):Infinity,
    this.lap?this.lap.end-this.time:Infinity,service?15:Infinity)
   const rate=this.actualRate
   if(carrier)this.stepWithCarrier(carrier,dt)
   else this.step(dt)
   service?.()
   // Flight.step holds the current hull throughout a physical integration.
   // Change the piloted origin only between completed steps in formation.
   const meeting=this.handover
   if(meeting?.ready){
    const auto=this.autoTime,rate=this.rate
    this.board(meeting.board(this.s))
    this.autoTime=auto;this.rate=rate
    this.note('Aboard '+this.s.spec.name+' · Departing formation','good')
   }
   // Preserve the exact cutoff boundary for both the pilot and a forecast.
   if(this.port||this.liners.pilot||burn&&this.guidance?.burnPlan!==burn)break
   realLeft-=dt/rate
   if(this.lap&&this.time>=this.lap.end-1e-7){this.setRate(1);this.note('Orbit time-lapse complete','good')}
  }
 }
 private stepWithCarrier(c:Craft,dt:number){
  const {s,sweep}=this,frame=c.primary,time=this.time,a=this.e.gravity(frame,c.p,c.u)
  const nearbyFrame=s.primary===frame&&!s.onGround
  if(nearbyFrame){
   sweep.start.subVectors(s.p,c.p)
   sweep.attitude.copy(s.q)
  }
  if(this.viperRail!==undefined)this.stepViperRail(c,dt,a)
  else{
   this.step(dt)
   this.advanceCarrier(this.time-time,a)
  }
  if(this.viperReturning&&c.primary!==s.primary){
   this.cancelViperReturn(true)
   this.note('Recovery assist stopped · Orbital frame changed','warn')
  }
  // Never connect endpoints across a jump, an SOI change or a new craft.
  if(!nearbyFrame||s.destroyed||this.jump||this.time===time||this.carrier!==c||this.s!==s||
     s.primary!==frame||c.primary!==frame)return
  sweep.end.subVectors(s.p,c.p)
  const hit=carrierImpact(c,sweep.start,sweep.end,sweep.attitude,s.q,s.vehicle)
  if(hit===undefined){
   if(this.viperReturning){
    if(!s.prop){this.cancelViperReturn(true);this.note('Recovery assist stopped · RCS propellant exhausted','warn')}
    else if(this.viperRecoveryDistance<=.25&&this.carrierSpeed<=.01&&this.canRecoverViper){
     this.cancelViperReturn(true);this.note('Recovery envelope reached · Ready for capture','good')
    }
   }
   return
  }
  // Stop at first contact in the carrier frame, even on a fast pass.
  s.p.lerpVectors(sweep.start,sweep.end,hit).add(c.p)
  s.q.slerp(sweep.attitude,1-hit)
  this.d=instruments(s,this.e)
  this.lastContact=s.u.distanceTo(c.u)
  this.viperRail=undefined
  this.fail('Collision with '+carrierName(c.vehicle))
 }
 private stepViperRail(carrier:Craft,dt:number,gravity:V){
  const age=this.viperRail!,ship=this.s,launch=VIPER_LAUNCH
  const railsActive=age>=launch.readySeconds
  const recoil=railsActive?launch.acceleration*ship.mass/(carrier.mass+ship.mass):0
  const reaction=v(-.5*dt*recoil).applyQuaternion(carrier.q)
  carrier.u.add(reaction)
  this.e.at(this.time+dt)
  this.advanceCarrier(dt,gravity)
  if(carrier.destroyed){this.viperRail=undefined;this.fail('Catapult lost with Galactica');return}
  carrier.u.add(reaction)
  const end=age+dt,{p,u,q}=viperRailPose(carrier,end)
  ship.primary=carrier.primary;ship.p.copy(p);ship.u.copy(u);ship.q.copy(q)
  ship.load=railsActive?(launch.acceleration-recoil)/G0:0
  ship.peakG=Math.max(ship.peakG,ship.load)
  this.d=instruments(ship,this.e)
  if(end>=launch.seconds-1e-10){
   this.viperRail=undefined
   this.note('Viper clear · Manual flight','good')
  }else this.viperRail=end
 }
 private advanceCarrier(dt:number,a:V){
  const c=this.carrier
  if(!c||dt<=0)return
  coastCarrier(c,this.e,dt,a)
  if(c.destroyed){this.carrier=undefined;this.cancelViperReturn(true);this.note(c.destroyed,'warn')}
 }
 private maxStep(){
  const {s,d,guidance:g}=this
  if(this.viperRail!==undefined){
   const {readySeconds,seconds}=VIPER_LAUNCH
   return Math.min(.05,(this.viperRail<readySeconds?readySeconds:seconds)-this.viperRail)
  }
  if(this.viperReturning)return .05
  if(g?.selene)return g.selene.maxStep
  if(isCompact(d.id)){
   // Far outside the compact-object exclusion zone, the inertial anchor
   // can remain the pulsar for light-years after the last planetary pass.
   if(g?.cruise)return Math.min(g.cruise.maxStep,Math.sqrt(d.r**3/d.b.mu)*.002)
   const powered=s.throttle>0||this.axes.lengthSq()>0||this.translation.lengthSq()>0
   if(!powered&&isMassiveHole(d.id))return Math.min(2900,Math.sqrt(d.r**3/d.b.mu)*.0004)
   return Math.min(powered ? .025 : 80,Math.sqrt(d.r**3/d.b.mu)*.002)
  }
  if(g?.handover||g?.tender)return .25
  if(g?.cruise)return g.cruise.maxStep
  if(g?.solar)return g.solar.maxStep(d,this.time)
  if(s.deep?.approach)return .05
  // Resolve the short, steep departure from the gravity well at the
  // same cadence on a phone as on a high-refresh desktop. At cruise the
  // regular powered-flight step is enough, even at the highest preset.
  if(s.throttle>0&&!g&&rampingField(s))return 1/120
  if(s.onGround&&!g&&!s.throttle)return 15
  if(s.throttle>0||this.axes.lengthSq()||this.translation.lengthSq()||!g&&s.omega.lengthSq()>1e-7)return .033
  if(s.vehicle==='viper'&&this.carrierDistance<1000)return .1
  if(g?.rendezvous)return g.rendezvous.maxStep(d,this.time)
  if(g?.arrival?.dropping&&!s.burn)return clamp(d.r/d.ve*.006,1.9,27)
  if(g?.arrival)return d.alt>120000?1.9:d.alt>16000?.67:d.alt>4600?.31:.12
  if(g?.burnPlan)return g.burnPlan.maxStep(s,d,this.time)
  if(g?.tidalIgnition!=null){
   const wait=g.tidalIgnition-this.time
   return wait>1e-5?Math.min(wait,20):.105
  }
  if(d.height<70&&!isGiant(d.id)||s.chuteStage>0&&d.height<120&&!isGiant(d.id))return .025
  if(d.pressure>1||d.alt<d.b.atmos){
   if(isGiant(d.id)&&d.air.pressure>1.8e6&&!s.chuteStage)return clamp(.24*d.airspeed/d.gravity,.022,.46)
   return d.airspeed>11000?.045:.096
  }
  if(g){
   if(g.plane?.coasting)return clamp(Math.sqrt(d.r**3/d.b.mu)*.003,.06,g.plane.rate<30?.055:64)
   if(g.tour?.coasting)return clamp(Math.sqrt(d.r**3/d.b.mu)*.004,.095,g.tour.rate<60?.25:48)
   if(g.returning?.coasting)return clamp(Math.sqrt(d.r**3/d.b.mu)*.004,.12,g.returning.rate<60?.2:55)
   if(g.apsis?.coasting)return clamp(Math.sqrt(d.r**3/d.b.mu)*.0036,.11,g.autoRate<40?.21:80)
   if(g.transfer?.phase==='window')return clamp(Math.sqrt(d.r**3/d.b.mu)*.009,.12,18)
   if(g.transfer&&['parking','outbound','periapsis'].includes(g.transfer.phase))
    return clamp(Math.sqrt(d.r**3/d.b.mu)*.004,.2,21)
   if(g.transfer?.phase==='inbound'&&g.autoRate>50)return 2
   if(g.stage==='interface')return clamp(d.height/Math.max(1,-d.vr)*.035,.12,clamp(Math.sqrt(d.r**3/d.b.mu)*.004,.2,80))
   if(g.stage==='coast'||g.stage==='fall')return clamp(d.height/Math.max(1,-d.vr)*.035,.12,3)
   return .105
  }
  return clamp(Math.sqrt(d.r**3/d.b.mu)*.004,.002,80)
 }
 private rest(dt:number){
  const {s,d,e}=this
  const q=new Q().setFromAxisAngle(d.b.pole,d.b.spin*dt)
  s.q.premultiply(q);s.p.applyQuaternion(q)
  e.at(e.time+dt)
  if(d.id==='miller'){
   const n=s.p.clone().normalize(),axes=e.axes(d.id)
   s.p.setLength(d.base+d.contact+heightAt(d.id,n,d.base,axes,e.time))
   const rate=millerSeaRate(n,d.base,axes,e.time)
   s.u.copy(cross(d.b.pole,s.p)).multiplyScalar(d.b.spin).addScaledVector(n,rate)
   if(!this.guidance&&s.throttle===0){
    // Align the buoyancy collar to the local slope of the passing swell.
    const facing=incomingCrestDirection(n,axes).negate().applyAxisAngle(n,.76)
    s.q.copy(orient(millerSeaNormal(n,axes,rate),facing))
   }
  }else s.u.copy(cross(d.b.pole,s.p)).multiplyScalar(d.b.spin)
  s.gearDown=!d.water;s.gear=+s.gearDown;s.burn=0;s.heat=0;s.load=d.gravity/G0
  s.skin=thermal(dt,s.skin,0,d.air.temperature,d.air.density,0)
  this.d=instruments(s,e)
 }
 private orbitalHullContact(d:Instruments){
  const {s}=this
  if(!vacuumHull(s.vehicle))return false
  const air=d.b.atmos>0&&d.alt<d.b.atmos+s.spec.gearHeight
  const surface=s.onGround||solid(d.id)&&d.height<=0
  if(!air&&!surface)return false
  this.fail((isCarrier(s.vehicle)?'Carrier':s.spec.name)+(air?' entered the atmosphere':' struck the surface'))
  return true
 }
 private step(dt:number){
  const {s,e,d,guidance:g}=this
  if(this.orbitalHullContact(d))return
  if(s.onGround&&!g&&s.throttle<=0){this.rest(dt);return}
  if(s.deep?.approach){
   const failure=assistUnavailable(s)
   if(failure){this.cancel(true);this.note('Passage assist disengaged · '+failure,'warn')}
  }
  let requested:Thrust|undefined=s.deep?.approach?passageThrust(s,dt):undefined
  if(g){
   const before=s.offloaded
   requested=g.direct(s,d,e,dt)
   if(g.rendezvous?.ready){
    // The approach-only order holds. A through ticket continues from
    // this actual pose without ever staging the ship at the entrance.
    const passage=this.pending?.propulsion==='heighliner'?this.pending:undefined
    this.cancel(true)
    if(this.guideLiner(!!passage)){
     this.pending=passage
     this.note(passage?'Flying through to '+B[passage.target].name:'Heighliner reached · Holding 10 km outside the entrance','good')
    }
    else this.note('Gate approach complete · Manual control','warn')
    return
   }
   if(g.arrival?.ready){
    this.cancel(true)
    this.target=g.arrival.id
    capturePort(this,g.arrival.id)
    this.note('Final approach · '+this.port!.site,'good')
    return
   }
   if(s.offloaded>before)this.note('Starship · Offloaded '+Math.round((s.offloaded-before)/1000)+' t before entry · '+Math.round(s.prop/1000)+' t retained')
   if(g.error||g.complete){
    this.finish(g.error||g.complete,!!g.error)
    if(this.guidance||g.burnPlan||g.cruise)return
    requested=undefined
   }
  }
  if(s.vehicle!=='pl01')s.shieldOpen=false
  if(s.vehicle!=='viper'&&(!canLandVehicle(s.vehicle,!!d.b.atmos)||s.vehicle==='eagle'&&s.descent))s.gearDown=false
  const viperReturn=this.viperReturning?this.carrier:undefined
  const lock=viperReturn?viperRecoveryAttitude(viperReturn):g?.rendezvous?.attitude??g?.arrival?.attitude??(requested?orient(requested.dir,requested.up):this.lock(s.control,d))
  s.orient(dt,this.axes,lock,this.jetDemand)
  const cruise=g?.cruise?.engaged?g.cruise:undefined
  const nose=s.forward
  const gimbal=g?.selene&&requested&&nose.dot(requested.dir)>.99027 // within 8 degrees
  const dir=cruise?.direction??((gimbal||g?.arrival)&&requested?requested.dir:nose)
  const aim=requested?dir.dot(requested.dir):1
  const precise=g?.solar||g?.burnPlan||g?.apsis?.burning||g?.plane?.burning||g?.inc!=null&&(g.stage==='circular'||g.stage==='insert')
  const limit=g?.rendezvous?(g.rendezvous.leg==='brake'?.992:.9999):s.deep?.approach?.9999999:precise ? .999997 : g?.transfer?.phase==='adjust'||g?.transfer?.phase==='tli' ? .9997 : .96
  let accel=requested?(aim>limit?requested.acc:0):s.throttle*s.available
  if(s.onGround){
   // The surface supports a vehicle below liftoff thrust. The engines
   // still consume propellant while the support force holds it in place.
   const weight=-e.gravity(d.id,s.p,s.u).dot(d.n)-d.tangential**2/d.r
   const lift=dir.dot(d.n)*Math.min(accel,s.available,s.deltaV/dt)
   if(lift<=Math.max(0,weight)){
    this.rest(dt)
    if(accel>0)s.impulseFor(accel,dt)
    if(!s.prop&&requested&&requested.acc>0)this.finish('Propellant exhausted',true)
    return
   }
  }
  if(s.onGround)this.splash=undefined
  s.onGround=false
  s.gear+=clamp(+s.gearDown-s.gear,-dt*.6,dt*.6)
  s.shield+=clamp(+s.shieldOpen-s.shield,-dt*.38,dt*.38)
  // The canopy sequence continues if the pilot takes over from guidance.
  // Galileo extracted the main one second after the pilot parachute.
  const mainReady=isGiant(d.id)?s.pilotTime>=1&&d.air.pressure>1.5e4:solid(d.id)&&s.pilotTime>0&&d.height<3000&&d.airspeed<98
  if(s.chuteStage===1&&mainReady){
   s.chuteStage=2
   if(!g)this.note(isGiant(d.id)?'Main parachute deploying':'Main parachutes deploying')
  }
  s.pilotTime=s.chuteStage===1?s.pilotTime+dt:0
  const chuteTarget=s.chuteStage===2?1:s.chuteStage===1?(isGiant(d.id)?.18:.029):0
  s.chute+=(chuteTarget-s.chute)*(1-Math.exp(-dt/(s.chuteStage===1?1.5:5)))
  if(s.chuteStage&&d.pressure>100000&&s.chute>.01){s.releaseChutes();this.note('Parachute lost · Excess dynamic pressure','warn')}
  // Carry the local inertial frame along the pilot's heading. Gravity
  // and reaction jets still act in it. Warp guidance steers the field
  // vector independently while the hull follows at its actual slew rate.
  const field=!!cruise||!!(s.fieldLevel&&s.throttle&&!g&&!requested&&!s.deep?.approach&&!s.onGround)
  const previous=s.fieldSpeed?this.fieldDistance:0
  const shift=field?fieldStep(s,e,dt,dir,cruise?.speedLimit):0
  this.fieldDistance=shift?previous+shift:0
  if(field&&!shift){
   if(cruise){this.finish((fieldLock(s)||'Field clearance limit')+' · Warp disengaged',true);return}
   this.setThrottle(0)
   this.note((fieldLock(s)||'Surface clearance')+' · Switch to '+driveName(s.vehicle,0),'warn')
  }
  const impulse=field?0:s.impulseFor(accel,dt)
  const thrust=dir.clone().multiplyScalar(impulse/dt)
  if(viperReturn){
   this.viperJets.copy(viperReturnJets(viperReturn,s))
   thrust.addScaledVector(s.translate(this.viperJets,dt),1/dt)
  }
  if(!g&&this.translation.lengthSq())thrust.addScaledVector(s.translate(this.translation,dt),1/dt)
  if(g?.rendezvous?.jets.lengthSq()&&this.guidance===g){
   const jets=g.rendezvous.nozzles.copy(g.rendezvous.jets).applyQuaternion(s.q.clone().invert()).multiplyScalar(s.mass/s.spec.rcs).clampLength(0,1)
   thrust.addScaledVector(s.translate(jets,dt),1/dt)
  }
  const drag=aero(s,d,!!g),other=drag.add(thrust)
  if(isGiant(d.id)&&d.air.density){
   other.addScaledVector(d.n,buoyancy(d.air.density,s.mass,d.gravity))
   // Accumulate the local air parcel's longitude along this trajectory.
   // wind(t) * missionTime would cause jumps as the ship crosses a jet.
   const parallel=d.r*Math.sqrt(Math.max(.04,1-d.n.dot(d.b.pole)**2))
   s.windPhase+=dt*d.wind/parallel
  }
  s.load=other.length()/G0;s.peakG=Math.max(s.load,s.peakG)
  s.heat=d.heat;s.peakHeat=Math.max(s.peakHeat,s.heat)
  if(s.heat>1e4||Math.abs(s.skin-220)>2)s.skin=thermal(dt,s.skin,s.heat,d.air.temperature,d.air.density,d.airspeed)
  if(!this.forecasting&&hasAir(d.id))this.record.observe(this.elapsed,d,s)
  // Simplified ablation budget per unit area. Exposed hull fails well before the shield.
  const protectedFraction=s.vehicle==='starship'?tileExposure(s,d):s.shield*clamp(-dir.dot(d.flow)/Math.max(1,d.airspeed))
  s.ablation+=dt*ablationRate(isGiant(d.id),s.heat)
  if(s.skin>1510&&protectedFraction<.45&&s.heat>2.2e5){this.fail('Thermal protection lost');return}
  if(s.ablation>1||s.load>480){this.fail(s.load>480?'Structural overload':'Heat shield exhausted');return}
  if(isGiant(d.id)&&d.air.pressure>=HULL_LIMIT){this.fail(PRESSURE_LOSS);return}
  if(d.id==='sun'&&d.alt<5e7){this.fail('Solar thermal overload');return}
  // A partial final pulse still changes velocity and advances the clock.
  const exhausted=!s.prop&&requested&&requested.acc>0
  // Kick-drift-kick for inertial forces, with a mid-step nongravitational acceleration.
  const t=e.time+dt
  if(s.deep){
   // The stellar-frame position may be too large to represent a whole
   // kilometre. Keep dynamics and station geometry entirely in local metres.
   s.u.addScaledVector(other,dt*.5)
   const previous=s.deep.local
   s.deep.local=v(...previous).addScaledVector(s.u,dt).addScaledVector(dir,shift).toArray()
   s.p.copy(deepPosition(s.deep))
   s.u.addScaledVector(other,dt*.5);e.at(t)
   if(isContact(s.deep.id)){
    const path=contactSweep(previous,s.deep.local,shipClearance(s))
    if(path==='collision'){this.d=instruments(s,e);this.fail('Contact with the Choir structure');return}
    const crossed=path==='passed'?gateCrossingTime(previous,s.deep.local,t-dt,dt):0
    if(path==='passed'&&contactProgress(s.deep,crossed)>=1){
     s.deep.passed=true;this.note('Aperture crossed · Receiving a ship signature','good')
    }
    if(s.deep.approach)departGate(this)
   }
  }else if(isMassiveHole(d.id)&&!other.lengthSq()){
   coastMassiveHole(s,e,dt)
   e.at(t)
  }else{
   s.u.addScaledVector(e.gravity(s.primary,s.p,s.u),dt*.5).addScaledVector(other,dt*.5)
   if(!shift&&hasDedicatedDrive(s.vehicle)&&!exotic(s.primary)){
    const contact=rockContact(s,e,dt)
    if(contact){
     s.p.addScaledVector(s.u,contact.time)
     e.at(e.time+contact.time)
     const from=e.get(s.primary),to=e.get(contact.id)
     s.p.add(delta(from.p,to.p));s.u.add(delta(from.v,to.v));s.primary=contact.id
     this.d=instruments(s,e)
     this.fail(s.spec.name+' struck the surface')
     return
    }
   }
   // Broad phase in radial distance keeps the station test off the
   // usual orbital hot path, including long coast predictions.
   const port=!shift&&isPort(s.primary)&&Math.abs(d.r-linerRadius(s.primary))<24000+dt*s.u.length()?s.primary:undefined
   const local=port?toBore(linerFrame(port,e.time),s.p):undefined
   s.p.addScaledVector(s.u,dt)
   if(shift)s.p.addScaledVector(dir,shift)
   e.at(t)
   s.u.addScaledVector(e.gravity(s.primary,s.p,s.u),dt*.5).addScaledVector(other,dt*.5)
   if(port&&local){
    const origin=linerFrame(port,t)
    const contact=linerSweep(local,toBore(origin,s.p),linerClearance(s))
    if(contact==='wall'){
     this.d=instruments(s,e);this.fail('Heighliner hull impact');return
    }
    if(contact==='pass'){
     const to=this.liners.links[port]
     transport(s,origin,linerFrame(to,t))
     this.reference.copy(s.p).normalize()
     this.cancel(true)
     this.liners.beacon=this.liners.arrived=to
     this.target=port
    }
   }
  }
  if(!s.deep)s.rebase(e)
  if(shift)cruise?.match(s,e,dt)
  this.d=instruments(s,e)
  if(this.orbitalHullContact(this.d))return
  if(d.id!==s.primary){
   // The new body's prograde can point back towards the departure world.
   // Keep the course through a field crossing. Explicit target lock and
   // manual steering remain available in either reference frame.
   const hold=shift&&(s.control==='prograde'||s.control==='retrograde')
   if(hold)s.control='hold'
   this.note('Now in '+B[s.primary].name+'’s sphere of influence'+(hold?' · Holding heading':''))
  }
  if(isCompact(this.d.id)){
   const tidal=hullTide(this.d.b.mu,this.d.r,s.spec.length)
   if(tidal>9*G0){this.fail('Tidal forces exceeded hull limits');return}
   if(isHole(this.d.id)&&this.d.r<1.005*this.d.b.r){this.fail('Signal lost at the event horizon');return}
  }
  if(exotic(this.d.id)&&!solid(this.d.id)&&!isGiant(this.d.id)&&this.d.alt<=0){
   this.fail('Stellar thermal overload');return
  }
  if(solid(this.d.id)&&this.d.height<=0){
   const f=this.d
   this.lastContact=Math.hypot(f.vr-f.surfaceRate,f.horizontal)
   const missingGear=!f.water&&s.gear<.85,hard=this.lastContact>(f.water?11:5.5)
   if(missingGear||hard||s.forward.dot(f.n)<(f.water?.72:.83)){
    this.fail(missingGear?'Landing gear retracted':hard?'Surface impact':'Unstable touchdown')
    return
   }
   if(!this.forecasting&&hasAir(f.id))this.record.observe(this.elapsed,f,s,true)
   if(f.water&&s.vehicle==='pl01')this.splash={clock:this.clock,speed:Math.max(0,f.surfaceRate-f.vr)}
   s.onGround=true;s.gearDown=!f.water;s.gear=+s.gearDown
   s.p.copy(f.n).multiplyScalar(f.base+f.ground+f.contact)
   s.u.copy(f.spin).addScaledVector(f.n,f.surfaceRate)
   if(f.id==='miller'){
    const axes=e.axes('miller')
    const facing=incomingCrestDirection(f.n,axes).negate().applyAxisAngle(f.n,.76)
    s.q.copy(orient(millerSeaNormal(f.n,axes,f.surfaceRate),facing))
   }else s.q.copy(orient(f.n,f.east.clone().negate()))
   s.omega.set(0,0,0);s.releaseChutes();s.throttle=0
   this.d=instruments(s,e)
   this.result=onPad(s,e)?'Selene Terminal · Pad 10B':f.water?f.id==='titan'?'Splashdown in a methane lake':'Ocean splashdown':('Landed on '+f.b.name)
   this.finish(this.result+' · '+this.lastContact.toFixed(1)+' m/s')
   return
  }
  if(g?.burnPlan){
   const plan=g.burnPlan
   plan.afterStep(s,t,impulse)
   if(plan.error||plan.phase==='complete'){this.finish(plan.status,!!plan.error);return}
  }
  if(exhausted)this.finish('Propellant exhausted',true)
 }
}
