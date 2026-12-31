import {TAU,clamp,v} from '../../sim/math'
import type {State} from '../../sim/catalog'
import {GalaxyRegion,GalaxyPlanet,GalaxyStar,GalaxyId} from './ids'
import {detailStream,position,stream,unit,validAddress,SYSTEM_COUNT} from './spatial'
import {buildExternalSystem,isExternalAddress} from '../deep/systems'

export const AU=149597870700,SOLAR_MU=132712440041.3e9,SOLAR_R=695700e3,EARTH_MU=398600.435436e9,EARTH_R=6378100
const day=86400
export const galaxyFilters=['all','habitable','ocean','ice','volcanic','desert','giant','binary','red-dwarf','white-dwarf','red-giant','blue','solar','landable','saved','visited'] as const
export type GalaxyFilter=typeof galaxyFilters[number]
export const filterNames:Record<GalaxyFilter,string>={
 all:'All systems',habitable:'Temperate prospects',ocean:'Ocean worlds',ice:'Frozen worlds',volcanic:'Lava worlds',
 desert:'Desert worlds',giant:'Gas & ice giants',binary:'Binary stars','white-dwarf':'White dwarfs',
 'red-giant':'Red giants','red-dwarf':'Red dwarfs',blue:'Blue stars',solar:'Sun-like stars',landable:'Landing sites',saved:'Bookmarks',visited:'Visited'
}
export type StarClass='M'|'K'|'G'|'F'|'A'|'B'|'WD'|'RG'
export type Landscape='ocean'|'temperate'|'ice'|'desert'|'volcanic'|'rock'|'iron'|'giant'|'neptune'|'hot'
type Orbit={size:number,period:number,e:number,phase:number,tilt:number}
type Base={name:string,color:string,temperature:number,spin:number,mu:number,radius:number,orbit?:Orbit}
export type Star=Base&{id:GalaxyStar,spectral:StarClass,mass:number,luminosity:number}
export type World=Base&{
 id:GalaxyPlanet,index:number,orbit:Orbit,au:number,mass:number,flux:number,kind:Landscape,
 giant:boolean,air:boolean,habitable:boolean,landable:boolean,days:number,hill:number,albedo:number,
 cover:number,ice:number,cloud:number,sea:number,pressure:number,wind:number,tint:number
}
export type GalaxySystem={
 address:number,region:GalaxyRegion,name:string,pos:ReturnType<typeof v>,stars:Star[],planets:World[],main:World,hostGalaxy?:string
}
const first='Al An Ar As Ax Be Bal Bel Bri Cal Cas Cy Cor Da Dal Dan Eri El En Es Eth Fay Fin Ga Gil Hel Hy Il Is Ka Kel Ky La Ly Ma Mer Mi My Na Ne Nor Ny Oa Or Os Pa Pra Pyr Qa Qua Ra Re Ri Ry Sa Sel Ser Sha Si Sol Sy Ta Tal Ty Ur Va Ve Ver Vi Xa Xe Ya Ze Zen'.split(' ')
const middle='a ae ai al ar as av e ei el em en er es ev i ia il in ir is iv o ol om on or os ou ov u ul un ur us ut y yr'.split(' ')
const end='ba bel bia cae cis dar den dia dor el en es eth fia ia ian iar iel io is ka la leus lis lla lon lum ma me na nar nis nus on ora oris ra ran ras ria ric rin ron ros sa sia sis sor ta tar the tia tis tor um us va vea via xen yn ys za'.split(' ')
function nameOf(id:number){
 const r=stream(id,93),choose=(a:string[])=>a[Math.floor(r()*a.length)]
 return (choose(first)+choose(middle)+choose(end)).replace(/([a-z])\1\1/g,'$1$1').replace(/([aeiou]{2})[aeiou]+/g,'$1')
}
export const starClassNames:Record<StarClass,string>={
 M:'Red dwarf',K:'Orange dwarf',G:'Sun-like star',F:'Yellow-white star',A:'White star',B:'Blue-white star',WD:'White dwarf',RG:'Red giant'
}
export const worldNames:Record<Landscape,string>={
 ocean:'Ocean world',temperate:'Temperate world',ice:'Ice world',desert:'Desert world',volcanic:'Lava world',rock:'Rocky world',iron:'Iron world',
 giant:'Gas giant',neptune:'Ice giant',hot:'Hot giant'
}
export const starColors:Record<StarClass,string>={M:'#ff886c',K:'#ffb773',G:'#ffe6b4',F:'#fff3df',A:'#daeaff',B:'#a0caff',WD:'#9eddff',RG:'#ff824b'}
export function starClass(x:number):StarClass{
 return x<.745?'M':x<.855?'K':x<.923?'G':x<.955?'F':x<.967?'A':x<.970?'B':x<.994?'WD':'RG'
}
// Mass in solar units, effective temperature in K. Luminosity follows
// Stefan–Boltzmann, normalized to the Sun. These are population priors,
// not fits to the properties of individual observed stars.
const bounds:Record<StarClass,number[]>={
  M:[.092,.55,2510,3840],K:[.55,.88,3840,5200],G:[.88,1.08,5200,6000],
  F:[1.08,1.48,6000,7400],A:[1.48,2.4,7400,9900],B:[2.4,7,9900,17300],
  WD:[.51,1.02,7000,21500],RG:[1.2,3.8,3350,4320]
}
function star(address:number,name:string,second=false):Star{
 const random=stream(address,second?74:61)
 const k=starClass(unit(address,second?18:17)*(second?.922:1))
 const [m,M,t,T]=bounds[k],u=random()**(k==='M'?1.5:1),mass=m+u*(M-m)
 const temperature=Math.round(t+(k==='WD'?random():u)*(T-t))
 const radius=k==='WD'?.0118*(.65/mass)**.6:k==='RG'?9+random()**1.3*38:mass**(mass<.88?.91:.71)*(.975+random()*.05)
 const luminosity=radius*radius*(temperature/5772)**4
 const spin=k==='WD'?(.21+random()*1.8):k==='RG'?(69+random()*151):mass>1.3?(.8+random()*2.9):(10+random()*53)
 const id:GalaxyStar=second?`mw${address}b`:`mw${address}a`
 return {name,id,spectral:k,temperature,mass,luminosity,mu:mass*SOLAR_MU,radius:radius*SOLAR_R,spin:spin*day,color:starColors[k]}
}
const colors:Record<Landscape,string[]>={
 ocean:['#68c8ea','#43bdbb','#6c9fe3','#66b0e8'],temperate:['#7bd4bc','#8ebad7','#b2cca0','#83d5d4'],ice:['#9ccde2','#b3c2ed','#c5eded','#b8e4f8'],
 desert:['#eaaa71','#d78163','#d7bb90','#d79779'],volcanic:['#ff5a37','#ff9d55','#ff723f','#ffb768'],
 rock:['#aea0a0','#bfa487','#9693aa','#c2b19a'],iron:['#a6a8b8','#96a1a1','#918997','#a88d7b'],
 giant:['#e9b880','#f09677','#e8af83','#e3cda9'],neptune:['#86e0dc','#7eb4fd','#83beef','#acd1f3'],hot:['#ee9772','#e67f65','#87a2dc','#ebb27d']
}
export const track=(size:number,mu:number,e:number,phase:number,tilt:number):Orbit=>({size,period:TAU*Math.sqrt(size**3/mu),e,phase,tilt})
export function orbitState(q:Orbit|undefined,t:number,out:State={p:v(),v:v()}){
 if(!q){out.p.setScalar(0);out.v.setScalar(0);return out}
 const w=TAU/q.period,m=(q.phase+w*t)%TAU,e=q.e
 let E=m
 for(let j=0;j<5;j++)E-=(E-e*Math.sin(E)-m)/(1-e*Math.cos(E))
 const c=Math.cos(E),s=Math.sin(E),z=Math.sqrt(1-e*e),a=q.size,d=w*a/(1-e*c),y=Math.sin(q.tilt),h=Math.cos(q.tilt)
 out.p.set(a*(c-e),a*s*z*y,-a*s*z*h)
 out.v.set(-s*d,d*c*z*y,-d*c*z*h)
 return out
}
function generate(address:number):GalaxySystem{
 const pos=position(address),region:GalaxyRegion=`mw${address}`,name=nameOf(address)
 const primary=star(address,name),stars=[primary],u=stream(address,11)
 let mu=primary.mu,L=primary.luminosity
 let minSize=primary.radius*8
 // Compact binaries use a barycentric pair and a circumbinary disk. Keep
 // the innermost planet outside five times the binary's apoapsis.
 if(u()<.145&&primary.spectral!=='WD'&&primary.spectral!=='RG'){
  const b=star(address,name+' B',true)
  primary.name+=' A'
  stars.push(b)
  mu+=b.mu;L+=b.luminosity
  const e=.008+.047*u(),size=(primary.radius+b.radius)*(3.1+2.7*u())
  const q=track(size,mu,e,TAU*u(),.014*u())
  primary.orbit={...q,size:-size*b.mu/mu}
  b.orbit={...q,size:size*primary.mu/mu}
  minSize=size*5.7
 }
 const count=2+Math.floor(u()*6),planets:World[]=[]
 const compact=unit(address,149)<.13
 let size=Math.max(minSize,Math.sqrt(L)*AU*(compact?.022+u()*.081:.158+u()*.425))
 for(let i=1;i<=count;i++){
  const rand=stream(address,33+i)
  const giant=i>1&&rand()<(mu<SOLAR_MU*.6?.116:.22)
  const small=rand()<.58
  const R=giant?(small?2.45+rand()*2.25:7.7+rand()*4.4):.19+rand()**1.23*.81
  const mass=giant?Math.min((small?7+rand()*19:65+rand()*370),mu/EARTH_MU*.0012):
    R**3*(.57+rand()*.65)
  const m=mass*EARTH_MU,r=R*EARTH_R,e=rand()**2*.049,phase=TAU*rand(),tilt=.055*(rand()-.5)
  const factor=Math.cbrt(m/(3*mu))
  size=Math.max(size,7*r/(factor*(1-e)))
  const prev=planets[i-2]
  if(prev){
   // Put at least ten mutual Hill radii between adjacent eccentric radial
   // ranges. This is a geometric guard, not a long-term stability proof.
   const k=5*Math.cbrt((prev.mu+m)/(3*mu))
   size=Math.max(size,prev.orbit.size*(1+prev.orbit.e+k)/(1-e-k))
  }
  if(size>370*AU&&i>2)break
  const orbit=track(size,mu+m,e,phase,tilt),au=size/AU,days=orbit.period/day
  const flux=L/(au*au*Math.sqrt(1-e*e)),albedo=.17+.23*rand()
  const teq=278.3*((1-albedo)*flux)**.25
  const air=!giant&&R>.48&&flux>.17&&flux<2.1&&mass/R>.17&&rand()<.88
  const habitable=air&&flux>=.41&&flux<=1.35
  const kind:Landscape=giant?teq>680?'hot':small?'neptune':'giant':teq>1020?'volcanic':
   teq<(air?212:153)?'ice':air?(habitable&&rand()<.34?'ocean':habitable?'temperate':'desert'):
   teq>302?'desert':rand()<.24?'iron':'rock'
  const color=colors[kind][Math.floor(rand()*4)]
  const temperature=Math.round(giant?Math.max(92,teq):air?clamp(teq+20+rand()*29,225,323):teq)
  const pressure=air?Math.round((.72+rand()*.56)*1e5):giant?1e5:0
  const wind=air?Math.round(9+rand()*32):0
  const ice=kind==='ice'?.6+.26*rand():kind==='desert'?-.2:clamp((284-temperature)*.008+.2,-.12,.52)
  const sea=kind==='ocean'?.66+rand()*.15:kind==='desert'?.26+rand()*.12:.44+rand()*.15
  const cloud=rand()*.09-.05,cover=rand(),tint=rand()
  const hill=size*(1-e)*factor,gravity=m/(r*r)
  const landable=!giant&&temperature<880&&(air||Math.sqrt(m/r)<5520)&&gravity<14
  const spin=giant?Math.max((10+rand()*9)*3600,2.7*TAU*Math.sqrt(r**3/m)):days<72?orbit.period:(15+rand()*36)*3600
  const id:GalaxyPlanet=giant?`${region}g${i}`:air?`${region}w${i}`:`${region}r${i}`
  planets.push({name:name+' '+String.fromCharCode(97+i),id,index:i,orbit,au,mass,flux,kind,giant,air,habitable,landable,
   days,hill,albedo,cover,ice,cloud,sea,pressure,wind,tint,color,temperature,spin,mu:m,radius:r})
  size*=1.43+rand()*.58
 }
 if(!referenceSystems.has(address))realize(address,stars,planets)
 const main=planets.find(p=>p.habitable)??planets.find(p=>p.air)??planets.find(p=>p.landable)??planets[0]
 return {address,region,name,pos,stars,planets,main}
}

// Keep the featured journeys, worked examples and eclipse epochs fixed.
export const surveyExamples=[51705241857,46584915891,24,4,247,186,176,410,167] as const
const referenceSystems=new Set<number>([...surveyExamples,1,18,200,201,353,6199,
 72322559287,86056545657,87610877562,SYSTEM_COUNT])

function realize(address:number,stars:Star[],planets:World[]){
 const draw=detailStream(address,173)
 // Scale all orbital radii together and the stellar luminosities by
 // its square. This preserves the flux, planet categories and air IDs.
 const last=planets[planets.length-1]
 const length=Math.min(.975+.05*draw(),Math.max(1,370/last.au))
 const stellarScale=length*(.985+.015*draw())
 const massScale=stellarScale**3
 const phase=TAU*draw(),tilt=.014*draw()
 let mu=0
 for(const a of stars){
  const [,,min,max]=bounds[a.spectral]
  const t=clamp(Math.round(a.temperature*(.987+.026*draw())),min,max)
  a.radius*=length*(a.temperature/t)**2
  a.temperature=t;a.luminosity*=length**2
  a.mass*=massScale;a.mu*=massScale;mu+=a.mu
  a.spin*=.91+.18*draw()
  if(a.orbit){
   // Both stars must keep one binary period, phase and orbital plane.
   a.orbit.size*=length
   a.orbit.period*=Math.sqrt(length**3/massScale)
   a.orbit.phase=phase;a.orbit.tilt=tilt
  }
 }
 for(const p of planets){
  const random=detailStream(address,201+p.index)
  // Keep the density fixed. The cube root of the planet mass scale
  // cannot exceed that of its star, preserving mutual Hill clearances.
  // Bounding both scales by the distance scale also protects the
  // planet's own Hill radius in units of its physical radius.
  const radius=Math.min(1,stellarScale)*(.985+.015*random())
  p.radius*=radius;p.mu*=radius**3;p.mass*=radius**3
  const q=p.orbit,synchronous=p.spin===q.period
  p.orbit=track(q.size*length,mu+p.mu,q.e,TAU*random(),.055*(random()-.5))
  p.au=p.orbit.size/AU;p.days=p.orbit.period/day
  p.hill=p.orbit.size*(1-q.e)*Math.cbrt(p.mu/(3*mu))
  p.spin=synchronous?p.orbit.period:Math.max(p.spin*(.9+.2*random()),2.7*TAU*Math.sqrt(p.radius**3/p.mu))
  p.tint=random();p.cover=random();p.cloud=random()*.09-.05
  p.sea=p.kind==='ocean'?.66+random()*.15:p.kind==='desert'?.26+random()*.12:.44+random()*.15
  if(p.air){
   p.pressure=Math.round((.72+random()*.56)*1e5)
   p.wind=Math.round(9+random()*32)
  }
 }
}

// Keep the preview cache bounded. Only systems actually flown to enter the
// simulator catalog, so browsing the galaxy never grows the flight map.
const cache=new Map<number,GalaxySystem>()
export const validSystemAddress=(n:number)=>validAddress(n)||isExternalAddress(n)
export function systemAt(n:number){
 if(!validSystemAddress(n))throw new RangeError('Invalid system address')
 let found=cache.get(n)
 if(!found){
  found=validAddress(n)?generate(n):buildExternalSystem(n)!
  if(cache.size>=240)cache.delete(cache.keys().next().value!)
  cache.set(n,found)
 }
 return found
}
export const starMatches=(address:number,f:GalaxyFilter)=>{
 const external=isExternalAddress(address)?systemAt(address):undefined
 const k=external?.stars[0].spectral??starClass(unit(address,17))
 return f==='binary'?(external?external.stars.length===2:k!=='WD'&&k!=='RG'&&stream(address,11)()<.145):
 f==='white-dwarf'?k==='WD':f==='red-dwarf'?k==='M':f==='red-giant'?k==='RG':f==='solar'?k==='G':f==='blue'?k==='B'||k==='A':true
}
export function matchWorld(s:GalaxySystem,f:GalaxyFilter):GalaxyBody|undefined{
 if(!starMatches(s.address,f))return
 switch(f){
  case 'binary':case 'white-dwarf':case 'red-dwarf':case 'red-giant':case 'solar':case 'blue':return s.stars[0]
  case 'habitable':return s.planets.find(p=>p.habitable)
  case 'landable':return s.planets.find(p=>p.landable)
  case 'giant':return s.planets.find(p=>p.giant)
  case 'ice':case 'ocean':case 'volcanic':case 'desert':return s.planets.find(p=>p.kind===f)
  default:return s.main
 }
}
export const bodyAt=(s:GalaxySystem,id?:string)=>s.stars.find(a=>a.id===id)??s.planets.find(a=>a.id===id)
export const isStar=(b:Star|World):b is Star=>'spectral' in b
export function bodyKind(b:Star|World){
 if(isStar(b))return starClassNames[b.spectral]
 // The prospect filter depends on irradiation. Preserve that selection
 // without describing a sub-freezing model temperature as a mild climate.
 if(b.temperature<273.15){
  if(b.kind==='temperate')return 'Cold rocky world'
  if(b.kind==='ocean')return 'Cold ocean world'
 }
 return worldNames[b.kind]
}
export type GalaxyBody=Star|World
export const resolveBody=(s:GalaxySystem,id?:GalaxyId)=>bodyAt(s,id)??s.main
