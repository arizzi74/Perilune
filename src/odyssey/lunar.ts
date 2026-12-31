import * as T from 'three'
import type {Flight} from '../sim/flight'
import type {Field} from '../expedition/surface/field'
import type {Surface} from '../view/surface'
import {LUNAR_SITE,lunarFootprint} from './lunar-site'
import {LunarPrism} from './lunar-prism'
import {lunarFace} from './state'
import {LunarRegolith} from './lunar-regolith'
import {LunarShadow} from './lunar-shadow'

type Ground=Pick<Surface,'localE'|'localN'|'localS'|'surfaceHeight'|'travelling'|'traverse'|'observer'> & {ground?:T.Mesh}

// One stable position in the world, independent of which route, save or
// vehicle brought the observer here. No graphics allocation on other worlds.
export class LunarLandmark{
 readonly group=new T.Group()
 private readonly motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
 private readonly axis=new T.Vector3()
 private prism?:LunarPrism
 get signal(){return this.prism?.signal.group}
 private terrain?:LunarRegolith
 private shadow?:LunarShadow
 private small=false
 private offsite=false
 constructor(){
  this.group.name='Lunar monolith'
  this.group.visible=false
 }

 private anchor(surface:Ground,field?:Field){
  const {group}=this
  const {x,y,z}=surface.travelling?surface.traverse!.axes:{x:surface.localE,y:surface.localN,z:surface.localS}
  this.axis.copy(y)
  this.shadow?.reset()
  this.offsite=surface.travelling
  const base=lunarFootprint({x,y,z})
  group.visible=!!base
  if(!base)return
  const height=(x:number,z:number)=>surface.surfaceHeight(x,z)
  const bottom=height(base.x,base.z)
  group.position.set(base.x,bottom,base.z)
  group.rotation.y=base.yaw
  if(!this.prism){
   this.prism=new LunarPrism()
   group.add(this.prism.group)
  }
  if(field&&base.distance<8000){
   field.building(base.x,base.z,LUNAR_SITE.width,LUNAR_SITE.depth,base.yaw)
   if(!this.offsite)field.mark('monolith','Lunar monolith',base.x,bottom,base.z,LUNAR_SITE.surveyRadius)
  }
  if(base.distance<4000){
   if(!this.terrain){
    this.terrain=new LunarRegolith(this.small)
    group.add(this.terrain.group)
   }
   this.terrain.ground(base.x,bottom,base.z,base.yaw,height,field)
  }
 }

 rebuild(f:Flight,surface:Ground,field:Field,small:boolean){
  this.small=small
  if(f.d.id!=='moon'){
   this.group.visible=this.offsite=false
   return
  }
  this.anchor(surface,field)
 }

 update(f:Flight,surface:Ground,age:number,roaming?:Field){
  if(f.d.id!=='moon'){this.group.visible=false;return}
  // A rover can cross many tangent frames without ever moving the ship.
  if(this.offsite!==surface.travelling||surface.travelling&&!this.axis.equals(surface.traverse!.axes.y))
   this.anchor(surface,roaming)
  if(!this.group.visible||!this.prism)return
  const {x,z}=this.group.position
  const still=!!this.motion?.matches
  const range=surface.observer?.distanceTo(this.group.position)??Math.hypot(x,z,f.d.height)
  this.prism.update(f.clock,age,still,range,lunarFace(f))
  if(!this.offsite&&surface.ground&&Math.hypot(x,z,f.d.height)<2400){
   if(!this.shadow){
    this.shadow=new LunarShadow()
    this.group.add(this.shadow.mesh)
   }
   const a=f.e.axes('moon'),ray=f.e.sunDir('moon')
   const sun=new T.Vector3(ray.dot(a.x),ray.dot(a.y),ray.dot(a.z))
   this.shadow.update(surface.ground.geometry,this.group.position,this.group.rotation.y,
    new T.Vector3(sun.dot(surface.localE),sun.dot(surface.localN),sun.dot(surface.localS)))
  }
  if(this.terrain){
   this.terrain.group.visible=Math.hypot(x,z)<4000&&(surface.travelling||f.d.height<2600)
   if(this.terrain.group.visible)this.terrain.update(age,still)
  }
 }

 dispose(){
  const geometry=new Set<T.BufferGeometry>(),materials=new Set<T.Material>(),textures=new Set<T.Texture>()
  this.group.traverse(o=>{
   if(o instanceof T.InstancedMesh)o.dispose()
   if(!(o instanceof T.Mesh))return
   geometry.add(o.geometry)
   materials.add(o.material)
  })
  for(const m of materials){
   if((m instanceof T.MeshBasicMaterial||m instanceof T.MeshStandardMaterial)&&m.map)textures.add(m.map)
   if(m instanceof T.MeshStandardMaterial&&m.emissiveMap)textures.add(m.emissiveMap)
   m.dispose()
  }
  for(const t of textures)t.dispose()
  for(const g of geometry)g.dispose()
  this.prism=this.terrain=this.shadow=undefined
  this.group.clear()
  this.group.visible=false
 }
}
