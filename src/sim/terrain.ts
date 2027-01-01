import {portRelief} from '../selene/site'
import {imperialHeight} from '../imperium/terrain'
import {isImperial,worldOf} from '../imperium/orbits'
import {shoreline} from './climates'
import {candidate} from './survey'
import {isAdded,solar,type AddedId} from './solar'
import {V,mix,clamp,smooth,TAU,tangent} from './math'
import type {Key} from './world'
// Deterministic sub-map-scale relief in rotating surface coordinates (metres).
function scramble(h:number){
 h=Math.imul(h^(h>>>16),0x7feb352d)
 h=Math.imul(h^(h>>>15),0x846ca68b)
 return ((h^(h>>>16))>>>0)/4294967296
}
function hash(x:number,y:number,z:number){
 return scramble(Math.imul(x,1597334677)^Math.imul(y,3812015801)^Math.imul(z,2798796415))
}
const fade=(u:number)=>u*u*(3-2*u)
export function noise(x:number,y:number,z:number){
 const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z),i=fade(x-a),j=fade(y-b),k=fade(z-c)
 // Reuse the same six lattice factors at all eight corners.
 const x0=Math.imul(a,1597334677),x1=Math.imul(a+1,1597334677)
 const y0=Math.imul(b,3812015801),y1=Math.imul(b+1,3812015801)
 const z0=Math.imul(c,2798796415),z1=Math.imul(c+1,2798796415)
 const u=x0^y0,w=x1^y0,s=x0^y1,t=x1^y1
 return mix(
  mix(mix(scramble(u^z0),scramble(w^z0),i),mix(scramble(s^z0),scramble(t^z0),i),j),
  mix(mix(scramble(u^z1),scramble(w^z1),i),mix(scramble(s^z1),scramble(t^z1),i),j),k)
}
let mask:Uint8Array|undefined
export function setWaterMask(bytes:Uint8Array){mask=bytes}
export function ocean(x:number,y:number,z:number){
 if(!mask)return false
 const i=(Math.floor((Math.atan2(z,x)/TAU+.5)*2048)+2048)%2048
 const j=clamp(Math.floor((.5-Math.asin(clamp(y/Math.hypot(x,y,z),-1,1))/Math.PI)*1024),0,1023)
 const index=i+j*2048
 return (mask[index>>3]&(1<<(index&7)))!==0
}
let dem:Uint8Array|undefined,earth:Uint8Array|undefined
export function setEarthHeights(buffer:Uint8Array){
 if(buffer.length===3600*1800)earth=buffer
}
export function setLunarHeights(buffer:Uint8Array){
 if(buffer.length===1440*720)dem=buffer
}
// Equirectangular rasters, longitude wrapping, pixel centers a half cell in.
function gridded(grid:Uint8Array,w:number,x:number,y:number,z:number,terrestrial:boolean){
 const h=w/2
 const lon=Math.atan2(z,x)/TAU+.5
 const lat=.5-Math.asin(clamp(y/Math.hypot(x,y,z),-1,1))/Math.PI
 const i=lon*w-.5,j=clamp(lat*h-.5,0,h-1)
 const ix=Math.floor(i),iy=Math.floor(j)
 const l=(ix+w)%w,r=(ix+1)%w,top=iy*w,next=Math.min(h-1,iy+1)*w
 // Decode before interpolation so an upland shoreline does not bow down.
 const get=(k:number)=>terrestrial?grid[k]*grid[k]/7.5:grid[k]*90-11250
 return mix(mix(get(top+l),get(top+r),i-ix),mix(get(next+l),get(next+r),i-ix),j-iy)
}
// Impact bowls and ejecta rims below the grid's resolution. Smoothly joining
// cells keep the analytical radar and rendered surface continuous.
function craters(x:number,y:number,z:number,w:number){
 const u=(x-.61*z+.49*y)/w,s=(z-.75*y+.19*x)/w
 const a=Math.floor(u),b=Math.floor(s)
 const cx=u-a-.5+.18*(hash(a,b,24)-.5)
 const cy=s-b-.5+.18*(hash(b,a,8)-.5)
 const size=.087+.19*hash(b,a,61)
 const r=Math.sqrt(cx*cx+cy*cy)/size
 if(r>1.44)return 0
 const bowl=.156*(smooth(r,.28,1)-1)
 const rim=.048*Math.exp(-((r-1.003)**2)*46)
 return w*size*(bowl+rim)*(1-smooth(r,1.3,1.44))
}
// A stylized tidal bore traveling across a rotating ocean. Distances are
// metres in the body's frame, time is in local ephemeris seconds. Subtract
// the cycle mean so that the chart radius remains the mean sea level.
export const MILLER_WAVE={x:.97546441755,y:-.217559048064,z:-.033722851297,offset:1260,speed:14,spacing:13200,height:270,power:21,mean:33.04413123687482} as const
export function millerWavePhase(x:number,y:number,z:number,time:number){
 const w=MILLER_WAVE
 return ((w.x*x+w.y*y+w.z*z+w.offset-w.speed*time)%w.spacing)*(TAU/w.spacing)
}
// Time until the next crest at a body-fixed surface site, in local seconds.
export function secondsToCrest(n:V,r:number,axes:Axes,time:number){
 const phase=millerWavePhase(n.dot(axes.x)*r,n.dot(axes.y)*r,n.dot(axes.z)*r,time)
 return ((phase/TAU+1)%1)*MILLER_WAVE.spacing/MILLER_WAVE.speed
}
function millerAxis(axes:Axes){
 const w=MILLER_WAVE
 return axes.x.clone().multiplyScalar(w.x).addScaledVector(axes.y,w.y).addScaledVector(axes.z,w.z)
}
// Look upwave, against the horizontal phase gradient. At a wave pole
// the rings have no preferred bearing, so tangent picks a stable fallback.
export function incomingCrestDirection(n:V,axes:Axes){
 return tangent(millerAxis(axes).negate(),n)
}
// For a traveling profile h(k·p − vt), the horizontal slope is
// −(dh/dt) k_horizontal/v. Keep the gradient's magnitude near the poles.
export function millerSeaNormal(n:V,axes:Axes,rate:number){
 const k=millerAxis(axes)
 k.addScaledVector(n,-k.dot(n))
 return n.clone().addScaledVector(k,rate/MILLER_WAVE.speed).normalize()
}
export function millerSeaRate(n:V,r:number,axes:Axes,time:number){
 const w=MILLER_WAVE
 const phase=millerWavePhase(n.dot(axes.x)*r,n.dot(axes.y)*r,n.dot(axes.z)*r,time)
 return w.height*w.power*(.5+.5*Math.cos(phase))**(w.power-1)*Math.sin(phase)*(Math.PI*w.speed/w.spacing)
}
// Coarse irregular shapes and the radar share these body-fixed heights.
// Limit local relief by available orbital clearance, especially on the
// small satellite of Didymos where the entire surface is 146 m across.
export function irregular(id:Key){
 if(!isAdded(id))return false
 const b=solar[id]
 return b.radius<170000&&b.polar===b.radius&&(b.kind==='asteroid'||b.kind==='moon')
}
const raisedEquator=(id:AddedId)=>id==='bennu'||id==='ryugu'||id==='didymos'
const maximumShape=.92
function shapeScale(id:AddedId){
 const b=solar[id]
 return Math.min(b.min*820,b.radius*(raisedEquator(id)?.16:id==='itokawa'||id==='eros'?.44:.265))
}
const gravelScale=(radius:number)=>Math.min(.004*radius,2.4)
const hummockScale=(radius:number)=>radius<600?0:Math.min(.0019*radius,12)

/** Conservative height above the reference ellipsoid in metres. */
export function terrainHeightAllowance(id:Key){
 if(isAdded(id)&&irregular(id)){
  const {radius}=solar[id]
  return maximumShape*shapeScale(id)+(gravelScale(radius)+hummockScale(radius))*.5
 }
 if(id==='sun'||id==='jupiter')return 0
 if(id==='moon')return 12_000
 if(id==='earth')return 9_000
 if(id==='miller')return MILLER_WAVE.height-MILLER_WAVE.mean
 // The peak terms of the other procedural surfaces add to less than 2.4 km.
 return 2_400
}

export function shapeHeight(id:Key,x:number,y:number,z:number){
 if(!isAdded(id))return 0
 const b=solar[id]
 const q=1/Math.max(.0001,Math.hypot(x,y,z))
 x*=q;y*=q;z*=q
 const seed=(b.radius*.00007+b.period*.000019)%37
 const basin=noise(2.4*x+seed,2.4*y,2.4*z)
 const ridges=noise(6*x,6*y-seed,6*z)
 const chips=noise(19*x,19*y,19*z+seed)
 const top=raisedEquator(id)
 const lobe=top?.85*(.37-y*y)-.42*Math.abs(y):.59*x*x-.48*y*y-.25*z*z+.14*x*y
 const waist=id==='itokawa'||id==='eros'||id==='ida'?.32*Math.exp(-((x+.05)**2)*14):0
 return shapeScale(id)*clamp(lobe-waist+.39*(basin-.5)+.19*(ridges-.5)+.06*(chips-.5),-.88,maximumShape)
}
// Titan's low basins fill to a common equipotential. The dark lakes are
// concentrated toward the poles, while dunes dominate the low latitudes.
function titanBasin(x:number,y:number,z:number){
 const polar=smooth(Math.abs(y)/solar.titan.radius,.62,.94)
 return noise(x/19500,y/19400,z/21700)*.69+noise(x/5600,y/4800,z/4700)*.24+
  noise(x/930,y/1300,z/1050)*.07-.205-.28*polar
}
export const titanLake=(x:number,y:number,z:number)=>titanBasin(x,y,z)<=0
export function relief(id:Key,x:number,y:number,z:number,time=0){
 if(isImperial(id))return imperialHeight(x,y,z,worldOf(id))
 if(id==='jupiter'||id==='sun'||(id==='earth'&&ocean(x,y,z)))return 0
 if(id==='miller'){
  const w=MILLER_WAVE
  return w.height*(.5+.5*Math.cos(millerWavePhase(x,y,z,time)))**w.power-w.mean
 }
 if(irregular(id)&&isAdded(id)){
  const r=solar[id].radius
  // Keep the metre-scale gravel slope bounded on the larger asteroids.
  const rough=gravelScale(r)*(noise(x/7,y/7,z/7)-.5)
  const hummocks=r<600?0:hummockScale(r)*(noise(x/85,y/85,z/85)-.5)
  return shapeHeight(id,x,y,z)+rough+hummocks
 }
 const n=(w:number)=>noise(x/w,y/w,z/w)
 const scale=id==='europa'?.27:id==='io'?1.25:id==='earth'?.40:1
 const mountain=n(4400),ridged=(h:number)=>1-Math.abs(2*h-1)
 const hills=780*mountain**2+395*ridged(n(1160))**2*mountain+83*n(235)+21*n(74)
 const ground=4.8*n(20)+1.2*n(6)+.25*n(1.7)+.034*n(.35)
 if(candidate(id)){
  const coast=shoreline(id,x,y,z)
  if(coast<=0)return 0
  return smooth(coast,0,.03)*(48+1.19*hills+.48*ground+155*ridged(n(7900))**3)
 }
 if(id==='mann'){
  // Ice ridges split at multiple scales above glacial basins.
  const flank=ridged(n(6900))**3
  const crag=ridged(n(1660))**4
  return 90+1350*flank+(90+440*flank)*crag+185*mountain+
   (21+82*flank)*ridged(n(320))**2+11*n(65)+.39*ground
 }
 if(id==='edmunds'){
  // Layered scarps, benches and eroded fans around broad sandy flats.
  const uplift=n(14000)*.62+mountain*.29+n(1840)*.09
  const mesa=smooth(uplift,.38,.48)+.62*smooth(uplift,.56,.67)
  const gullies=ridged(n(930))**2
  return 38+720*mesa+145*uplift+78*gullies*mesa+31*n(250)+6*n(56)+.24*ground
 }
 if(id==='earth'&&earth){
  const h=gridded(earth,3600,x,y,z,true)
  const scale=clamp(.015+h*.000066,.018,.32)
  return Math.max(.25,h+scale*(hills-300)+ground*.35)
 }
 if(id==='moon')return portRelief(x,y,z,(dem?gridded(dem,1440,x,y,z,false):0)+.245*(hills-300)+ground*.57+craters(x,y,z,1230)+craters(x,y,z,220)+craters(x,y,z,56),noise)
 if(id==='callisto'||id==='ganymede')return (hills+ground)*.66+craters(x,y,z,3300)+craters(x,y,z,740)+craters(x,y,z,83)
 if(isAdded(id)){
  if(id==='mars'){
   // Wind-cut escarpments, a branching canyon floor and overlapping
   // crater bowls. Long wavelengths keep the distant skyline continuous.
   const rim=Math.abs(.72*n(12600)+.28*n(3200)-.51)
   const upper=smooth(rim,.046,.115),lower=smooth(rim,.012,.057)
   const ridge=ridged(n(9900))**5
   const basin=craters(x,y,z,8400)+craters(x,y,z,1700)+craters(x,y,z,440)
   return Math.max(12,135+370*upper+175*lower+520*ridge+(.25+.55*upper)*hills+basin+.51*ground)
  }
  if(id==='titan'){
   const basin=titanBasin(x,y,z)
   if(basin<=0)return 0
   const crest=(x*.58+z*.82)/86+y/630+3.1*n(1450)
   const dunes=(.5+.5*Math.sin(crest))**2.5
   return smooth(basin,0,.094)*(38+.28*hills+.21*ground+41*dunes)
  }
  if(id==='venus'){
   const ridge=ridged(.65*n(8500)+.35*n(2400))
   const outcrop=smooth(ridge,.72,.92)
   return 72+155*outcrop+(.19+.52*outcrop)*hills+.39*ground+craters(x,y,z,1050)
  }
  if(id==='triton'||id==='pluto'){
   const shelf=smooth(.73*n(16000)+.27*n(3200),.34,.63)
   const rim=ridged(n(1300))**4
   return 18+155*shelf+(.07+.28*shelf)*hills+11*rim+.27*ground
  }
  const ice=id==='enceladus'||id==='charon'
  return (hills+ground+craters(x,y,z,1200)+craters(x,y,z,180))*(ice?.29:.82)
 }
 return (hills+ground)*scale
}
export type Axes={x:V,y:V,z:V}
export function heightAt(id:Key,n:V,r:number,axes:Axes,time=0){
 return relief(id,n.dot(axes.x)*r,n.dot(axes.y)*r,n.dot(axes.z)*r,time)
}
