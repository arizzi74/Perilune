import {solar,solarAirTop,SolarAirId} from './solar'
import type {Air} from './atmosphere'
import {clamp,TAU} from './math'

// A hypothetical pressure vessel for deep sounding. The outer fairing and
// engine bays flood as pressure rises. The core retains a sealed volume.
export const HULL_BAR=1000
export const HULL_LIMIT=HULL_BAR*1e5
export const PRESSURE_LOSS='Pressure limit reached · '+HULL_BAR+' bar'
export const SEALED_VOLUME=57
const vacuum:Air={pressure:0,density:0,temperature:0,sound:0,layer:'Exosphere'}
type Column={gm:number,radius:number,period:number}
function heightEnergy(b:Column,h:number){
 const r=b.radius,spin=TAU/b.period
 return b.gm*h/(r*(r+h))-spin*spin*h*(2*r+h)/3
}
// Integrate a dry, convective mixture from the reference level with
// dT/dPhi = -1/cp. An isothermal cap avoids negative temperatures. The
// fluid deep below the observed layers is an ideal-mixture approximation.
export function convective(b:Column,h:number,top:number,t0:number,cap:number,gas:number,gamma:number,ref=1e5,anchor=0):Air{
 if(h>top)return vacuum
 const phi=heightEnergy(b,h)-heightEnergy(b,anchor)
 const cp=gas*gamma/(gamma-1)
 const temperature=Math.max(cap,t0-phi/cp)
 const pressure=ref*(temperature/t0)**(cp/gas)*Math.exp(-Math.max(0,phi-cp*(t0-cap))/(gas*cap))
 return {temperature,pressure,density:pressure/(gas*temperature),sound:Math.sqrt(gamma*gas*temperature),layer:''}
}
// Rejoin the Galileo ASI observations at their deepest measured row.
// Preserve measured p,T and density exactly, with no plateau past 22 bar.
const jovian={gm:126686531.9e9,radius:71492e3,period:35729.711}
export function belowGalileo(h:number,row:number[]){
 const [z,p,t,rho]=row
 const a=convective(jovian,h,1e6,t,100,p/(rho*t),1.4,p,z)
 a.layer=a.pressure>1.8e7?'Hot hydrogen':'Deep convection'
 return a
}
const mixtures={
 saturn:[134,82,2.07,1.40],uranus:[76,52,2.64,1.39],neptune:[72,55,2.61,1.39],
 venus:[737,215,43.45,1.20],mars:[210,141,43.34,1.27],titan:[93.65,70,28.6,1.30],
 pluto:[42,40,28.0,1.4],triton:[38,36,28.0,1.4]
} as const
const surface={venus:9.2e6,mars:610,titan:146700,pluto:1.1,triton:1.4,saturn:1e5,uranus:1e5,neptune:1e5}
export function localColumn(id:SolarAirId,h:number):Air{
 const top=solarAirTop[id]
 if(h>top)return vacuum
 const [t,min,mw,gamma]=mixtures[id]
 const gas=8314.462618/mw
 const air=convective(solar[id],h,top,t,min,gas,gamma,surface[id])
 const bar=air.pressure*1e-5
 if(id==='saturn'){
  air.layer=bar>150?'Hot hydrogen':bar>25?'Deep convection':bar>8?'Water cloud region':bar>2.2?'Ammonium hydrosulfide':bar>.45?'Ammonia ice':bar>.06?'Upper haze':'Stratosphere'
 }else if(id==='uranus'||id==='neptune'){
  air.layer=bar>350?'Deep convection':bar>110?'Water cloud region':bar>25?'Ammonium hydrosulfide':bar>3?'Hydrogen sulfide ice':bar>.7?'Methane ice':bar>.07?'Methane haze':'Stratosphere'
 }else if(id==='venus'){
  air.layer=h<47e3?'Carbon dioxide':h<70e3?'Sulfuric acid clouds':h<100e3?'Upper haze':'Thermosphere'
 }else if(id==='mars'){
  air.layer=h<12e3?'Dust layer':h<48e3?'Ice clouds':h<97e3?'Mesosphere':'Thermosphere'
 }else if(id==='titan'){
  air.layer=h<14e3?'Methane weather':h<38e3?'Methane clouds':h<265e3?'Organic haze':'Upper atmosphere'
 }else{
  // Solar heating creates a pronounced temperature inversion above
  // Pluto's nitrogen frost. Integrate the linear part analytically.
  if(h>0){
   const b=solar[id],cap=id==='pluto'?97:74,limit=heightEnergy(b,id==='pluto'?26000:50000)
   const phi=heightEnergy(b,h),slope=(cap-t)/limit
   air.temperature=Math.min(cap,t+slope*phi)
   air.pressure=surface[id]*(t/air.temperature)**(1/(slope*gas))*Math.exp(-Math.max(0,phi-limit)/(gas*cap))
   air.density=air.pressure/(gas*air.temperature)
   air.sound=Math.sqrt(gamma*gas*air.temperature)
  }
  air.layer=h<48e3?'Nitrogen haze':'Upper atmosphere'
 }
 return air
}
export function buoyancy(rho:number,mass:number,gravity:number){
 return gravity*clamp(rho*SEALED_VOLUME/mass,0,.98)
}
