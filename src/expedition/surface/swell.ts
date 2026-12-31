import {smooth} from '../../sim/math'
import {bands,earthGravity,shorelineLimit} from './wave-bands.js'
export {seaVertex,shorelineLimit} from './wave-bands.js'

export function swellWeight(datum:number){return 1-smooth(datum,0,shorelineLimit)}
export function waveRate(gravity:number){return Math.sqrt(gravity/earthGravity)}

export function seaSwell(x:number,z:number,r:number,time:number,storm:number){
 let sum=0
 for(const b of bands){
  if(r>=b.far)continue
  const a=b.height*(.82+b.wind*storm)
  const w=Math.sin(x*b.x+z*b.z+b.omega*time)
  const k=.5*b.k*a
  sum+=a*(w+k*(2*w*w-1))*(1-smooth(r,b.near,b.far))
 }
 return sum
}
