import {v,V,delta,cross,clamp,tangent,TAU} from './math'
import {Body,radius,circular,potential} from './world'
export function elements(b:Body,p:V,u:V){
 const r=p.length(),h=cross(p,u),normal=h.clone().normalize(),unit=p.clone().divideScalar(r)
 const ecc=cross(u,h).divideScalar(b.mu).sub(unit)
 const e=ecc.length(),a=1/(2/r-u.lengthSq()/b.mu)
 const periDir=e<1e-8?unit:ecc.clone().divideScalar(e)
 const pr=radius(b,periDir)
 const param=h.lengthSq()/b.mu
 const pe=param/(1+e)-pr,ap=e<1?param/(1-e)-pr:Infinity
 const period=e<1?TAU*Math.sqrt(a**3/b.mu):Infinity
 const trueAnomaly=Math.atan2(cross(periDir,unit).dot(normal),unit.dot(periDir))
 const inc=Math.acos(clamp(normal.dot(b.pole),-1,1))
 return {r,unit,normal,e,a,param,periDir,pe,ap,period,inc,trueAnomaly}
}
export function orbitLine(b:Body,p:V,u:V,res=300){
 const el=elements(b,p,u),pts:V[]=[]
 const mid=cross(el.normal,el.periDir)
 if(!el.param)return pts
 for(let i=0;i<=res;i++){
  const nu=el.trueAnomaly+i*TAU/res,c=Math.cos(nu)
  const r=el.param/(1+el.e*c)
  const n=el.periDir.clone().multiplyScalar(c).addScaledVector(mid,Math.sin(nu))
  if(r<radius(b,n)-1||r>b.soi*1.3)break
  pts.push(n.multiplyScalar(r))
 }
 return pts
}
// Tangential speed at the current radius for the desired opposite apsis.
// Use the axisymmetric potential at each end. Angular momentum is
// approximate for inclined trajectories in a nonspherical field.
export function apsisSpeed(b:Body,r:number,vr:number,n:V,goal:number,goalN:V){
 if(Math.abs(r-goal)<10)return circular(b,r)
 return Math.sqrt(Math.max(0,(vr*vr+2*(potential(b,goal,goalN)-potential(b,r,n)))/((r/goal)**2-1)))
}
export function localFrame(p:V,u:V,pole:V){
 const radial=p.clone().normalize()
 let pro=u.clone().addScaledVector(radial,-radial.dot(u))
 if(pro.lengthSq()<.01)pro=tangent(cross(pole,radial),radial)
 pro.normalize()
 return {radial,pro,normal:cross(radial,pro)}
}
function stumpff(z:number){
 const s=Math.sqrt(Math.abs(z))
 if(s<.001)return {c:.5-z/24,m:1/6-z/120}
 return z>0?{c:(1-Math.cos(s))/z,m:(s-Math.sin(s))/(s**3)}:{c:(Math.cosh(s)-1)/(-z),m:(Math.sinh(s)-s)/(s**3)}
}
// Single-revolution, universal-variable Lambert solution. For planning only.
// Flight propagation always uses finite thrust and the full local gravity field.
export function lambert(a:V,b:V,time:number,mu:number,sense:V){
 const ra=a.length(),rb=b.length(),ct=clamp(a.dot(b)/ra/rb,-1,1)
 const A=Math.sqrt(ra*rb*(1+ct))*(cross(a,b).dot(sense)<0?-1:1)
 if(Math.abs(A)<1)return null
 let lo=-4*Math.PI*Math.PI,hi=4*Math.PI*Math.PI,y=0
 for(let i=0;i<62;i++){
  const z=(hi+lo)/2,{c,m}=stumpff(z)
  y=ra+rb+A*(z*m-1)/Math.sqrt(c)
  if(y<=0){lo=z;continue}
  const t=((y/c)**1.5*m+A*Math.sqrt(y))/Math.sqrt(mu)
  if(t>time)hi=z;else lo=z
 }
 if(y<=0)return null
 const f=1-y/ra,g=A*Math.sqrt(y/mu),dg=1-y/rb
 return {departure:b.clone().addScaledVector(a,-f).divideScalar(g),arrival:a.clone().multiplyScalar(-1).addScaledVector(b,dg).divideScalar(g)}
}
export function angularError(a:V,b:V,normal:V){return Math.atan2(cross(a,b).dot(normal),a.dot(b))}
// Desired circular velocity relative to a primary, preserving the plane of motion.
export function transverse(p:V,u:V,amount:number){
 return tangent(u,p.clone().normalize()).multiplyScalar(amount)
}
