import data from './survey-data.json'
import {TAU,v} from './math'
import {AU,EARTH_MU,SOLAR_MU,orbitState} from '../expedition/galaxy/model'
import type {State} from './catalog'

// Composite archive columns can come from different fits. Keep the published
// periods, one mass per star and the adopted masses of all its planets. Build
// one internally consistent set of Jacobi ellipses, in order of period.
type StarId=keyof typeof data.stars
type PlanetId=keyof typeof data.planets
type Model=Omit<(typeof data.planets)[PlanetId],'au'|'flux'|'e'>&{au:number,flux:number,e:number}
const path=()=>({p:v(),v:v(),a:v()})
type Point=ReturnType<typeof path>
type Link={
 id:PlanetId,mu:number,fraction:number,state:Point,
 orbit:{size:number,period:number,e:number,phase:number,tilt:number}
}
type Family={time:number,host:Point,links:Link[]}
const bodies=new Map<string,{family:Family,state:Point}>()
export const surveyElements={} as Record<PlanetId,Link['orbit']>
export const modeledPlanets={} as Record<PlanetId,Model>
const planets=Object.keys(data.planets) as PlanetId[]
for(const star of Object.keys(data.stars) as StarId[]){
 const parent=data.stars[star]
 let mu=parent.mass*SOLAR_MU
 const family:Family={time:NaN,host:path(),links:[]}
 bodies.set(star,{family,state:family.host})
 const members=planets.filter(id=>data.planets[id].host===star)
 members.sort((i,j)=>data.planets[i].days-data.planets[j].days)
 for(const id of members){
  const raw=data.planets[id],index=planets.indexOf(id)
  const period=raw.days*86400,planetMu=raw.m*EARTH_MU
  mu+=planetMu
  const size=Math.cbrt(mu*(period/TAU)**2)
  // Avoid using eccentricity upper limits as measurements, particularly
  // in the resonant HR 8799 system. Phase and tilt are illustrative.
  const e=star==='hr8799'?.035:Math.min(raw.e??0,.24)
  const orbit={period,size,e,phase:(index*2.39996+.41)%TAU,tilt:.022*Math.sin(index*3.81)}
  const state=path()
  family.links.push({id,mu,fraction:planetMu/mu,orbit,state})
  bodies.set(id,{family,state})
  surveyElements[id]=orbit
  // Orbit-averaged direct flux in Earth units for the isolated ellipse.
  // In flight the solar array uses the instantaneous star distance, with
  // occultations and the star's small reflex motion about the barycenter.
  const au=size/AU,flux=(parent.radius/au)**2*(parent.temperature/5772)**4/Math.sqrt(1-e*e)
  modeledPlanets[id]={...raw,au,flux,e}
 }
}

// Convert from each planet relative to the center of mass of the interior
// bodies to one barycentric system. Repeat the linear transformation on
// velocity and acceleration. No integration history or finite differences.
function sample(f:Family,t:number){
 const o=f.host
 o.p.setScalar(0);o.v.setScalar(0);o.a.setScalar(0)
 for(let i=f.links.length-1;i>=0;i--){
  const {orbit,state:s,mu,fraction}=f.links[i]
  orbitState(orbit,t,s)
  s.a.copy(s.p).multiplyScalar(-mu/s.p.length()**3)
  o.p.addScaledVector(s.p,-fraction)
  o.v.addScaledVector(s.v,-fraction)
  o.a.addScaledVector(s.a,-fraction)
  s.p.add(o.p);s.v.add(o.v);s.a.add(o.a)
 }
 f.time=t
}
function current(id:string,t:number){
 const body=bodies.get(id)
 if(!body)return
 if(body.family.time!==t)sample(body.family,t)
 return body.state
}
export function archivePosition(id:string,t:number,out:State){
 const state=current(id,t)
 if(!state)return
 out.p.copy(state.p);out.v.copy(state.v)
 return out
}
// Read-only until the next sample. Copy into the caller's scratch vector so
// queries for a second epoch can never mutate a flight's force accumulator.
export function archiveAcceleration(id:string,t:number,out:Point['a']){
 const state=current(id,t)
 return state&&out.copy(state.a)
}
