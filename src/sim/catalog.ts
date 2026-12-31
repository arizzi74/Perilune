import {imperialBody,isImperial,imperialAir,imperialOrbits} from '../imperium/orbits'
import type {ImperiumId} from '../imperium/worlds'
import {isSurvey,isSurveyStar,isSurveyPlanet,surveyIds,surveyRegion,SurveyRegion,surveyRegions,surveySystems,surveyProfiles,surveyPosition,surveyPeriod,otherGiant,OtherGiant,Candidate,candidate} from './survey'
import {addedIds,solar,isAdded,isSolarAir,SolarAirId} from './solar'
import {LIGHT,TAU,pole,v,V,delta} from './math'
import {knownPlanet,knownStar,galaxyPlanets} from '../expedition/galaxy/registry'

// Distances between stellar reference frames are used for pointing and the
// atlas only. Flight coordinates always stay near the current system.
export const LIGHT_YEAR=LIGHT*31557600, AU=149597870700
export const integratedIds=['earth','moon','jupiter','io','europa','ganymede','callisto'] as const
export const ids=[...integratedIds,...addedIds] as const
export const frontierIds=['miller','mann','edmunds'] as const
export type FrontierId=typeof frontierIds[number]
export const outerIds=['kepler16b','k16a','k16dwarf','cygnus','hde','lich','draugr','poltergeist','phobetor','quasar','gargantua',...frontierIds,...surveyIds] as const
export const destinations=[...ids,...outerIds] as const
export type SolarId=typeof ids[number]
export type SolarKey=SolarId|'sun'
export type OuterId=typeof outerIds[number]
export type Id=typeof destinations[number]
export const availableDestination=(key:string):key is Id=>destinations.includes(key as Id)||knownPlanet(key)||knownStar(key)||imperialBody(key)
export type Key=Id|'sun'
export type Region='sol'|'kepler'|'binary'|'pulsar'|'nucleus'|'gargantua'|SurveyRegion
export const regions:Region[]=['sol','gargantua','kepler','binary','pulsar','nucleus',...surveyRegions]
export const compactGM=132712440041.3e9
export const schwarzschild=(mu:number)=>2*mu/(LIGHT*LIGHT)
export const GARGANTUA_SPIN_DEFICIT=1e-14,GARGANTUA_SPIN=1-GARGANTUA_SPIN_DEFICIT
const gargantuaGM=1e8*compactGM,gargantuaRs=schwarzschild(gargantuaGM)
export const companionRadii={miller:6,mann:24,edmunds:72} as const
export const frontierAirTop={miller:185000,mann:170000,edmunds:195000}
export interface System{
 name:string,short:string,lightYears:number,offset:V,main:Id,focus:Key,
 members:readonly Id[],caption:string,span:number
}
function system(name:string,short:string,ly:number,ra:number,dec:number,main:Id,focus:Key,members:readonly Id[],caption:string,span:number):System{
 return {name,short,lightYears:ly,offset:pole(ra,dec).multiplyScalar(ly*LIGHT_YEAR),main,focus,members,caption,span}
}
export const systems:Record<Region,System>={
 ...surveySystems,
 sol:system('Solar System','Sol',0,0,0,'earth','sun',ids,'Eight planets, moons, dwarf planets and asteroids',51*AU),
 kepler:system('Kepler-16','Kepler-16',245,289.076,51.758,'kepler16b','k16a',['kepler16b','k16a','k16dwarf'],'Two suns and a gas giant',.89*AU),
 binary:system('Cygnus X-1','Cygnus',7240,299.59,35.2017,'cygnus','cygnus',['cygnus','hde'],'Black hole and blue supergiant',.27*AU),
 pulsar:system('PSR B1257+12','Lich',2320,195.014,12.668,'lich','lich',['lich','draugr','poltergeist','phobetor'],'Pulsar and three planets',.55*AU),
 nucleus:system('3C 273','3C 273',2.5e9,187.278,2.052,'quasar','quasar',['quasar'],'Quasar and relativistic jet',2.4e14),
 // An invented atlas position for a fictional destination.
 gargantua:system('Gargantua','Gargantua',1e10,38.52,-18.54,'gargantua','gargantua',['gargantua',...frontierIds],'Black hole with three planets',83*gargantuaRs)
}
export const isFrontier=(id:Key):id is FrontierId=>id==='miller'||id==='mann'||id==='edmunds'
export const regionOf=(id:Key):Region=>isSurvey(id)?surveyRegion(id):id==='cygnus'||id==='hde'?'binary':
 id==='kepler16b'||id==='k16a'||id==='k16dwarf'?'kepler':
 id==='lich'||id==='draugr'||id==='poltergeist'||id==='phobetor'?'pulsar':id==='quasar'?'nucleus':
 id==='gargantua'||isFrontier(id)?'gargantua':'sol'
export const exotic=(id:Key):id is OuterId=>regionOf(id)!=='sol'
export const isMassiveHole=(id:Key)=>id==='gargantua'||id==='quasar'
export const isHole=(id:Key)=>id==='cygnus'||isMassiveHole(id)
export const isCompact=(id:Key)=>isHole(id)||id==='lich'
export const luminous=(id:Key)=>isSurveyStar(id)||id==='k16a'||id==='k16dwarf'||id==='hde'||id==='sun'
export const rocky=(id:Key)=>id==='draugr'||id==='poltergeist'||id==='phobetor'
export const solid=(id:Key)=>exotic(id)?rocky(id)||isFrontier(id)||isSurveyPlanet(id)&&!otherGiant(id):!isGiant(id)&&id!=='sun'
export const canLand=(id:Key)=>isImperial(id)|| (knownPlanet(id)?galaxyPlanets.get(id)!.landable:
 solid(id)&&id!=='poltergeist'&&id!=='phobetor'&&(!isSurveyPlanet(id)||candidate(id)||['proximad','trappistd','trappisth'].includes(id)))
export type GiantId=OtherGiant|'jupiter'|'kepler16b'|'saturn'|'uranus'|'neptune'
export const isGiant=(id:Key):id is GiantId=>otherGiant(id)||id==='jupiter'||id==='kepler16b'||id==='saturn'||id==='uranus'||id==='neptune'
export type AirId=ImperiumId|Candidate|'earth'|GiantId|FrontierId|SolarAirId
export const hasAir=(id:Key):id is AirId=>isImperial(id)?imperialAir[id]>0:candidate(id)||id==='earth'||isGiant(id)||isFrontier(id)||isSolarAir(id)
export const keplerAirTop=860000
export const isJovian=(id:Key)=>id==='jupiter'||id==='io'||id==='europa'||id==='ganymede'||id==='callisto'||id==='amalthea'||id==='himalia'
export const parentOf=(id:Key):Key=>isImperial(id)?imperialOrbits[id].center:isAdded(id)?solar[id].parent:exotic(id)?systems[regionOf(id)].focus:
 id==='earth'||id==='jupiter'||id==='sun'?'sun':id==='moon'?'earth':'jupiter'
// Only projected directions between fictional and observed sky positions
// are meaningful. Do not report the invented anchor as a measured range.
export const fictionalLink=(a:Key,b:Key)=>imperialBody(a)||imperialBody(b)||(regionOf(a)==='gargantua')!==(regionOf(b)==='gargantua')
export const farVector=(to:Key,from:Key)=>delta(systems[regionOf(to)].offset,systems[regionOf(from)].offset)
const earth=398600.435436e9,solarR=695700e3
export const spinPeriod=.0062185319380283
// The companion's photospheric radius, both stellar masses and the
// binary period fix the physical scale of the X-ray binary.
export type Profile={name:string,gm:number,radius:number,period:number,alt:number,zone:number,color:string,
 min:number,max:number,description:string}
const origin=(name:string,gm:number,r:number,seconds:number,alt:number,zone:number,color:string,min:number,max:number,description:string):Profile=>
 ({name,gm,radius:r,period:seconds,alt,zone,color,min,max,description})
const blackGM=21.2*compactGM,quasarGM=10**9.06*compactGM
const qRadius=schwarzschild(quasarGM)
export const catalog:Record<OuterId,Profile>={
 ...surveyProfiles,
 kepler16b:origin('Kepler-16 b',.333*126686531.9e9,.7538*71492000,38900,3900,4e9,'#71cfcd',900,1200000,
  'A cold gas giant orbiting two stars every 229 days. Try a simulated descent through a hypothetical hydrogen–helium atmosphere.'),
 k16a:origin('Kepler-16 A',.6897*compactGM,.6489*solarR,35.1*86400,655000,15e9,'#ffb363',240000,5000000,
  'The larger star of the pair is an orange K dwarf. Observe its smaller red companion in their 41-day orbit.'),
 k16dwarf:origin('Kepler-16 B',.20255*compactGM,.22623*solarR,32*86400,305000,8e9,'#ff8257',96000,3200000,
  'A cool red dwarf. Together the two stars orbit a common center of mass inside the orbit of Kepler-16 b.'),
 cygnus:origin('Cygnus X-1',blackGM,schwarzschild(blackGM),Infinity,68000,15e9,'#ff985d',16000,6000000,
  'A 21.2-solar-mass black hole feeds on wind from a blue supergiant. Chase view uses a long lens to resolve the inner disk.'),
 hde:origin('HDE 226868',40.6*compactGM,22.3*solarR,5.6*86400,2600000,21e9,'#9bceff',1500000,4700000,
  'The blue supergiant feeds Cygnus X-1. For a longer stay, use Auto inclination at the suggested height. The black hole strongly disturbs other approaches.'),
 lich:origin('Lich',1.4*compactGM,12000,spinPeriod,22000,Infinity,'#92dfff',6000,9500000,
  'PSR B1257+12 spins 161 times per second. Its radio beams are shown in false color and slow motion.'),
 draugr:origin('Draugr',.02*earth,.338*6378100,25.26*86400,130,56e6,'#dd9b86',40,15000,
  'The innermost known pulsar planet has about twice the mass of the Moon. Try a powered landing on its modeled rocky surface.'),
 poltergeist:origin('Poltergeist',4.3*earth,1.91*6378100,66.54*86400,880,380e6,'#75d9c8',90,110000,
  'A super-Earth circling Lich every 66.5 days. We assume a bare surface. Braking to land exceeds the ship’s fuel budget.'),
 phobetor:origin('Phobetor',3.9*earth,1.8*6378100,98.21*86400,1120,440e6,'#b399e6',90,140000,
  'A super-Earth on the outermost known orbit around Lich. Surface colors are illustrative. A powered landing exceeds the fuel budget.'),
 quasar:origin('3C 273',quasarGM,qRadius,Infinity,Math.round(37*qRadius/1000),Infinity,'#8dcfff',Math.ceil(9*qRadius/1000),Math.floor(400*qRadius/1000),
  'An active galactic nucleus 2.5 billion light-years away. A luminous disk and a relativistic jet surround the central black hole.'),
 gargantua:origin('Gargantua',gargantuaGM,gargantuaRs,Infinity,Math.round(37*gargantuaRs/1000),Infinity,'#ffc980',Math.ceil(4*gargantuaRs/1000),Math.floor(160*gargantuaRs/1000),
  'A fictional black hole of 100 million solar masses. Explore its golden disk, cross the horizon, or visit three contrasting worlds.'),
 miller:origin('Miller',8.5*2150000**2,2150000,28*3600,285,11.5e6,'#76d7f0',220,2500,
  'A shallow global ocean under a stormy sky. Splash down between long tidal waves and compare clocks near Gargantua.'),
 mann:origin('Mann',6.6*2400000**2,2400000,34*3600,260,38e6,'#d7e5ff',205,2500,
  'Ice ridges and frozen clouds above a cold landscape. Keep the cabin sealed in the ammonia haze.'),
 edmunds:origin('Edmunds',7.25*2650000**2,2650000,25.3*3600,300,100e6,'#f3a277',230,2500,
  'A temperate desert with layered rock and broad valleys. Descend through the nitrogen and oxygen atmosphere.')
}
export type State={p:V,v:V}
const pair=(a:OuterId,b:OuterId,period:number,ecc:number,phase:number,tilt=0)=>{
 const mu=catalog[a].gm+catalog[b].gm
 const size=Math.cbrt(mu*(period/TAU)**2)
 return {a,b,period,ecc,phase,tilt,size,ratio:catalog[b].gm/mu}
}
const binary=pair('cygnus','hde',5.599829*86400,.018,.85)
const kepler=pair('k16a','k16dwarf',41.07922*86400,.15944,-1.27)
const keplerPlanet={...pair('k16a','kepler16b',228.776*86400,.0069,.45),size:.7048*AU}
const planets=[pair('lich','draugr',25.262*86400,.0,.22),pair('lich','poltergeist',66.5419*86400,.0186,1.64,.015),pair('lich','phobetor',98.2114*86400,.0252,-1.44,.062)]
// Circular, external orbits for the flight chart. Keep these separate from
// the comparison clock at the near-extremal Kerr limit.
function companion(id:FrontierId,phase:number,tilt:number){
 const size=companionRadii[id]*gargantuaRs
 return {...pair('gargantua',id,TAU*Math.sqrt(size**3/gargantuaGM),0,phase,tilt),size}
}
const companions={
 miller:companion('miller',1.24,.088),
 mann:companion('mann',-1.13,-.145),
 edmunds:companion('edmunds',2.31,.204)
}
// The x,z plane is the reference plane in each independent barycentric
// frame. Phases are chosen to give a useful opening view, not an ephemeris
// for a particular observation date.
function ellipse(q:typeof binary,t:number,scale:number,out:State){
 const w=TAU/q.period,m=(w*t+q.phase)%TAU,e=q.ecc
 let E=m
 for(let j=0;j<5;j++)E-=(E-e*Math.sin(E)-m)/(1-e*Math.cos(E))
 const c=Math.cos(E),s=Math.sin(E),z=Math.sqrt(1-e*e),a=q.size*scale,d=w*a/(1-e*c)
 const y=Math.sin(q.tilt),h=Math.cos(q.tilt)
 out.p.set(a*(c-e),a*s*z*y,-a*s*z*h)
 out.v.set(-s*d,d*c*z*y,-d*c*z*h)
 return out
}
export function outerState(id:OuterId,t:number,out:State={p:v(),v:v()}):State{
 if(isSurvey(id))return surveyPosition(id,t,out)
 switch(id){
  case 'k16a':case 'k16dwarf':return ellipse(kepler,t,(id===kepler.b?1:0)-kepler.ratio,out)
  case 'kepler16b':return ellipse(keplerPlanet,t,1,out)
  case 'cygnus':case 'hde':return ellipse(binary,t,(id===binary.b?1:0)-binary.ratio,out)
  case 'miller':case 'mann':case 'edmunds':return ellipse(companions[id],t,1,out)
  case 'draugr':case 'poltergeist':case 'phobetor':return ellipse(planets[id==='draugr'?0:id==='poltergeist'?1:2],t,1,out)
  default:out.p.setScalar(0);out.v.setScalar(0);return out
 }
}
export function traceSystem(id:OuterId,time:number,count=240){
 const period=isSurvey(id)?surveyPeriod(id):isFrontier(id)?companions[id].period:id==='cygnus'||id==='hde'?binary.period:id==='kepler16b'?keplerPlanet.period:id==='k16a'||id==='k16dwarf'?kepler.period:planets.find(item=>item.b===id)?.period
 return period?Array.from({length:count+1},(_,i)=>outerState(id,time+period*i/count).p):[]
}

