import * as T from 'three'
import {B,isCompact,isHole,luminous,isGiant} from '../../sim/world'
import {clamp,smooth} from '../../sim/math'
import type {Flight} from '../../sim/flight'
import type {Celestial} from '../../view/celestial'
import {jovianProbe} from '../../odyssey/nova-model'
import {surfaceLight} from '../../view/ground-profile'
import {ref,Pass,target} from './pass'
import frag from './reflect.frag?raw'

// This small, local sky probe can see a planet hidden behind the camera.
// Prefilter it for PBR roughness on the GPU, without drawing six extra views
// of the flight scene or copying its textures back to the CPU.
export class Reflections{
 private u={
  albedo:ref<T.Texture|null>(null),clouds:ref<T.Texture|null>(null),sphere:ref<T.Texture|null>(null),
  up:ref(new T.Vector3()),sun:ref(new T.Vector3()),partner:ref(new T.Vector3()),pole:ref(new T.Vector3()),
  axisX:ref(new T.Vector3()),axisY:ref(new T.Vector3()),axisZ:ref(new T.Vector3()),
  tint:ref(new T.Color()),air:ref(new T.Color()),emission:ref(new T.Color()),
  angular:ref(0),angle:ref(0),haze:ref(0),occlusion:ref(0),visibility:ref(1),
  earth:ref(0),gas:ref(0),mapped:ref(0),disc:ref(0),star:ref(0),second:ref(0),jovian:ref(new T.Vector2())
 }
 private pass=new Pass(frag,this.u)
 private globe=target(256,128)
 private id=''
 private epoch=0
 private then=0
 constructor(){
  this.globe.texture.mapping=T.EquirectangularReflectionMapping
 }
 invalidate(){this.id=''}
 update(r:T.WebGLRenderer,f:Flight,sky:Celestial,key:T.Color,occlusion:number){
  const u=this.u,{n,id,alt}=f.d,{values}=sky.maps,b=B[id],map=values[id]?.value??null
  const angular=clamp(1/(1+Math.max(1,alt)/b.r))
  const now=performance.now()
  const {phase,radius}=jovianProbe(f)
  if(this.id===id&&u.albedo.value===map&&u.clouds.value===values.clouds.value){
   const prior=u.jovian.value
   const changed=Math.abs(phase-prior.x)>.004||Math.abs(radius-prior.y)>.001||
    Math.abs(sky.second-u.second.value)>.018||sky.second>0&&u.partner.value.dot(sky.secondary)<.99995
   // Immediately invalidate on a chapter switch or an eclipse boundary.
   // During the burst, sample more often even at a stationary landing site.
   const reset=(phase>0)!==(prior.x>0)||(phase===2)!==(prior.x===2)||(radius>0)!==(prior.y>0)||
    (sky.second>0)!==(u.second.value>0)
   if(!reset&&now-this.then<(changed?67:230))return this.globe.texture
   if(!reset&&!changed&&n.dot(u.up.value)>.99997&&sky.sun.dot(u.sun.value)>.99995&&Math.abs(u.visibility.value-sky.visibility)<.022&&
    Math.abs(f.time-this.epoch)*Math.abs(b.spin)<.016&&Math.abs(angular-u.angular.value)<.0015&&
    Math.abs(u.occlusion.value-occlusion)<.05)return this.globe.texture
  }
  const axes=f.e.axes(id),gas=isGiant(id),light=surfaceLight(id)
  u.axisX.value.copy(axes.x);u.axisY.value.copy(axes.y);u.axisZ.value.copy(axes.z)
  u.albedo.value=map;u.clouds.value=values.clouds.value;u.sphere.value=values.milkyway.value
  u.up.value.copy(n);u.sun.value.copy(sky.sun);u.pole.value.copy(b.pole)
  if(sky.second>0)u.partner.value.copy(sky.secondary)
  else u.partner.value.setScalar(0)
  u.visibility.value=sky.visibility;u.second.value=sky.second
  u.jovian.value.set(phase,radius)
  u.angle.value=sky.sunSize;u.angular.value=isCompact(id)?0:angular
  u.disc.value=+isHole(id);u.star.value=+luminous(id)
  u.earth.value=+(id==='earth');u.gas.value=+gas
  u.mapped.value=+(!!map&&Number((map.image as {width?:number})?.width)>1)
  u.haze.value=b.atmos?1-smooth(alt,0,Math.min(b.atmos*(gas?.63:.54),gas?222000:86000)):0
  u.occlusion.value=clamp(occlusion)
  u.tint.value.set(b.color)
  u.air.value.set(light?.sky??(gas?b.color:0x84baf1))
  u.emission.value.copy(key)
  const dest=r.getRenderTarget()
  this.pass.into(r,this.globe)
  r.setRenderTarget(dest)
  if(this.id)this.globe.texture.needsPMREMUpdate=true
  this.then=now;this.id=id;this.epoch=f.time
  return this.globe.texture
 }
}
