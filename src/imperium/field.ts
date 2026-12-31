import {Q,v,clamp,smooth,type V} from '../sim/math'
import {groundHeight,imperialHeight,riverZ,seaWorld,terrainKey} from './terrain'
import type {ImperiumWorld} from './worlds'

// Match the waterline in imperial-ground.frag. Lankiveil's strait has
// solid pack ice. The Poritrin delta and the emperor's basin are open water.
export function fieldSurfaceDry(w:ImperiumWorld,x:number,z:number,y:number,remote=false){
 if(w.gasGiant)return false
 if(!remote){
  if(w.id==='arrakis'&&Math.abs(x+6530)<1310&&Math.abs(z+1050)<856)return false
  if(w.id==='poritrin'&&Math.abs(z-riverZ(x))<95)return false
 }
 if(w.id==='enfeil')return y>0
 return !seaWorld(w)||y>(remote?0:.45)
}

const Y=v(0,1)
export const outerChart=23000
const innerChart=20700

// Fade the near landscape onto the moving surface while both meshes
// sample the same triangles. Only then recover the smaller ridges that
// the last broad cells of the landing chart cannot represent.
export const chartBlendStart=12600
export const chartBlendEnd=15500
export const reliefEnd=20400
export const fieldBlend=(radius:number)=>smooth(radius,chartBlendStart,chartBlendEnd)

// The landing chart rotates about one fixed point on the world. Once we
// pass the city horizon, transport the tangent basis with the ship so
// neither the poles nor the anti-meridian can make a coordinate singular.
export class FieldFrame{
 readonly rotation=new Q()
 private inverse=new Q()
 remote=false
 constructor(private r:number){}
 private align(up:V){
  this.rotation.multiply(new Q().setFromUnitVectors(Y,up)).normalize()
  this.inverse.copy(this.rotation).invert()
  this.remote=true
 }
 locate(normal:V){
  if(normal.y*this.r<=0||Math.hypot(normal.x,normal.z)*this.r>normal.y*outerChart)this.align(normal)
 }
 // A pilot flying away from the city sees the horizon roll smoothly
 // with the local vertical, including across a change of chart origin.
 horizon(p:V){
  const blend=this.remote?1:smooth(Math.hypot(p.x,p.z),9600,chartBlendStart)
  const tilt=new Q()
  if(blend)tilt.slerp(new Q().setFromUnitVectors(Y,v(p.x,this.r,p.z).normalize()),blend)
  return tilt
 }
 // Change origin without applying an impulse. The derivative of the
 // gnomonic projection gives the exact new horizontal rates.
 recenter(p:V,u:V,yaw:number){
  const r=this.r,span=Math.hypot(p.x,p.z)
  if(!this.remote&&span<outerChart)return yaw
  const n=v(p.x,r,p.z),global=n.clone().applyQuaternion(this.rotation)
  const returning=this.remote&&global.y>0&&Math.hypot(global.x,global.z)*r<global.y*innerChart
  if(this.remote&&!returning&&span<Math.min(8000,r*.0075))return yaw
  const old=this.rotation.clone()
  const forward=v(-Math.sin(yaw),0,-Math.cos(yaw)).applyQuaternion(this.horizon(p))
  if(returning){
   this.remote=false
   this.rotation.identity();this.inverse.identity()
  }else this.align(n.clone().normalize())
  const move=old.premultiply(this.inverse)
  n.applyQuaternion(move)
  const t=v(u.x,0,u.z).applyQuaternion(move),k=r/n.y
  p.x=n.x*k;p.z=n.z*k
  u.x=(t.x-t.y*n.x/n.y)*k
  u.z=(t.z-t.y*n.z/n.y)*k
  forward.applyQuaternion(move).applyQuaternion(this.horizon(p).invert())
  return Math.atan2(-forward.x,-forward.z)
 }
 home(p:V,pad:number){
  const n=v(p.x,this.r,p.z).normalize()
  const t=v(pad,this.r,0).normalize().applyQuaternion(this.inverse)
  const dot=clamp(t.dot(n),-1,1)
  t.addScaledVector(n,-dot)
  const range=this.r*Math.atan2(t.length(),dot)
  const dx=t.x-p.x*t.y/this.r,dz=t.z-p.z*t.y/this.r
  return {range,heading:Math.hypot(dx,dz)>1e-10?Math.atan2(-dx,-dz):0}
 }
 height(w:ImperiumWorld,x:number,z:number){
  if(!this.remote)return groundHeight(x,z,w)
  const {s,c}=terrainKey(w)
  const a=v(x,this.r,z).setLength(this.r).applyQuaternion(this.rotation)
  // Port +Y is the zero meridian. Unrotate the local runway heading
  // into the same body-fixed (meridian, pole, east) axes as the radar.
  return imperialHeight(a.y,a.x*s-a.z*c,a.x*c+a.z*s,w)
 }
}
