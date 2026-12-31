import type {Flight,Course,Propulsion} from './flight'
import type {Mission} from './guidance'
import {isPort,linerRadius,type PortId} from './heighliner'
import {canTransfer,galilean} from './jovian'
import {lunarDepartureCeiling} from './lunar'
import {solarRoute} from './solar-transfer'
import {elements} from './orbit'
import {gateMission} from './liner-approach'
import {B,type Id,type Key,circular,isCompact,exotic,luminous,orbitHeight,isGiant,canLand,parentOf,regionOf} from './world'
import {canLandVehicle} from './vehicles'
import {warpConstraint,warpLevel} from './warp-pilot'
import {avionicsDown} from '../expedition/survival'

export const propulsionNames={conventional:'Conventional',warp:'Warp',jump:'Jump',heighliner:'Heighliner'} as const
export const methods=Object.keys(propulsionNames) as Propulsion[]
export const isMethod=(value:unknown):value is Propulsion=>typeof value==='string'&&Object.hasOwn(propulsionNames,value)
export const foldingOrbit=(target:Id)=>exotic(target)&&(isCompact(target)||luminous(target))
export const lunarRoute=(f:Flight,target:Id)=>!f.s.deep&&f.s.primary==='moon'&&target==='earth'
export const viaEarth=(f:Flight,target:Id)=>!f.s.deep&&f.s.primary==='moon'&&solarRoute('earth',target)
export const viaJupiter=(f:Flight,target:Id)=>!f.s.deep&&galilean(f.s.primary)&&solarRoute('jupiter',target)
// A Galilean departure targets perijove. Establish the same circular
// parking orbit as the Jupiter preset before a heliocentric injection.
export const jovianParkingKm=144000
export function parkAtJupiter(f:Flight,target:Id){
 if(f.s.primary!=='jupiter'||!solarRoute('jupiter',target))return false
 const orbit=elements(B.jupiter,f.s.p,f.s.u)
 return orbit.e<1&&orbit.pe>B.jupiter.atmos+5000&&(orbit.e>.08||orbit.period>95000)
}
export function defaultMethod(f:Flight,id:Id,mode:Mission):Propulsion{
 if(mode==='transfer'||mode==='return'||mode==='return-orbit'||mode==='launch')return 'conventional'
 if(mode==='gate-jump'||mode==='warp'||f.s.deep||foldingOrbit(id))return 'jump'
 if(f.s.primary===id)return 'conventional'
 if(f.liners.pilot&&networkPort(id)&&!gateMission(mode))return 'heighliner'
 return 'jump'
}
export function gateway(id:Id){
 if(isPort(id))return id
 if(!exotic(id)){
  const parent=parentOf(id)
  if(isPort(parent))return parent
 }
}
// A world without a local ship can use a parent station only when both
// ends of the connection are backed by real powered transfer guidance.
export function networkPort(id:Key):PortId|undefined{
 if(id==='moon')return isPort('moon')?'moon':'earth'
 if(isPort(id))return id
 if(galilean(id))return 'jupiter'
}
export const departureGate=(f:Flight)=>!f.s.deep?networkPort(f.s.primary):undefined
export function lunarParking(f:Flight,id:Id){
 if(id!=='moon'||f.s.primary!=='earth'||f.s.onGround)return false
 const o=elements(B.earth,f.s.p,f.s.u)
 return o.e<1&&o.pe>145000&&(o.ap>lunarDepartureCeiling||o.e>.07)
}
export function approachParking(f:Flight){
 if(f.s.primary!=='jupiter'||f.s.onGround)return false
 const o=elements(B.jupiter,f.s.p,f.s.u)
 return o.e<1&&o.pe>B.jupiter.atmos+5000&&o.e>.08
}
export const exitHeight=(id:Id)=>isPort(id)?(linerRadius(id)-B[id].r)/1000:0
function missingGate(id:Id){
 const near=gateway(id)
 return B[id].name+' has no Heighliner.'+(near?' The nearest gate is at '+B[near].name+'.':' Choose a planet on the network.')
}
// The preview and flight computer share these constraints. A method
// selected by the pilot must never silently become a dimensional jump.
export function routeConstraint(f:Flight,course:Course):string{
 const {s}=f,{target:id,mode,propulsion:method,inc}=course
 if(!method)return ''
 if(!isMethod(method))return 'Choose a propulsion method.'
 if(!B[id])return 'Select a destination.'
 if(course.vehicle&&course.vehicle!==s.vehicle)return 'The active ship changed. Plot the route again.'
 if(s.destroyed)return 'Recover your flight before setting a course.'
 if(s.onGround&&s.primary==='earth')return 'Launch from Starbase before leaving Earth.'
 if(f.jump||f.plunge)return 'Finish the current passage first.'
 if(avionicsDown(s))return 'Guidance offline. Restore the power bus or reset avionics.'
 if(f.port?.lift)return 'Return the freight lift to the surface before launch.'
 if(f.port&&!s.onGround&&!(id===s.primary&&mode==='land'&&method==='conventional'))return 'Return to orbit or land before departing.'
 if(s.station?.docked)return 'Undock from the station first.'
 if(!Number.isFinite(course.km)||course.km<0||inc!=null&&(!Number.isFinite(inc)||inc<0||inc>180))return 'Check the orbit altitude and inclination.'
 if(!['orbit','land','entry','launch','transfer','return','return-orbit','heighliner','gate-jump'].includes(mode))return 'Choose an arrival maneuver.'
 if(gateMission(mode)&&!isPort(id))return missingGate(id)
 if(mode==='land'||mode==='entry'){
  const dest=B[id]
  if(!canLandVehicle(s.vehicle,!!dest.atmos))return s.spec.name+' cannot land here. Choose orbit.'
  if(mode==='entry'&&!dest.atmos)return dest.name+' has no atmosphere.'
  if(mode==='land'&&!canLand(id))return dest.name+' has no accessible landing site.'
  if(isGiant(id)&&s.vehicle!=='pl01')return 'A giant-planet sounding requires a PL-01.'
 }
 if(f.liners.pilot&&method!=='heighliner')return 'Leave the Heighliner controls before changing propulsion.'
 if(mode==='launch'&&method!=='conventional')return 'Launch under engine power first.'
 if(method==='warp')return warpConstraint(s,id,orbitHeight(id,course.km),course.fieldLevel??warpLevel(s))
 if(method==='heighliner'){
  if(gateMission(mode))return 'Choose the planet as destination to travel through its Heighliner.'
  const source=departureGate(f)
  if(!source)return s.deep||s.primary==='sun'?'Enter orbit around a planet with a Heighliner first.':missingGate(s.primary)
  const exit=networkPort(id)
  if(!exit)return missingGate(id)
  if(exit===source)return s.primary===id?'Choose a different world, or target the local Heighliner for an approach.':
   'Both locations use the '+B[exit].name+' Heighliner. Use Conventional, Warp or Jump for local travel.'
  if(!isPort(id)&&!canTransfer(exit,id))return missingGate(id)
  if(s.station||s.rescue||s.sortie||s.rescued?.abandoned||f.carrier)return 'Finish the rendezvous or formation flight first.'
  if(f.inLiner||f.liners.pilot&&f.linerBlocked)return f.linerBlocked||'Clear the tunnel before changing its exit.'
  if(f.interstellar)return 'Reach orbit to board the Heighliner.'
  if(!s.onGround&&!f.liners.pilot&&f.d.alt<f.d.b.atmos)return 'Reach orbit to board the Heighliner.'
  if(inc!=null)return 'The Heighliner releases you into its own orbital plane.'
 }
 if(method==='conventional'){
  if(s.deep||regionOf(s.primary)!==regionOf(id))return 'No powered transfer across star systems. Choose Warp, Jump or a linked Heighliner.'
  if(s.primary===id){
   if(mode==='orbit'&&foldingOrbit(id))return 'For this orbit use Jump or fly the burn manually.'
  }else if(!canTransfer(s.primary,id)&&!lunarRoute(f,id)&&!viaEarth(f,id)&&!viaJupiter(f,id)){
   if(solarRoute(s.primary,'earth')&&solarRoute('earth',id))return 'No direct powered course. Plan separate transfers through Earth orbit.'
   return 'No calculated engine transfer from '+B[s.primary].name+' to '+B[id].name+'. Fly manually or choose another method.'
  }else if(inc!=null)return 'Change inclination after orbital capture.'
  if(viaJupiter(f,id)||parkAtJupiter(f,id)){
   // Reject clearly impossible itineraries before burning to reach the
   // parking orbit. Even parabolic escape and capture need this much.
   const escape=circular(B.jupiter,B.jupiter.r+1000*jovianParkingKm)
   const capture=circular(B[id],B[id].r+orbitHeight(id,course.km))
   const minimum=.4*(escape+capture)
   if(s.deltaV<minimum)return 'The powered leg from Jupiter alone needs at least '+(minimum/1000).toFixed(1)+' km/s of Δv.'
  }
 }
 return ''
}
