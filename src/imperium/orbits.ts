import type {State,Profile,System} from '../sim/catalog'
import {G0,LIGHT,pole,RAD,TAU} from '../sim/math'
import {imperiumWorlds,imperiumById,type ImperiumWorld,type ImperiumId} from './worlds'

// A separate fictional atlas keeps the astronomical catalogue and the
// dates of its observations independent of the chronology of the novels.
export type ImperialRegion=`du${string}`
export type ImperialStar=`ds${string}`
export type ImperialBody=ImperialStar|ImperiumId
export const isImperial=(id:unknown):id is ImperiumId=>typeof id==='string'&&imperiumById.has(id)
export function worldOf(id:ImperiumId){return imperiumById.get(id)!}
export const imperialIds=imperiumWorlds.map(w=>w.id as ImperiumId)
export const imperialHosts={} as Record<ImperialStar,{name:string,mass:number,radius:number,temperature:number,spin:number,description:string}>
export const isImperialStar=(id:string):id is ImperialStar=>typeof id==='string'&&id.startsWith('ds')&&Object.hasOwn(imperialHosts,id)
export const imperialRegion={} as Record<ImperialBody,ImperialRegion>
export const imperialSystems={} as Record<ImperialRegion,System>
export const imperialProfiles={} as Record<ImperialBody,Profile>
export const imperialTemperatures={} as Record<ImperialBody,number>
export const imperialAir={} as Record<ImperiumId,number>
type Arc={host:ImperialStar,center:ImperialBody,size:number,phase:number,tilt:number,period:number}
export const imperialOrbits={} as Record<ImperiumId,Arc>
export const isImperialRegion=(id:string):id is ImperialRegion=>typeof id==='string'&&id.startsWith('du')&&Object.hasOwn(imperialSystems,id)
export const imperialBody=(id:string):id is ImperialBody=>isImperial(id)||isImperialStar(id)
export function signature(text:string){
 let h=2166136261
 for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619)
 return (h>>>0)/4294967296
}
const gmSun=132712440041.3e9,au=149597870700,ly=LIGHT*31557600,solarR=695700e3
// The angular extent of every star, the horizon and the Heighliner view
// follow this model. Atlas positions, periods and masses are game estimates.
export function sunAltitude(w:ImperiumWorld){
 if(w.id==='arrakis')return 17.8
 if(w.id==='ix')return 13
 if(w.id==='giedi')return 49
 if(w.id==='caladan')return 18
 if(w.id==='corrin')return 12.5
 if(w.id==='lankiveil')return 16
 if(w.id==='ginaz')return 36
 if(w.id==='kaitain')return 23
 return 13+signature(w.id+'sun')*32
}
// Both lunar ports face the rising disk of Arrakis at the starting
// epoch. Each moon then turns at its own catalogued spin rate.
export const imperialMeridian=(id:string)=>id==='arvon'?-84*RAD:id==='krelln'?-42*RAD:0
export function approachHeading(w:ImperiumWorld){
 return (w.id==='arrakis'?-45:w.id==='ix'?-41:w.id==='caladan'?-49:w.id==='giedi'?-38:
  w.id==='arvon'?145:w.id==='krelln'?118:
  -61+signature(w.id+'port')*34)*RAD
}
const groups=new Map<string,ImperiumId[]>()
for(const id of imperialIds){
 const w=worldOf(id),anchor=w.parent?imperiumById.get(w.parent)??w:w
 const label=anchor.star||anchor.name+' primary'
 const members=groups.get(label)??[]
 members.push(id);groups.set(label,members)
}
for(const [name,worlds] of groups){
 const primary=worlds.filter(key=>!isImperial(worldOf(key).parent))
 const main=primary[0]??worlds[0]
 const sequence=['seban','menaris','arrakis','extaris','ven','revona']
 if(main==='arrakis')primary.sort((a,b)=>sequence.indexOf(a)-sequence.indexOf(b))
 const reg:ImperialRegion='du'+main as ImperialRegion,host:ImperialStar='ds'+main as ImperialStar
 const seed=signature(name)
 const mass=main==='arrakis'?8.1:main==='giedi'?1.32:.78+.51*seed
 const radius=main==='arrakis'?68:mass**.77
 const temperature=main==='arrakis'?7360:main==='giedi'?9300:4670+seed*1960
 const spin=15+11*seed
 const description='Fictional planetary system in the Imperium. The stellar appearance and orbits are estimates for this flight atlas.'
 const lightYears=80+signature(name+'at')*1340
 const offset=pole(360*seed,Math.asin(2*signature(name+'lat')-1)/RAD).multiplyScalar(lightYears*ly)
 const gm=mass*gmSun
 imperialHosts[host]={name,mass,radius,temperature,spin,description}
 imperialRegion[host]=reg
 imperialTemperatures[host]=temperature
 const starRadius=radius*solarR
 imperialProfiles[host]={name,radius:starRadius,gm,period:spin*86400,alt:Math.ceil(.9*starRadius/1000),
  zone:Infinity,color:temperature>6900?'#d4e5ff':'#ffe6c4',min:Math.ceil(.24*starRadius/1000),max:Math.ceil(7*starRadius/1000),description}
 let span=0
 const ordered=[...primary,...worlds.filter(key=>!primary.includes(key))]
 for(const id of ordered){
  const w=worldOf(id),r=w.radiusKm*1000,mu=w.gravity*G0*r*r
  const altRad=sunAltitude(w)*RAD
  const center=isImperial(w.parent)&&imperialOrbits[w.parent]?w.parent:host
  const satellite=center!==host
  const ordinal=satellite?worlds.filter(key=>worldOf(key).parent===center).indexOf(id):primary.indexOf(id)
  const parent=imperialProfiles[center]
  // Keep the moons safely beyond the transfer lanes. Tilt the satellite
  // orbits so the two moons cast shadows at different orbital phases.
  const size=satellite?parent.radius*(id==='arvon'?15:id==='krelln'?26:22+ordinal*19):
   (main==='arrakis'?66:.89+mass*.2)*au*1.52**(main==='arrakis'?ordinal-2:ordinal)
  // At the initial epoch the two Arrakis moons hang in the western
  // sky, clear of the pad. Both advance with their own mean motion.
  const phase=id==='arvon'?1.19:id==='krelln'?1.08:satellite?.115+ordinal*.14:Math.PI*.5+altRad
  const tilt=id==='arvon'?1.24:id==='krelln'?.32:satellite?-.24+ordinal*.62:0
  const period=TAU*Math.sqrt(size**3/(parent.gm+mu))
  imperialOrbits[id]={host,center,size,phase,tilt,period}
  const top=w.pressure>0?Math.ceil(Math.min(310000,Math.max(95000,288*w.temperature*19/(w.gravity*G0)))/1000)*1000:0
  const altitude=Math.ceil(Math.max(top+85000,.069*r)/1e3)
  const hill=size*Math.cbrt(mu/(3*parent.gm))
  // For a light moon, the station must remain inside its chart boundary.
  const zone=Math.max(r*10.4,Math.min(hill*.68,satellite?size*.35:3.5e9))
  imperialProfiles[id]={name:w.name,gm:mu,radius:r,period:w.dayHours*3600,zone,description:w.description,color:w.color,
   min:Math.ceil(top/1e3+35),max:Math.floor((zone*.7-r)/1000),alt:altitude}
  imperialTemperatures[id]=w.temperature
  imperialAir[id]=top
  imperialRegion[id]=reg
  if(!satellite)span=Math.max(span,size*1.12)
 }
 imperialSystems[reg]={name,short:name,main,members:[host,...ordered],focus:host,caption:'Imperium · Fictional system',offset,lightYears,span}
}
export const imperialBodies=[...imperialIds,...Object.keys(imperialHosts) as ImperialStar[]]
export function imperialState(id:ImperialBody,t:number,out:State):State{
 if(isImperialStar(id)){out.p.setScalar(0);out.v.setScalar(0);return out}
 const {center,phase,period,tilt,size}=imperialOrbits[id]
 const omega=TAU/period,angle=(phase+t*omega)%TAU,s=Math.sin(angle),c=Math.cos(angle)
 const k=Math.cos(tilt),h=Math.sin(tilt),v=omega*size
 imperialState(center,t,out)
 out.p.x+=size*c;out.p.y+=size*s*h;out.p.z-=size*s*k
 out.v.x-=v*s;out.v.y+=v*c*h;out.v.z-=v*c*k
 return out
}
export function imperialPlanetData(id:ImperiumId){
 const w=worldOf(id),arc=imperialOrbits[id]
 const host=imperialHosts[arc.host]
 const a=(isImperial(arc.center)?imperialOrbits[arc.center].size:arc.size)/au
 return {name:w.name,au:a,m:imperialProfiles[id].gm/398600.435436e9,r:w.radiusKm/6378.1,days:arc.period/86400,temp:w.temperature,
  flux:(host.radius/a)**2*(host.temperature/5772)**4,e:0,host:arc.host}
}
