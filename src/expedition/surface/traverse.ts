import {Q,clamp,v,type V,Matrix4} from '../../sim/math'
import type {Flight} from '../../sim/flight'
import type {Axes} from '../../sim/terrain'
import type {Body} from '../../sim/world'
import {instruments} from '../../sim/telemetry'

// A sequence of tangent planes on the rotating body. x and z are metres,
// y is height from the local reference ellipsoid. The landing frame never
// moves with the explorer. The transported frame has no longitude seam.
const up=v(0,1)
export function inAxes(p:V,axes:Axes){
 return axes.x.clone().multiplyScalar(p.x).addScaledVector(axes.y,p.y).addScaledVector(axes.z,p.z)
}
export function components(p:V,a:Axes){return v(p.dot(a.x),p.dot(a.y),p.dot(a.z))}

export type Window={radius:number,x:number,z:number,release:number}
export class Traverse{
 readonly rotation=new Q()
 readonly inverse=new Q()
 readonly axes:Axes
 private readonly q:number
 private prior=new Q()
 private shift=new Q()
 away=false
 base:number
 constructor(readonly body:Body,readonly home:Axes,readonly homeRadius:number,readonly window:Window){
  this.q=(body.r/body.b)**2-1
  this.axes={x:home.x.clone(),y:home.y.clone(),z:home.z.clone()}
  this.base=homeRadius
 }
 // Directions in the original landing frame are durable coordinates for
 // route marks. They remain valid through any number of changes of origin.
 direction(point:V){
  return v(point.x,this.base+point.y,point.z).normalize().applyQuaternion(this.rotation)
 }
 project(direction:V){
  const n=direction.clone().applyQuaternion(this.inverse)
  const span=Math.hypot(n.x,n.z)
  const distance=this.body.r*Math.atan2(span,n.y)
  if(span<1e-12)return v(0,0,n.y<0?-distance:0)
  return v(n.x*distance/span,0,n.z*distance/span)
 }
 fromLanding(p:V){
  if(!this.away)return p.clone()
  return this.project(v(p.x,this.homeRadius+p.y,p.z).normalize())
 }
 distance(a:V,b:V){
  const u=this.direction(a),w=this.direction(b)
  return this.body.r*Math.atan2(v().crossVectors(u,w).length(),clamp(u.dot(w),-1,1))
 }
 // This check is intentionally cheap in the normal walking loop.
 recenter(p:V){
  const w=this.window
  if(!this.away&&Math.hypot(p.x-w.x,p.z-w.z)<=w.radius)return false
  if(this.away&&Math.max(Math.abs(p.x),Math.abs(p.z))<Math.min(this.base*.032,112))return false
  this.prior.copy(this.rotation)
  const point=v(p.x,this.base+p.y,p.z)
  const global=point.clone().applyQuaternion(this.rotation)
  const returning=this.away&&global.y>0&&Math.hypot(global.x-w.x,global.z-w.z)<w.release
  if(returning){
   this.away=false
   this.rotation.identity()
  }else{
   // Parallel transport about the great-circle axis. Preserve the integer
   // grid phase as successive 4 m terrain cells come into view.
   const n=v(Math.round(p.x/4)*4,this.base+p.y,Math.round(p.z/4)*4).normalize()
   this.rotation.multiply(new Q().setFromUnitVectors(up,n)).normalize()
   this.away=true
  }
  this.inverse.copy(this.rotation).invert()
  this.shift.multiplyQuaternions(this.inverse,this.prior)
  for(const [key,axis] of [['x',v(1)],['y',v(0,1)],['z',v(0,0,1)]] as const)
   this.axes[key].copy(inAxes(axis.applyQuaternion(this.rotation),this.home))
  this.base=this.away?this.body.r/Math.sqrt(1+this.q*this.axes.y.y**2):this.homeRadius
  p.copy(point.applyQuaternion(this.shift));p.y-=this.base
  return true
 }
 heading(yaw:number){
  const next=v(-Math.sin(yaw),0,-Math.cos(yaw)).applyQuaternion(this.shift)
  return Math.atan2(-next.x,-next.z)
 }
 velocity(velocity:V){
  const vertical=velocity.y
  velocity.y=0;velocity.applyQuaternion(this.shift);velocity.y=vertical
 }
}

// A display-only ephemeris for the renderer. The original flight keeps
// integrating on the landing site, with its velocity, gear and save state
// intact. Never advance or dispatch a command against this viewpoint.
export function observerView(f:Flight,frame:Traverse,p:V){
 const axes=f.e.axes(f.d.id),basis=frame.axes
 const x=inAxes(basis.x,axes),y=inAxes(basis.y,axes),z=inAxes(basis.z,axes)
 const orientation=new Q().setFromRotationMatrix(new Matrix4().makeBasis(x,y,z))
 const observer:Flight=Object.create(f)
 observer.port=undefined
 const s=observer.s=Object.create(f.s) as Flight['s']
 s.p=y.clone().multiplyScalar(frame.base+p.y).addScaledVector(x,p.x).addScaledVector(z,p.z)
 s.u=v().crossVectors(f.d.b.pole,s.p).multiplyScalar(f.d.b.spin)
 observer.d=instruments(s,f.e)
 const origin=y.multiplyScalar(frame.base).sub(s.p)
 return {observer,orientation,origin}
}
