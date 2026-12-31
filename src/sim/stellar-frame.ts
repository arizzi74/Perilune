import {AU,B,type Key,limits,regionOf,regions,systems,LIGHT_YEAR} from './world'
import {type V,v} from './math'
import {imperialSystems,type ImperialRegion} from '../imperium/orbits'
import {installGalaxy} from '../expedition/galaxy/install'
import {systemAt} from '../expedition/galaxy/model'
import {fromInertial,nearAddress,neighborhood,position,toInertial,chartDirection,GALAXY_RADIUS} from '../expedition/galaxy/spatial'

// Each ephemeris has a separate local origin. Include the whole chart,
// plus every selectable orbit, in the neighborhood of its stellar anchor.
const minimum=140*AU
const neighborhoods=[...new Set([...regions,...Object.keys(imperialSystems) as ImperialRegion[]])].map(region=>{
 const system=systems[region]
 const reach=Math.max(...system.members.map(id=>B[id].r+limits(id).max*1000))
 return {region,system,radius:Math.max(minimum,system.span*1.35,system.span+reach)}
})

// Generated orbits end within 370 AU before the small realization and
// eccentricity corrections. The chart spans 1.15 times the last apoapsis.
// Bound the inverse lookup so an open-space point never needs to scan the
// whole disk or create a trail of systems in the flight catalog.
const searchRadius=800*AU/LIGHT_YEAR
const generatedReach=(span:number)=>Math.max(minimum,1.35*span)

export function mapRegion(origin:Key,local:V){
 const home=regionOf(origin)
 if(local.lengthSq()<=minimum**2||home.startsWith('mw')&&local.lengthSq()<=generatedReach(systems[home].span)**2)return home
 const global=local.clone().add(systems[home].offset)
 for(const {region,system,radius} of neighborhoods){
  if(global.distanceToSquared(system.offset)<=radius*radius)return region
 }
 // Resolve the dimensional address from its position even on a fresh
 // session. The result must never depend on which stars we visited first.
 const point=fromInertial(global),address=nearAddress(point,searchRadius)
 if(address){
  const system=systemAt(address),last=system.planets.at(-1)!.orbit
  const reach=generatedReach(1.15*last.size*(1+last.e))
  if(point.distanceToSquared(system.pos)<=(reach/LIGHT_YEAR)**2){
   installGalaxy(system)
   return system.region
  }
 }
 return home
}

// Sweep the inertial displacement before taking a long field step. Enter
// each new chart in the outer tenth of its chord, where no planets orbit,
// so the next step sees its stars and moons in the ordinary local governor.
// Short steps already resolve the padded shell and need no second lookup.
export function stellarRange(origin:Key,local:V,dir:V,range:number){
 if(range<=.2*minimum||range<minimum&&local.lengthSq()<(minimum-range)**2)return range
 const home=regionOf(origin),offset=systems[home].offset
 const aim=v(),miss=v()
 function entry(radius:number){
  const along=aim.dot(dir)
  if(along<=0||along>range+radius)return Infinity
  // The perpendicular distance, formed without subtracting nearly equal
  // squared lengths, stays accurate on a flight of many light years.
  const inside=radius*radius-miss.crossVectors(aim,dir).lengthSq()
  return inside>0?along-.9*Math.sqrt(inside):Infinity
 }
 for(const target of neighborhoods){
  if(target.region===home)continue
  aim.subVectors(target.system.offset,offset).sub(local)
  const stop=entry(target.radius)
  if(stop>0&&stop<range)range=stop
 }
 // Cover the ray with short overlapping spheres in the Milky Way index.
 // Every address in each sphere is tested. Build the actual system only
 // for a ray piercing the maximum orbital envelope, never a distant star.
 const start=fromInertial(aim.copy(local).add(offset))
 const step=chartDirection(dir)
 const center=v(),point=v()
 let first=0,last=range/LIGHT_YEAR
 // Clip to the galaxy before iterating, including flights from outside it.
 for(const axis of ['x','y','z'] as const){
  const bound=(axis==='y'?40000:GALAXY_RADIUS)+searchRadius
  if(step[axis]===0){
   if(Math.abs(start[axis])>bound)return range
  }else{
   const a=(-bound-start[axis])/step[axis],b=(bound-start[axis])/step[axis]
   first=Math.max(first,Math.min(a,b));last=Math.min(last,Math.max(a,b))
  }
 }
 for(let lo=first;lo<last;lo+=2){
  const hi=Math.min(lo+2,last)
  center.copy(start).addScaledVector(step,(lo+hi)*.5)
  for(const n of neighborhood(center,(hi-lo)*.5+searchRadius,Number.MAX_SAFE_INTEGER)){
   if(home==='mw'+n)continue
   aim.copy(toInertial(position(n,point))).sub(offset).sub(local)
   if(entry(searchRadius*LIGHT_YEAR)>=range)continue
   const outer=systemAt(n).planets.at(-1)!.orbit
   const stop=entry(generatedReach(1.15*outer.size*(1+outer.e)))
   if(stop>0&&stop<range){range=stop;last=Math.min(last,stop/LIGHT_YEAR)}
  }
 }
 return range
}
