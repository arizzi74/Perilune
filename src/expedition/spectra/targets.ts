import {B,regionOf,isAdded,type Key} from '../../sim/world'
import {isSurveyPlanet,planetData,otherGiant,candidate,surveyStarData,type SurveyStar} from '../../sim/survey'
import {galaxyAddress,isGalaxyPlanet} from '../galaxy/ids'
import {systemAt,SOLAR_R,validSystemAddress} from '../galaxy/model'
import {detailStream} from '../galaxy/spatial'
import {idSeed,type Mix,type Target} from './model'

// Epoch independent reference cases. T describes the limb sampled by the
// instrument, not the temperature of the surface or the spacecraft.
const species=(water=0,oxygen=0,methane=0,carbon=0,monoxide=0):Mix=>({water,oxygen,methane,carbon,monoxide})
const solar:Partial<Record<Key,[number,number,number,Mix]>>={
 earth:[252,28.96,.79,species(87,41,38,151,.012)],
 venus:[232,43.45,7.5,species(11,0,0,43000,2)],
 mars:[209,43.34,.12,species(.16,.18,0,730,.66)],
 titan:[105,28,2.4,species(0,0,1800,.5,2)],
 jupiter:[134,2.31,1.52,species(2,0,960,.16,.03)],
 saturn:[107,2.22,1.89,species(1,0,1130,.1,.02)],
 uranus:[76,2.65,1.8,species(0,0,2980,.21,.03)],
 neptune:[72,2.67,1.38,species(0,0,4400,.17,.1)]
}
export const examples=['earth','moon','venus','mars','titan','jupiter','trappiste','mw51705241857w3','mw29w4','mw67w3'] as const
const solarStar={host:'Sun',starRadius:SOLAR_R,starTemp:5772}

export function targetFor(id:string):Target|undefined{
 const draw=detailStream(idSeed(id),3266)
 // Hypothetical atmospheric families. Volatile chemistry is intentionally
 // underdetermined. A pair of bands does not label a world as inhabited.
 function recipe(giant:boolean,temp:number,water:boolean){
  if(giant)return species(4+33*draw(),0,temp<820?420:1,12*draw(),temp>540?550:1)
  const ox=draw(),rich=water&&temp<327&&ox>.67
  const co=ox>.9||!water&&ox>.57
  const methane=rich&&draw()>.38||ox<.23
  return species(water?24+110*draw():.22,rich||co?55+70*draw():.12,methane?110*draw()+55:.18,
   water?66+166*draw():1600,co?120:.16)
 }
 function air(temp:number,giant:boolean,water:boolean,cloud:number,synthetic:boolean){
  return {temp,molar:giant?2.45:water?28.96:39.6,cloud,
   mix:recipe(giant,temp,water),label:synthetic?'Generated world':'Hypothetical atmosphere'}
 }
 const vacuum={temp:0,molar:0,cloud:0,mix:species(),label:'Airless reference'}
 if(isGalaxyPlanet(id)){
  const address=galaxyAddress(id)!
  if(!validSystemAddress(address))return
  const s=systemAt(address),p=s.planets.find(p=>p.id===id)
  if(!p)return
  const [a,b]=s.stars
  const env=p.air||p.giant?air(p.temperature,p.giant,p.habitable,.32+p.cover*2.6,true):vacuum
  return {...env,id,name:p.name,host:a.name,radius:p.radius,starRadius:a.radius,starTemp:a.temperature,
   gravity:p.mu/p.radius**2,companion:b&&{radius:b.radius,temperature:b.temperature}}
 }
 const body=B[id as Key]
 if(!body||!Object.hasOwn(B,id)||id==='sun')return
 const planet={id,name:body.name,radius:body.r,gravity:body.mu/body.r**2}
 if(isSurveyPlanet(id)){
  const p=planetData(id),a=surveyStarData(p.host as SurveyStar),giant=otherGiant(id)
  const env=giant||candidate(id)?air(p.temp,giant,candidate(id),.51+draw()*1.8,false):vacuum
  return {...env,...planet,host:a.name,starRadius:a.radius*SOLAR_R,starTemp:a.temperature}
 }
 if(id==='kepler16b')return {...air(170,true,false,1.6,false),...planet,host:B.k16a.name,starRadius:B.k16a.r,
  starTemp:4450,companion:{radius:B.k16dwarf.r,temperature:3311}}
 if(regionOf(body.id)!=='sol')return
 const ref=solar[body.id]
 if(!ref){
  if(body.atmos||isAdded(body.id)&&body.r<1e6)return
  return {...planet,...solarStar,...vacuum}
 }
 const [temp,molar,cloud,mix]=ref
 return {...solarStar,...planet,temp,molar,cloud,mix,label:'Solar System model'}
}
