import {LIGHT,V,v,clamp} from '../../sim/math'
import {B,isCompact} from '../../sim/world'
import type {Instruments} from '../../sim/telemetry'
import {compactReadings} from '../../sim/telemetry'
import type {HoleId} from '../../sim/plunge'

// For all readings use a clock at rest far from this primary. This is a
// sequence of local reference frames, not a cosmological coordinate time.
export function clockRate(d:Instruments){
 if(isCompact(d.id))return clamp(compactReadings(d).clockRatio)
 return Math.sqrt(clamp(1-(2*d.b.mu/d.r+d.speed**2)/LIGHT**2))
}
export function localVelocity(d:Instruments){
 // Convert radial and transverse coordinate rates to a static tetrad.
 const lapse=isCompact(d.id)?Math.max(.0001,1-2*d.b.mu/(d.r*LIGHT**2)):1
 return d.n.clone().multiplyScalar(d.vr/lapse).addScaledVector(d.pro,d.tangential/Math.sqrt(lapse)).multiplyScalar(1/LIGHT).clampLength(0,.999999)
}
export function inboundRay(observerRay:V,beta:V){
 const b2=clamp(beta.lengthSq(),0,.999999999)
 if(b2<1e-20)return {direction:observerRay.clone(),factor:1}
 const gamma=1/Math.sqrt(1-b2),k=observerRay.dot(beta)
 // A direction towards the source has the opposite sign to photon momentum.
 const direction=observerRay.clone().addScaledVector(beta,gamma*(gamma*k/(gamma+1)-1)).normalize()
 return {direction,factor:1/(gamma*(1-k))}
}
export function isco(a:number){
 a=clamp(a,-1,1)
 const z1=1+Math.cbrt(1-a*a)*(Math.cbrt(1+a)+Math.cbrt(1-a))
 const z2=Math.sqrt(3*a*a+z1*z1)
 return 3+z2-Math.sign(a)*Math.sqrt(Math.max(0,(3-z1)*(3+z1+2*z2)))
}
// Equatorial metric and Keplerian angular velocity in GM/c², GM/c³ units.
export function frameAt(r:number,a:number){
 const delta=r*r-2*r+a*a
 const A=(r*r+a*a)**2-a*a*delta
 const drag=2*a*r/A
 const omega=1/(r**1.5+a)
 const lapse=Math.sqrt(delta*r*r/A)
 const beta=(omega-drag)*Math.sqrt(A)/(r*lapse)
 return {omega,drag,beta,lapse,rate:lapse*Math.sqrt(clamp(1-beta*beta)),horizon:1+Math.sqrt(1-a*a)}
}

const logPath=(s:number)=>{const y=1+Math.exp(s);return y**3/3+y*y/2+y+s}
// Radial free fall with E=1. A forward photon sent back along the radial
// line has g = 1 - sqrt(Rs/r) at infinity. Integrate retarded time t-r*/c
// in the variable ln(sqrt(r/Rs)-1) to retain the late, faint signal.
export class Downlink {
 readonly initial=12
 readonly seconds:number
 readonly horizon:number
 readonly mass:number
 readonly span=1.2
 readonly final=-16
 private low=Math.log(Math.sqrt(this.initial)-1)
 private start=logPath(this.low)
 constructor(readonly hole:HoleId){
  const b=B[hole]
  this.mass=b.mu
  this.seconds=b.r/LIGHT
  this.horizon=2*this.seconds/3*(this.initial**1.5-1)
 }
 get duration(){return 2*this.seconds*(this.start-logPath(this.final))}
 at(observerSeconds:number){
  const delay=clamp(observerSeconds,0,this.duration),goal=this.start-delay/(2*this.seconds)
  let a=this.final,b=this.low
  for(let i=0;i<48;i++){
   const m=(a+b)*.5
   if(logPath(m)>goal)b=m
   else a=m
  }
  const gap=Math.exp((a+b)*.5),y=1+gap,x=y*y,r=x*B[this.hole].r
  const factor=gap/y,proper=Math.max(0,(this.initial**1.5-y**3)*2*this.seconds/3)
  const tide=2*this.mass*this.span/r**3
  return {x,r,proper,remaining:this.horizon-proper,delay,factor,tide,
   received:1.42e9*factor,brightness:factor**4,beta:1/y,
   altitude:gap*(2+gap)*B[this.hole].r,signal:factor>1e-4}
 }
}

// Spherical radius coordinate u=1/r and a point on the direction sphere
// corotating with the radial frame-dragging term. Integrating a unit vector
// on S² avoids a pole singularity in the usual azimuth differential equation.
// See Gralla & Lupsasca, eqs. (4–7), https://arxiv.org/abs/1910.12881 .
export function traceKerr(origin:V,ray:V,r:number,spin:number,step=.074){
 const axis=v(0,1,0),o=origin.clone().normalize(),rd=ray.clone().normalize()
 const c=o.dot(axis),sa=Math.sqrt(Math.max(0,1-c*c)),a=clamp(spin,-.999999,.999999),aa=a*a
 const az=sa>1e-10?axis.clone().cross(o).normalize():v(0,0,-1),north=o.clone().cross(az)
 const sigma=r*r+aa*c*c,delta=r*r-2*r+aa,big=(r*r+aa)**2-aa*delta*sa*sa
 const alpha=Math.sqrt(sigma*delta/big),el=rd.dot(az)*Math.sqrt(big/sigma)
 const E=alpha-(2*a*r/big)*sa*el
 const pn=rd.dot(north)*Math.sqrt(sigma)/E,pe=el/E
 const w=north.multiplyScalar(pn).addScaledVector(az,pe)
 const lambda=-pe*sa,q=pn*pn+c*c*(pe*pe-aa)
 const b2=lambda*lambda+q-aa,k=(lambda-a)**2+q
 const acc=(u:number)=>u*(-b2+u*(3*k-2*aa*q*u))
 const drag=(u:number)=>-a*u*(2-a*lambda*u)/(1-2*u+aa*u*u)
 const boundary=1/(1+Math.sqrt(1-aa))
 const h=step/Math.max(1.7,Math.sqrt(Math.max(0,b2)+2*aa))
 const kick=(p:V,n:V)=>p.addScaledVector(axis.clone().addScaledVector(n,-n.y),.5*h*aa*n.y)
 let u=1/r,du=-Math.sqrt(sigma*delta)*rd.dot(o)/(r*r*E),phi=0,capture=false,escaped=false,turns=0
 const hits:{r:number,angle:number,g:number}[]=[]
 for(let i=0;i<Math.ceil(28/step);i++){
  const y=o.y,x=o.x,z=o.z
  const a1=acc(u),uB=u+h*du/2+h*h*a1/8,a2=acc(uB),uC=u+h*du+h*h*a2/2,a3=acc(uC)
  const next=u+h*du+h*h*(a1+2*a2)/6
  du+=h*(a1+4*a2+a3)/6
  const fraction=next>=boundary?(boundary-u)/(next-u):next<=0?u/(u-next):1
  const before=phi,finished=Math.min(boundary*.99999,Math.max(0,next))
  phi+=h*fraction*(drag(u)+4*drag((u+finished)*.5)+drag(finished))/6
  kick(w,o)
  const speed=w.length(),d=speed*h*fraction,t=Math.cos(d),s=Math.sin(d)
  const prev=o.clone()
  o.multiplyScalar(t).addScaledVector(w,s/Math.max(1e-30,speed)).normalize()
  w.multiplyScalar(t).addScaledVector(prev,-speed*s)
  kick(w,o)
  turns+=d
  if(o.y*y<0){
   const f=y/(y-o.y),p=1/(u+(finished-u)*f)
   const angle=Math.atan2(z+f*(o.z-z),x+f*(o.x-x))-(before+(phi-before)*f)
   const g=Math.sqrt(Math.max(0,1-3/p+2*a/p**1.5))/(E*(1+(a-lambda)/p**1.5))
   hits.push({r:p,angle,g})
  }
  u=next
  if(u>=boundary){capture=true;break}
  if(u<=0){escaped=true;break}
 }
 return {capture,escaped,hits,turns,lambda,q,energy:E,rotation:phi,sky:o.applyAxisAngle(axis,phi)}
}
