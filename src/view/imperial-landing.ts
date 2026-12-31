import * as T from 'three'
import {ImperiumSite} from './imperium'
import type {ChartData} from './imperium/scenery-build'
import {installWeathering} from './imperium/site'
import {type Flight} from '../sim/flight'
import {v,Q,clamp,smooth} from '../sim/math'
import {type ImperiumId,type ImperiumWorld} from '../imperium/worlds'
import {localPoint,siteEye,siteFrame} from '../imperium/approach'
import {windblownSand} from './imperium/weather'
import {DustFront} from './imperial-front'
import {Penumbra} from './imperium/penumbra'
import {FreightDeck} from './imperium/freight'
import {districts,nearestDistrict} from '../imperium/districts'
import {PortTerrain} from './imperium/terrain-grid'
import {registerPortSurface} from '../expedition/surface/port-terrain'
import {seaWorld} from '../imperium/terrain'
import {fieldBlend,outerChart} from '../imperium/field'
import {isImperial,worldOf} from '../imperium/orbits'
import {climateFor,flashAt,terrainRole} from './imperial-light'
import vert from './imperial-ground.vert?raw'
import frag from './imperial-ground.frag?raw'

const u=<T>(value:T)=>({value})
export function portNear(f:Flight){
 if(f.port)return f.port.remote?undefined:f.port.id
 const id=f.s.primary
 if(!isImperial(id)||f.jump||f.s.deep||f.d.alt>18900)return
 const p=localPoint(f.s.p,siteFrame(f.e,id),f.d.b.r)
 if(Math.hypot(p.x,p.z)<outerChart)return id
}
export class ImperialLanding{
 readonly scene=new T.Scene()
 readonly camera=new T.PerspectiveCamera()
 readonly sites:ImperiumSite[]
 private readonly localEye=v()
 readonly world:ImperiumWorld
 readonly light:ReturnType<typeof climateFor>
 readonly key=new T.DirectionalLight()
 readonly fill=new T.DirectionalLight()
 readonly ambient=new T.HemisphereLight()
 readonly ground:PortTerrain
 readonly depth:T.DataTexture
 readonly shadow:Penumbra
 readonly shaft?:FreightDeck
 fieldWeight=0
 occludesSky=false
 private underground=0
 private furnace=new T.Color(0xffaf62)
 private blueglass=new T.Color(0x9dcae1)
 private mist=new T.Color(0x394954)
 private skylamp=new T.Color(0xffedcc)
 private vault=new T.Color(0x97613a)
 private shaftSun=v(.45,.83,.31).normalize()
 private shaftFill=v(45,28,-130)
 private solarPosition=v()
 private front?:DustFront
 private drift?:ReturnType<typeof windblownSand>
 private dust=0
 readonly sun=v()
 readonly frame=new Q()
 readonly twilight=new T.Color()
 readonly solarTint=new T.Color(0xff9b54)
 readonly dustColor=new T.Color(0xf39b56)
 readonly starlight=new T.Color(0x263953)
 readonly reduce=matchMedia('(prefers-reduced-motion: reduce)')
 constructor(readonly id:ImperiumId,noise:T.Texture,env:T.Texture,low:boolean,initial:Flight,prepared?:ChartData){
  const w=this.world=worldOf(id),light=this.light=climateFor(w)
  const sun=prepared?.sun??initial.e.sunDir(id).applyQuaternion(siteFrame(initial.e,id).invert())
  if(prepared)installWeathering(prepared.textures)
  this.sites=(id==='arrakis'?districts:districts.slice(0,1)).map((d,i)=>new ImperiumSite(w,sun,d.id,prepared?.cities[i]))
  const width=this.sites.length*1024
  const pixels=width===1024?this.sites[0].sunDepth:new Uint8Array(width*1024)
  if(width>1024)this.sites.forEach((site,i)=>{
   for(let j=0;j<1024;j++)pixels.set(site.sunDepth.subarray(j*1024,(j+1)*1024),j*width+i*1024)
  })
  this.depth=new T.DataTexture(pixels,width,1024,T.RedFormat)
  this.depth.minFilter=T.LinearFilter;this.depth.magFilter=T.LinearFilter
  this.depth.needsUpdate=true
  this.scene.environment=env
  this.scene.environmentIntensity=.26
  this.scene.fog=new T.FogExp2(light.haze,light.density)
  this.scene.add(...this.sites.map(s=>s.group),this.key,this.fill,this.ambient)
  if(id==='ix'){
   this.shaft=new FreightDeck(this.sites[0],noise,this.sun)
   this.scene.add(this.shaft.group)
  }
  this.shadow=new Penumbra(low)
  const material=new T.ShaderMaterial({vertexShader:vert,fragmentShader:frag,transparent:true,uniforms:{
   toSun:u(this.sun),localEye:u(this.camera.position),haze:u(this.twilight),ceiling:u(light.sky),lowland:u(light.bed),
   cliff:u(light.rock),sunColor:u(this.key.color),fillColor:u(this.ambient.groundColor),time:u(0),radius:u(w.radiusKm*1000),
   randomMap:u(noise),siteDepth:u(this.depth),sunSlope:u(this.sites[0].sunSlope),
   terrain:u(new T.Vector4(light.climate,light.seed,+seaWorld(w),light.density)),
   mood:u(new T.Vector4(light.cover,0,+(id==='ix'||id==='caladan'||w.biome==='ice'),terrainRole(w))),
   stormLevel:u(0),craft:u(this.shadow.uniform),craftDepth:u(this.shadow.texture)
  }})
  this.ground=new PortTerrain(w,low,material,prepared?.grid)
  this.scene.add(this.ground.group,this.shadow.deck)
  if(initial.port?.lighting==='storm'){
   this.front=new DustFront(noise,this.camera,this.sun)
   this.drift=windblownSand(this.sites[0])
   this.scene.add(this.front.mesh)
  }
 }
 cast(f:Flight,model:T.Group,hidden=false){
  const p=f.port?.p??localPoint(f.s.p,this.frame,f.d.base)
  const light=this.underground?this.solarPosition.copy(this.sun).lerp(this.shaftSun,this.underground).normalize():this.sun
  this.shadow.update(f,model,light,this.frame,p,Math.max(this.dust,this.light.cover),hidden)
  if(f.port?.lift)this.shadow.deck.position.y-=f.port.depth
 }
 update(f:Flight,source:T.PerspectiveCamera,low:boolean,lightning=true){
  const {s,port}=f,{camera,world,light,ground}=this
  const r=world.radiusKm*1000
  if(port){port.heightAt=this.heightAt;registerPortSurface(port,ground)}
  const frame=this.frame.copy(port?.frame??siteFrame(f.e,this.id)),inv=frame.clone().invert()
  camera.copy(source,false)
  camera.position.copy(siteEye(s,source.position,frame,r))
  const centre=port?.p??localPoint(s.p,frame,r)
  this.fieldWeight=port?.onChart&&s.onGround||world.gasGiant?0:fieldBlend(Math.hypot(centre.x,centre.z))
  camera.quaternion.premultiply(inv)
  camera.near=clamp(Math.max(.26,camera.position.y*.00062),.26,4.)
  camera.far=72000
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
  // The gates finish closing at 238 m. Once sealed, the vault supplies
  // its own sky. Restore the surface before the gates part on ascent.
  const depth=port?.depth??0
  this.occludesSky=!!this.shaft&&depth>=240
  ground.group.visible=!this.occludesSky
  if(!this.occludesSky)ground.update(camera)
  const uni=ground.material.uniforms
  const time=f.time%100000
  uni.time.value=time
  this.sun.copy(f.e.sunDir(this.id)).applyQuaternion(inv)
  const sun=this.sun,day=smooth(sun.y,-.11,.16)
  const storm=this.front&&port?this.front.update(port,camera,low,this.reduce.matches,lightning):undefined
  if(this.front&&!storm)this.front.mesh.visible=false
  const mist=storm?.mist??0
  const dust=this.dust=storm?.inside??0
  this.drift?.(port?.stormClock??0,camera.position,low,this.reduce.matches?0:dust)
  const flash=this.reduce.matches||!lightning?0:flashAt(world,time)*.49+(storm?.flash??0)*(.064+dust*.42)
  const dusk=world.pressure>0&&this.id!=='giedi'?(1-smooth(sun.y,.064,.295))*smooth(sun.y,-.122,.05):0
  this.twilight.copy(light.haze).lerp(this.dustColor,dusk*(world.biome==='desert'?.917:.65)).lerp(this.starlight,1-day)
  if(this.front)this.twilight.lerp(this.front.fog,.67*dust+.33*mist)
  uni.mood.value.y=flash;uni.stormLevel.value=dust
  uni.terrain.value.w=light.density+.00564*dust+.00116*mist
  if(this.scene.fog instanceof T.FogExp2)this.scene.fog.density=uni.terrain.value.w
  this.key.position.copy(sun).multiplyScalar(260)
  this.key.color.copy(light.lamp).lerp(this.solarTint,dusk*.8);this.key.intensity=light.intensity*day*smooth(sun.y,-.05,.05)*(1-.91*dust)
  this.fill.position.copy(this.key.position).multiplyScalar(-1)
  this.fill.position.y=115
  this.fill.color.copy(light.sky).lerp(this.twilight,.38)
  this.fill.intensity=(.51*day+.165)*(1-.52*dust)+flash*2.7
  this.ambient.color.copy(this.twilight).lerp(light.sky,.34)
  this.ambient.groundColor.copy(light.shade).lerp(this.dustColor,dusk*.27).lerp(this.starlight,.82*(1-day))
  this.ambient.intensity=(1.34+.16*light.cover)*day+.17+flash*3.1
  if(!world.pressure){
   // A black sky provides no diffuse fill. Bounce light off the lit
   // regolith and pick up the phase and colour of an above-horizon parent.
   this.ambient.color.copy(light.bed).multiplyScalar(.28*day)
   this.ambient.groundColor.copy(light.bed).multiplyScalar(.56*day)
   this.fill.color.copy(light.bed)
   this.fill.intensity=.126*day
   if(isImperial(world.parent)){
    const toward=this.fill.position.copy(f.e.get(world.parent).p)
     .sub(f.e.get(this.id).p).sub(s.p).applyQuaternion(inv).normalize()
    const phase=.5-.5*toward.dot(sun)
    this.fill.color.set(worldOf(world.parent).color)
    this.fill.intensity=(.058+.23*phase)*smooth(toward.y,-.038,.11)
    toward.multiplyScalar(260)
   }
  }
  this.scene.fog!.color.copy(this.twilight).multiplyScalar(.27+.73*day+flash*.31)
  this.scene.environmentIntensity=.26*(1-.85*dust)
  if(this.shaft){
   this.shaft.update(port?.lift,time,camera.position,low,day,port?.p.y??Infinity,!!port?.landed)
   const lit=this.underground=smooth(depth,4,99)
   const aperture=smooth(depth,172,349)
   if(lit>0){
    this.key.position.lerp(this.solarPosition.copy(this.shaftSun).multiplyScalar(260),lit)
    this.key.color.lerp(this.skylamp,lit).lerp(this.furnace,lit*.57*(1-aperture))
    this.key.intensity=this.key.intensity*(1-lit)+lit*(.72+2.13*aperture)
    // Sliding bands of reflected work light wash over the deck as the
    // pressure gate closes, at the same spacing as the service galleries.
    if(!this.reduce.matches){
     const band=(.5+.5*Math.cos((depth-5)*Math.PI/13))**2*(1-aperture)*lit
     this.key.intensity+=.28*band
     this.key.color.lerp(this.furnace,.25*band)
     this.key.position.z+=45*band
    }
    this.fill.position.lerp(this.shaftFill,lit)
    this.fill.color.lerp(this.furnace,lit)
    this.fill.intensity=this.fill.intensity*(1-lit)+lit*(.62+.51*aperture)
    this.ambient.color.lerp(this.blueglass,lit)
    this.ambient.groundColor.lerp(this.vault,lit)
    this.ambient.intensity=this.ambient.intensity*(1-lit)+lit*(.63+.42*aperture)
    this.scene.fog!.color.lerp(this.mist,lit)
    if(this.scene.fog instanceof T.FogExp2)this.scene.fog.density+=lit*.00042
    this.scene.environmentIntensity*=1-.56*lit
   }
  }
  for(const site of this.sites){
   // Weather uses camera coordinates in the same frame as the architecture.
   this.localEye.copy(camera.position).sub(site.group.position)
   if(site.offset)this.localEye.applyAxisAngle(this.spinAxis,site.offset/r)
   const far=Math.abs(this.localEye.x)
   site.group.visible=!this.occludesSky&&(this.sites.length===1||far<12000)
   site.danger=!!port?.hunt
   site.wormClock=f.time
   site.thumperAge=port?.thumperSite===site.district?port.thumperAge:-1
   if(site.group.visible)site.update(time,this.localEye,low||far>2700,day)
  }
 }
 private readonly spinAxis=v(0,0,1)
 private readonly heightAt=(x:number,z:number)=>{
  if(this.sites.length===1)return this.sites[0].heightAt(x,z)
  const offset=nearestDistrict(this.id,x).x
  return this.sites[offset===0?0:offset<0?1:2].heightAt(x-offset,z)
 }
 private fillField=v()
 illuminate(key:T.DirectionalLight,fill:T.DirectionalLight,ambient:T.HemisphereLight){
  const k=1-this.fieldWeight
  if(k<=0)return
  if(this.underground>0){
   const offset=key.position.distanceTo(key.target.position)
   key.position.copy(this.key.position).applyQuaternion(this.frame).setLength(offset).add(key.target.position)
  }
  key.color.lerp(this.key.color,k)
  key.intensity+=(this.key.intensity-key.intensity)*k
  ambient.color.lerp(this.ambient.color,k);ambient.groundColor.lerp(this.ambient.groundColor,k)
  ambient.intensity+=(this.ambient.intensity-ambient.intensity)*k
  fill.color.lerp(this.fill.color,k)
  fill.intensity+=(this.fill.intensity-fill.intensity)*k
  fill.position.lerp(this.fillField.copy(this.fill.position).applyQuaternion(this.frame),k)
 }
 dispose(){
  this.shaft?.dispose()
  this.front?.dispose();this.depth.dispose()
  for(const site of this.sites)site.dispose()
  this.ground.dispose()
  this.shadow.dispose()
  this.scene.clear()
 }
}
