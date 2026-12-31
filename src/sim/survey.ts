import type {ImperiumId} from '../imperium/worlds'
import {type ImperialStar,type ImperialRegion,imperialOrbits,imperialAir,imperialSystems,imperialTemperatures,imperialRegion,imperialProfiles,imperialState,
 imperialBody,imperialPlanetData,imperialHosts,isImperial,isImperialStar} from '../imperium/orbits'
import data from './survey-data.json'
import {archivePosition,modeledPlanets,surveyElements} from './survey-paths'
import {LIGHT,TAU,pole,v} from './math'
import type {State,Profile,System} from './catalog'
import {galaxyRegion,GalaxyPlanet,GalaxyStar,GalaxyRegion,GalaxyAir,GalaxyGiant} from '../expedition/galaxy/ids'
import {galaxyStars,galaxyPlanets,knownStar,knownPlanet,knownGiant,knownAir} from '../expedition/galaxy/registry'
import {EARTH_R,SOLAR_R,orbitState} from '../expedition/galaxy/model'
const au=149597870700,year=365.25*86400,ly=LIGHT*year,sun=132712440041.3e9
const earth=398600.435436e9,earthR=6378100,sunR=695700e3
type ArchiveStar=keyof typeof data.stars
type ArchivePlanet=keyof typeof data.planets
export type SurveyPlanet=ArchivePlanet|GalaxyPlanet|ImperiumId
const extraStars={
 alphaA:['Alpha Centauri A',1.105,1.2234,5790,22.4,'A bright G star in a long elliptical orbit with an orange companion. Proxima has its own nearby chart.'],
 alphaB:['Alpha Centauri B',.937,.8632,5230,36,'A smaller orange dwarf. The pair make one revolution in about eighty years.'],
 siriusA:['Sirius A',2.063,1.714,9845,5,'A brilliant white A star with a much fainter companion. Their separation varies substantially along their eccentric orbit.'],
 siriusB:['Sirius B',1.018,.008098,25369,.75,'A white dwarf with the mass of the Sun compressed into a sphere smaller than Earth.'],
 betelgeuse:['Betelgeuse',16,760,3550,11000,'A red supergiant in Orion. A changing photosphere and an irregular veil of expelled dust surround this star. Its radius and distance are uncertain.']
} as const
export type ExtraStar=Lowercase<keyof typeof extraStars>
export type SurveyStar=ArchiveStar|ExtraStar|GalaxyStar|ImperialStar
type ArchiveRegion=ArchiveStar|'centauri'|'sirius'|'betelgeuse'
export type SurveyRegion=ArchiveRegion|GalaxyRegion|ImperialRegion
export type SurveyId=SurveyStar|SurveyPlanet
export const surveyPlanets=Object.keys(data.planets) as ArchivePlanet[]
const archiveStars=Object.keys(data.stars) as ArchiveStar[]
export const surveyStars=[...archiveStars,...Object.keys(extraStars).map(k=>k.toLowerCase() as ExtraStar)]
export const surveyIds:SurveyId[]=[...surveyStars,...surveyPlanets]
export const isSurveyStar=(id:string):id is SurveyStar=>Object.hasOwn(data.stars,id)||Object.hasOwn(extraById,id)||knownStar(id)||isImperialStar(id)
export const isSurveyPlanet=(id:string):id is SurveyPlanet=>Object.hasOwn(data.planets,id)||knownPlanet(id)||isImperial(id)
export const isSurvey=(id:string):id is SurveyId=>isSurveyStar(id)||isSurveyPlanet(id)
const extraById=Object.fromEntries(Object.entries(extraStars).map(([k,a])=>[k.toLowerCase(),a])) as Record<ExtraStar,(typeof extraStars)[keyof typeof extraStars]>
export const surveyRegions:ArchiveRegion[]=['proxima','centauri','sirius','ross128','teegarden','trappist','gliese12','lhs1140','cancri','hd189733','betapic','toi700','hr8799','betelgeuse','kepler186','kepler442','wasp12']
export const surveyRegion=(key:SurveyId):SurveyRegion=>imperialBody(key)?imperialRegion[key]:knownPlanet(key)||knownStar(key)?galaxyRegion(key):isSurveyPlanet(key)?data.planets[key].host as ArchiveStar:
 key==='alphaa'||key==='alphab'?'centauri':key==='siriusa'||key==='siriusb'?'sirius':key
export const isSurveyRegion=(r:string):r is SurveyRegion=>Object.hasOwn(surveySystems,r)
export const surveySystems={...imperialSystems} as Record<SurveyRegion,System>
export const surveyProfiles={...imperialProfiles} as Record<SurveyId,Profile>
export const surveyTemperatures={...imperialTemperatures} as Record<SurveyId,number>
const giantIds=['toi700c','cancrib','cancric','cancrid','cancrif','hr8799b','hr8799c','hr8799d','hr8799e','betapicb','betapicc','betapicd','wasp12b','hd189733b'] as const
export type OtherGiant=typeof giantIds[number]|GalaxyGiant
export const otherGiant=(id:string):id is OtherGiant=>(giantIds as readonly string[]).includes(id)||knownGiant(id)
// Habitable-zone targets, including explicit outer and inner edge cases.
// The atmosphere and surface of each of these worlds are hypothetical.
export const candidates=['proximab','trappiste','trappistf','trappistg','toi700d','toi700e','kepler186f','lhs1140b','teegardenb','teegardenc','ross128b','kepler442b'] as const
export type Candidate=typeof candidates[number]|GalaxyAir
export const candidate=(id:string):id is Candidate=>(candidates as readonly string[]).includes(id)||knownAir(id)
export const surveyAir:Partial<Record<SurveyId,number>>={...imperialAir}
const stories:Partial<Record<SurveyPlanet,string>>={
 proximab:'A nearby world in the habitable zone of an active red dwarf. Its atmosphere could have been stripped by flares.',
 proximad:'A very low-mass planet close to its red dwarf. Each orbit takes just over five Earth days.',
 trappistb:'The innermost rocky world. Webb observations disfavor a thick heat-redistributing atmosphere.',
 trappistc:'A hot, Venus-sized world. Webb measurements make a thick carbon dioxide blanket unlikely.',
 trappistd:'A small rocky planet near the hot side of the temperate region.',
 trappiste:'A rocky world in the habitable zone. Explore a hypothetical temperate belt between a warm dayside and frozen nightside.',
 trappistf:'A colder candidate with a nine-day year. A strong greenhouse effect would be needed for widespread liquid water.',
 trappistg:'A large rocky world in the outer habitable zone. This illustration explores widespread ice and a warmer substellar region.',
 trappisth:'A distant, cold outer member of the compact seven-planet chain.',
 toi700d:'An Earth-sized planet in the conservative habitable zone of a cool dwarf.',
 toi700e:'The smaller of two temperate candidates, near the warm edge of the optimistic habitable zone.',
 kepler186f:'The first Earth-sized planet found in a star’s habitable zone. Its relatively low irradiation makes the atmosphere critical.',
 lhs1140b:'A dense super-Earth with possible water-rich layers. A global ocean and ice cover are both speculative.',
 teegardenb:'Near the inner habitable zone of an extremely faint star. This world completes a year in less than five days.',
 teegardenc:'A cool candidate around a very low mass star. Whether surface water could persist depends on atmospheric warming.',
 ross128b:'An approximately Earth-mass planet receiving more energy than Earth. The climate shown is one possible outcome.',
 kepler442b:'A candidate for temperate conditions around an orange dwarf. Its mass is estimated from its radius.',
 gliese12b:'A warm, Venus-sized planet. Its proximity to the inner edge makes it an interesting comparison with Earth and Venus.',
 cancrie:'A super-Earth on an eighteen-hour orbit. Webb measurements suggest gases over an extremely hot, potentially molten surface.',
 wasp12b:'The star’s tides stretch this giant and pull gas away. For a longer stay, leave inclination on Auto and arrive at least 30,000 km up. The computer uses a retrograde orbit. Custom inclinations can lead to escape or atmospheric entry.',
 hd189733b:'A cobalt-blue hot Jupiter. Silicate particles may scatter blue light high above a fierce equatorial jet.'
}
const describeStar=(temp:number)=>temp<3000?'An ultracool red dwarf':temp<3900?'A cool red dwarf':temp<5250?'An orange dwarf':temp<6200?'A Sun-like star':temp<7500?'A bright yellow-white star':'A hot blue-white star'
const starColor=(temp:number)=>temp<3000?'#ff7850':temp<3400?'#ff8b57':temp<3900?'#ffa36e':temp<5250?'#ffc486':temp<6250?'#ffe9c2':temp<7600?'#e7ebff':temp<11000?'#c7dcff':'#a7c7ff'
export function planetData(id:SurveyPlanet){
 if(isImperial(id))return imperialPlanetData(id)
 if(knownPlanet(id)){
  const {name,au,mass:m,radius,days,temperature:temp,flux,orbit}=galaxyPlanets.get(id)!
  return {name,au,m,r:radius/EARTH_R,days,temp,flux,e:orbit.e,host:galaxyRegion(id)+'a'}
 }
 return modeledPlanets[id]
}
export function surveyStarData(id:SurveyStar){
 if(isImperialStar(id))return imperialHosts[id]
 if(knownStar(id)){
  const {name,mass,radius,temperature,spin}=galaxyStars.get(id)!
  return {name,mass,radius:radius/SOLAR_R,temperature,spin:spin/86400,description:surveyProfiles[id].description}
 }
 if(Object.hasOwn(extraById,id)){
  const [name,mass,radius,temperature,spin,description]=extraById[id as ExtraStar]
  return {name,mass,radius,temperature,spin,description}
 }
 const star=data.stars[id as ArchiveStar]
 return {...star,description:describeStar(star.temperature)+' with a photosphere near '+Math.round(star.temperature)+' K. Surface features and flares are modeled.'}
}
const specialStars={
 centauri:['Alpha Centauri','α Cen',4.37,219.9021,-60.834,'alphaa','A Sun-like star and an orange companion',32],
 sirius:['Sirius','Sirius',8.60,101.2872,-16.7161,'siriusb','A white dwarf and a brilliant blue-white star',25],
 betelgeuse:['Betelgeuse','Betelgeuse',550,88.7929,7.4071,'betelgeuse','Red supergiant and a shell of dust',31]
} as const
for(const code of surveyRegions){
 const members=surveyIds.filter(id=>surveyRegion(id)===code)
 if(code==='centauri'||code==='sirius'||code==='betelgeuse'){
  const [name,short,lightYears,ra,dec,main,caption,scale]=specialStars[code]
  surveySystems[code]={name,short,lightYears,main,offset:pole(ra,dec).multiplyScalar(lightYears*ly),focus:members[0],members,caption,span:scale*au}
 }else{
  const {name,caption,main,pc,ra,dec}=data.stars[code]
  const short=code==='proxima'?'Proxima':code==='teegarden'?'Teegarden':name
  const lightYears=pc*3.2615638,offset=pole(ra,dec).multiplyScalar(lightYears*ly)
  const span=Math.max(...members.map(id=>isSurveyPlanet(id)?planetData(id).au:0))*au*1.22
  surveySystems[code]={name,short,lightYears,main:main as SurveyPlanet,offset,focus:code,members,caption,span}
 }
}
for(const id of surveyStars){
 const star=surveyStarData(id),{name,temperature,description}=star
 const radius=star.radius*sunR,gm=star.mass*sun
 const color=starColor(temperature)
 const binary=id==='siriusb'||id==='alphab'
 const zone=binary?3*au:Infinity
 const min=Math.ceil(radius*.22/1e3),alt=Math.ceil(radius*1.83/1e3)
 const inner=Math.min(...surveySystems[surveyRegion(id)].members.map(k=>isSurveyPlanet(k)?planetData(k).au*au:Infinity))
 const max=Math.round(Math.max(alt*1.3,Math.min(inner*.65/1e3,zone*.6/1e3,40*radius/1e3)))
 surveyProfiles[id]={name,color,description,gm,radius,period:(star.spin??(temperature>6500?1:24))*86400,alt,zone,min,max}
 surveyTemperatures[id]=temperature
}
export const giantThermal:Partial<Record<SurveyId,{temp:number,scale:number}>>={}
const planetColors=['#78c8e8','#94cebb','#cebd88','#bad0e6','#74b1ba','#a8e1eb','#b3c5fc']
for(const [i,id] of surveyPlanets.entries()){
 const a=modeledPlanets[id],host=surveyProfiles[a.host as ArchiveStar],radius=earthR*a.r,gm=earth*a.m
 const temp=Math.round(a.temp??278*Math.sqrt(Math.sqrt(a.flux??1)))
 const giant=otherGiant(id),wet=candidate(id),molten=id==='cancrie'
 const day=giant&&a.days>4?(a.r>8?10.7:16.5)*3600:a.days*86400
 const zone=a.au*au*Math.cbrt(gm/(3*host.gm))*(1-a.e)
 const g=gm/(radius*radius)-2*(TAU/day)**2*radius/3
 const cloudT=Math.max(103,temp)
 const scale=cloudT*3614/Math.max(3,g)
 if(giant){
  giantThermal[id]={temp:cloudT,scale}
  surveyAir[id]=Math.ceil(Math.min(25*scale,.45*(zone-radius),.46*radius)/1e3)*1e3
 }else if(wet)surveyAir[id]=Math.round(Math.max(125000,Math.min(240000,1.58e6/g)))
 const min=Math.ceil(Math.max((surveyAir[id]||0)/1e3+35,giant?radius*.023/1e3:70))
 const alt=Math.max(min+50,Math.round(min*1.2+(giant?radius*.034:radius*.032)/1e3))
 const max=Math.max(alt+50,Math.floor((zone*.59-radius)/1e3))
 const name=a.name
 const color=giant?id==='hd189733b'?'#65a8fe':id==='wasp12b'?'#cf8769':['#f3c9a1','#d88772','#e6af6b','#86b2de'][i%4]:
  molten?'#ff6740':wet?planetColors[i%7]:temp<190?'#babcd4':temp>460?'#d18a69':'#bfa390'
 const fallback=a.host==='hr8799'?'A young, directly imaged giant shining in the infrared as it cools.':
  a.host==='betapic'?'A massive planet orbiting within the debris system of a young A star.':
  giant?'A planet with a deep, modeled hydrogen-rich envelope.':'A small planet shown as a rocky world. The surface and color are illustrative.'
 const story=stories[id]??fallback
 const detail=wet?' Climate and clouds are illustrative. No evidence of life is implied.':giant?' The atmosphere is hypothetical.':''
 const description=story+detail
 surveyProfiles[id]={name,color,description,gm,radius,period:day,alt,zone,min,max}
 surveyTemperatures[id]=temp
}
const pairs={
 sirius:{a:'siriusa',b:'siriusb',period:50.1284*year,e:.5914},
 centauri:{a:'alphaa',b:'alphab',period:79.91*year,e:.524}
} as const
const orbits=new Map<SurveyId,{period:number,e:number,size:number,phase:number,tilt:number}>()
for(const id of surveyPlanets)orbits.set(id,surveyElements[id])
for(const {a,b,period,e} of Object.values(pairs)){
 const total=surveyProfiles[a].gm+surveyProfiles[b].gm
 const size=Math.cbrt(total*(period/TAU)**2)
 for(const id of [a,b])orbits.set(id,{period,e,size:size*((id===a?0:1)-surveyProfiles[b].gm/total),phase:1.75,tilt:0})
}
function orbitFor(id:SurveyId){
 return knownPlanet(id)?galaxyPlanets.get(id)!.orbit:knownStar(id)?galaxyStars.get(id)!.orbit:orbits.get(id)
}
export const surveyPeriod=(id:SurveyId)=>isImperial(id)?imperialOrbits[id].period:orbitFor(id)?.period
// Individual Kepler ellipse. For a multi-planet chart this is relative
// to the interior center of mass. Use surveyPosition for flight coordinates.
export function surveyState(id:SurveyId,t:number,out:State={p:v(),v:v()}){
 if(imperialBody(id))return imperialState(id,t,out)
 if(knownPlanet(id)||knownStar(id))return orbitState(orbitFor(id),t,out)
 const orbit=orbits.get(id)
 if(!orbit){out.p.setScalar(0);out.v.setScalar(0);return out}
 const {period,e,size,phase,tilt}=orbit
 const omega=TAU/period,mean=(phase+omega*t)%TAU
 let a=mean
 for(let i=0;i<7;i++)a-=(a-e*Math.sin(a)-mean)/(1-e*Math.cos(a))
 const c=Math.cos(a),s=Math.sin(a),w=Math.sqrt(1-e*e),k=omega*size/(1-e*c),q=Math.sin(tilt),r=Math.cos(tilt)
 out.p.set(size*(c-e),size*s*w*q,-size*s*w*r)
 out.v.set(-s*k,c*w*q*k,-c*w*r*k)
 return out
}
export function surveyPosition(id:SurveyId,t:number,out:State={p:v(),v:v()}){
 return archivePosition(id,t,out)??surveyState(id,t,out)
}
