import {angularRate,coverage} from '../expedition/environment/ice'
import {TAU} from '../sim/math'

const grains={pitch:10,high:96,low:56}
const wakes={pitch:54,high:160,low:96}
const tiers=[grains,wakes]

export const ringRowStride=12
export const ringRowCapacity=grains.high+wakes.high
export const ringColumns=(low:boolean)=>low?wakes.low:wakes.high
export const ringParticleCapacity=grains.high**2+wakes.high**2

function mix32(value:number){
 value=Math.imul(value^(value>>>16),0x7feb352d)
 value=Math.imul(value^(value>>>15),0x846ca68b)
 return (value^(value>>>16))>>>0
}

// Keep the large orbital angle and radius in doubles. The GPU gets the
// integer azimuth index and a small fraction, even across a longitude seam.
export function ringOrbitRows(radius:number,angle:number,time:number,low:boolean,buffer:Float32Array,ids:Uint32Array){
 let rows=0
 for(const [tier,{pitch,high,low:compact}] of tiers.entries()){
  const count=low?compact:high,half=count/2
  const extent=(half-3)*pitch
  const center=Math.floor(radius/pitch)
  for(let offset=-half;offset<half;offset++){
   const index=center+offset
   const seed=mix32(index^Math.imul(tier+1,0x68e31da4))
   const r=(index+.15+.7*seed/4294967296)*pitch
   const density=coverage(r)
   if(!density)continue
   const phase=angularRate(r)*time%TAU
   const slots=Math.round(TAU*r/pitch)
   const turns=((angle-phase)/TAU%1+1)%1
   const azimuth=turns*slots
   const cell=Math.floor(azimuth)
   const start=rows*ringRowStride
   buffer[start]=r-radius
   buffer[start+1]=TAU*r/slots
   buffer[start+2]=azimuth-cell
   buffer[start+3]=extent
   buffer[start+4]=Math.sin(phase)
   buffer[start+5]=Math.cos(phase)
   buffer[start+6]=density
   buffer[start+7]=tier
   ids[start+8]=seed
   ids[start+9]=cell
   ids[start+10]=slots
   ids[start+11]=count
   rows++
  }
 }
 return rows
}
