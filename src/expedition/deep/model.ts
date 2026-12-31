import {V,v,tangent,clamp,pole,RAD} from '../../sim/math'
import type {Flight} from '../../sim/flight'
import {toInertial,inertialDirection,lightYear} from '../galaxy/spatial'
import {contactArrivals,contactKey,contactWorldPoint} from './contact-geometry'

// Centres use approximate J2000 bearings in the same inertial axes as the
// local ephemeris. Values are in light-years from Sol, never render metres.
// The size, inclination and dust morphology describe illustrative plates.
export type GalaxyKind='spiral'|'barred'|'irregular'|'elliptical'
export type Galaxy={id:string,name:string,center:V,axis:V,radius:number,kind:GalaxyKind,tint:string,seed:number,number:string,about:string}
function galaxy(id:string,name:string,number:string,ra:number,dec:number,distance:number,radius:number,
 inclination:number,positionAngle:number,kind:GalaxyKind,tint:string,seed:number,about:string):Galaxy{
 const ray=pole(ra,dec),north=tangent(v(0,1),ray),angle=positionAngle*RAD
 const axis=ray.clone().negate().applyAxisAngle(north.clone().applyAxisAngle(ray,angle),inclination*RAD).normalize()
 return {id,name,number,center:ray.multiplyScalar(distance),axis,radius,kind,tint,seed,about}
}
export const galaxies:Galaxy[]=[
 {id:'milkyway',name:'Milky Way',number:'Home',center:toInertial(v()).divideScalar(lightYear),axis:inertialDirection(v(0,1)),radius:51200,
  kind:'barred',tint:'#a9c5ff',seed:314,about:'Look back across our barred spiral from above the Galactic plane.'},
 galaxy('andromeda','Andromeda','M31',10.685,41.269,2.5e6,110000,77,38,'spiral','#b3ccff',31,'A vast spiral with a golden core and prominent lanes of cold dust.'),
 galaxy('triangulum','Triangulum','M33',23.462,30.66,3e6,30300,54,23,'spiral','#8ccafa',33,'Trace the open blue arms and scattered pink stellar nurseries.'),
 galaxy('lmc','Large Magellanic Cloud','LMC',80.895,-69.756,160000,8500,34,130,'irregular','#85e5fc',104,'A nearby satellite with an off-centre bar and intense star formation.'),
 galaxy('smc','Small Magellanic Cloud','SMC',13.19,-72.83,200000,4300,49,56,'irregular','#acccff',105,'A smaller, irregular companion of our galaxy in the southern sky.'),
 galaxy('whirlpool','Whirlpool','M51',202.47,47.195,31e6,38000,22,173,'spiral','#90cffe',51,'Wide, well-defined spiral arms bright with young stars.'),
 galaxy('centaurus','Centaurus A','NGC 5128',201.365,-43.019,12e6,49000,73,125,'elliptical','#ffcb92',5128,'A deep band of dust crosses a bright elliptical host.'),
 galaxy('sombrero','Sombrero','M104',189.998,-11.623,28e6,26000,84,90,'spiral','#ffdda9',1040,'A sharp, dark dust ring cuts across a brilliant central bulge.'),
 galaxy('m87','Virgo A','M87',187.706,12.391,54e6,66000,26,290,'elliptical','#ffcf98',87,'A giant elliptical with a jet powered by the central black hole.')
]
export const findGalaxy=(id:string)=>galaxies.find(g=>g.id===id)
export type Triple=[number,number,number]
export type DeepState={
 id:string,eye:Triple,focus:Triple,light:Triple,gain:number,local:Triple,look:string,
 entered?:number,pulse?:number,answer?:number,passed?:boolean,approach?:boolean
}
export function copyDeep(data:DeepState):DeepState{
 return {...data,eye:[...data.eye],focus:[...data.focus],light:[...data.light],local:[...data.local]}
}
export function deepView(f:Flight){
 const d=f.s.deep
 if(!d)return
 const eye=v().fromArray(d.eye).addScaledVector(v().fromArray(d.local),1/lightYear)
 return {eye,focus:v().fromArray(d.focus),light:v().fromArray(d.light),gain:d.gain}
}
export const maxDeepLY=100e6
export const isContact=(id:string)=>id==='choir'||id==='gate'||id==='resonator'
export const responseDelay=3.15
export const responseLength=12

// Every Choir arrival is a different position in the same encounter.
export function withContactExchange(from:DeepState|undefined,to:DeepState,time:number):DeepState{
 if(!from||!isContact(from.id)||!isContact(to.id))return to
 const timer=(value:number|undefined,latest:number)=>value!=null&&value>=-1e13&&value<=latest?value:undefined
 const pulse=timer(from.pulse,time)
 let answer=timer(from.answer,time+responseDelay)
 if(answer!==undefined&&answer>time&&(pulse===undefined||Math.abs(answer-pulse-responseDelay)>.01))answer=undefined
 const complete=answer!==undefined&&time-answer>=responseLength
 return {...to,answer,pulse:answer===undefined?undefined:pulse,
  passed:complete&&from.passed===true?true:undefined,approach:complete&&to.approach===true?true:undefined}
}

export const arrivalRadius=(g:Galaxy)=>2.35*g.radius
export function onArrivalShell(g:Galaxy,eye:V){
 return Math.abs(g.center.distanceTo(eye)-arrivalRadius(g))<1e-6
}
export function vantage(g:Galaxy,side='portrait'){
 const toHome=g.center.clone().normalize().negate()
 const axis=g.axis.clone()
 if(axis.dot(toHome)<0)axis.negate()
 const sideRay=tangent(toHome,axis)
 const elevation=side==='edge'?6:side==='pole'?88:g.id==='sombrero'||g.id==='centaurus'?12:g.id==='andromeda'?36:62
 return axis.multiplyScalar(Math.sin(elevation*RAD)).addScaledVector(sideRay,Math.cos(elevation*RAD)).multiplyScalar(arrivalRadius(g)).add(g.center)
}
export const midpoint=galaxies[1].center.clone().multiplyScalar(.5)
export const choirEye=galaxies[1].center.clone().add(v(-88000,-49000,256000))
export function nearestGalaxy(p:V){
 return galaxies.reduce((a,b)=>a.center.distanceToSquared(p)<b.center.distanceToSquared(p)?a:b)
}
function state(id:string,eye:V,focus:V,look:string,gain=1):DeepState{
 const light=tangent(v(.63,.82,.39),focus.clone().normalize()).addScaledVector(focus,-.56).normalize()
 return {id,eye:eye.toArray(),focus:focus.clone().normalize().toArray(),light:light.toArray(),gain,local:[0,0,0],look}
}
export function freeView(eye:V,look?:string,id='point'){
 const g=findGalaxy(look||'')??nearestGalaxy(eye)
 const focus=g.center.clone().sub(eye)
 if(focus.lengthSq()<1)focus.copy(g.axis)
 return state(id,eye,focus.normalize(),g.id)
}
export function deepPreset(id:string,side?:string):DeepState|undefined{
 const g=findGalaxy(id)
 if(g){
  const pos=vantage(g,side)
  return freeView(pos,g.id,id)
 }
 if(id==='midpoint')return freeView(midpoint,'andromeda',id)
 if(id==='void')return freeView(v(-810000,980000,385000),'milkyway',id)
 if(isContact(id)){
  const pose=contactArrivals[id==='choir'?'outskirts':id==='gate'?'gate':'resonator']
  const local=contactWorldPoint(pose.position)
  const focus=v(...contactWorldPoint(pose.lookAt)).sub(v(...local)).normalize()
  const d=state(id,choirEye,focus,'choir')
  d.light=[...contactKey];d.local=[...local]
  return d
 }
}
export function deepName(id:string){
 return findGalaxy(id)?.name??(id==='choir'?'Choir Gate':id==='gate'?'Choir · Passage':id==='resonator'?'Choir · Resonator':id==='midpoint'?'Local Group midpoint':id==='void'?'Intergalactic void':'Open intergalactic space')
}
export function lyLabel(distance:number){
 const n=Math.abs(distance)
 return n>=1e6?Number((n/1e6).toPrecision(4))+' Mly':n>=1000?Number((n/1000).toPrecision(4))+' kly':Number(n.toPrecision(4))+' ly'
}
export function direction(p:V){
 const n=p.clone().normalize()
 return {ra:(Math.atan2(-n.z,n.x)/RAD+360)%360,dec:Math.asin(clamp(n.y,-1,1))/RAD}
}

// Warp factor is a setting on the aperture, never a velocity applied to
// the Newtonian integrator. A slower fold gives more time to see the far end.
export const factors=[1,5,9.9] as const
export type WarpFactor=(typeof factors)[number]
export function foldDuration(factor?:WarpFactor){
 return factor===1?9.5:factor===5?5.8:factor===9.9?2.45:3.45
}
// Subtract stellar origins before adding local offsets. At the Choir the
// entire station fits within one floating-point step of its stellar origin.
export function deepSeparation(from:DeepState,to:DeepState){
 return v(...to.eye).sub(v(...from.eye)).multiplyScalar(lightYear)
  .add(v(...to.local)).sub(v(...from.local)).length()
}
export function deepPosition(d:DeepState){
 return v().fromArray(d.eye).multiplyScalar(lightYear).add(v().fromArray(d.local))
}
export function validPosition(p:V){
 const n=p.length()
 return n>=1e4*(1-8*Number.EPSILON)&&n<=maxDeepLY*(1+8*Number.EPSILON)
}
export function isTriple(value:unknown):value is Triple{
 return Array.isArray(value)&&value.length===3&&value.every(Number.isFinite)
}
export function validDeep(d:DeepState,insertion=false){
 if(!d||!isTriple(d.eye)||!isTriple(d.focus)||!isTriple(d.light)||!isTriple(d.local)||!validPosition(v(...d.eye)))return false
 // At maximum cruise even a single session can cover over 100 ly. Keep
 // the original visit as the chart origin for saved flights. New jumps
 // still require an exact arrival pose, and the Choir stays field-locked.
 const travelLimit=lightYear*(isContact(d.id)?100:maxDeepLY)
 if(Math.abs(Math.hypot(...d.focus)-1)>1e-6||Math.abs(Math.hypot(...d.light)-1)>1e-6||
    !Number.isFinite(d.gain)||d.gain<.15||d.gain>6||Math.hypot(...d.local)>travelLimit)return false
 if(d.look!=='choir'&&!findGalaxy(d.look)||d.look==='choir'&&!isContact(d.id))return false
 if((d.approach||d.passed||d.pulse!=null||d.answer!=null)&&!isContact(d.id))return false
 if(d.approach&&d.id!=='gate')return false
 if(d.id!=='point'){
  const preset=deepPreset(d.id)
  if(!preset)return false
  const g=findGalaxy(d.id)
  if(g){
   const eye=v(...d.eye)
   if(!onArrivalShell(g,eye)||g.center.clone().sub(eye).normalize().distanceTo(v(...d.focus))>1e-6)return false
  }else if(v(...preset.eye).distanceTo(v(...d.eye))>1e-6)return false
  if(insertion&&v(...d.local).distanceTo(v(...preset.local))>.01)return false
 }else if(insertion&&Math.hypot(...d.local)>0)return false
 if(d.entered!=null&&!Number.isFinite(d.entered)||d.pulse!=null&&!Number.isFinite(d.pulse)||d.answer!=null&&!Number.isFinite(d.answer)||
   d.passed!=null&&typeof d.passed!=='boolean'||d.approach!=null&&typeof d.approach!=='boolean')return false
 return true
}
export function deepFromQuery(params:URLSearchParams){
 const id=params.get('deep')
 if(!id||params.has('site')||params.has('practice'))return
 const custom=params.get('side')==='custom'
 if(id!=='point'&&!custom)return deepPreset(id,params.get('side')||'portrait')
 const point=params.get('ly')?.split(',').map(a=>a.trim()?Number(a):NaN)
 if(!isTriple(point)||!validPosition(v(...point)))return
 if(custom){
  const galaxy=findGalaxy(id)
  if(!galaxy||!onArrivalShell(galaxy,v(...point)))return
  return freeView(v(...point),id,id)
 }
 return freeView(v(...point),params.get('look')||undefined)
}
