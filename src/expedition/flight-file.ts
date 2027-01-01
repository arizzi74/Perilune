import {validOdyssey} from '../odyssey/state'
import {validDeep,deepName,deepPosition,isContact} from './deep/model'
import {contactProgress,contactSweep,responseDelay,shipClearance} from './deep/encounter'
import {v} from '../sim/math'
// A file is a single inactive checkpoint. Loading it into a scratch flight
// validates the destination, vehicle and state before any live flight changes.
// It never contains voice data, preferences, a pilot journal or other saves.
import {Flight,type Snapshot} from '../sim/flight'
import type {Craft} from '../sim/ship'
import {integratedIds,availableDestination,isGiant,type Id,type Key} from '../sim/catalog'
import {B} from '../sim/world'
import {validDrive} from '../sim/drive'
import {vehicleIds,vehicles,ascentStage,isCarrier} from '../sim/vehicles'
import {liftValid} from '../imperium/lift'
import {districts} from '../imperium/districts'
import {isImperial,worldOf} from '../imperium/orbits'
import {readLinks,isPort} from '../sim/heighliner'
import {ensureGalaxyBody} from './galaxy/install'
import {copyStation} from './fleet/orbit'
import {copySortie,copyDescent} from './fleet/sortie'
import {copyRescue,copyManifest} from './fleet/rescue'
import {systemsList,type Habitat} from './survival'
import {readProgress,type Progress} from './missions/tracker'
import {planFor} from './missions/plans'

type Ship=Pick<Snapshot,'p'|'u'|'omega'|'q'|'body'>
export type Checkpoint={state:Snapshot,site?:Flight['surfacePoint'],mission?:Progress}
export type FlightPreview=Checkpoint&{location:string,phase:string,vehicle:string,at:number,alt:number,propellant:number,plan?:string}
export const maxFlightFile=128*1024
const format='Perilune flight',version=1
const within=(n:unknown,lo:number,hi:number)=>typeof n==='number'&&Number.isFinite(n)&&n>=lo&&n<=hi
const seconds=(x:unknown)=>within(x,-1e13,1e13)
const unit=(x:unknown)=>within(x,0,1.000001)
const tuple=(x:unknown,n:number,lim=1e24):x is number[]=>Array.isArray(x)&&x.length===n&&x.every(k=>within(k,-lim,lim))
const rotation=(q:number[])=>tuple(q,4,1.001)&&Math.abs(1-Math.hypot(...q))<.001
const idOk=(id:unknown):id is Id=>typeof id==='string'&&(availableDestination(id)||ensureGalaxyBody(id))
const bodyOk=(id:unknown):id is Key=>id==='sun'||idOk(id)
const scenarioOk=(id:unknown)=>{
 if(id==='earth-entry'||id==='jupiter-entry'||idOk(id))return true
 if(typeof id!=='string'||!id.endsWith('-storm'))return false
 const world=id.slice(0,-6)
 return idOk(world)&&isGiant(world)
}
// JSON and local checkpoints use exactly the same schema. Shape checks run
// before unpacking a craft. Arrays, nested objects and primitive values are
// bounded even when older optional equipment is absent.
function plain(x:unknown,level=0):boolean{
 if(level>9)return false
 if(typeof x==='number')return within(x,-1e29,1e29)
 if(typeof x==='boolean'||x===undefined)return true
 if(typeof x==='string')return x.length<=160
 if(Array.isArray(x))return x.length<=32&&x.every(v=>plain(v,level+1))
 if(!x||typeof x!=='object'||Object.getPrototypeOf(x)!==Object.prototype)return false
 const entries=Object.entries(x)
 return entries.length<=50&&entries.every(([name,val])=>/^[A-Za-z][A-Za-z0-9]{0,30}$/.test(name)&&!Object.hasOwn(Object.prototype,name)&&name!=='prototype'&&(level===1&&name==='linerLinks'&&val!==undefined?!!readLinks(val):plain(val,level+1)))
}
function fields(x:unknown,list:string){
 if(x===null||typeof x!=='object'||Array.isArray(x))return false
 const allowed=new Set(list.split(' '))
 return Object.keys(x).every(k=>allowed.has(k))
}
function cabin(h:Habitat){
 const numbers=['pressure','co2','temp','battery','capacity','oxygen','supply','parts','storm','exposure','danger','age','next','count','alarms','energyRate','oxygenRate','crew'] as const
 return fields(h,'enabled health lowPower isolated shelter lastAlarm '+numbers.join(' '))&&
  numbers.every(k=>within(h[k],-1e18,1e18))&&[h.enabled,h.lowPower,h.isolated,h.shelter].every(b=>typeof b==='boolean')&&
  typeof h.lastAlarm==='string'&&tuple(h.health,systemsList.length)&&h.health.every(unit)&&Number.isInteger(h.crew)&&within(h.crew,1,12)&&
  h.capacity>0&&h.supply>0&&within(h.oxygen,0,h.supply+.01)&&within(h.battery,0,h.capacity+.01)
}
const controls=['hold','free','prograde','retrograde','target','radial','normal','antinormal','nadir']
const keyList='body p q u omega'
const numeric=['prop','payloadDelta','offloaded','burn','throttle','peakHeat','heat','skin','ablation','load','peakG','chute','chuteStage','pilotTime','windPhase','gear','shield','impulse'] as const
function validShip(s:Ship){
 if(!tuple(s.p,3)||!tuple(s.u,3,1e10)||!tuple(s.omega,3,1000)||!rotation(s.q)||Math.hypot(...s.p)<1)return false
 const b=s.body
 if(!fields(b,'primary vehicle deep control destroyed services station rescue rescued sortie descent onGround shieldOpen gearDown chutesSpent driveHeat fieldLevel fieldSpeed '+numeric.join(' ')))return false
 if(!vehicleIds.includes(b.vehicle)||!bodyOk(b.primary)||!controls.includes(b.control)||b.destroyed!==''||
    !numeric.every(k=>Number.isFinite(b[k]))||![b.onGround,b.shieldOpen,b.gearDown,b.chutesSpent].every(k=>typeof k==='boolean'))return false
 if(b.fieldLevel!==undefined&&!validDrive(b.vehicle,b.fieldLevel)||b.fieldSpeed!==undefined&&b.fieldSpeed!==0)return false
 const spec=b.vehicle==='eagle'&&b.descent?ascentStage:vehicles[b.vehicle]
 if(!within(b.prop,0,spec.propellant)||!within(b.payloadDelta,1-spec.dry,5e8)||![b.shield,b.gear,b.chute,b.throttle,b.burn].every(unit)||
    ![0,1,2].includes(b.chuteStage)||b.driveHeat!==undefined&&!unit(b.driveHeat)||b.services!==undefined&&!cabin(b.services))return false
 if(b.deep!==undefined&&(!fields(b.deep,'id eye focus light gain local look entered pulse answer passed approach')||
    !validDeep(b.deep)||b.primary!=='sun'||!deepPosition(b.deep).equals(v(...s.p))||b.onGround||b.deep.approach||b.station||b.rescue))return false
 if(b.station!==undefined&&(!fields(b.station,'id p u q docked assist cargo supply repaired assembled')||!copyStation(b.station)))return false
 if(b.rescue!==undefined&&(!fields(b.rescue,'status p u jets prop crew')||!copyRescue(b.rescue)))return false
 if(b.rescued!==undefined&&(!fields(b.rescued,'vehicle crew eva epoch abandoned')||!copyManifest(b.rescued)))return false
 if(b.sortie!==undefined&&(!fields(b.sortie,'phase epoch radial normal radius propellant transfer')||!copySortie(b.sortie)))return false
 if(b.descent!==undefined&&(!fields(b.descent,'world p q epoch')||!copyDescent(b.descent)||!bodyOk(b.descent.world)||!rotation(b.descent.q)))return false
 return true
}
function safeDeepCoast(ship:Craft|undefined,time:number){
 const d=ship?.deep
 if(!ship||!d)return true
 if(d.entered!==undefined&&!within(d.entered,-1e13,time+.01))return false
 if(!isContact(d.id))return true
 if(d.pulse!==undefined&&!within(d.pulse,-1e13,time+.01)||
    d.answer!==undefined&&!within(d.answer,-1e13,time+responseDelay+.01)||
    d.passed&&contactProgress(d,time+.01)<1)return false
 return contactSweep(d.local,d.local,shipClearance(ship))!=='collision'
}
function positions(e:Snapshot['ephemeris']){
 if(!fields(e,'time states')||!seconds(e.time)||!Array.isArray(e.states)||e.states.length!==integratedIds.length+1)return false
 const states=e.states
 for(let i=0;i<states.length;i++){
  const p=states[i]
  if(!tuple(p,6,1e17)||Math.hypot(...p.slice(3))>1e8)return false
  for(let j=0;j<i;j++){
   const q=states[j]
   if(Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])<1000)return false
  }
 }
 return true
}
function surface(site:Checkpoint['site']){
 if(site===undefined)return true
 return fields(site,'id lat lon epoch')&&idOk(site.id)&&within(site.lat,-90,90)&&within(site.lon,-180,180)&&
   (site.epoch===undefined||within(site.epoch,0,1e9))
}
export function reviewCheckpoint(input:Checkpoint):FlightPreview|undefined{
 try{
  const {state:s,site}=input
  if(!plain({state:s,site,mission:input.mission})||!fields(s,keyList+' ephemeris carrier docked berthedViper viperRail scenario target began shipTime clockLag linerLinks linerTarget arrakisSite squall freight odyssey seleneLander')||
   s.seleneLander!==undefined&&(s.seleneLander!==true||s.body.vehicle!=='pl01')||
   s.odyssey!==undefined&&!validOdyssey(s.odyssey,s.ephemeris.time)||
   s.linerTarget!==undefined&&(!isPort(s.linerTarget)||s.linerTarget!==s.target)||
   s.freight!==undefined&&(!fields(s.freight,'at rising')||!liftValid(s.freight)||!s.body.onGround||s.body.primary!=='ix')||
   s.arrakisSite!==undefined&&!districts.some(place=>place.id===s.arrakisSite)||
   s.squall!==undefined&&(!fields(s.squall,'at origin')||!within(s.squall.at,0,1e13)||!s.body.onGround||
    !isImperial(s.body.primary)||worldOf(s.body.primary).biome!=='desert'||
    !districts.some(place=>place.id===s.squall!.origin&&(s.body.primary==='arrakis'||place.x===0)))||
   !positions(s.ephemeris)||!seconds(s.began)||s.began>s.ephemeris.time+.01||!seconds(s.shipTime??0)||!seconds(s.clockLag??0)||
   !scenarioOk(s.scenario)||!idOk(s.target)||!validShip(s)||s.body.throttle!==0||s.body.burn>.001||!surface(site))return
  for(const other of [s.docked,s.carrier,s.berthedViper])if(other!==undefined&&(!fields(other,keyList)||!validShip(other)))return
  const fighterSortie=s.body.vehicle==='viper'&&s.carrier?.body.vehicle==='galactica'
  if(s.carrier&&(!isCarrier(s.carrier.body.vehicle)||s.body.vehicle==='viper'&&!fighterSortie))return
  if(s.docked&&(s.docked.body.vehicle!=='pl01'||!fighterSortie&&(s.carrier||!isCarrier(s.body.vehicle))))return
  if(s.berthedViper&&(s.berthedViper.body.vehicle!=='viper'||s.body.vehicle==='viper'||
    s.body.vehicle!=='galactica'&&s.carrier?.body.vehicle!=='galactica'))return
  const mission=readProgress(input.mission)
  if(input.mission!==undefined&&!mission)return
  const trial=new Flight()
  if(!trial.resumeSnapshot(s)||!Number.isFinite(trial.d.alt+trial.s.dryMass+trial.s.mass+trial.distance)||!B[trial.target])return
  if(!safeDeepCoast(trial.s,trial.time)||!safeDeepCoast(trial.carrier,trial.time))return
  const plan=planFor(mission?.id)
  // Only a parked local craft has a recoverable port frame. Never attach
  // an on-foot mission to an ordinary orbit or another landing site.
  if(plan?.port&&(!trial.port?.landed||trial.port.id!==plan.port))return
  if(plan?.passage&&(trial.s.vehicle!=='ornithopter'||trial.scenario!==plan.passage.from||
    trial.s.primary!==plan.passage.from&&trial.s.primary!==plan.passage.to))return
  return {state:trial.snapshot(),site,mission,location:trial.s.deep?deepName(trial.s.deep.id):trial.interstellar?'Interstellar space':trial.d.b.name,phase:trial.phase,vehicle:trial.s.spec.name,at:trial.elapsed,alt:trial.d.alt,
   propellant:trial.s.prop/trial.s.spec.propellant,plan:plan&&mission?plan.title+' · '+mission.stamps.length+' / '+plan.steps.length:undefined}
 }catch{return}
}
export function writeFlightFile({state,site,mission}:Checkpoint){
 return JSON.stringify({format,version,state,site,mission},null,2)
}
export function readFlightFile(raw:string){
 if(raw.length>maxFlightFile)return
 try{
  const file=JSON.parse(raw)
  if(!fields(file,'format version state site mission')||file.format!==format||file.version!==version)return
  return reviewCheckpoint(file)
 }catch{return}
}
