import {mix,smooth} from '../sim/math'
import type {Flight} from '../sim/flight'
import {B,isJovian} from '../sim/world'
import {ENCLOSURE,novaAge} from './state'

// The shell, vehicle lighting and audio crossing all use the same fiction clock.
// Distances outside the renderer are metres. The shock radius is in equatorial Rj.
export function novaShockRadius(age:number){
 const t=Math.max(0,age-2.8)
 return 1+.44*t*t/(t+.55)
}

// Keep the photosphere on the flight model's ellipsoid near the atmosphere.
// A sphere at the equatorial radius would engulf a polar observer 4,638 km up.
export function novaAxisRatio(age:number,distance:number){
 const {r,b}=B.jupiter
 const round=smooth(age,2.12,4.87)*smooth(distance/r,1.02,1.3)
 return mix(r/b,1,round)
}

export function novaShockAt(age:number,distance:number){
 const offset=novaShockRadius(age)-distance/B.jupiter.r
 return smooth(age,2.8,3.8)*(1-smooth(age,15,27))*
  smooth(offset,-.12,0)*(1-smooth(offset,0,.24))
}

function tint(a:number,b:number,t:number){
 const channel=(s:number)=>Math.round(((a>>s)&255)*(1-t)+((b>>s)&255)*t)<<s
 return channel(16)|channel(8)|channel(0)
}

export function jovianIllumination(age:number,distance:number,quiet=false){
 const ignition=smooth(age,1.9,3.95)
 const flare=ignition*(1-smooth(age,4,9))
 const shock=novaShockAt(age,distance)
 const rise=.27*smooth(age,0,2.4)+2.32*ignition
 const transient=(quiet?.25:1)*(2.1*flare+1.55*shock)
 // Smooth inverse-square falloff with a finite near field for close passes.
 const strength=(rise+transient)/(1+(distance/(B.jupiter.r*6.4))**2)
 const gold=tint(0xff6435,0xffcf92,ignition)
 const color=tint(tint(gold,0xffefe3,flare),0x92dfff,shock*(quiet?.25:.88))
 return {strength,color}
}

// Both reflection probes have a local planetary disc and a separate distant
// light. Only one should render Jupiter. Phase 0 → 1 closes the dark mantle,
// 1 → 2 brings up the photosphere. From a moon, use its true angular size.
const ordinary={phase:0,radius:0}
export function jovianProbe(f:Flight){
 if(f.odyssey?.chapter!=='jupiter'||f.s.deep||!isJovian(f.d.id))return ordinary
 const age=novaAge(f)
 if(f.d.id==='jupiter'){
  const phase=smooth(age,-.83*ENCLOSURE,-.05*ENCLOSURE)+smooth(age,.07,4.2)
  return {phase,radius:0}
 }
 if(age<0)return ordinary
 const distance=f.s.relative(f.e,'jupiter').length()
 return {phase:0,radius:Math.min(1,B.jupiter.r/Math.max(1,distance))}
}

// Inverse of the expanding front. This keeps local impact cues aligned
// even when the pilot is coasting at a different orbital radius.
export function shockArrival(distance:number){
 const a=Math.max(0,distance/B.jupiter.r-1)/.44
 return 2.8+.5*(a+Math.sqrt(a*(a+2.2)))
}
