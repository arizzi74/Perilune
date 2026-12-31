import {V,tangent,cross,delta,orient,RAD,clamp} from '../../sim/math'
import {B,type State,Ephemeris,epoch} from '../../sim/world'
import type {Flight} from '../../sim/flight'
import {instruments} from '../../sim/telemetry'

const planet=B.jupiter
const mu=planet.mu
export const RJ=planet.r
export const day=86400
export const speed=(v:number)=>v/1000
export const date=(seconds:number)=>new Date(epoch+seconds*1000).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
export type Passage={rp:number,excess:number,gain:boolean}
export const standard=():Passage=>({rp:2.46*RJ,excess:9500,gain:true})
export const sign=(num:number,digits=2)=>(num>=0?'+':'−')+Math.abs(num).toFixed(digits)
export function orbit(rp:number,excess:number){
 const a=mu/(excess*excess),e=1+rp/a
 const b=a*Math.sqrt(e*e-1)
 const turn=2*Math.asin(1/e),peak=Math.sqrt(excess*excess+2*mu/rp)
 const timeAt=(r:number)=>{
  const H=Math.acosh(Math.max(1,(1+r/a)/e))
  return a/excess*(e*Math.sinh(H)-H)
 }
 function state(t:number,P:V,Q:V){
  const m=t*excess/a
  let H=Math.asinh(m/e)
  if(m!==0)H+=Math.sign(m)*Math.min(.7,Math.cbrt(Math.abs(m)))
  for(let i=0;i<14;i++){
   const correction=(e*Math.sinh(H)-H-m)/(e*Math.cosh(H)-1)
   H-=correction
   if(Math.abs(correction)<1e-13)break
  }
  const C=Math.cosh(H),S=Math.sinh(H),rate=excess/(a*(e*C-1))
  return {p:P.clone().multiplyScalar(a*(e-C)).addScaledVector(Q,b*S),v:P.clone().multiplyScalar(-a*S*rate).addScaledVector(Q,b*C*rate)}
 }
 return {a,e,b,turn,peak,timeAt,state}
}
// Construct a hyperbola from an incoming excess velocity and an approximate
// direction for periapsis. This basis avoids the small-angle pole singularity.
export function incoming(asymptote:V,rp:number,behind:V,tilt=0){
 const excess=asymptote.length(),{e,state}=orbit(rp,excess)
 const incoming=asymptote.clone().normalize(),perp=tangent(behind,incoming).applyAxisAngle(incoming,tilt)
 const w=1/e,k=Math.sqrt(1-w*w)
 const P=perp.clone().multiplyScalar(k).addScaledVector(incoming,w)
 const Q=incoming.clone().multiplyScalar(k).addScaledVector(perp,-w)
 return {P,Q,state:(t:number)=>state(t,P,Q)}
}
export function approach(input:Passage,j:State){
 const {rp,excess,gain}=input,c=orbit(rp,excess)
 const P=j.v.clone().normalize().multiplyScalar(gain?-1:1)
 const normal=cross(j.p,j.v).normalize()
 const Q=tangent(j.p,P).applyAxisAngle(P,(gain?1:-1)*36*RAD)
 const limit=36*RJ,span=c.timeAt(limit)
 const w=1/c.e,k=Math.sqrt(1-w*w)
 const incoming=Q.clone().multiplyScalar(excess*k).addScaledVector(P,excess*w)
 const outgoing=Q.clone().multiplyScalar(excess*k).addScaledVector(P,-excess*w)
 const v1=incoming.clone().add(j.v),v2=outgoing.clone().add(j.v)
 const state=(dt:number)=>c.state(dt,P,Q)
 const boost=v2.length()-v1.length(),energy=(v2.lengthSq()-v1.lengthSq())*.5
 return {...input,...c,limit,P,Q,normal,span,state,incoming,outgoing,v1,v2,boost,energy}
}
export const jovian=(e:Ephemeris)=>e.relative('jupiter','sun',e.time)
export type Prediction=ReturnType<typeof approach>
export function envelope(s:State,planetState:State){
 const energy=s.v.lengthSq()/2-B.sun.mu/s.p.length()
 const r=delta(s.p,planetState.p),u=delta(s.v,planetState.v)
 const excess2=u.lengthSq()-2*mu/r.length()
 return {energy,r,u,excess:Math.sqrt(Math.max(0,excess2)),radial:r.dot(u)/r.length(),solar:s.v.length(),local:u.length()}
}
export function inSun(f:Flight){
 const b=f.e.get(f.s.primary),sun=f.e.get('sun')
 return {p:f.s.p.clone().add(b.p).sub(sun.p),v:f.s.u.clone().add(b.v).sub(sun.v)}
}
export function observe(f:Flight){return envelope(inSun(f),jovian(f.e))}
export function place(f:Flight,prep:Prediction){
 const s=f.s,state=prep.state(-prep.span)
 s.place('jupiter',state.p,state.v,orient(state.v,state.p))
 s.control='hold'
 f.d=instruments(s,f.e);f.target='jupiter'
 f.note((prep.gain?'Trailing':'Leading')+' approach · Main engines off')
}
// Accelerate the clock, never the vessel. Compress distant coasting more
// than the near-periapsis passage, where the direction changes rapidly.
export const coastRate=(r:number)=>Math.round(clamp(730*(r/RJ)**1.17,500,45000))
