import {driveLimits,sustainedFieldPower} from './drive'
import {networkPort} from './propulsion'
import {gateMission} from './liner-approach'
import {saturnBandAt,saturnRingRisk} from './saturn-rings'
import {canLandVehicle} from './vehicles'
import {ensureGalaxyBody} from '../expedition/galaxy/install'
import {needsParkingPass,parkingPass,parkingWarning} from '../expedition/burn/predict'
import {PRESSURE_LOSS} from './columns'
import {Course,Flight,Snapshot,checkPoweredDescent} from './flight'
import {B,Id,Key,regionOf,isGiant,hasAir,isJovian,exotic,isCompact,luminous,canLand} from './world'

export type Waypoint=[time:number,x:number,y:number,z:number]
export type Prediction={
 origin:Key,start:number,end:number,path:Waypoint[],fuel:number,remaining:number,peakLoad:number,
 error:string,advisory:string,approximate?:boolean
}
export type Request={seed:Snapshot,course:Course,trajectory:boolean,atGate?:boolean}

// Forecasting runs on an independent copy of the integrator in a web worker.
// The baseline state includes camera-independent mechanics, engine history,
// thermal state and planetary momenta at the preceding integration boundary.
export function forecast({seed,course,trajectory,atGate}:Request):Prediction{
 ensureGalaxyBody(course.target)
 const f=Flight.branch(seed)
 if(atGate&&course.propulsion==='heighliner')f.guideLiner(false)
 const {mode,target}=course,source=f.s.primary
 // A single map polyline cannot straddle two different chart origins.
 const jumps=course.propulsion?course.propulsion==='jump'||course.propulsion==='heighliner'||regionOf(source)!==regionOf(target):
  mode==='gate-jump'||mode==='warp'||mode!=='transfer'&&mode!=='return'&&mode!=='return-orbit'&&source!==target||source===target&&exotic(target)&&(isCompact(target)||luminous(target))&&mode==='orbit'
 const origin:Key=source===target||jumps?source:source==='sun'||isJovian(source)!==isJovian(target)?'sun':isJovian(source)?'jupiter':'earth'
 const path:Waypoint[]=[]
 const start=f.time,dv=f.s.deltaV
 const sample=()=>{
  if(jumps)return
  const p=f.s.absolute(f.e).sub(f.e.get(origin).p)
  path.push([f.time,p.x,p.y,p.z])
 }
 if(trajectory)sample()
 f.s.peakG=0
 let replenished=0
 const msg=f.route(course)
 const run=(limit:number)=>{
  for(let i=0;i<limit&&f.ap;i++){
   // A launch or a lunar return can hand off to a much longer leg.
   const g=f.guidance
   if(g?.solar||g?.cruise&&f.distance/driveLimits[g.cruise.level]>130000)break
   const before=g?.tender?f.s.deltaV:0
   f.advance(.143)
   if(g?.tender)replenished+=Math.max(0,f.s.deltaV-before)
   if(trajectory&&(!(i%3)||f.jump||!f.ap))sample()
  }
 }
 const started=f.ap
 run(isGiant(target)&&mode==='entry'?13500:course.propulsion?9200:5100)
 // Estimate a multi-month coast from the finite-burn solution. Never
 // allocate a future ephemeris for such a path on every keystroke.
 const solar=f.guidance?.solar
 if(solar&&!solar.error){
  const remaining=f.s.deltaV-solar.cost
  const runway=remaining<1600?' Limited fuel for descent.':''
  const ending=mode==='entry'||mode==='land'?' Descent fuel and time are separate.':''
  const band=target==='saturn'?saturnBandAt((B.saturn.r+f.guidance!.altitude)/1000):undefined
  const rings=band?' Arrival crosses Saturn’s '+band.name+' ring. Particle impacts are not modeled.':''
  const h=f.s.services
  const oxygen=h?.enabled&&h.oxygen<h.crew*.84*.45*solar.duration/86400?' Onboard oxygen will run out before arrival.':''
  return {origin:'sun',start,end:f.time+solar.duration,fuel:dv-remaining,remaining,peakLoad:f.s.peakG,path:[],approximate:true,
   error:'',advisory:'Estimated through capture, including a correction reserve.'+ending+runway+rings+oxygen}
 }
 const field=f.guidance?.cruise
 if(field){
  const seconds=f.distance/driveLimits[field.level]
  if(seconds>130000){
   const steady=sustainedFieldPower(f.s,field.level),remaining=f.s.deltaV
   return {origin,start,end:f.time+(steady?seconds/steady:0),fuel:dv-remaining,remaining,peakLoad:f.s.peakG,path:[],approximate:true,
    error:steady?'':'Field power unavailable.',advisory:'Warp cruise estimate with thermal regulation. Local maneuvers are separate.'}
  }
 }
 const end=f.time,remaining=f.s.deltaV,peakLoad=f.s.peakG
 const dumped=f.s.offloaded-seed.body.offloaded
 const fuel=dumped>0?f.s.impulse-seed.body.impulse:dv+replenished-remaining
 const pressureLimit=isGiant(target)&&mode==='entry'&&f.s.destroyed===PRESSURE_LOSS
 let error=!started?msg:f.ap?'Forecast horizon reached.':pressureLimit?'':f.s.destroyed||f.events[0]?.kind==='warn'&&f.events[0].text||''
 let advisory=dumped>0&&!error?'Starship offloads '+Math.round(dumped/1000)+' t before descent. Burn Δv excludes this fuel.':''
 // Only the Navigation preview runs the extra coast. Route duration, fuel,
 // the live autopilot trace and any later landing estimate end at insertion.
 if(!trajectory&&!error&&f.s.primary===target&&(mode==='warp'||mode==='orbit')&&needsParkingPass(f)){
  const event=parkingPass(f)
  if(event)advisory=parkingWarning(f,event)
 }
 if(!error&&target==='saturn'&&f.s.primary==='saturn'&&(mode==='warp'||mode==='orbit')){
  const risk=saturnRingRisk(f.s.p,f.s.u)
  if(risk)advisory='This orbit '+(risk.node?'crosses':'lies within')+' Saturn’s '+risk.band+' ring. Particle impacts are not modeled.'
 }
 if(error==='Propellant exhausted')error=mode==='land'?'Insufficient propellant for landing.':mode==='launch'?'Insufficient propellant for launch.':'This course exceeds the remaining Δv.'
 if(error&&course.propulsion==='heighliner'&&!course.refuel&&networkPort(target)===f.s.primary&&
    /propellant|remaining|Δv|fuel/i.test(error))error+=' Try a fuel stop at the '+f.d.b.name+' exit.'
 // Also test the next obvious leg. Warn the pilot if the planned landing is
 // effectively one-way, or if capture will leave too little propellant to land.
 const canTouchDown=canLandVehicle(f.s.vehicle,!!f.d.b.atmos)&&!(f.s.vehicle==='eagle'&&f.s.descent)
 if(!trajectory&&!error&&!gateMission(mode)&&canTouchDown&&canLand(target)&&target!=='earth'&&target!=='jupiter'&&(remaining<4000||hasAir(target)||checkPoweredDescent(target,remaining))){
  const landed=f.s.onGround
  const next=landed?'launch':'land'
  f.navigate(next,target)
  run(hasAir(target)?5100:1200)
  if(f.s.destroyed||!f.s.prop||!!f.ap||f.s.onGround===landed){
   const warning=landed?'Landing leaves too little fuel to launch.':'Arrival leaves too little fuel to land.'
   advisory=advisory?advisory+' '+warning:warning
  }
 }
 if(!Number.isFinite(end+remaining+peakLoad))error='Unable to predict this flight.'
 return {origin,start,end,path,fuel,remaining,peakLoad,error,advisory}
}
