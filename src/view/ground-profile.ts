import {B,integratedIds,isAdded,Key,solar,AddedId} from '../sim/world'
import {isSurveyPlanet,surveyTemperatures,candidate} from '../sim/survey'
import {Axes,irregular,relief} from '../sim/terrain'
import type {PortFlight} from '../imperium/approach'
import {isImperial,worldOf} from '../imperium/orbits'
import {terrainKey,seaWorld} from '../imperium/terrain'
import type {ImperiumId} from '../imperium/worlds'
import {climateFor} from './imperial-light'
import {knownPlanet,galaxyPlanets} from '../expedition/galaxy/registry'

// Keep the established texture indices separate from the procedural
// materials. Changing catalog order must never turn a moon into an ocean.
const icyMoons=new Set(['mimas','enceladus','tethys','dione','rhea','iapetus','miranda','ariel','umbriel','titania','oberon',
 'nereid','charon','nix','hydra','kerberos','styx','hiiaka','namaka','dysnomia','actaea','vanth','weywot'])
const icy=(id:AddedId)=>icyMoons.has(id)||solar[id].kind==='tno'||solar[id].kind==='dwarf'&&id!=='ceres'
const frost=new Set(['trappistf','trappistg','kepler186f','teegardenc'])
const temperate=new Set(['trappiste','toi700d','toi700e','kepler442b'])
// Relative light budgets at the surface. The atmospheric tint and diffuse
// component fade out continuously with altitude. Candidate climates are
// illustrative, with cold high-albedo ice and warmer, darker stony valleys.
function light(top:number,sky:number,ground:number,blocked:number,ambient:number,fill:number){
 return {top,sky,ground,blocked,ambient,fill}
}
const lights={
 mars:light(52000,0xffd5b3,0xbc7054,.175,.84,.42),
 venus:light(78000,0xffd894,0xc18951,.91,2.38,.73),
 titan:light(258000,0xffbc6d,0xaf703f,.94,2.07,.72),
 pluto:light(62000,0xb6d5ff,0xd3c2b9,.027,.29,.15),
 triton:light(46000,0xacc7ff,0xbccedc,.014,.24,.13),
 ice:light(17000,0xc7ddfc,0xc8d7e4,0,.24,.08),
 rock:light(7000,0xc4ccde,0x988577,0,.095,.025),
 frost:light(74000,0xbdd7ff,0xd1dadf,.32,1.08,.61),
 temperate:light(62000,0x9ec8ea,0x989988,.255,.96,.46),
 mineral:light(58000,0xe6bfaa,0x957367,.23,.91,.5)
}
// Match the named world's authored haze and bounce light on the
// moving terrain patch, including low approaches away from its port.
const fields=new Map<ImperiumId,ReturnType<typeof buildField>>()
function buildField(id:ImperiumId){
 const w=worldOf(id),climate=climateFor(w)
 const desert=w.biome==='desert',wet=seaWorld(w)||id==='enfeil'
 const kind=wet?31:w.biome==='ice'?21:w.biome==='industrial'?22:w.biome==='volcanic'?30:
  w.biome==='garden'||w.biome==='forest'||w.biome==='temperate'?31:20
 const entry=profile(kind,climate.haze.getHex(),climate.density,.88,.025)
 return {entry,tint:climate.bed.clone().multiplyScalar(desert?1.47:1.04),
  light:w.pressure?light(62000,climate.haze.getHex(),climate.shade.getHex(),.075+.56*climate.cover,.87,.36):lights.rock}
}
export function fieldProfile(id:ImperiumId){
 let entry=fields.get(id)
 if(!entry)fields.set(id,entry=buildField(id))
 return entry
}
export function surfaceLight(id:Key){
 if(isImperial(id))return fieldProfile(id).light
 if(knownPlanet(id)){
  const {kind,air}=galaxyPlanets.get(id)!
  if(!air)return kind==='ice'?lights.ice:lights.rock
  return kind==='ice'?lights.frost:kind==='desert'?lights.mineral:lights.temperate
 }
 if(id==='mars'||id==='titan'||id==='venus'||id==='pluto'||id==='triton')return lights[id]
 if(isAdded(id))return solar[id].kind==='planet'&&id!=='mercury'?undefined:icy(id)?lights.ice:lights.rock
 if(candidate(id))return frost.has(id)?lights.frost:temperate.has(id)?lights.temperate:lights.mineral
}
function profile(kind:number,haze=0,fog=0,roughness=.88,metalness=.035){
 return {kind,haze,fog,roughness,metalness}
}
export function groundProfile(id:Key){
 if(isImperial(id))return fieldProfile(id).entry
 if(knownPlanet(id)){
  const {kind,air}=galaxyPlanets.get(id)!
  if(kind==='volcanic')return profile(30)
  if(kind==='iron')return profile(22,0,0,.53,.42)
  if(!air)return kind==='ice'?profile(21,0,0,.65):profile(20)
  if(kind==='ice')return profile(29,0xacc7dd,.000125,.62)
  if(kind==='desert')return profile(28,0xd3a582,.000091)
  return profile(kind==='ocean'?32:31,0xb0cbdf,.000092,.76)
 }
 if(id==='miller')return profile(11)
 if(id==='mann')return profile(12)
 if(id==='edmunds')return profile(13)
 if(isSurveyPlanet(id)){
  if(id==='cancrie')return profile(30)
  const frozen=frost.has(id)||surveyTemperatures[id]<183
  if(!candidate(id))return profile(frozen?21:20)
  if(temperate.has(id))return profile(31,0xb0cbdf,.000092,.76)
  if(id==='proximab'||id==='lhs1140b')return profile(32,0xc4aba5,.000104,.72)
  return frozen?profile(29,0xacc7dd,.000125,.62):profile(28,0xc1bba7,.000075)
 }
 if(!isAdded(id))return profile(integratedIds.indexOf(id as typeof integratedIds[number]))
 if(id==='mars')return profile(23,0xe8a57e,.000094)
 if(id==='venus')return profile(24,0xffbb60,.00049)
 if(id==='titan')return profile(25,0xe69340,.00024)
 if(id==='pluto')return profile(26,0x92abd7,.000005,.65)
 if(id==='triton')return profile(27,0x90b5d5,.000004,.61)
 if(id==='psyche')return profile(22,0,0,.47,.59)
 if(icy(id))return profile(21,0,0,.62)
 return profile(20)
}

// Intersect a line parallel to the local zenith with the true ellipsoid.
// The exact sag matters on a 73 m moon, even a few metres from the ship.
// A rectangular, monotone grid keeps collision, rock placement and camera
// clearance on the same triangles. Datum is the terrain height before sag.
export function patchSampler(id:Key,{x:e,y:n,z:s}:Axes,port?:PortFlight){
 const chart=port?.id===id&&!port.remote?terrainKey(port.world):undefined
 const b=B[id],r=b.r,q=(r/b.b)**2-1,a=1+q*n.y*n.y
 const center=r/Math.sqrt(a),shaped=irregular(id)
 const out={datum:0,height:0}
 return (x:number,z:number)=>{
  const rho=x*x+z*z
  const dx=x*e.x+z*s.x,dy=x*e.y+z*s.y,dz=x*e.z+z*s.z
  const root=Math.sqrt(a*(r*r-rho)-q*dy*dy)
  const d=(root-q*dy*n.y)/a
  const X=dx+n.x*d,Y=dy+n.y*d,Z=dz+n.z*d
  // Project onto the fixed city chart where the two meshes overlap.
  // This keeps the approach radar, touchdown and the rendered terrain
  // on the same relief while the moving grid takes over.
  let h=chart&&port&&X>r*.999?
   port.ground((Y*chart.s+Z*chart.c)*r/X,(Z*chart.s-Y*chart.c)*r/X):relief(id,X,Y,Z)
  // Radar heights are radial, while the mesh moves along one shared
  // zenith. Project through the local ellipsoid normal. At the origin
  // the factor is exactly one, even at Haumea's flattened poles.
  let distance=d+h*r*r/(Math.sqrt(rho+d*d)*root)
  if(shaped){
   // Relief on an irregular moon can be a substantial fraction of its
   // radius. Correct the sample direction at the displaced shell.
   for(let i=0;i<2;i++){
    const scale=r/Math.sqrt(rho+distance*distance)
    h=relief(id,(dx+n.x*distance)*scale,(dy+n.y*distance)*scale,(dz+n.z*distance)*scale)
    distance=Math.sqrt(Math.max(0,(r+h)**2-rho))
   }
  }
  out.datum=h;out.height=distance-center
  return out
 }
}

// Expand only the outer rings on approach. Above 900 m the last few
// rings reach out to the higher horizon. Everything under the lander
// and the nearest ridgelines keeps its spacing through touchdown.
export function surveyAxis(u:number,edge:number){
 const t=Math.max(0,(Math.abs(u)-.76)/.24)
 const tail=Math.max(0,(Math.abs(u)-.87)/.13)
 const horizon=Math.min(edge,55000)
 const rings=(horizon-23000)*t*t*(2-t)+(edge-horizon)*tail*tail
 return 33*u+500*u**3+22467*u**7+Math.sign(u)*rings
}

// Cap the footprint before the local tangent grid reaches the limb.
export function patchAxis(radius:number,level:number,keepRidges=false){
 const h=[0,150,1400,9000][level],far=[55000,55000,114000,158000][level]
 const edge=Math.min(far,radius*.57)
 if((level<=1||level===2&&keepRidges)&&edge>=23000){
  return {edge,axis:(u:number)=>surveyAxis(u,edge)}
 }
 const near=Math.min(33+h*1.5,edge*.39)
 const mid=Math.min(500+h*3,edge*.42)
 const outer=edge-near-mid
 return {edge,axis:(u:number)=>near*u+mid*u**3+outer*u**7}
}
