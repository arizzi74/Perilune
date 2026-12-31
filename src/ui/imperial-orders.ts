import type {Flight} from '../sim/flight'
import {B,type Id,availableDestination,limits} from '../sim/world'
import {isPort} from '../sim/heighliner'
import {parkingAltitude} from '../sim/carrier'
import {districts} from '../imperium/districts'
import {isMethod} from '../sim/propulsion'
import {isImperial} from '../imperium/orbits'

type Order={action:string,target?:Id|null,mode?:string|null,message:string,
 propulsion?:string|null,amount?:number|null,inclination?:number|null,district?:string|null}

export function plotOrder(id:Id,mode:'orbit'|'land'|'entry',dispatch:(key:string)=>void,km?:number,inc?:number){
 const settings=km!=null||inc!=null?'//'+(km??'')+'/'+(inc??''):''
 dispatch('plot/'+id+'/'+mode+settings)
 return 'Choose propulsion for '+B[id].name+' · '+(mode==='land'?'landing':mode==='entry'?'atmospheric entry':'orbit')+'.'
}

// Explicit travel is never a reset, a second ship or a staged encounter.
// Recheck the live craft, gate and arrival before handing off to Flight.
export function flyCourse(f:Flight,order:Order,dispatch:(key:string)=>void,busy=false){
 if(busy)return 'Return to flight before using the flight controls.'
 const {target,mode,propulsion,amount,inclination,district}=order
 if(!target||!availableDestination(target)||!isMethod(propulsion)||
    mode!=='orbit'&&mode!=='entry'&&mode!=='land'&&mode!=='heighliner')return 'Choose a destination and propulsion method.'
 if(f.falling)return 'Free fall is one-way. Select New flight to start again.'
 if(f.jump||f.plunge)return 'Wait for the current flight sequence to finish.'
 if(mode==='heighliner'&&!isPort(target))return 'Choose a planet with a Heighliner.'
 if(mode!=='orbit'&&(amount!=null||inclination!=null))return 'Set the orbital altitude and inclination on an orbit request.'
 const {min,max}=limits(target)
 if(amount!=null&&(!Number.isFinite(amount)||amount<min||amount>max))return 'Choose an altitude between '+min+' and '+max+' km.'
 if(inclination!=null&&(!Number.isFinite(inclination)||inclination<0||inclination>180))return 'Choose an inclination between 0 and 180 degrees.'
 const pad=districts.find(d=>d.id===district)
 if(district!=null&&(!pad||target!=='arrakis'||mode!=='land'))return 'Choose a landing district on Arrakis.'
 if(pad&&f.port?.id==='arrakis'&&propulsion==='conventional'&&f.port.district.id!==pad.id){
  dispatch('imperium-district/'+pad.id)
  return 'Approaching '+pad.label+'.'
 }
 const previous=f.guidance,prior=f.arrakisSite,oldTicket=f.pending
 if(pad)f.arrakisSite=pad.id
 const result=f.route({target,mode,propulsion,km:amount??parkingAltitude(target,f.s.vehicle)/1000,inc:inclination??undefined,vehicle:f.s.vehicle})
 if(f.guidance&&f.guidance!==previous||f.pending&&f.pending!==oldTicket)dispatch('flight-silent')
 else if(pad)f.arrakisSite=prior
 return result
}
export function gearLock(f:Flight){
 if(f.port)return 'Landing gear stays down for local flight.'
 if(f.liners.pilot)return 'Landing gear stays retracted in the Heighliner.'
}

// Both typed orders and confirmed voice transcripts reach this executor.
// Check the current flight again after speech recognition has finished.
export function imperialOrder(f:Flight,{action,target,mode,message}:Order,dispatch:(key:string)=>void,busy=false){
 const {s}=f,pilot=f.liners.pilot
 if(busy)return 'Return to flight before using the flight controls.'
 if(f.falling)return 'Free fall is one-way. Select New flight to start again.'
 if(f.jump||f.plunge)return 'Wait for the current flight sequence to finish.'
 if(f.inLiner&&!pilot)return 'Clear the tunnel before opening a new route.'
 const port=f.port,lift=port?.lift
 if(lift?.moving&&action!=='imperium')return 'Wait for the freight lift to stop.'
 // Keep an explicit direction until the order is executed. A repeated
 // transcript arriving after docking must never reverse the freight lift.
 const ride=action==='port'&&(mode==='vernii-up'||mode==='vernii-down')
 const descend=action==='imperium-descent'&&mode==='vernii'&&port?.landed
 if(ride||descend){
  if(target!=='ix'||port?.id!=='ix'||!port.landed||port.offPad||!s.onGround||s.destroyed)return 'Land on the freight deck on Ix first.'
  const up=mode==='vernii-up'
  if(up&&!lift?.bottom)return 'Already at the surface.'
  if(!up&&lift)return 'Already in Vernii.'
  dispatch('flight-silent')
  dispatch('port/vernii')
  return up?'Raising the freight deck.':'Descending to Vernii.'
 }
 if(lift&&action!=='imperium')return 'Return the freight lift to the surface first.'
 if(action==='gate-order'){
  if(s.destroyed)return 'Start a new flight before using a Heighliner.'
  if(mode==='through'){
   if(!pilot)return 'Approach the Heighliner and wait for the hold first.'
   if(target!==pilot.to)return 'The Heighliner route changed. Repeat the command.'
   // guideLiner toggles automation when already active. A repeated voice
   // transcript must never cancel a crossing that it just engaged.
   if(pilot.auto)return 'Heighliner guidance is already active.'
   if(!f.guideLiner())return 'Unable to engage Heighliner guidance.'
   dispatch('flight-silent')
   return 'Flying through the Heighliner to '+B[pilot.to].name+'.'
  }
  if(!isPort(target))return 'Choose a planet with a Heighliner.'
  if(pilot)return 'Finish the crossing or release the Heighliner controls first.'
  if(mode==='select')return f.selectGate(target)
  if(mode==='warp')return flyCourse(f,{action:'course',mode:'heighliner',propulsion:'warp',target,message},dispatch)
  if(mode!=='approach'&&mode!=='jump')return 'Choose a Heighliner approach.'
  const prior=f.guidance,maneuver=mode==='jump'?'gate-jump':'heighliner'
  if(prior?.mode===maneuver&&prior.target===target)return 'Already approaching the '+B[target].name+' Heighliner.'
  const result=f.navigate(maneuver,target)
  if(f.guidance&&f.guidance!==prior)dispatch('flight-silent')
  return result
 }
 if(action!=='heighliner'){
  if(!isImperial(target))return 'Choose a world in the Imperium.'
  // Match the gate's Land button at the departure fix. A crossing
  // otherwise owns both frames, even after the primary has changed.
  if(pilot&&(action==='imperium-orbit'||action==='imperium-descent')){
   if(action!=='imperium-descent'||target!==s.primary||pilot.auto||!pilot.atDeparture||f.linerBlocked)
    return 'Finish the crossing or release the Heighliner controls first.'
  }
  const here=f.port?.id===target
  if(action==='port'){
   if(!here)return 'Start an approach at '+B[target].name+' first.'
   if(mode==='lift'){
    if(!s.onGround)return 'Already airborne.'
    dispatch('port/lift')
    return 'Lifting off to hover.'
   }
   if(mode==='orbit'){dispatch('port/orbit');return 'Returning to orbit.'}
   if(mode==='brake'){dispatch('port/brake');return 'Holding position.'}
   if(mode==='free'){
    if(s.onGround)return 'Lift off before releasing the suspensors.'
    dispatch('port/free')
    return 'Free flight.'
   }
   return 'Choose a local flight control.'
  }
  if(action==='imperium-descent'){
   const district=target==='arrakis'?districts.find(d=>d.id===mode):undefined
   if(here&&district&&f.port!.district!==district){
    dispatch('imperium-district/'+district.id)
    return message
   }
   if(here){
    if(s.onGround)return 'Already landed on '+B[target].name+'.'
    dispatch('port/land')
    return message
   }
   if(s.primary===target&&!s.onGround&&!s.deep){
    if(pilot)f.releaseLiner()
    return flyCourse(f,{action:'course',target,mode:'land',propulsion:'conventional',district:district?.id,message},dispatch)
   }
   if(s.primary===target&&s.onGround)return 'Already landed on '+B[target].name+'.'
   if(district)f.arrakisSite=district.id
   return plotOrder(target,'land',dispatch)
  }
  if(action==='imperium-orbit'){
   if(mode==='warp'||mode==='jump')return flyCourse(f,{action:'course',target,mode:'orbit',propulsion:mode,message},dispatch)
   if(here)dispatch('port/orbit')
   else if(s.primary!==target||s.deep)return plotOrder(target,'orbit',dispatch)
   else return flyCourse(f,{action:'course',target,mode:'orbit',propulsion:'conventional',message},dispatch)
  }else if(action==='imperium')dispatch('imperium/'+target)
  else return 'Unrecognized flight command.'
  return message
 }
 if(mode==='plot'&&target&&isImperial(target))return plotOrder(target,'orbit',dispatch)
 if(f.port)return 'Return to orbit to board a Heighliner.'
 const departure=!s.deep&&isPort(s.primary)?s.primary:'earth'
 if(target===departure)return 'Choose a destination other than '+B[departure].name+', or open Heighliner routes to change the departure.'
 if(target!=null&&!isPort(target))return 'Choose a planet with a Heighliner.'
 dispatch(target?'heighliner/'+target:'heighliner')
 return message
}
