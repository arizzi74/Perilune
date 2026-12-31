import type {Craft} from '../../sim/ship'
import {type V,cross,v} from '../../sim/math'
import {B,grav} from '../../sim/world'
import {lambert} from '../../sim/orbit'

const earth=B.earth
// Kestrel's nominal injection lasts over a third of a parking orbit.
// Instead of treating that as a point impulse, match the Lambert departure
// velocity at the moving *cutoff* position. The planner uses Earth J2 and
// a finite mass flow. Flight still integrates all accelerations and slews.
export function finiteInjection(s:Craft,time:number,start:number,burn:V,end:number,gate:V,period:number){
 const n=cross(s.p,s.u).normalize(),g=v()
 if(s.available<=0||!Number.isFinite(period+start+end))return
 if(start<time+65)start+=period
 function advance(p:V,u:V,h:number,direction?:V,dv=0){
  u.addScaledVector(grav(earth,p,g),h*.5)
  if(direction)u.addScaledVector(direction,dv*.5)
  p.addScaledVector(u,h)
  u.addScaledVector(grav(earth,p,g),h*.5)
  if(direction)u.addScaledVector(direction,dv*.5)
 }
 const accel=s.available,exhaust=s.exhaust
 function fit(begin:number){
  const p=s.p.clone(),u=s.u.clone()
  for(let t=time;t<begin-1e-8;){
   const h=Math.min(begin-t,2.4)
   advance(p,u,h);t+=h
  }
  function evaluate(impulse:V){
   const x=p.clone(),speed=u.clone(),dir=impulse.clone().normalize()
   const seconds=-exhaust*Math.expm1(-impulse.length()/exhaust)/accel
   let low=Infinity
   for(let t=0;t<seconds-1e-8;){
    const h=Math.min(seconds-t,2.4)
    const dv=-exhaust*Math.log1p(-h*accel/(exhaust-accel*t))
    advance(x,speed,h,dir,dv)
    low=Math.min(low,x.length());t+=h
   }
   const transfer=lambert(x,gate,end-begin-seconds,earth.mu,n)
   if(transfer)return {error:speed.sub(transfer.departure),low}
  }
  const impulse=burn.clone()
  for(let k=0;k<11;k++){
   const result=evaluate(impulse)
   if(!result)return
   const {error,low}=result
   if(error.length()<.05){
    if(low>earth.r+170000)return {burn:impulse,start:begin}
    return
   }
   const cols:V[]=[]
   for(const dx of [v(1),v(0,1),v(0,0,1)]){
    const next=evaluate(dx.add(impulse))
    if(!next)return
    cols.push(next.error.sub(error))
   }
   const [x,y,z]=cols
   const det=x.dot(cross(y,z))
   if(Math.abs(det)<1e-5)return
   const step=v(error.dot(cross(y,z)),x.dot(cross(error,z)),x.dot(cross(y,error))).divideScalar(-det)
   impulse.add(step.clampLength(0,700))
  }
 }
 // Slide the window later if the first arc would swing into the atmosphere.
 for(const shift of [0,.026,.057,-.021]){
  const begin=start+period*shift
  if(begin<time+60)continue
  const solution=fit(begin)
  if(solution&&solution.burn.length()<s.deltaV-1280)return solution
 }
}
