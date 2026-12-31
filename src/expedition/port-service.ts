import type {Flight} from '../sim/flight'
import {Guidance} from '../sim/guidance'
import {Handover,handoverClearance} from '../sim/handover'
import {vehicles,isCarrier,type VehicleId} from '../sim/vehicles'
import {isPort,linerFrame} from '../sim/heighliner'
import type {Id} from '../sim/world'
import {steadyOrbit} from './roam'
import {avionicsDown,serviceShip} from './survival'

export function served(id:string){
 return isPort(id)||id==='moon'||id==='io'||id==='europa'||id==='ganymede'||id==='callisto'||id==='titan'||
  id==='triton'||id==='enceladus'||id==='phobos'||id==='deimos'
}
export const transfers:readonly VehicleId[]=['asterion','enterprise','pl01','starship','ornithopter','ixian','lighter']
function constraints(f:Flight,boarding?:VehicleId){
 const {s,d}=f,id=s.primary
 if(s.destroyed||f.plunge||f.tesseract||f.jump)return 'Supply operations need a ship in normal flight.'
 if(f.ap||s.throttle||s.burn>.001||f.axes.lengthSq()||f.translation.lengthSq()||s.omega.length()>.01)
  return 'Cut thrust and disengage guidance before service.'
 if(s.station||s.sortie||s.rescue||s.rescued?.abandoned||f.carrier)return 'Finish the formation flight or use the station’s own service port.'
 if(f.liners.pilot||f.inLiner)return 'Clear the tunnel before arranging service.'
 if(s.onGround){
  if(boarding)return 'Launch into orbit to change ship.'
  if(!f.port?.landed||f.port.offPad||f.port.lift)return 'Pad service is available at marked spaceports.'
  return ''
 }
 if(f.port||s.deep||!served(id))return boarding?'Transfer at a Heighliner world or a serviced moon.':'No local fuel service. Call at a network world or a serviced moon.'
 if(avionicsDown(s))return 'Repair the avionics before a service rendezvous.'
 const clearance=boarding?handoverClearance(s.vehicle,boarding):0
 if(!steadyOrbit(f,clearance)||d.alt+clearance>Math.min(.6*d.b.soi,d.b.r*25))return 'Establish a stable local orbit for rendezvous.'
 if(isPort(id)&&s.p.distanceTo(linerFrame(id,f.time).p)<16000+s.spec.length+clearance)return 'Move farther from the Heighliner for orbital service.'
 if(s.chuteStage)return 'Release the parachute first.'
 if(boarding)return ''
 if(s.prop>=s.spec.propellant-.001)return 'Propellant tanks are full.'
 return ''
}
export function supplyLimit(f:Flight){return constraints(f)}
export function handoverLimit(f:Flight,id:VehicleId){
 if(!transfers.includes(id))return 'Ship unavailable for rendezvous.'
 if(f.s.vehicle===id)return 'You are already flying this ship.'
 if(isCarrier(f.s.vehicle)||f.hasBerthedShip)return 'Use the carrier’s lander to leave this ship.'
 if(f.lap||f.s.fieldSpeed||f.s.services?.danger)return 'Clear time-lapse, warp and any crew emergency first.'
 return constraints(f,id)
}
export function handover(f:Flight,id:VehicleId){
 const why=handoverLimit(f,id)
 if(why)return f.note(why,'warn')
 const s=f.s,g=new Guidance('orbit',s.primary as Id,f.d.alt)
 g.handover=new Handover(s,id)
 g.status='Crew transfer · Approach';g.stage='coast';g.autoRate=8
 f.cancel(true)
 s.gearDown=false;s.shieldOpen=false
 f.guidance=g;f.paused=false;f.result=''
 return f.note(vehicles[id].name+' inbound · Hold formation','good')
}
export function supply(f:Flight){
 const why=supplyLimit(f),{s}=f
 if(why)return f.note(why,'warn')
 if(s.onGround){
  s.prop=s.spec.propellant;s.ablation=0;s.chutesSpent=false
  serviceShip(s)
  return f.note('Spaceport service · Tanks filled and hull serviced','good')
 }
 return f.beginSupply()
}
