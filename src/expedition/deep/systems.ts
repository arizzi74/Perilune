import {clamp,TAU,v} from '../../sim/math'
import {AU,EARTH_MU,EARTH_R,SOLAR_MU,SOLAR_R,starColors,systemAt,track,
 type GalaxySystem,type Landscape,type Star,type StarClass,type World} from '../galaxy/model'
import {fromInertial,lightYear,stream} from '../galaxy/spatial'
import {findGalaxy} from './model'

type Photosphere=readonly [kind:StarClass,mass:number,radius:number,temperature:number,days:number]
type Planet=readonly [name:string,kind:Landscape,hz:number,mass:number,radius:number,color:string]
type SystemSpec={
 galaxy:string,name:string,position:readonly [number,number,number],
 stars:readonly Photosphere[],planets:readonly Planet[],main:number
}

// These fictional systems live in the light distribution of their hosts.
// The reserved addresses never participate in a Milky Way chart search.
const catalogue=new Map<number,SystemSpec>([
 [900000000001,{galaxy:'andromeda',name:'Aster Vale',position:[-.36,.017,.31],main:1,
  stars:[['F',1.22,1.26,6420,13.2],['K',.71,.69,4520,26.8]],
  planets:[
   ['Cinderbank','volcanic',.19,.47,.77,'#d58b61'],
   ['Pelagos','ocean',1.04,1.16,1.08,'#72bedc'],
   ['Vordane','temperate',1.53,.81,.94,'#9bafb4'],
   ['Halcyon','giant',3.31,196,10.6,'#dec1a1'],
   ['Serein','ice',6.82,.33,.68,'#e1edee'],
  ]}],
 [900000000002,{galaxy:'triangulum',name:'Tern Meridian',position:[.25,.025,.34],main:2,
  stars:[['A',1.79,1.63,8120,3.8]],
  planets:[
   ['Pyralis','volcanic',.13,.52,.79,'#ee7954'],
   ['Copperwake','rock',.56,.96,.91,'#b68b73'],
   ['Rill','temperate',1.12,1.03,1.01,'#64bfae'],
   ['Nacre','neptune',3.69,21.5,4.27,'#88bded'],
  ]}],
 [900000000003,{galaxy:'lmc',name:'Solenne',position:[.34,.028,-.22],main:1,
  stars:[['B',3.05,2.36,11820,2.3],['A',1.57,1.48,7790,4.9]],
  planets:[
   ['Riven','iron',.31,.38,.65,'#a89c95'],
   ['Vela Shoal','ocean',1.06,1.28,1.09,'#539fcd'],
   ['Oriel','giant',3.99,289,11.3,'#cfbda5'],
  ]}],
 [900000000004,{galaxy:'smc',name:'Vesper Shoal',position:[-.27,.021,.12],main:1,
  stars:[['M',.35,.35,3450,32.4],['M',.22,.25,3080,47.3]],
  planets:[
   ['Onyx','iron',.45,.32,.61,'#88838a'],
   ['Brine','temperate',1.05,.73,.88,'#81b7ac'],
   ['Drift','ice',2.45,.59,.79,'#c7e9ef'],
   ['Faraday','neptune',6.3,12,3.51,'#8dc6df'],
  ]}],
 [900000000005,{galaxy:'whirlpool',name:'Ravel Arc',position:[-.48,.012,-.24],main:2,
  stars:[['G',1.01,1.02,5780,27.1],['WD',.64,.013,12640,.69]],
  planets:[
   ['Fallow','rock',.32,.56,.77,'#b99f8d'],
   ['Marl','desert',.76,1.31,1.08,'#d7ad87'],
   ['Inlet','ocean',1.29,.87,.96,'#6abdc2'],
   ['Rime','ice',2.42,.66,.83,'#a9d1e9'],
   ['Tideglass','neptune',4.21,17.4,3.87,'#a1ceec'],
  ]}],
 [900000000006,{galaxy:'centaurus',name:'Ember Strand',position:[.48,.027,-.17],main:1,
  stars:[['K',.78,.74,4820,40.5],['M',.49,.47,3670,25.9]],
  planets:[
   ['Cairn','rock',.39,.53,.73,'#9a8b7b'],
   ['Saffron','desert',.91,.92,.95,'#d1a26d'],
   ['Tenebra','neptune',3.45,24.3,4.1,'#8dc5e9'],
   ['Frostline','ice',5.73,.42,.71,'#a0bbcf'],
  ]}],
 [900000000007,{galaxy:'sombrero',name:'Sable Meridian',position:[-.66,.021,.29],main:2,
  stars:[['RG',1.71,19.5,4120,110]],
  planets:[
   ['Glassfall','volcanic',.09,.75,.93,'#ed9870'],
   ['Morrow','rock',.42,.62,.81,'#aa8f78'],
   ['Avelune','temperate',1.18,.92,1.01,'#8bbcc1'],
   ['Hemlock','giant',3.14,238,11.1,'#e3bf9d'],
  ]}],
 [900000000008,{galaxy:'m87',name:'Thale Reach',position:[.38,.29,-.18],main:1,
  stars:[['K',.68,.64,4280,43.2]],
  planets:[
   ['Crownstone','iron',.24,.44,.69,'#9a9598'],
   ['Hearth Maris','temperate',1.01,1.08,1.02,'#9eb399'],
   ['Stillwater','ice',2.84,.49,.79,'#c3d9e3'],
  ]}],
])

export const isExternalAddress=(address:number)=>catalogue.has(address)
export const externalHost=(address:number)=>findGalaxy(catalogue.get(address)?.galaxy??'')
export function externalSystem(galaxyId:string):GalaxySystem|undefined{
 for(const [address,d] of catalogue)if(d.galaxy===galaxyId)return systemAt(address)
}

export function buildExternalSystem(address:number):GalaxySystem|undefined{
 const spec=catalogue.get(address),host=externalHost(address)
 if(!spec||!host)return
 const region=`mw${address}` as const
 const [x,y,z]=spec.position
 const axis=host.axis
 const right=v(Math.abs(axis.y)>.96?1:0,Math.abs(axis.y)>.96?0:1).cross(axis).normalize()
 const outward=right.clone().cross(axis)
 const origin=host.center.clone().addScaledVector(right,x*host.radius)
  .addScaledVector(axis,y*host.radius).addScaledVector(outward,z*host.radius)
 const pos=fromInertial(origin.multiplyScalar(lightYear))
 const stars=spec.stars.map(([spectral,mass,radius,temperature,days],i):Star=>({
  id:i?`${region}b`:`${region}a`,
  name:spec.name+(spec.stars.length>1?i?' B':' A':''),
  spectral,mass,radius:radius*SOLAR_R,temperature,mu:mass*SOLAR_MU,
  luminosity:radius*radius*(temperature/5772)**4,spin:days*86400,color:starColors[spectral]
 }))
 const mu=stars.reduce((sum,s)=>sum+s.mu,0),light=stars.reduce((sum,s)=>sum+s.luminosity,0)
 const draw=stream(address,55)
 let inner=8*stars[0].radius
 if(stars.length===2){
  const [a,b]=stars,sep=(a.radius+b.radius)*(3.92+.83*draw())
  const orbit=track(sep,mu,.012+.028*draw(),TAU*draw(),.032*draw())
  a.orbit={...orbit,size:-sep*b.mu/mu}
  b.orbit={...orbit,size:sep*a.mu/mu}
  inner=sep*5.7
 }
 const planets:World[]=[]
 for(const [i,[name,kind,hz,mass,radiusE,color]] of spec.planets.entries()){
  const radius=radiusE*EARTH_R,m=mass*EARTH_MU
  const giant=kind==='giant'||kind==='neptune'||kind==='hot'
  const air=kind==='temperate'||kind==='ocean'||kind==='desert'
  const e=.009+.022*draw(),hillScale=Math.cbrt(m/(3*mu))
  const closest=Math.max(inner,Math.sqrt(light)*hz*AU,7*radius/(hillScale*(1-e)))
  const previous=planets.at(-1),separation=previous?5*Math.cbrt((previous.mu+m)/(3*mu)):0
  const size=previous?Math.max(closest,previous.orbit.size*(1+previous.orbit.e+separation)/(1-e-separation)):closest
  const orbit=track(size,mu+m,e,draw()*TAU,.085*(draw()-.5)),au=size/AU,days=orbit.period/86400
  const flux=light/(au*au*Math.sqrt(1-e*e)),albedo=.19+.18*draw()
  const equilibrium=278.3*((1-albedo)*flux)**.25
  const temperature=Math.round(giant?Math.max(92,equilibrium):air?clamp(equilibrium+31,219,358):equilibrium)
  const baseDay=(giant?12+5*draw():19+23*draw())*3600
  const spin=!giant&&days<64?orbit.period:Math.max(baseDay,2.7*TAU*Math.sqrt(radius**3/m))
  const pressure=air?Math.round((.76+draw()*.55)*1e5):giant?1e5:0
  const wind=air?Math.round(11+draw()*28):0
  const habitable=air&&flux>=.41&&flux<=1.35
  const landable=!giant&&temperature<880&&(air||Math.sqrt(m/radius)<5520)&&m/(radius*radius)<14
  const index=i+1
  const id:World['id']=giant?`${region}g${index}`:air?`${region}w${index}`:`${region}r${index}`
  const hill=size*(1-e)*hillScale,ice=kind==='ice'?.79:kind==='desert'?-.19:clamp((284-temperature)*.008+.2,-.12,.52)
  const sea=kind==='ocean'?.79:kind==='desert'?.27:.49
  planets.push({name,id,index,orbit,au,mass,flux,kind,giant,air,habitable,landable,days,hill,albedo,cover:draw(),
   ice,cloud:draw()*.09-.05,sea,pressure,wind,tint:draw(),color,temperature,spin,mu:m,radius})
 }
 return {region,address,name:spec.name,pos,stars,planets,main:planets[spec.main],hostGalaxy:host.id}
}
