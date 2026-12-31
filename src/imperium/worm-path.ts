import {clamp,smooth} from '../sim/math'
import {districtFor,districts,type DistrictId} from './districts'
import {swallowMotion,wormCountry,type SandHunt} from './hunt'

// All distances are metres. Height is measured from the sand under the
// head. The wake, airborne sand, body and sound share a single trajectory.
export interface Burrow {
 x:number,z:number,height:number,pitch:number,yaw:number,open:number
 diameter:number,force:number,swallow:number,straight:number
}
export function stalk(t:number,d:number):Burrow{
 if(t<12.6){
  const dive=smooth(t,8.17,12.42),show=smooth(t,1.52,6.65)
  const z=1815-76*t-68*dive
  return {x:196*Math.sin(.335*t+.52)-27,z,
   height:d*(-1.13+2.76*show-3.49*dive),
   pitch:1.03-1.11*smooth(t,3.8,7.7)-1.04*smooth(t,7.7,11.73)+.048*Math.sin(1.37*t),
   yaw:-.24+.88*smooth(t,3.4,8.52)-.76*dive,
   open:.18+.74*smooth(t,3.76,6.9)*(1-smooth(t,8.5,11.38)),
   diameter:d,force:smooth(t,-.6,1.78)*(.63+.37*show),straight:0,swallow:0}
 }
 const charge=clamp((t-12.6)/5.18),remaining=1-charge
 const z=789.4*(1-.5*charge-.5*charge*charge)*smooth(charge,1,.875)
 const devour=swallowMotion(t),dive=smooth(t,25.32,29.8)
 const lift=smooth(t,18.3,20.55),rear=smooth(t,20.37,25.25)
 // The last run is entirely subterranean. The mouth stays plumb until
 // the vessel is in the throat, then the whole neck pitches into the dive.
 return {x:remaining*(-222.9-36*Math.sin(5.5*charge))+d*(.12*rear+1.49*dive),
  z:z+d*(.16*rear+.9*dive),
  height:d*(-.88+1.027*lift+1.61*rear-3.74*smooth(t,26.01,30.05)),
  pitch:Math.PI*.5-.51*smooth(t,22.07,25.28)-2.15*smooth(t,24.94,28.71),
  yaw:2.22+.24*Math.sin(t*.56),
  open:1,diameter:d,force:(.83+.17*Math.sin(1.79*t))*smooth(t,31,28.22),
  swallow:devour.closing,straight:1-smooth(t,22.45,25.65)}
}

export function callBreach(age:number,reduced=false):Burrow{
 const t=reduced?15:age
 const rear=smooth(t,8.45,14.64),submerge=smooth(t,16.42,22.28)
 return {x:20+(15-t)*29+16*Math.sin((15-t)*.62),z:350+(1-rear)*195-submerge*75,
  height:-96+286*rear-443*submerge,
  pitch:1.15-1.42*rear-.52*submerge+.036*Math.sin(t*1.35),
  yaw:.41*Math.sin((t-15)*.59)-.064,open:.23+.62*smooth(t,10.5,14.7)*(1-smooth(t,16.42,20.34)),
  diameter:88,force:smooth(t,7.7,11.2)*smooth(t,23.89,20.66),straight:0,swallow:0}
}
export const burrowPhase=(time:number,district:DistrictId='shield')=>((time+(district==='palace'?13:district==='ruins'?28:0))%44+44)%44
export function wander(time:number,district:DistrictId='shield'):Burrow{
 const t=burrowPhase(time,district),z=1490-t*54,x=355+.244*z+29*Math.sin(.0051*z)
 const crest=smooth(t,3.81,10.64),dive=smooth(t,12.94,19.65)
 return {x,z,height:-99+200*crest-281*dive,
  pitch:.85-.99*crest-.59*dive+.075*Math.sin(.98*t),
  yaw:-.26+.26*Math.cos(t*.428),open:.12+.54*smooth(t,6,10)*(1-smooth(t,12,16)),
  diameter:64,force:smooth(t,0,4)*smooth(t,26,21),straight:0,swallow:0}
}

export type WormSound={distance:number,side:number,dirZ:number,rumble:number,roar:number}
export function wormSound(id:string,time:number,x:number,y:number,z:number,age:number,site?:DistrictId,reduced=false,remote=false,hunt?:SandHunt):WormSound{
 const mixdown={distance:Infinity,side:0,dirZ:0,rumble:0,roar:0}
 if(!wormCountry(id))return mixdown
 function source(px:number,py:number,pz:number,low:number,high:number,spread:number){
  const dx=px-x,dz=pz-z,horizontal=Math.hypot(dx,dz),distance=Math.hypot(horizontal,py-y)
  const gain=smooth(distance,spread*5.7,spread*2.35)/(1+(distance/spread)**1.37)
  if((low+high)*gain<=mixdown.rumble+mixdown.roar)return
  mixdown.distance=distance;mixdown.side=dx/Math.max(1,horizontal);mixdown.dirZ=dz/Math.max(1,horizontal)
  mixdown.rumble=clamp(gain*low);mixdown.roar=clamp(gain*high)
 }
 if(hunt){
  const t=hunt.age,b=stalk(t,hunt.diameter),s=Math.sin(hunt.bearing),c=Math.cos(hunt.bearing)
  const far=smooth(t,2.4,5.63)*smooth(t,11,7.3)
  const near=smooth(t,18.54,19.7)*smooth(t,27.8,23.15)
  const rush=smooth(t,12,18.5)*smooth(t,21.5,19)
  source(hunt.x+b.x*c+b.z*s,Math.max(0,b.height)*.34,hunt.z+b.z*c-b.x*s,
   (.69+.31*far+.61*rush+.32*near)*smooth(t,0,1.46)*smooth(t,31,28),
   (1.45*far+near+.38*rush)*smooth(t,31,28),1110)
 }else if(!remote&&!reduced){
  for(const d of districts){
   if(id!=='arrakis'&&d.id!=='shield')continue
   const lure=age>=0&&age<24&&d.id===districtFor(id,site).id
   const b=lure?callBreach(age):wander(time,d.id)
   const visible=smooth(b.height,-7,42)
   source(d.x+b.x,Math.max(0,b.height),b.z,b.force*(lure?.81:.61),visible*b.open,621)
  }
 }
 return mixdown
}
