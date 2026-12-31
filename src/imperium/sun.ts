import type {ImperiumId} from './worlds'
import {worldOf,isImperial,imperialOrbits,imperialMeridian} from './orbits'
import {RAD,TAU,wrap} from '../sim/math'

export const lighting={day:'Daylight',dawn:'First light',high:'High sun',sunset:'Sunset',night:'Night',storm:'Sandstorm'}
export type LocalLight=keyof typeof lighting
export const isLocalLight=(val:unknown):val is LocalLight=>typeof val==='string'&&Object.hasOwn(lighting,val)

// Place the actual meridian at the requested hour angle. A moon follows
// the solar longitude of its parent, with a small topocentric shift due
// to the moon's own independent position in the ephemeris.
export function lightEpoch(id:ImperiumId,phase:LocalLight,after=0){
 const orbit=imperialOrbits[id],parent=isImperial(orbit.center)?imperialOrbits[orbit.center]:orbit
 const omega=TAU/(worldOf(id).dayHours*3600)-TAU/parent.period
 const elapsed=phase==='day'||phase==='storm'?0:parent.phase-Math.PI/2-imperialMeridian(id)+(
  phase==='dawn'?Math.PI+5.9*RAD:phase==='high'?Math.PI*1.52:phase==='night'?27.5*RAD:-3.8*RAD)
 const day=TAU/omega
 const t=wrap(elapsed)/omega
 if(after<=t)return t
 return t+day*Math.ceil((after-t)/day)
}
