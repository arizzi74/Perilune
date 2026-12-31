import {isImperial,worldOf,imperialAir} from '../imperium/orbits'
import {isSolarAir} from './solar'
import {knownAir,galaxyPlanets} from '../expedition/galaxy/registry'
import {otherGiant,surveyAir,giantThermal,candidate} from './survey'
import {belowGalileo,localColumn,convective} from './columns'
import profiles from './profiles.json'
import {Key,catalog,isGiant,isFrontier,FrontierId,frontierAirTop,keplerAirTop} from './catalog'
import {clamp,mix} from './math'
export type Air={pressure:number,temperature:number,density:number,sound:number,layer:string}
// Fictional columns in SI units. The lower layer follows a prescribed
// fraction of the dry adiabatic lapse rate. Integrate hydrostatic balance
// in geopotential so density and pressure are continuous at the tropopause.
const climates={
 miller:{p:112000,t:295,cap:203,gas:290,gamma:1.39,lapse:.58,low:'Marine layer',cloud:'Storm clouds'},
 mann:{p:84000,t:218,cap:163,gas:288,gamma:1.4,lapse:.72,low:'Ammonia haze',cloud:'Ice clouds'},
 edmunds:{p:94000,t:284,cap:198,gas:287.05,gamma:1.4,lapse:.76,low:'Desert air',cloud:'Dust haze'}
} as const
function frontierAtmosphere(id:FrontierId,h:number):Air{
 const b=catalog[id],r=b.radius,spin=2*Math.PI/b.period
 if(h>frontierAirTop[id])return {pressure:0,density:0,temperature:0,sound:0,layer:'Exosphere'}
 const {p,t,cap,gas,gamma,lapse,low,cloud}=climates[id]
 const geopotential=b.gm*h/(r*(r+h))-spin*spin*h*(2*r+h)/3
 const slope=lapse*(gamma-1)/(gamma*gas)
 const transition=(t-cap)/slope
 const temperature=Math.max(cap,t-geopotential*slope)
 const pressure=p*(temperature/t)**(1/(slope*gas))*Math.exp(-Math.max(0,geopotential-transition)/(gas*cap))
 const density=pressure/(gas*temperature)
 const layer=h<3600?low:geopotential<transition?cloud:pressure>1?'Stratosphere':'Upper atmosphere'
 return {pressure,density,temperature,layer,sound:Math.sqrt(gamma*gas*temperature)}
}
// Kepler-16 b has a measured mass and transit radius, but no descent
// sounding. This illustrative H2-He column takes the catalog radius as
// the 1-bar datum. A dry adiabat joins a cold isothermal upper atmosphere.
// Use the spherical average centrifugal correction (mean sin²θ = 2/3).
function twinAtmosphere(h:number):Air{
 if(h>keplerAirTop)return {pressure:0,density:0,temperature:0,sound:0,layer:'Exosphere'}
 const b=catalog.kepler16b,r=b.radius
 const gas=8314.462618/2.30,gamma=1.4,cp=gas*gamma/(gamma-1)
 const omega=2*Math.PI/b.period
 const geopotential=b.gm*h/(r*(r+h))-omega**2*h*(2*r+h)/3
 const t0=232,tropopause=165,transition=cp*(t0-tropopause)
 const temperature=Math.max(tropopause,t0-geopotential/cp)
 const pressure=1e5*(temperature/t0)**(cp/gas)*Math.exp(-Math.max(0,geopotential-transition)/(gas*tropopause))
 const density=pressure/(gas*temperature)
 const layer=pressure>=7e5?'Deep convection':pressure>=1.8e5?'Lower cloud deck':pressure>=2e4?'Upper cloud deck':
  pressure>=700?'High haze':pressure>1?'Stratosphere':'Upper atmosphere'
 return {pressure,density,temperature,layer,sound:Math.sqrt(gamma*gas*temperature)}
}
export function atmosphere(id:Key,h:number):Air{
 if(isImperial(id)){
  const w=worldOf(id),top=imperialAir[id]
  if(top<=0||h>top)return {pressure:0,density:0,temperature:0,sound:0,layer:'Exosphere'}
  const a=convective(catalog[id],h,top,w.temperature,w.temperature*.72,288,1.30,w.pressure)
  a.layer=h<3500?w.biome==='desert'?'Spice haze':w.biome==='ocean'?'Sea mist':w.biome==='industrial'?'Industrial haze':
   w.gasGiant?'Cloud platform':w.biome==='storm'?'Rain bands':'Boundary layer':h<11000?'Weather layer':h<41000?'Stratosphere':'Upper atmosphere'
  return a
 }
 if(otherGiant(id)){
  const {temp}=giantThermal[id]!,top=surveyAir[id]!
  const a=convective(catalog[id],h,top,temp,.71*temp,3614,1.4)
  if(h<=top)a.layer=a.pressure>=2e6?'Deep convection':a.pressure>=2e5?'Lower cloud deck':a.pressure>1e4?(temp>=950?'Mineral clouds':'Upper cloud deck'):a.pressure>=50?'High haze':'Upper atmosphere'
  return a
 }
 if(candidate(id)){
  const cold=['trappistf','trappistg','kepler186f','teegardenc'].includes(id)
  const top=surveyAir[id]!
  const world=knownAir(id)?galaxyPlanets.get(id):undefined
  const a=world?convective(catalog[id],h,top,world.temperature,.71*world.temperature,288,1.28,world.pressure):
   convective(catalog[id],h,top,cold?242:286,cold?168:203,288,1.28,cold?126000:97000)
  if(h<=top)a.layer=h<4000?'Lower atmosphere':h<13000?'Cloud layer':h<44000?'Stratosphere':'Upper atmosphere'
  return a
 }
 if(isSolarAir(id))return localColumn(id,h)
 if(id==='kepler16b')return twinAtmosphere(h)
 if(isFrontier(id))return frontierAtmosphere(id,h)
 if(id!=='earth' && id!=='jupiter')return {pressure:0,density:0,temperature:0,sound:0,layer:'Vacuum'}
 const table=profiles[id],jovian=id==='jupiter'
 if(jovian&&h<table[0][0])return belowGalileo(h,table[0])
 let lo=0, hi=table.length-1
 if(h>table[hi][0])return {pressure:0,density:0,temperature:0,sound:0,layer:'Exosphere'}
 while(hi-lo>1){const mid=(lo+hi)>>1;if(table[mid][0]<h)lo=mid;else hi=mid}
 const a=table[lo],b=table[hi]
 const k=clamp((h-a[0])/(b[0]-a[0]))
 const pressure=a[1]*(b[1]/a[1])**k
 const density=a[3]*(b[3]/a[3])**k
 const temperature=mix(a[2],b[2],k)
 const layer=jovian?
   pressure>=5e5?'Water cloud region':pressure>=1.8e5?'Ammonium hydrosulfide':pressure>=4e4?'Ammonia cloud region':pressure>=1e4?'Upper haze':h>320e3?'Thermosphere':'Stratosphere':
   h>=500e3?'Exosphere':h>85e3?'Thermosphere':h>50e3?'Mesosphere':h>11e3?'Stratosphere':'Troposphere'
 return {pressure,density,temperature,layer,sound:Math.sqrt((jovian?1.43:1.4)*pressure/density)}
}
// Stagnation-region flux in W/m². Earth: Sutton–Graves (SI).
// Gas giants: H2-He proxy with a separate high-velocity radiation term.
export function heatFlux(id:Key,rho:number,speed:number,nose=4.2){
 if(!rho||speed<300)return 0
 const base=Math.sqrt(rho/nose)*speed**3
 return isGiant(id)?base*(6.55e-5+8e-5*clamp(speed/47000,0,1.3)**5):base*1.74153e-4
}
// Fraction of the nominal ablative layer consumed each second.
export const ablationRate=(giant:boolean,flux:number)=>Math.max(0,flux-4e5)/(giant?7.5e9:9e8)
export function thermal(dt:number,current:number,flux:number,ambient:number,rho:number,v:number){
 // Thin radiating/ablating outer layer. Limit the gas-side temperature at low Mach.
 const incident=Math.min(flux,4.9e-8*(ambient+v*v/1800)**4)
 const rad=4.9e-8*(current**4-220**4)
 const exchange=(Math.min(5,rho*2e5)+Math.min(800,Math.sqrt(Math.max(0,rho))*Math.sqrt(v)*8))*(current-Math.max(220,ambient))
 const loss=Math.max(0,current-2650)*Math.min(1.5e5,Math.max(1500,incident/1200))
 return clamp(current+dt*(incident-rad-exchange-loss)/26000,135,5200)
}
