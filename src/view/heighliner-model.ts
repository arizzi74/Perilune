import * as T from 'three'
import {forgeFinish} from './heighliner-art/finish'
import {forgeHull} from './heighliner-art/hull'

let source:{geometry:T.BufferGeometry,material:T.MeshStandardMaterial}|undefined

function yard(){
 if(source)return source
 const geometry=forgeHull()
 const material=new T.MeshStandardMaterial({
  ...forgeFinish(),vertexColors:true,metalness:.55,roughness:.64,
  emissive:0xfff8ec,emissiveIntensity:1,normalScale:new T.Vector2(.71,.71),
  fog:false,
 })
 material.name='Heighliner · stone-black alloy and bronze'
 return source={geometry,material}
}

export class HeighlinerModel {
 readonly group=new T.Group()
 private readonly material:T.MeshStandardMaterial
 private lastTime:number|undefined

 constructor(){
  const {geometry,material}=yard()
  this.material=material.clone()
  const ship=new T.Mesh(geometry,this.material)
  ship.name='Heighliner · armor, vaults, and embedded lights'
  this.group.name='Guild Heighliner'
  this.group.add(ship)
 }

 update(time:number,_distance:number,_low:boolean,active:boolean){
  // Keep the architecture and lights stable under camera motion. Entering
  // the passage raises the lighting slowly, without changing geometry or LOD.
  const exposure=active?2.16:1.55
  const dt=this.lastTime===undefined?1:Math.max(0,Math.min(1,time-this.lastTime))
  this.lastTime=time
  this.material.emissiveIntensity=T.MathUtils.lerp(this.material.emissiveIntensity,exposure,1-Math.exp(-dt*.82))
 }
}
