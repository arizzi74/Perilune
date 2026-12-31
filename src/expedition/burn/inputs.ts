import type {Flight} from '../../sim/flight'
import type {BurnOrder} from '../../sim/burn'
import {clamp,TAU} from '../../sim/math'
import {elements} from '../../sim/orbit'

export const velocityAxes=['along','radial','normal'] as const
export type Component=typeof velocityAxes[number]
export const componentNames={along:'Along track',radial:'Radial',normal:'Normal'}
export const presets=['raise','lower','tilt','entry'] as const
export type Preset=typeof presets[number]
export function entryExample(f:Flight){
 return f.s.vehicle==='pl01'&&f.d.id==='earth'&&Math.abs(f.d.alt-420000)<45000&&Math.abs(f.d.vr)<80&&Math.abs(f.d.tangential-f.d.ve)<80
}

// Keep the signed decimal inputs usable with either a period or a decimal
// comma. In particular an empty box while editing is not a request for zero.
export function parseQuantity(raw:string){
 const token=raw.trim().replace(/^−/,'-').replace(',','.')
 if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(token))return NaN
 const value=Number(token)
 return Number.isFinite(value)&&Math.abs(value)<1e9?value:NaN
}
export function displayQuantity(x:number){
 return Number.isFinite(x)?String(Math.round(x*100)/100):''
}
export function initialOrder(f:Flight,preset:Preset):BurnOrder{
 if(preset==='entry'&&entryExample(f))return {delay:60,along:-135,radial:0,normal:0}
 // Give small moons and asteroids correspondingly small examples.
 const impulse=Math.max(.01,Math.floor(Math.min(50,f.d.tangential*.018,f.s.deltaV*.08)*100)/100)
 return {delay:0,along:preset==='tilt'?0:preset==='raise'?impulse:-impulse,radial:0,normal:preset==='tilt'?impulse:0}
}
export function sliderMax(f:Flight){
 return Math.max(.02,Math.min(f.s.deltaV,Math.max(1,f.d.tangential*.35)))
}
export function fromSlider(p:number,span:number){
 // A cubic central region gives fine control of small burns. Exact values
 // and larger maneuvers remain available in the adjacent numeric field.
 const t=clamp(p/1000,-1,1)
 return Math.round(span*t**3*100)/100
}
export function toSlider(x:number,span:number){
 return Number.isFinite(x)?Math.round(1000*Math.cbrt(clamp(x/span,-1,1))):0
}
export function apsisTimes(f:Flight,limit:number){
 const {e,trueAnomaly,period}=elements(f.d.b,f.s.p,f.s.u)
 const empty={pe:NaN,ap:NaN}
 if(e<.0001||e>=1||!Number.isFinite(period)||period<=0)return empty
 // Estimate the time of each apsis from instantaneous osculating elements.
 // The preview then integrates the full gravity field to the specified time.
 const E=Math.atan2(Math.sqrt(1-e*e)*Math.sin(trueAnomaly),e+Math.cos(trueAnomaly))
 const M=E-e*Math.sin(E)
 const next=(angle:number)=>{
  let t=((angle-M+TAU)%TAU)/TAU*period
  if(t<.5)t+=period
  return t<=limit?Math.floor(t*100)/100:NaN
 }
 return {pe:next(0),ap:next(Math.PI)}
}
