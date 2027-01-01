import type {SeleneApproach} from '../selene/approach'
import type {Handover} from './handover'
import type {Tender} from './tender'
import type {WarpCruise} from './warp-pilot'
import type {DistrictId} from '../imperium/districts'
import {ImperialArrival} from '../imperium/arrival'
import {isImperial} from '../imperium/orbits'
import {isDuneVehicle,isCarrier} from './vehicles'
import {V,v,delta,cross,tangent,clamp,smooth,mix,RAD,up} from './math'
import {B,Id,isGiant,isFrontier,isAdded,circular,Ephemeris,radius} from './world'
import {Craft,Thrust} from './ship'
import {bellyAttitude,prepareStarshipEntry} from './starship'
import {Instruments,localWeight} from './telemetry'
import {elements,apsisSpeed} from './orbit'
import {JovianTransfer,galilean} from './jovian'
import {solarDestination,SolarTransfer} from './solar-transfer'
import {EarthReturn} from './departure'
import {OrbitalReturn} from '../expedition/fleet/earth-return'
import {ApsisTransfer} from './raise'
import {PlaneTurn,inclination} from './incline'
import type {BurnPlan} from './burn'
import {LunarTransfer} from './lunar'
import {RetroLaunch} from './retro-launch'
import {entryWindow} from './tidal-entry'
import {gateMission,GateApproach} from './liner-approach'
import {isPort} from './heighliner'
export type Mission='heighliner'|'gate-jump'|'orbit'|'land'|'entry'|'warp'|'transfer'|'return'|'return-orbit'|'launch'
export type Stage='jump'|'coast'|'insert'|'approach'|'brake'|'fall'|'powered'|'touchdown'|'launch'|'deorbit'|'interface'|'aero'|'chute'|'transfer'|'circular'
export const stages:Record<Stage,string>={
 jump:'Dimensional jump',coast:'Transfer coast',insert:'Orbit insertion',approach:'Raising orbit',brake:'Braking burn',fall:'Free descent',powered:'Powered descent',touchdown:'Final approach',launch:'Liftoff',deorbit:'Deorbit burn',interface:'Entry coast',aero:'Atmospheric entry',chute:'Parachute descent',transfer:'Lunar transfer',circular:'Circularizing'
}
export function vectorOrder(acc:V,up:V,fallback?:V):Thrust{
 const amount=acc.length()
 const dir=amount<.001&&fallback?fallback.clone().normalize():acc.clone().normalize()
 return {dir,up,acc:amount}
}
export const point=(dir:V,up:V)=>({dir:dir.clone().normalize(),up,acc:0})
const lowGravity=(d:Instruments)=>isAdded(d.id)&&!d.b.atmos&&d.b.mu/d.b.r**2<1.5
// Haumea's equator extends 435 km above its poles. A circular orbit must
// clear the equator even when the ship is directly over a pole.
const orbitDatum=(d:Instruments)=>d.id==='haumea'?d.b.r:d.base
export class Guidance{
 stage:Stage='jump'
 status=''
 autoRate=1
 complete=''
 error=''
 elapsed=0
 arrakisSite:DistrictId='shield'
 tender?:Tender
 handover?:Handover
 cruise?:WarpCruise
 rendezvous?:GateApproach
 arrival?:ImperialArrival
 selene?:SeleneApproach
 transfer?:LunarTransfer
 returning?:EarthReturn|OrbitalReturn
 tour?:JovianTransfer
 solar?:SolarTransfer
 private launched=false
 private braking=false
 private landingBurn=false
 private flipUp?:V
 private flipped=false
 apsis?:ApsisTransfer
 plane?:PlaneTurn
 burnPlan?:BurnPlan
 private turns=0
 private insertionRadius=0
 private insertionDirection?:V
 private flightPlane?:V
 private retro?:RetroLaunch
 private radialLimit=0
 private deorbited=false
 tidalIgnition?:number
 private giantTarget=1200000
 private checks:number[]=[]
 constructor(public mode:Mission,public target:Id,public altitude:number,public inc?:number){}
 enter(s:Craft,d:Instruments,e:Ephemeris){
  this.elapsed=0
  if(this.selene){
   this.selene.enter(s,d,e)
   this.error=this.selene.error
   this.phase(this.selene.stage,this.selene.rate,this.selene.status)
   return
  }
  const solar=solarDestination(s.primary,this.target)
  if(this.mode==='orbit'||this.mode==='launch')this.retro=RetroLaunch.plan(d,this.altitude,this.inc)
  if(this.mode==='warp'){this.complete='Jump complete';return}
  if(gateMission(this.mode)){
   if(!isPort(this.target)||d.id!==this.target){this.error='Heighliner out of range.';return}
   const r=this.rendezvous=new GateApproach(this.target,s,d,e)
   this.error=r.error
   this.phase('approach',r.rate,r.status)
   return
  }
  if(this.mode==='return'||this.mode==='return-orbit'){
   this.returning=s.vehicle==='nuclear'||this.mode==='return-orbit'?new OrbitalReturn(s,d,e):new EarthReturn(s,d,e)
   this.error=this.returning.error
   this.stage='transfer'
  }else if(this.mode==='transfer'&&solar){
   this.solar=new SolarTransfer(s,d,e,solar,this.altitude)
   this.error=this.solar.error;this.stage='transfer'
  }else if(this.mode==='transfer'&&(galilean(s.primary)||s.primary==='jupiter'&&galilean(this.target))){
   this.tour=new JovianTransfer(s,d,e,this.target,this.altitude)
   this.error=this.tour.error;this.stage='transfer'
  }else if(this.mode==='transfer'){
   this.transfer=new LunarTransfer(s,e,this.altitude)
   this.error=this.transfer.error
   this.stage='transfer'
  }
  else if(this.mode==='launch'||this.mode==='orbit'&&(s.onGround||
   isImperial(d.id)&&isDuneVehicle(s.vehicle)&&d.alt<17500&&d.tangential<d.ve*.5)){
   this.stage='launch';this.launched=true
   this.insertionDirection=d.east.clone()
   s.releaseChutes();s.shieldOpen=false
  }
  else if((this.mode==='land'||this.mode==='entry')&&isDuneVehicle(s.vehicle)&&isImperial(d.id)){
   this.arrival=new ImperialArrival(d.id,this.arrakisSite)
   this.stage='brake'
   s.releaseChutes()
  }
  else if(this.mode==='land'&&!d.b.atmos){
   // An orbital descent avoids a long radial free fall with growing surface
   // drift and an impractically high terminal braking speed.
   if(d.id==='mercury'&&d.alt>20000&&d.tangential>d.ve*.7){
    // At Mercury's orbital speed, climbing back out requires the fuel
    // saved by cancelling ground speed close to the surface.
    this.altitude=8500
    this.insert(s,d)
   }else if(d.r-orbitDatum(d)>Math.max(300000,d.b.orbit*1.6)&&d.tangential>d.ve*.35){
    this.altitude=d.b.orbit
    this.insert(s,d)
   }else this.stage='brake'
  }
  else if(this.mode==='entry'||this.mode==='land'){
   this.stage=d.alt<d.b.atmos?'aero':'deorbit'
   this.deorbited=d.alt<d.b.atmos||d.alt<=d.b.atmos*1.05&&d.vr<-100
   if(d.id==='wasp12b'&&d.alt>d.b.atmos){
    const pass=entryWindow(s,e.time)
    if(!pass)this.error='No entry window within one orbit. Jump to the suggested Auto orbit or refuel.'
    else {
     this.tidalIgnition=e.time+pass.delay
     this.giantTarget=pass.depth
     if(pass.delay)this.stage='interface'
     this.deorbited=false
    }
   }else if(d.alt>d.b.r*.4)this.checks=[4.2,2.4,1.42,.85,.39,.16].map(k=>k*d.b.r).filter(h=>h<.9*d.alt)
  }else this.insert(s,d)
  if(this.error)return
  if((this.mode==='land'||this.mode==='entry')&&isGiant(d.id))s.gearDown=false
  if(this.mode!=='entry')s.shieldOpen=false
  this.status=this.solar?.label??stages[this.stage]
 }
 private insert(s:Craft,d:Instruments){
  this.stage='insert'
  if(this.retro)return
  const height=this.altitude+(orbitDatum(d)-d.base)
  if(Math.abs(height-d.alt)>2500&&d.height>15000&&d.tangential>d.ve*.35){
   this.apsis=new ApsisTransfer(height,s,d)
   this.error=this.apsis.error
  }
 }
 get label(){return this.status||stages[this.stage]}
 private phase(stage:Stage,rate:number,text=''){
  this.stage=stage;this.autoRate=rate;this.status=text||stages[stage]
 }
 direct(s:Craft,d:Instruments,e:Ephemeris,dt:number):Thrust{
  this.elapsed+=dt
  if(this.selene){
   const r=this.selene,order=r.direct(s,d,e,dt)
   this.phase(r.stage,r.rate,r.status)
   this.error=r.error
   return order
  }
  if(this.handover){
   const visit=this.handover
   if(s.primary!==this.target||s.onGround||d.alt<d.b.atmos||s.gearDown||s.shieldOpen||
      s.vehicle!==(visit.aboard?visit.to:visit.from))this.error='Crew transfer ended · Formation lost'
   else if(visit.step(dt))this.complete='Transfer complete · '+s.spec.name+' under your command'
   this.phase('coast',8,'Crew transfer · '+visit.phase)
   return {dir:s.forward,up:up(s.q),acc:0}
  }
  if(this.tender){
   const tug=this.tender
   if(s.primary!==this.target||s.onGround||d.alt<d.b.atmos||s.gearDown||s.shieldOpen)this.error='Tender released · Clearance lost'
   else if(tug.step(s,dt))this.complete='Transfer complete · Tanks full'
   this.phase('coast',8,'Supply tender · '+tug.phase+(tug.phase==='Refuelling'?' '+Math.floor(tug.transfer*100)+'%':''))
   return {dir:s.forward,up:up(s.q),acc:0}
  }
  if(this.cruise){
   const cruise=this.cruise,order=cruise.direct(s,d,e,dt)
   this.phase('coast',cruise.rate,cruise.status)
   this.complete=cruise.complete;this.error=cruise.error
   return order
  }
  if(this.rendezvous){
   const r=this.rendezvous,order=r.direct(s,d,e,dt)
   this.phase(r.leg==='coast'||r.leg==='window'?'coast':r.leg==='brake'||r.leg==='align'?'brake':r.leg==='close'?'approach':'transfer',r.rate,r.status)
   this.error=r.error
   return order
  }
  if(this.burnPlan){
   const plan=this.burnPlan,order=plan.direct(s,d,e.time,dt)
   this.phase(plan.phase==='burn'?'powered':'coast',plan.rate,plan.status)
   this.error=plan.error
   return order
  }
  if(this.solar){
   const solar=this.solar,order=solar.direct(s,d,e,dt)
   this.phase('transfer',solar.rate,solar.label)
   this.error=solar.error
   if(solar.captured){
    this.solar=undefined;this.elapsed=0;this.mode='orbit';this.phase('insert',10);this.insert(s,d)
   }
   return order
  }
  if(this.tour){
   const order=this.tour.direct(s,d,e,dt)
   this.phase('transfer',this.tour.rate,this.tour.label)
   this.error=this.tour.error
   if(this.tour.captured){
    this.tour=undefined;this.elapsed=0
    if(this.target==='jupiter')this.complete='Jupiter orbit established'
    else {this.mode='orbit';this.phase('insert',10);this.insert(s,d)}
   }
   return order
  }
  if(this.returning){
   const order=this.returning.direct(s,d,e,dt)
   this.phase('transfer',this.returning.rate,this.returning.label)
   this.error=this.returning.error
   if(this.returning instanceof OrbitalReturn){
    if(this.returning.captured){this.returning=undefined;this.elapsed=0;this.mode='orbit';this.phase('insert',10);this.insert(s,d)}
   }else if(this.returning.interface){
    this.mode='entry';this.deorbited=true;this.returning=undefined
    this.elapsed=0;this.phase('interface',20)
   }
   return order
  }
  if(this.transfer){
   const order=this.transfer.direct(s,d,e,dt)
   this.phase('transfer',this.transfer.rate,this.transfer.label)
   if(this.transfer.error)this.error=this.transfer.error
   if(this.transfer.captured){this.transfer=undefined;this.elapsed=0;this.mode='orbit';this.phase('insert',10);this.insert(s,d)}
   return order
  }
  if(d.id!==this.target){
   this.error='Left the target’s sphere of influence.'
   return point(s.forward,d.n)
  }
  if(this.arrival){
   const order=this.arrival.direct(s,d,e)
   this.phase(d.alt>d.b.atmos?'deorbit':'powered',this.arrival.rate,this.arrival.status)
   return order
  }
  if(this.mode==='entry'||this.mode==='land'&&d.b.atmos)return this.entry(s,d,e.time,dt)
  if(this.mode==='land'&&!this.apsis)return lowGravity(d)?this.smallLanding(s,d,e):this.land(s,d,dt)
  if(this.apsis){
   const route=this.apsis,order=route.direct(s,d,e,dt)
   this.phase(route.coasting?'coast':'approach',route.rate,route.status)
   if(route.error)this.error=route.error
   if(route.complete){
    this.insertionRadius=orbitDatum(d)+this.altitude;this.apsis=undefined;this.elapsed=0
    // At low periapsis the next burn can directly cancel surface speed.
    this.phase(this.mode==='land'?'brake':'insert',5)
   }
   return order
  }
  if(this.plane){
   const turn=this.plane,order=turn.direct(s,d,dt)
   this.phase(turn.burning?'insert':'coast',turn.rate,turn.status)
   this.error=turn.error
   if(turn.complete){
    this.plane=undefined;this.elapsed=0
    this.insertionDirection=undefined;this.flightPlane=undefined
    this.insertionRadius=orbitDatum(d)+this.altitude
    this.phase('circular',6)
   }
   return order
  }
  if(lowGravity(d)){
   const order=this.smallOrbit(s,d,e)
   if(order)return order
  }
  return this.orbit(s,d,dt)
 }
 // On a rubble pile a full-thrust vertical launch can leave the entire
 // sphere of influence before the vehicle turns. Scale the climb and the
 // terminal tolerances to the requested altitude and actual orbital speed.
 private smallOrbit(s:Craft,d:Instruments,e:Ephemeris):Thrust|undefined{
  if(this.retro){
   const arc=this.retro,acc=arc.direct(s,d,e)
   this.phase(arc.stage,arc.rate,arc.stage==='launch'?'Clear the terrain':'Retrograde orbit insertion')
   if(arc.complete)this.complete=d.b.name+' orbit established'
   this.error=arc.error
   return vectorOrder(acc,d.east.clone().negate())
  }
  const {n,vr,r,ve,b}=d,err=this.altitude-(r-orbitDatum(d))
  if(!this.flightPlane){
   const along=this.launched?d.east.clone().multiplyScalar(Math.sign(b.spin)):s.u
   this.flightPlane=cross(n,along).normalize()
   if(this.flightPlane.lengthSq()<.5)this.flightPlane.copy(cross(n,d.east))
   this.radialLimit=Math.max(.08,Math.min(300,.43*Math.sqrt(Math.abs(err)),Math.abs(err)/32))
  }
  const pro=cross(this.flightPlane,n).normalize()
  const actual=s.u.clone().addScaledVector(n,-vr)
  const change=pro.clone().multiplyScalar(ve).sub(actual)
  const accuracy=clamp(ve*.001,.00005,.075)
  if(Math.abs(err)<clamp(this.altitude*.002,.1,18)&&Math.abs(vr)<accuracy&&change.length()<accuracy){
   this.launched=false;this.insertionDirection=undefined
   return
  }
  // Delay pitchover while a polar launch is below Haumea's equator.
  const vertical=this.launched&&(d.id==='haumea'&&r<b.r||d.height<Math.min(80,this.altitude*.09))
  s.gearDown=this.launched&&d.height<Math.min(40,this.altitude*.2)
  if(this.launched&&err<=this.altitude*.28)this.launched=false
  this.phase(this.launched?'launch':Math.abs(err)>200?'insert':'circular',d.height<100?3:Math.abs(err)>20000?40:Math.abs(err)>1000?20:7)
  const goal=Math.sign(err)*Math.min(this.radialLimit,Math.abs(err)/10,Math.sqrt(Math.abs(err)*10))
  const radial=clamp((goal-vr)*.4,-12,12)
  const acc=e.gravity(d.id,s.p,s.u).negate().addScaledVector(n,radial-actual.lengthSq()/r)
  if(!vertical)acc.addScaledVector(change.clampLength(0,42),.38).addScaledVector(actual,.5*vr/r)
  if(this.elapsed>18000)this.error='Orbit controller timed out.'
  return vectorOrder(acc,d.east.clone().negate())
 }
 // Target the angular momentum of a point on the rotating surface. A
 // downward impulse starts descent even when free fall would take hours.
 // The time left after this impulse includes room to slew the ship upright.
 private smallLanding(s:Craft,d:Instruments,e:Ephemeris):Thrust{
  const {n,vr,r}=d,h=Math.max(0,d.height),up=d.east.clone().negate()
  s.gearDown=h<1600
  const drift=d.hor.clone().addScaledVector(d.spin,1-(1-h/r)**2)
  if(!this.braking){
   if(!this.radialLimit)this.radialLimit=Math.min(145,.47*Math.sqrt(h),h/30)
   const dv=drift.clone().negate().addScaledVector(n,Math.min(0,-this.radialLimit-vr))
   if(dv.length()>clamp(this.radialLimit*.015,.015,.25)&&this.elapsed<130){
    this.phase('brake',h<100?2:8,'Set descent velocity')
    return vectorOrder(dv.multiplyScalar(.75).clampLength(0,s.available*.93),up)
   }
   this.braking=true
  }
  const gravity=e.gravity(d.id,s.p,s.u),weight=-gravity.dot(n)-d.tangential**2/r
  // v² = 2 a h. Hold back thrust for local weight, tilt and the
  // transition to final approach. A loaded LM cannot brake at 8 m/s².
  const braking=clamp(s.available*.62-d.gravity,.025,8)
  const fast=Math.sqrt(2*braking*h),slow=h/11
  const target=-.48-Math.min(fast,slow)
  const feed=-vr*(fast<slow?braking/fast:1/11)
  const force=clamp(weight+feed+(target-vr)*.8,0,s.available*.84)
  // Avoid a full lateral slew for a few cm/s of drift just before the
  // braking burn. The low-thrust lander needs this time to remain upright.
  if(!force&&(h>800||braking<8)&&drift.length()<.4){
   this.phase('fall',h>18000?50:20)
   return point(n,up)
  }
  this.phase(h<80?'touchdown':'powered',h<70?1:h<500?5:h<12000?16:40)
  const lateral=gravity.clone().addScaledVector(n,-gravity.dot(n)).negate().addScaledVector(drift,-.31)
  if(h<25)lateral.clampLength(0,.27*force)
  if(lateral.length()<.002&&!force)return point(n,up)
  return vectorOrder(lateral.addScaledVector(n,force),up)
 }
 // A dense atmosphere makes the shallow, high-thrust airless ascent
 // expensive. Climb under a dynamic pressure target, pitch over in thin
 // air, then coast to the chosen apoapsis before the circularization burn.
 private ascent(s:Craft,d:Instruments,dt:number):Thrust{
  const {n,vr,r,b,tangential:vt,alt,height}=d
  const weight=localWeight(d),cap=s.available
  const lead=Math.max(0,d.ve-vt)/(2*Math.max(cap,1))
  if(alt>this.altitude*.73&&vr<=Math.max(2,weight*lead)){
   this.launched=false;this.insertionDirection=undefined
   return this.orbit(s,d,dt)
  }
  const pro=tangent(this.insertionDirection!,n)
  s.gearDown=!d.water&&height<60
  const target=b.r+this.altitude
  // Twice the deficit in specific energy for zero radial speed at target
  // if angular momentum is conserved. Recompute after each finite step.
  const k=1-(r/target)**2
  const deficit=2*b.mu*(1/r-1/target)-vr*vr-vt*vt*k
  this.phase('launch',height<1200?3:height<4000?8:27,alt<42000?'Atmospheric ascent':deficit<1?'Coast to apoapsis':'Pitch to orbit')
  if(deficit<=0)return point(pro,n)
  const titan=d.id==='titan'
  const maxQ=titan?clamp(s.mass*weight/11,3600,11000):27000
  const climb=Math.min(1500,Math.sqrt(2*maxQ/Math.max(1e-8,d.air.density)),Math.sqrt(Math.max(0,.4*d.gravity*(target-r))))
  const drag=d.pressure*(titan?8.8:12)/s.mass*clamp(vr/Math.max(1,d.airspeed))
  const radial=clamp(weight+(climb-vr)*.21+drag,-.8*cap,cap)
  const turn=titan?smooth(alt,141000,170000):d.id==='mars'?smooth(alt,36000,49000):smooth(alt,42000,56000)
  const lateral=Math.sqrt(Math.max(0,cap**2-radial**2))*turn
  const gain=clamp(deficit/(Math.max(1,2*(vr*radial+vt*lateral*k))*.33))
  return vectorOrder(n.clone().multiplyScalar(gain*radial).addScaledVector(pro,gain*lateral),pro.clone().negate(),pro)
 }
 // In vacuum, pitch over as soon as the landing site is clear. Build
 // orbital speed along a low arc, then coast to the requested altitude.
 private mercuryAscent(s:Craft,d:Instruments):Thrust{
  const {n,vr,height,ve,tangential}=d
  const pro=tangent(this.insertionDirection!,n)
  s.gearDown=height<70
  this.phase('launch',height<300?3:12)
  if(height<150)return vectorOrder(n.clone().multiplyScalar(s.available*.94),pro.clone().negate())
  const deficit=ve-tangential
  if(deficit<35){
   this.launched=false;this.insertionDirection=undefined
   this.apsis=new ApsisTransfer(this.altitude,s,d)
   this.error=this.apsis.error
   return point(pro,n)
  }
  const cap=s.available*.97,climb=clamp(.25*deficit,0,124)
  const radial=clamp(localWeight(d)+.21*(climb-vr),-.81*cap,.81*cap)
  const lateral=Math.sqrt(cap**2-radial**2)
  return vectorOrder(n.clone().multiplyScalar(radial).addScaledVector(pro,lateral),pro.clone().negate())
 }
 private orbit(s:Craft,d:Instruments,dt:number):Thrust{
  if(this.launched&&d.b.atmos>0&&d.id!=='pluto'&&d.id!=='triton')return this.ascent(s,d,dt)
  if(this.launched&&d.id==='mercury')return this.mercuryAscent(s,d)
  const {n,vr,ve,tangential,r,b,alt}=d,err=this.insertionRadius?this.insertionRadius-r:this.altitude-(r-orbitDatum(d)),dv=ve-tangential
  const pro=this.insertionDirection?tangent(this.insertionDirection,n):d.pro
  if(this.launched&&d.height<1200){
   this.phase('launch',3)
   s.gearDown=d.height<70
   return vectorOrder(n.clone().multiplyScalar(s.available*.9).addScaledVector(pro,6*smooth(d.height,25,1200)),pro.clone().negate())
  }
  s.gearDown=false
  if(this.launched&&alt>=this.altitude*.72)this.launched=false
  const weight=localWeight(d)
  const tolerance=d.id==='mercury'?.05:.4
  if(Math.abs(err)<120&&Math.abs(vr)<tolerance&&Math.abs(dv)<tolerance){
   if(this.inc!=null&&Math.abs(inclination(d)/RAD-this.inc)>(d.id==='jupiter'?.09:.035)){
    if(this.turns++>=3)this.error='Orbit reached with a residual inclination error.'
    else {
     this.plane=new PlaneTurn(this.inc*RAD,s,d)
     this.error=this.plane.error
     this.phase('coast',3,'Plan plane change')
    }
   }else this.complete=B[this.target].name+' orbit established'
   return point(pro,n)
  }
  if(isCarrier(s.vehicle)){
   // A carrier takes tens of seconds to reverse thrust. Settle the
   // orbital radius on a longer timescale to avoid chasing each crossing.
   const radial=weight+(clamp(err/145,-450,450)-vr)*.022
   const lateral=dv*.025+.5*vr*tangential/r
   this.phase(Math.abs(err)>2000?'insert':'circular',Math.abs(err)>30000?48:20)
   if(this.elapsed>18000)this.error='Orbit controller timed out.'
   return vectorOrder(n.clone().multiplyScalar(radial).addScaledVector(pro,lateral),this.turns?d.normal:n,pro)
  }
  const cap=clamp(s.available-weight,1,35)
  let wantVR=Math.sign(err)*Math.min(Math.sqrt(Math.abs(err)*cap*.87),Math.abs(err)*.043,Math.max(400,ve*.16))
  if(!this.launched&&Math.abs(err)<120)wantVR=0
  if(this.launched)wantVR=clamp(wantVR,60,Math.min(460,Math.sqrt(Math.abs(err)*cap*.7)))
  const accelR=weight+(wantVR-vr)*clamp(34/(Math.abs(wantVR-vr)+1),.065,.6)
  const accelT=dv*clamp(27/(Math.abs(dv)+1),.026,.62)+.5*vr*tangential/r
  const acc=n.clone().multiplyScalar(accelR).addScaledVector(pro,accelT)
  if(this.launched){
   const radial=clamp(accelR,-s.available,s.available*.97)
   acc.copy(n).multiplyScalar(radial).addScaledVector(pro,clamp(accelT,0,Math.sqrt(Math.max(0,s.available**2-radial**2))))
  }
  this.phase(this.launched?'launch':Math.abs(err)>2000?'insert':'circular',Math.abs(err)>80000?36:Math.abs(err)>5000?18:9)
  if(this.elapsed>18000)this.error='Orbit controller timed out.'
  return vectorOrder(acc,this.turns?d.normal:n,pro)
 }
 private land(s:Craft,d:Instruments,dt:number):Thrust{
  const {n,vr,height:h,horizontal:vh,hor,gravity}=d
  const up=d.east.clone().negate()
  s.gearDown=h<4500
  const room=Math.max(.2,s.available-gravity)
  if(!this.braking&&vh>1.3){
   this.phase('brake',vh>60?10:4,'Cancel ground speed')
   // Cancel angular momentum before a ballistic fall, allowing gravity to lower the orbit.
   const radial=clamp((-.17*Math.sqrt(2*gravity*Math.max(0,h))-vr)*.15+localWeight(d),0,s.available*.85)
   const lateral=Math.min(Math.sqrt(Math.max(0,s.available**2-radial**2))*.97,vh/Math.max(.6,dt))
   const brake=hor.clone().normalize().multiplyScalar(-lateral).addScaledVector(n,radial)
   return vectorOrder(brake,n)
  }
  this.braking=true
  const stop=vr<0?vr*vr/(2*room):0
  const buffer=clamp(-vr*3,50,4500)
  if(h>stop*1.52+buffer+1500&&!this.landingBurn){
   this.phase('fall',h>38000?45:h>8000?20:8)
   return point(n,up)
  }
  this.landingBurn=true
  this.phase(h<80?'touchdown':'powered',h<30?1:h<200?2:h<1000?4:7)
  return this.finalBurn(s,d)
 }
 private finalBurn(s:Craft,d:Instruments){
  const h=Math.max(0,d.height)
  const a=clamp((s.available-d.gravity)*.64,1,20)
  const ramp=-Math.expm1(-h/160)
  const desired=-Math.sqrt(.83**2+2*a*(h-160*ramp))
  const feed=a*ramp
  const descent=d.vr-d.surfaceRate
  const force=clamp(localWeight(d)+feed+(desired-descent)*clamp(6/(Math.abs(descent)+.01),.24,2.1),0,s.available)
  const fix=d.hor.clone().multiplyScalar(-.85).clampLength(0,Math.min(2.4,.33*force))
  return vectorOrder(d.n.clone().multiplyScalar(force).add(fix),d.east.clone().negate(),d.n)
 }
 private starshipEntry(s:Craft,d:Instruments):Thrust{
  const {height,alt,b,vr,n}=d
  if(alt>b.atmos){
   this.phase('interface',alt>b.atmos*1.2?clamp(alt*.00004,150,24000):35)
   return bellyAttitude(d)
  }
  // Start the flip in time to slew through a right angle, absorb the
  // additional fall during that slew and brake against local gravity.
  const turn=Math.PI/(2*s.spec.slew)+.6
  const down=Math.max(0,-vr),room=Math.max(.5,s.available-d.gravity)
  const stop=(down+d.gravity*turn)**2/(1.3*room)
  if(!this.landingBurn&&vr<0&&height<down*turn+.5*d.gravity*turn**2+stop+120){
   this.landingBurn=true
   this.flipUp=tangent(s.forward,n).negate()
  }
  if(!this.landingBurn){
   this.phase('aero',d.heat>2e4?10:height>15000?24:height>2500?12:4,'Belly-first descent')
   return bellyAttitude(d)
  }
  s.gearDown=!d.water
  // Latch the completed flip. Lateral corrections may tilt the ship
  // again during braking without calling for another engine cut.
  if(!this.flipped&&s.forward.dot(n)<.995){
   this.phase('powered',2,'Landing flip')
   return point(n,this.flipUp!)
  }
  this.flipped=true
  this.phase('touchdown',height>100?4:1,'Propulsive landing')
  const order=this.finalBurn(s,d)
  order.up=this.flipUp!
  return order
 }
 private entry(s:Craft,d:Instruments,time:number,dt:number):Thrust{
  const j=isGiant(d.id)
  const {n,vr,ve,tangential,b,alt,r}=d
  if(alt<b.atmos)this.deorbited=true
  else if(this.deorbited&&alt<this.checks[0]&&vr<0){
   this.checks.shift()
   this.deorbited=false
  }
  const retro=d.flow.clone().normalize().negate()
  if(this.tidalIgnition!=null){
   const wait=this.tidalIgnition-time
   if(wait>1e-5&&alt>b.atmos){
    this.phase('interface',clamp(wait*.75,6,1800),'Entry window in '+Math.ceil(wait/60)+' min')
    return point(d.pro.clone().negate(),n)
   }
   this.tidalIgnition=undefined
  }
  // A tenuous nitrogen atmosphere cannot deploy a parachute. Brake
  // under power, allowing the same air model to supply any residual drag.
  if((d.id==='pluto'||d.id==='triton')&&alt<b.atmos)return this.land(s,d,dt)
  if(d.id==='mars'&&(this.landingBurn||d.height<19500&&d.vr<0)){
   this.landingBurn=true
   s.shieldOpen=false
   return this.land(s,d,dt)
  }
  if(!this.deorbited){
   const lim=j?this.giantTarget:18000
   const el=elements(b,s.p,s.u)
   const peri=radius(b,el.periDir)-lim
   const target=apsisSpeed(b,r,vr,n,peri,el.periDir)
   const diff=tangential-target
   if(diff>s.deltaV&&diff>10){this.error='Insufficient propellant. Jump into a lower parking orbit first.';return point(retro,n)}
   if(diff>.25){
    this.phase('deorbit',6)
    return {dir:d.pro.clone().negate(),up:n,acc:Math.min(s.available,diff/dt)}
   }
   this.deorbited=true
  }
  if(s.vehicle==='starship'){
   s.shieldOpen=false
   if(alt>=b.atmos&&alt<Math.max(1.6*b.r,2*b.atmos))prepareStarshipEntry(s,d)
   return this.starshipEntry(s,d)
  }
  s.shieldOpen=d.mach>1.2||d.air.density<1e-5
  if(alt>b.atmos){
   this.phase('interface',alt>b.atmos*1.2?clamp(alt*.00004,150,24000):35)
   return point(retro,n)
  }
  if(j&&d.air.pressure>=1.8e6){
   // Cut the fabric canopy before the high-temperature deep sounding.
   // Preserve the smaller ballistic cross-section of the pressure hull.
   if(s.chuteStage)s.releaseChutes()
   s.shieldOpen=false
   this.phase('aero',d.air.pressure<4e6?90:d.air.pressure<1.6e7?185:340,'Deep sounding · '+(d.air.pressure/100000).toFixed(0)+' bar')
   return point(retro,d.east.clone().negate())
  }
  const deploy=j?d.mach<.95&&d.pressure<80000:d.id==='lhs1140b'?d.mach<.94&&d.height<9200&&d.pressure<29000:d.airspeed<205&&d.height<9200&&d.pressure<24000
  if(!this.landingBurn&&deploy&&d.air.density>.001)s.deployChutes()
  if(!j&&s.chutesSpent&&!this.landingBurn&&vr<0){
   // After an early cutaway the computer has only the main engines.
   const stop=vr*vr/(2*Math.max(1,s.available-d.gravity))
   if(d.height<Math.max(800,stop*1.9+450)&&d.mach<1.5)this.landingBurn=true
  }
  if(s.chuteStage){
   s.shieldOpen=false
   if(!j&&d.height<600)s.gearDown=!d.water
   if(!j&&(d.height<Math.max(35,vr*vr/Math.max(4,2*(s.available-d.gravity))+22)||this.landingBurn)){
    s.releaseChutes();this.landingBurn=true
    this.phase('touchdown',1); return this.finalBurn(s,d)
   }
   this.phase('chute',j?Math.max(18,Math.min(100,-vr*.55)):d.height>600?25:d.height>160?10:3)
   return point(retro,d.east.clone().negate())
  }
  if(this.landingBurn){
   s.gearDown=!d.water
   this.phase('touchdown',d.height>100?4:1)
   return this.finalBurn(s,d)
  }
  this.phase('aero',j?(d.pressure>100?4:16):d.heat>2e4?10:18,d.air.layer)
  return point(retro,n)
 }
}
