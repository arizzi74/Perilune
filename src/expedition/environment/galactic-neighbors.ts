import {v} from '../../sim/math'
import {starClass,starColors,starMatches,systemAt} from '../galaxy/model'
import {SUN,inertialDirection,neighborhood,position,unit} from '../galaxy/spatial'

// IAU 2015 B2 solar bolometric magnitude, with distance in light years.
// This is an exposure proxy. The game has no passband photometry.
export const apparentMagnitude=(luminosity:number,distance:number)=>
 4.74-2.5*Math.log10(luminosity)+5*Math.log10(distance/32.615638)

// Rank candidates cheaply. The final colors, distances and luminosities
// come from the same systems that can be inspected on the galaxy map.
const prior={M:.015,K:.25,G:1,F:3,A:16,B:250,WD:.002,RG:95}
function estimate(n:number){
 const main=prior[starClass(unit(n,17))]
 const extra=starMatches(n,'binary')?prior[starClass(unit(n,18)*.922)]:0
 return main+extra
}

export function neighboringLights(address:number,compact=false){
 const p=position(address),point=v()
 // The outer sample finds luminous giants and hot stars. A second,
 // denser search covers the nearest few parsecs in crowded regions.
 const group=new Set(neighborhood(p,70,820,address))
 for(const n of neighborhood(p,16,420,address))group.add(n)
 group.delete(address)
 const ranked=Array.from(group,n=>({n,weight:estimate(n)/position(n,point).distanceToSquared(p)}))
 ranked.sort((a,b)=>b.weight-a.weight||a.n-b.n)
 // Keep the same brightest candidates on touch devices while avoiding
 // the cost of realizing the fainter half of the sample on arrival.
 const result=ranked.slice(0,compact?24:48).map(({n})=>{
  const {stars,pos}=systemAt(n)
  // Neighboring binaries are unresolved at interstellar distances.
  const luminosity=stars.reduce((s,x)=>s+x.luminosity,0)
  const color=stars.reduce((a,b)=>a.luminosity>b.luminosity?a:b).color
  return {address:n,offset:inertialDirection(pos.clone().sub(p)),luminosity,color}
 })
 if(p.distanceToSquared(SUN)<120*120)
  result.push({address:0,offset:inertialDirection(SUN.clone().sub(p)),luminosity:1,color:starColors.G})
 return result
}
