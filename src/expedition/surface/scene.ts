import * as T from 'three'
import {surfaceDistance} from '../../selene/site'
import {parentOf,type Key} from '../../sim/world'
import type {Flight} from '../../sim/flight'
import {clamp,seeded,smooth,v,type V} from '../../sim/math'
import {Batch,type Layout} from './batch'
import {weatherSource,type Field,type Height,type SurfaceWeather} from './field'
import {galaxyPlanets,knownPlanet} from '../galaxy/registry'
import {desert,fissures,records,volcanoes,moraine,shelves} from './geology'
import {fieldLighting,landscapeMaterial,type Lighting} from './material'
import {ash,vents} from './vents'
import {Atmosphere} from './weather'
import {marine,stations} from './stations'
import {foothills,meadow,forest} from './earth'
import {nearby,horizon,terrainType} from './landmarks'

interface Terrain{
 group:T.Group
 localAnchor:V
 localN:V
 localE:V
 localS:V
 observer?:V
 water:boolean
 liquidAt?:(x:number,z:number)=>boolean
 body:Key
 level:number
}
type Mesh=T.Mesh<T.BufferGeometry,T.Material>
function surveySpeed(id:Key,water:boolean){return id==='earth'&&!water?260:150}

// A parachute descent can still cross hundreds of metres before the
// hamlet resolves. Anchor it to the crust at the start of its fade-in
// or once the canopy has taken out most horizontal travel.
function ready(f:Flight,settlement:boolean){
 const {id,water,horizontal,height}=f.d
 return horizontal<=surveySpeed(id,water)&&(!settlement||height<3350||horizontal<2.5)
}

export class SurfaceScene{
 readonly group=new T.Group()
 readonly lights:Lighting
 private readonly stone:T.MeshStandardMaterial
 private readonly atmosphere:Atmosphere
 private readonly reference=v()
 private readonly hamletBearings:number[]=[]
 private readonly inverse=new T.Quaternion()
 private body?:Key
 private flight=-1
 private heading=1.04
 private seed=0
 private baseHeight=0
 private deferred=false
 private settlement=false
 private meshes:Mesh[]=[]
 constructor(randomMap:T.Texture,private readonly field:Field,private readonly weather:SurfaceWeather){
  this.lights=fieldLighting(randomMap,new T.Texture())
  this.stone=landscapeMaterial(this.lights)
  this.atmosphere=new Atmosphere(this.lights,!!globalThis.matchMedia?.('(pointer:coarse)').matches||globalThis.innerWidth<740)
  this.group.add(this.atmosphere.group)
  this.group.name='Local survey'
 }
 private reset(){
  for(const mesh of this.meshes){
   mesh.geometry.dispose()
   if(mesh.material!==this.stone)mesh.material.dispose()
   this.group.remove(mesh)
  }
  this.meshes.length=0
 }
 private add(mesh:Mesh){
  this.group.add(mesh)
  this.meshes.push(mesh)
 }
 // A fast approach can cross the survey speed threshold without ever
 // crossing a terrain detail boundary or leaving the current patch.
 needsSurvey(f:Flight){
  return this.deferred&&ready(f,this.settlement)
 }
 rebuild(f:Flight,terrain:Terrain,height:Height,small:boolean,stone:T.Texture){
  this.reset()
  this.deferred=false
  const {d}=f
  const {level,localAnchor,localN,body:id}=terrain
  const planet=knownPlanet(id)?galaxyPlanets.get(id):undefined
  const liquid=planet?.air?terrain.liquidAt?.bind(terrain):undefined
  this.atmosphere.locate(weatherSource(id,d.water),height,0,0,d.water)
  const landmark=terrain.water?'plain':nearby(id,localN)
  this.lights.grTerrain.value=terrainType(landmark)
  const wide=landmark!=='plain'&&landmark!=='city'
  const settled=id==='earth'&&!d.water
  const {lights:u}=this
  this.baseHeight=height(0,0)
  u.grAnchor.value.set(0,this.baseHeight,0)
  if(level>(wide||settled?2:1)||id==='mann'||id==='miller')return
  // Selene supplies its own equipment, radio masts and traverse points.
  if(id==='moon'&&surfaceDistance(localN)<1)return
  this.settlement=settled&&landmark==='plain'
  if(!ready(f,this.settlement)){this.deferred=true;return}
  const delta=this.reference.clone().sub(localAnchor)
  // Keep the site fixed to the rotating crust as the local triangle mesh
  // recentres. A new patch is only required after leaving the survey area.
  if(this.body!==id||this.flight!==f.startCount||delta.length()>(f.s.onGround?18:135)){
   this.reference.copy(localAnchor)
   this.hamletBearings.length=0
   delta.setScalar(0)
   this.body=id;this.flight=f.startCount
   const other=f.s.relative(f.e,parentOf(id))
   const angle=Math.atan2(other.dot(d.north),other.dot(d.east))
   this.heading=d.b.atmos?(d.water?.78:1.04):angle+.28
   this.seed=Math.floor(localAnchor.x*.001)*43667^Math.floor(localAnchor.z*.001)*7919
  }
  u.grStone.value=stone
  const x=delta.dot(terrain.localE),z=delta.dot(terrain.localS)
  const land:Layout={id,level,small,landmark,water:d.water,field:this.field,height,rand:seeded(this.seed),
   x,z,bearing:this.heading,latitude:Math.asin(clamp(localN.y,-1,1)),radius:d.b.r,jets:[],rock:new Batch()}
  if(wide)horizon(land)
  if(planet?.air&&(d.water||liquid?.(0,0)))marine(land,liquid)
  else if(landmark==='volcano')volcanoes(land)
  else if(id==='earth'&&!d.water){
   if(landmark==='alps')moraine(land)
   foothills(land,this.hamletBearings)
   if(landmark!=='alps'&&Math.abs(land.latitude)<1.17&&height(0,0)<3150){
    if(level===0)this.add(meadow(land,u))
    if(landmark==='plain')this.add(forest(land,u))
   }
  }
  else if(id==='mars'||id==='venus'||id==='edmunds'||planet?.kind==='desert'&&planet.air)desert(land,liquid)
  else if(id==='europa'||id==='enceladus')fissures(land)
  else if(planet?.kind==='ice'||planet?.air&&planet.temperature>=273)shelves(land,planet.kind==='ice',liquid)
  else if(id==='io')volcanoes(land)
  else if(!d.water&&id!=='earth')records(land)
  if(planet?.air&&!this.field.sites.length)marine(land,liquid)
  if(d.water&&(id==='earth'||id==='titan'))marine(land)
  else if(!planet)stations(land)
  if(!land.rock.empty){
   const natural=new T.Mesh(land.rock.geometry(),this.stone)
   natural.castShadow=level<=1
   natural.receiveShadow=true
   natural.name='Landforms and instruments'
   this.add(natural)
  }
  if(land.jets.length){
   this.add(vents(u,land.jets,id==='enceladus',d.gravity,small))
   if(landmark==='volcano')this.add(ash(u,land.jets,small))
  }
 }
 update(f:Flight,terrain:Terrain){
  const u=this.lights,{d}=f
  const air=weatherSource(d.id,d.water)
  const atmosphere=air==='earth'||air==='mars'||air==='titan'||air==='venus'
  const w=this.weather
  this.inverse.copy(terrain.group.quaternion).invert()
  const sun=u.grSun.value.copy(f.e.sunDir(d.id)).applyQuaternion(this.inverse)
  u.grDay.value=smooth(sun.y,-.18,.27)
  u.grTime.value=w.time
  const land=u.grTerrain.value
  u.grWeather.value.set(w.rain,w.storm,w.whirl,land===2?.94:w.surge)
  u.grMotion.value=w.reduced?.27:1
  u.grWind.value=.13+w.storm
  u.grFlash.value=w.flash
  u.grFade.value=land?1-smooth(d.height,4670,6700):d.id==='earth'&&!terrain.water?
   1-smooth(d.height,1490,3350):1-smooth(d.height,640,899)
  const limit=surveySpeed(d.id,d.water)
  u.grFade.value*=1-smooth(d.horizontal,.57*limit,limit)
  u.grCloud.value=1-smooth(d.height,1730,5140)
  if(terrain.observer)u.grEye.value.copy(terrain.observer)
  else u.grEye.value.copy(terrain.group.position).negate().applyQuaternion(this.inverse)
  if(atmosphere){
   const storm=w.storm
   const haze=u.grHaze.value
   if(air==='mars'){
    const column=1-.71*smooth(d.height,1300,13600)
    // Isolated dust devils leave a view down to the canyon floor.
    // Reserve kilometre-scale extinction for a regional dust storm.
    u.grFog.value.set(.54,.229,.082,column*(.0001+storm*storm*.0026))
    haze.setRGB(.91-.16*storm,.62-.19*storm,.415-.15*storm)
   }
   if(air==='earth'){
    const thin=1-.78*smooth(d.height,321,3530)
    u.grFog.value.set(.36,.456,.56,thin*((land===1?.00029:land===3?.00046:.00036)+.00074*storm+.00032*w.rain))
    haze.setRGB(.63-.32*storm,.75-.38*storm,.86-.45*storm)
    if(land===3){
     const night=1-u.grDay.value
     u.grFog.value.x-=night*.22;u.grFog.value.y-=night*.31;u.grFog.value.z-=night*.33
    }
   }
   if(d.id==='titan'){
    u.grFog.value.set(.62,.27,.078,.00056+storm*.0016)
    haze.setRGB(.87-.15*storm,.54-.13*storm,.22-.04*storm)
   }
   if(d.id==='venus'){
    u.grFog.value.set(.79,.444,.133,.00069+storm*.0012)
    haze.setRGB(.945,.67,.294)
   }
   const dark=air==='earth'?.052:.16
   haze.multiplyScalar(dark+(1-dark)*u.grDay.value+.21*w.flash)
   if(d.id==='earth'&&land===3){
    // Warm skyglow from the urban grid remains visible beyond the
    // illuminated streets as their individual lights become unresolved.
    const glow=(1-u.grDay.value)*(1-.74*storm)
    haze.r+=.156*glow;haze.g+=.066*glow;haze.b+=.045*glow
   }
  }else u.grFog.value.set(.11,.14,.164,.000003)
  this.atmosphere.update(air,w)
 }
}
