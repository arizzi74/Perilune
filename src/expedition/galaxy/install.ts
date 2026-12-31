import {B,catalog,systems,LIGHT_YEAR,Profile,System} from '../../sim/world'
import {surveySystems,surveyAir,surveyProfiles,surveyTemperatures,giantThermal} from '../../sim/survey'
import {climates,terrainSeed} from '../../sim/climates'
import {giantTypes} from '../../sim/giants'
import {TAU,v} from '../../sim/math'
import {GalaxySystem,Star,World,bodyAt,bodyKind,orbitState,systemAt,validSystemAddress} from './model'
import {knownAir,galaxyPlanets,galaxyStars} from './registry'
import {isGalaxyBody,galaxyAddress,GalaxyId} from './ids'
import {addressLabel,toInertial} from './spatial'
import {externalHost} from '../deep/systems'

const systemLabel=(s:GalaxySystem)=>externalHost(s.address)?.name??addressLabel(s.address)

function attach(id:GalaxyId,profile:Profile,atmos:number){
 surveyProfiles[id]=catalog[id]=profile
 const {name,gm:mu,radius:r,period,alt,zone:soi,color}=profile
 B[id]={id,name,mu,r,b:r,pole:v(0,1),spin:TAU/period,j2:0,orbit:alt*1000,soi,atmos,color}
 if(atmos)surveyAir[id]=atmos
}
function installStar(s:GalaxySystem,a:Star){
 const {id,name,color,mu:gm,radius,spin:period,temperature}=a
 galaxyStars.set(id,a)
 surveyTemperatures[id]=temperature
 const companion=s.stars.find(b=>b!==a)
 // A close binary gets separate Roche lobes. Restrict stellar insertion
 // orbits to the inner part of the star's lobe at binary periapsis.
 const q=companion?Math.cbrt(gm/companion.mu):1
 const sep=companion?(Math.abs(a.orbit!.size)+Math.abs(companion.orbit!.size))*(1-a.orbit!.e):0
 const zone=companion?.49*q*q*sep/(.6*q*q+Math.log1p(q)):Infinity
 const min=Math.ceil(radius*(companion?.12:.35)/1000)
 const max=Math.max(min+1,Math.floor((Math.min(radius*37,s.planets[0].orbit.size*.52,zone*.81)-radius)/1000))
 const alt=Math.max(min,Math.min(max,Math.round((companion?.29:1.75)*radius/1000)))
 const description='Simulated '+bodyKind(a).toLowerCase()+' · '+systemLabel(s)+'. '+temperature.toLocaleString('en-US')+
  ' K photosphere'+(companion?' with a close companion. The planets orbit the pair.':'.')
 attach(id,{name,gm,radius,period,alt,zone,color,min,max,description},0)
}
export function climateModel(p:World){
 const dir=orbitState(p.orbit,0).p.normalize()
 const synchronous=p.spin===p.orbit.period
 // With fast rotation the long-term ice line is dominated by latitude.
 const dayBias=synchronous?1:.07
 return {sea:p.sea,ice:synchronous?p.ice:(p.ice-.08)*.52,cloud:p.cloud,sunX:-dir.x*dayBias,sunZ:dir.z*dayBias,seed:terrainSeed(p.id)}
}
function installPlanet(s:GalaxySystem,p:World){
 const {id,name,color,mu:gm,radius,spin:period,hill:zone,temperature}=p
 galaxyPlanets.set(id,p)
 surveyTemperatures[id]=temperature
 const g=gm/(radius*radius)-2*(TAU/period)**2*radius/3
 let atmos=0
 if(p.giant){
  const scale=3614*temperature/g
  giantThermal[id]={temp:temperature,scale}
  const index=p.kind==='neptune'?3:p.kind==='hot'?(p.tint>.45?10:4):[1,5,6,7,8,11][Math.floor(p.tint*6)]
  giantTypes[id]=[index,scale/1000]
  atmos=Math.ceil(Math.min(25*scale,.45*(zone-radius),.46*radius)/1000)*1000
 }else if(knownAir(id)){
  climates[id]=climateModel(p)
  atmos=Math.ceil(Math.max(125000,temperature*288*19/g)/1000)*1000
 }
 const min=Math.ceil(Math.max(atmos/1000+35,p.giant?radius*.023/1000:70))
 const alt=Math.max(min+50,Math.round(min*1.14+(p.giant?radius*.034:radius*.032)/1000))
 const max=Math.max(alt+50,Math.floor((zone*.53-radius)/1000))
 const description='Simulated '+bodyKind(p).toLowerCase()+' · '+systemLabel(s)+'. '+
  (p.giant?'A hydrogen-rich envelope with modeled zonal jets.':p.air?
   'A hypothetical '+(p.pressure/100000).toFixed(2)+' bar atmosphere. '+(p.habitable?'Temperate irradiation does not establish habitability.':''):
   p.landable?'An exposed surface with no appreciable atmosphere.':'An exposed surface. Automatic landing unavailable.')
 attach(id,{name,gm,radius,period,alt,zone,color,min,max,description},atmos)
}

export function installGalaxy(s:GalaxySystem){
 if(systems[s.region])return
 const offset=toInertial(s.pos)
 const members=[...s.stars,...s.planets].map(b=>b.id)
 const last=s.planets[s.planets.length-1].orbit
 const entry:System={members,name:s.name+' · Simulated',short:s.name,focus:s.stars[0].id,main:s.main.id,
  offset,lightYears:offset.length()/LIGHT_YEAR,span:last.size*(1+last.e)*1.15,
  caption:systemLabel(s)+' · Simulated system'}
 surveySystems[s.region]=systems[s.region]=entry
 for(const a of s.stars)installStar(s,a)
 for(const p of s.planets)installPlanet(s,p)
}

// The address is the durable reference in bookmarks, snapshots and worker
// requests. Recreate it independently and verify the actual member suffix.
export function ensureGalaxyBody(id:string):id is GalaxyId{
 if(!isGalaxyBody(id))return false
 if(B[id])return true
 const n=galaxyAddress(id)!
 if(!validSystemAddress(n))return false
 const s=systemAt(n)
 if(!bodyAt(s,id))return false
 installGalaxy(s)
 return true
}
