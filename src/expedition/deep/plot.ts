import {type V,pole,clamp,RAD,v} from '../../sim/math'
import {type Flight} from '../../sim/flight'
import {regionOf,systems} from '../../sim/world'
import {lightYear} from '../galaxy/spatial'
import {maxDeepLY,arrivalRadius,freeView,findGalaxy,galaxies,direction,validPosition,deepPreset,type DeepState} from './model'

// A log-polar chart centred on Sol. Right ascension is the polar angle.
// Declination is chosen independently so the full volume is addressable and
// the inverse map never requires a lossy guess at the line-of-sight depth.
export const minDeepLY=10000
export const chartRadius=(distance:number)=>Math.log10(1+distance/minDeepLY)/Math.log10(1+maxDeepLY/minDeepLY)
export const chartDistance=(r:number)=>minDeepLY*((1+maxDeepLY/minDeepLY)**r-1)
export function project(p:V){
 const {ra,dec}=direction(p)
 const r=chartRadius(p.length())
 return {x:r*Math.cos(ra*RAD),y:-r*Math.sin(ra*RAD),dec}
}
export function unproject(x:number,y:number,dec:number){
 const r=clamp(Math.hypot(x,y),chartRadius(minDeepLY),1)
 return pole(Math.atan2(-y,x)/RAD,clamp(dec,-90,90)).multiplyScalar(chartDistance(r))
}
export function galaxyDistance(f:Flight,d:DeepState){
 const point=f.s.absolute(f.e).add(systems[regionOf(f.s.primary)].offset).multiplyScalar(1/lightYear)
 return point.distanceTo(v(...d.eye))
}
export function freeCoordinates(ra:number,dec:number,distance:number){
 if(!Number.isFinite(ra)||ra<0||ra>360||!Number.isFinite(dec)||Math.abs(dec)>90||
   !Number.isFinite(distance)||distance<minDeepLY||distance>maxDeepLY)return
 return freeView(pole(ra,dec).multiplyScalar(distance))
}
// Uniform angular bearing. A log-uniform range makes both the Local Group
// and deep voids reachable. Exclude every displayed galaxy's luminous halo.
export function emptyView(rng:()=>number=Math.random){
 for(let attempt=0;attempt<32;attempt++){
  const p=pole(rng()*360,Math.asin(rng()*2-1)/RAD).multiplyScalar(125000*Math.pow(maxDeepLY/125000,rng()))
  if(validPosition(p)&&galaxies.every(g=>g.center.distanceTo(p)>Math.max(g.radius*4,120000)))return freeView(p)
 }
 return deepPreset('void')!
}
// The preview and arrival have the same location in space. Rotate
// about the galaxy center and keep the celestial north reference stable.
export function orbitView(d:DeepState,x:number,y:number,roll=0){
 const g=findGalaxy(d.id)
 if(!g||!Number.isFinite(x)||!Number.isFinite(y))return
 const {ra,dec}=direction(v(...d.eye).sub(g.center))
 const c=Math.cos(roll),s=Math.sin(roll)
 const eye=pole(ra-x*c-y*s,clamp(dec+y*c-x*s,-89.995,89.995))
 return freeView(eye.multiplyScalar(arrivalRadius(g)).add(g.center),g.id,g.id)
}
export function arrivalSide(d:DeepState){
 const g=findGalaxy(d.id)
 if(g){
  const eye=v(...d.eye)
  for(const name of ['portrait','edge','pole']){
   if(eye.distanceTo(v(...deepPreset(g.id,name)!.eye))<1e-6)return name
  }
  return 'custom'
 }
 return 'portrait'
}
export function bookmark(d:DeepState,vehicle:string,side:string){
 const query=new URLSearchParams({deep:d.id,vehicle})
 if(d.id==='point'){
  query.set('ly',d.eye.join(','))
  query.set('look',d.look)
 }
 if(findGalaxy(d.id)&&side!=='portrait'){
  query.set('side',side)
  if(side==='custom')query.set('ly',d.eye.join(','))
 }
 return query
}
