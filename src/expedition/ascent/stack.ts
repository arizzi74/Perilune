import * as T from 'three'
import {clamp,smooth,v} from '../../sim/math'
import {Starship} from '../../view/starship'
import {Parts,decalMap,standard} from '../../view/model'
import {fairingRadius} from './physics'
import {buildBooster,radial} from './stack-hardware'
import {chill,turbulence} from './stack-skin'
import {plume} from './stack-plume'
import {efflux} from './stack-gas'
import type {StackFrame,StackModel} from './contract'

// Rigid on-board cameras. Transform eye and target as points in the named
// stage, and up as a direction. The separation camera rides the booster.
function mount(stage:'ship'|'booster',a:number,r:number,z:number,dr:number,dz:number,fov:number){
 return {stage,eye:v(...radial(a,r,z)),target:v(...radial(a,r+dr,z+dz)),
  up:v(...radial(a,1,0)),fov}
}
export const stackViews={
 down:mount('ship',.22,5.23,18.86,3.83,33,72),
 interstage:mount('booster',Math.PI+.17,5.21,-33.12,2.14,-11.72,74),
 // Sight past the raised chine along the tank. The wide-angle lens
 // includes the approaching atmospheric limb as the stack pitches over.
 up:mount('booster',Math.PI+.062,5.22,28.12,18.3,-41,97)
}

// Keep the real six-bell upper stage, including the thermal tiles, flap
// hinges, hatches and raceways. Its flight-model thrusters remain idle.
function upperStage(parent:T.Group,noise:T.Texture,cargo:boolean){
 const upper=new Starship()
 parent.add(upper.group)
 if(cargo){
  // The enlarged adapter takes the place of the nose and forward flaps.
  // Crop only this launcher's own static meshes at the new bulkhead.
  for(const part of upper.group.children){
   if(part.position.z<-1.1){part.visible=false;continue}
   if(!(part instanceof T.Mesh)||part.position.lengthSq())continue
   const p=part.geometry.attributes.position
   for(let i=0;i<p.count;i++)if(p.getZ(i)<-1.1)p.setZ(i,-1.1)
  }
 }
 let ice={value:0}
 const bells:T.MeshStandardMaterial[]=[]
 upper.group.traverse(obj=>{
  if(obj instanceof T.Mesh&&obj.material instanceof T.MeshStandardMaterial){
   const mat=obj.material
   if(mat.name==='Starship • rolled stainless steel'&&obj.parent===upper.group)ice=chill(mat,noise,true)
   if(mat.name==='Starship • regeneratively cooled bell')bells.push(mat)
  }
  if(obj instanceof T.Sprite)obj.visible=false
 })
 return {ice,bells}
}

// The carrier keeps its two clamshell doors and releases the PL-01
// after its wings have unfolded in orbit.
function freightFairing(parent:T.Group,mobile:boolean){
 const r=fairingRadius,segments=mobile?32:48
 const white=standard(0xe4e1d7,.22,.52,{side:T.DoubleSide}),seal=standard(0x272d36,.52,.45)
 const latch=standard(0xc49349,.63,.36),stencil=typeof document==='undefined'?undefined:decalMap('PL-01')
 const profile=[[0,-31],[.73,-30.97],[1.6,-30.81],[2.5,-30.46],[3.3,-29.97],[4.12,-29.3],
  [4.87,-28.4],[5.47,-27.44],[5.92,-26.4],[6.21,-25.34],[6.36,-24.29],[r,-23.25],
  [r,-3.18]]
 const collar=new Parts()
 collar.tube([0,0,-.8],[0,0,-3.19],4.49,white,segments*2,r)
 collar.tube([0,0,-3.15],[0,0,-3.27],6.35,seal,segments*2)
 collar.rim([0,0,-3.3],5.42,.15,latch,undefined,segments*2)
 for(let i=0;i<24;i++){
  const a=i*Math.PI/12
  for(const offset of [.18,-.08])collar.tube(radial(a,4.2,-3.31),radial(a+offset,5.4,-3.36),.065,white,6)
 }
 collar.finish(parent)
 const panels=[-1,1].map(side=>{
  const p=new Parts(),panel=new T.Group(),centre=side===1?0:Math.PI
  panel.name='Payload door'
  p.record(new T.LatheGeometry(profile.map(([x,z])=>new T.Vector2(x,z)),segments,centre+Math.PI/2,Math.PI).rotateX(Math.PI/2),white)
  for(const z of [-23,-4,-3.5,-20,-17,-10,-7]){
   const trim=z===-23||z>=-4
   p.record(new T.TorusGeometry(r,trim?.056:.018,6,segments,Math.PI).rotateZ(centre),trim?seal:white,[0,0,z])
  }
  for(const sign of [-1,1]){
   const a=centre+sign*.785
   if(stencil)p.record(new T.CylinderGeometry(r+.04,r+.04,1.9,24,1,true,a-.57,1.14).rotateX(-Math.PI/2),stencil,[0,0,-13.6])
   const seam=centre+sign*1.56
   p.box([.106,.12,19.7],radial(seam,r,-13.13),seal,0,[0,0,-seam])
   for(let j=0;j<7;j++){
    const z=-5-j*2.85
    p.box([.32,.11,.41],radial(seam,r+.04,z),seal,0,[0,0,-seam])
    p.box([.25,.11,.23],radial(seam,r+.09,z),latch,0,[0,0,-seam])
   }
   for(const z of [-9,-15,-21])p.tube(radial(a,6.12,z),radial(a,6.12,z-2),.12,latch,6)
  }
  p.finish(panel)
  panel.position.set(0,side*r,-3.18)
  for(const piece of panel.children)piece.position.sub(panel.position)
  parent.add(panel)
  return panel
 })
 return (open:boolean)=>{
  panels[0].rotation.x=open?-1.26:0
  panels[1].rotation.x=open?1.26:0
 }
}

export class LaunchStack implements StackModel{
 readonly ship=new T.Group()
 readonly booster=new T.Group()
 private noise=turbulence()
 private upper:ReturnType<typeof upperStage>
 private doors?:ReturnType<typeof freightFairing>
 private lower:ReturnType<typeof buildBooster>
 private light=new T.PointLight(0xffbb95,0,85,2)
 private boost:ReturnType<typeof plume>
 private burn:ReturnType<typeof plume>
 private gas:ReturnType<typeof efflux>
 constructor(mobile:boolean,cargo=false){
  this.ship.name='Starship • upper stage'
  this.upper=upperStage(this.ship,this.noise,cargo)
  if(cargo)this.doors=freightFairing(this.ship,mobile)
  this.booster.name='Super Heavy • 33 engines'
  this.lower=buildBooster(this.booster,this.noise,mobile)
  this.ship.add(this.light)
  this.boost=plume(this.booster,this.noise,false,mobile)
  this.burn=plume(this.ship,this.noise,true,mobile)
  this.gas=efflux(this.ship,this.booster,this.noise,mobile)
 }
 update(f:StackFrame){
  const upper=clamp(f.throttle),lower=clamp(f.boosterThrottle)
  const hot=f.time-f.hotAt
  const side=Number.isFinite(hot)?smooth(hot,.85,1.85)*(1-smooth(hot,2.67,4.92)):0
  this.lower.ice.value=1-smooth(f.time,6,104)
  this.upper.ice.value=1-smooth(f.time,13,116)
  this.lower.pitch(.043*smooth(f.dynamicPressure,6000,32000)*(1-smooth(f.mach,1.8,4.2)))
  this.lower.shield.emissive.setRGB(side*1.1,side*.4,side*.18)
  for(const mat of this.upper.bells)mat.emissive.setRGB(upper*2.7,upper*2.14,upper*2.74)
  // One persistent bounce light avoids recompilation as the booster drops.
  this.doors?.(!!f.openBay)
  if(f.openBay){
   this.light.position.set(1.6,6,-9)
   this.light.intensity=140
  }else{
   this.light.position.set(0,0,upper>0?27.2:100.68)
   this.light.intensity=upper>0?92*upper+94*side:lower*1630
  }
  const gap=f.separated?(this.booster.visible?this.ship.position.distanceTo(this.booster.position)-61.5:200):0
  this.boost(f,gap);this.burn(f,gap);this.gas(f,gap)
 }
 dispose(){
  const mats=new Set<T.Material>(),geo=new Set<T.BufferGeometry>(),textures=new Set<T.Texture>([this.noise])
  for(const group of [this.ship,this.booster]){
   group.traverse(o=>{
    if(o instanceof T.InstancedMesh)o.dispose()
    if(o instanceof T.Mesh)geo.add(o.geometry)
    if(o instanceof T.Mesh||o instanceof T.Sprite){
     for(const m of Array.isArray(o.material)?o.material:[o.material])mats.add(m)
    }
   })
   group.removeFromParent()
  }
  this.light.dispose()
  for(const m of mats){
   for(const v of Object.values(m))if(v instanceof T.Texture)textures.add(v)
   m.dispose()
  }
  for(const g of geo)g.dispose()
  for(const t of textures)t.dispose()
 }
}
