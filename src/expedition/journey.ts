import type {Flight} from '../sim/flight'
import {stagePort,stageVernii,stageWormsign} from '../imperium/approach'
import {journeys,type Journey} from '../imperium/journeys'
import {worldOf} from '../imperium/orbits'
import {findWorlds} from '../imperium/search'
import {imperialQuery,placeKey,searchedDistrict} from '../imperium/places'
import {vehicles} from '../sim/vehicles'
import {plans} from './missions/plans'

export const journeyFor=(id:string)=>journeys.find(j=>j.id===id)
export const tripName=(j:Journey)=>j.from?worldOf(j.from).name+' → '+worldOf(j.world).name:worldOf(j.world).name
export const tripModes={hunt:'Survival',pilot:'Pilot',flyby:'Guided flyby',lift:'Freight lift',heighliner:'Guided transit'}
export function matchingJourneys(query:string){
 const term=imperialQuery(query),all=!term||term==='dune'||term==='imperium'
 const q=all?'':query,words=term.split(' '),worlds=findWorlds(q),district=searchedDistrict(q)
 const match=(...terms:string[])=>{
  const text=placeKey(terms.join(' '))
  return words.every(k=>text.includes(k))
 }
 // A landmark or artefact points to its world, but should only bring
 // up the relevant flights (e.g. the thumper survey on Arrakis).
 const trips=journeys.filter(j=>all||
  match(j.id,j.title,j.description,tripName(j),tripModes[j.mode],vehicles[j.vehicle].name,...worldOf(j.world).aliases)||
  j.world==='arrakis'&&district===(j.district??'shield')&&worlds.some(w=>w.id==='arrakis'))
 const missions=plans.filter(p=>p.passage
  ? all||match(p.id,p.title,p.brief,p.vehicle,'guided mission gate',...Object.values(p.passage).flatMap(id=>[worldOf(id).name,...worldOf(id).aliases]))
  : p.port&&(all||
  match(p.id,p.title,p.brief,p.vehicle,'guided mission',worldOf(p.port).name,...worldOf(p.port).aliases)||
  p.port==='arrakis'&&district==='ruins'&&worlds.some(w=>w.id==='arrakis')))
 return {trips,missions,worlds,district}
}
export function stageJourney(f:Flight,j:Journey){
 if(j.mode==='heighliner'){
  if(!j.from||j.from===j.world)return false
  const links=f.liners.links
  f.reset(j.from,j.vehicle)
  f.liners.links=links
  return f.chooseLiner(j.from,j.world,'auto')
 }
 if(j.mode==='hunt')return stageWormsign(f,j.vehicle,j.light)
 if(j.mode==='lift')return stageVernii(f,j.vehicle,false,j.light)
 if(!stagePort(f,j.world,j.vehicle,j.light,j.district))return false
 // Arrive already moving. The pilot has manual control in a level
 // cruise, while the flyby camera follows the powered landing aid.
 if(j.mode==='flyby')f.port!.guide()
 else f.port!.power(.32)
 return true
}
