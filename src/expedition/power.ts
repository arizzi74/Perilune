import {clamp} from '../sim/math'
import {AU} from '../sim/catalog'
import {B,luminous,regionOf,systems,type Key} from '../sim/world'
import {emitterLight} from '../sim/eclipse'
import {isSurveyStar,surveyStarData} from '../sim/survey'
import type {Flight} from '../sim/flight'
import type {Habitat} from './survival'

// IAU 2015 nominal solar irradiance at 1 au (W/m²) and effective
// temperature (K). Photovoltaic conversion efficiency is modeled separately.
export const solarFlux=1361
const temperatures={sun:5772,k16a:4450,k16dwarf:3311,hde:31000}
type Lamp={id:Key,visible:number,flux:number}

// Normal-incidence bolometric flux outside the atmosphere. An unresolved
// moon can dim one star while the companion still lights the collector.
// Do not treat accretion disks or pulsar beams as optical power sources.
export function starlight(f:Flight){
 const {s,e}=f,region=regionOf(s.primary),ship=s.absolute(e)
 const sources:Key[]=region==='sol'?['sun']:systems[region].members.filter(luminous)
 let open=0,received=0
 const lamps:Lamp[]=[]
 for(const id of sources){
  const temperature=isSurveyStar(id)?surveyStarData(id).temperature:temperatures[id as keyof typeof temperatures]
  if(!(temperature>0))continue
  const radius=B[id].r,d=Math.max(radius,e.get(id).p.distanceTo(ship))
  const flux=(radius/B.sun.r*AU/d)**2*(temperature/temperatures.sun)**4
  const visible=emitterLight(e,ship,id)
  open+=flux
  received+=flux*visible
  lamps.push({id,visible,flux})
 }
 return {lamps,open,received,fraction:open?clamp(received/open):0}
}

// Gameplay power system. All terms are in kW. An auxiliary supply
// carries the base load in deep space when non-essential loads are shed.
// Collector heat/current limits clip the electrical gain near bright stars.
export function powerBudget(f:Flight,h:Habitat){
 const light=starlight(f)
 const base=h.capacity/16,bus=h.health[1]
 const load=base*((h.lowPower?.47:1)+clamp(f.s.burn)*.32+(h.isolated?.05:0))
 const auxiliary=base*.82*bus
 const stowed=!f.s.onGround&&(f.d.pressure>50||f.d.air.pressure>1000)
 const array=stowed?0:base*.61*clamp(light.received,0,2.1)*bus
 const net=auxiliary+array-load
 return {light,stowed,array,auxiliary,load,net,
  // Time to the next battery limit at this instant's net draw. Neither
  // load nor occultation is assumed constant in the simulation itself.
  hours:net<0?h.battery/-net:net>0?Math.max(0,h.capacity-h.battery)/net:Infinity}
}
