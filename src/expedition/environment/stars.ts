import {isSurveyStar,SurveyStar,surveyStarData} from '../../sim/survey'
import {Ephemeris,Id} from '../../sim/world'
import {shadowCasters} from '../../sim/eclipse'
import {galaxyStars,knownStar} from '../galaxy/registry'
import {v,V} from '../../sim/math'

// Bolometric flux scales as apparent disk area times T⁴. Use each
// observer's own angular radii, even when the stars swap foreground.
export function fluxRatio(a:SurveyStar,b:SurveyStar,radiusA:number,radiusB:number){
 const t=surveyStarData(b).temperature/surveyStarData(a).temperature
 return ((radiusB/radiusA)*t*t)**2
}

// Circumbinary worlds see a compact pair. Project the two eclipse cones
// independently, even when the foreground occulter is itself a star.
export function planetShadows(e:Ephemeris,id:Id,light:V){
 const source=e.lightSource(id)
 const first=shadowCasters(e,id,light,source)
 if(isSurveyStar(source)){
  const companion=e.lightSource(source)
  if(companion!==source&&isSurveyStar(companion)){
   const direction=e.get(companion).p.clone().sub(e.get(id).p).normalize()
   const second=shadowCasters(e,id,direction,companion)
   const ratio=fluxRatio(source,companion,first.width,second.width)
   // Budget four projected disks, retaining up to two per light even
   // in a multiple transit. A single light can use the entire budget.
   const split=Math.min(first.bodies.length,4-Math.min(2,second.bodies.length))
   const bodies=first.bodies.slice(0,split).concat(second.bodies.slice(0,4-split))
   return {...first,bodies,split,secondary:{...second,direction,weight:ratio/(1+ratio)}}
  }
 }
 return {...first,split:first.bodies.length,secondary:undefined}
}

// The same effective temperatures can occur in physically different
// classes. The renderer uses the known class, including for a cool WD.
export function stellarAppearance(id:SurveyStar|'k16a'|'k16dwarf'){
 // Kepler-16 B is an estimate based on its luminosity, ApJ 777, 166.
 const temperature=id==='k16a'?4450:id==='k16dwarf'?3311:surveyStarData(id).temperature
 const spectral=knownStar(id)?galaxyStars.get(id)!.spectral:undefined
 const giant=id==='betelgeuse'||spectral==='RG'
 const degenerate=id==='siriusb'||spectral==='WD'
 const kind=giant?1:degenerate?2:0
 const active=id==='proxima'?1:id==='trappist'?.88:id==='hd189733'?.56:
  giant||degenerate?0:temperature<4000?.34:temperature<6800?.23:.07
 // Sample a Planck curve in three bands, white-balanced to the Sun.
 // Surface contrast, limb darkening and active longitudes are illustrative.
 const channel=(nm:number)=>{
  const c2=1.438776877e7/nm
  return (Math.expm1(c2/5772)/Math.expm1(c2/temperature))**.81
 }
 const tint=v(channel(625),channel(537),channel(445))
 tint.divideScalar(Math.max(tint.x,tint.y,tint.z))
 return {temperature,active,kind,tint}
}
