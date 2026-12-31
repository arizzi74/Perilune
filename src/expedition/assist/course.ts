import {Flight} from '../../sim/flight'
import {B,type State} from '../../sim/world'
import {v,cross,orient,clamp,mix} from '../../sim/math'
import {instruments} from '../../sim/telemetry'
import {vehicles} from '../../sim/vehicles'
import {day,RJ} from './dynamics'

const header=14,record=9,channels=48
export const AU=149597870700
const spec=vehicles.pl01
export function decode(buffer:ArrayBuffer){
 const data=new Float64Array(buffer)
 const [version,start,length,burn,dv,x,y,z,peak,rp,speed,stride,count,size]=data
 if(version!==20261228||!Number.isInteger(size)||!Number.isInteger(count)||size<4||count<4||
  data.length!==header+channels*count+size*record||length!==(count-1)*stride||stride%60||
  !(rp>RJ&&peak>burn&&peak<length)||!data.every(Number.isFinite))throw Error('Incomplete gravity assist trajectory')
 const knots=data.subarray(header,header+size*record),samples=data.subarray(header+size*record)
 const dir=v(x,y,z)
 const elapsed=(s:number)=>knots[record*s]
 function state(t:number){
  t=clamp(t,0,length)
  let a=0,b=size-1
  while(b-a>1){
   const mid=(a+b)>>1
   if(elapsed(mid)<=t)a=mid
   else b=mid
  }
  const span=elapsed(b)-elapsed(a),f=(t-elapsed(a))/span,g=1-f,i=a*record,j=b*record
  const p=v(),u=v()
  for(let k=1;k<=3;k++){
   const shift=knots[j+k]-knots[i+k],v0=knots[i+k+3],v1=knots[j+k+3]
   p.setComponent(k-1,knots[i+k]+f*f*(3-2*f)*shift+f*g*span*(g*v0-f*v1))
   u.setComponent(k-1,6*f*g*shift/span+g*(1-3*f)*v0+f*(3*f-2)*v1)
  }
  return {p,v:u,prop:t>=burn?knots.at(-2)!:mix(knots[i+7],knots[j+7],f),lag:mix(knots[i+8],knots[j+8],f)}
 }
 function seed(t:number){
  const n=Math.floor(clamp(t,0,length)/stride)
  const states:number[][]=[]
  for(let j=0;j<channels;j+=6)states.push(Array.from(samples.subarray(n*channels+j,n*channels+j+6)))
  return {time:start+n*stride,states}
 }
 const marks=[
  [0,0],[12,burn],[19,3600],[26,1.35*day],[44,170*day],[72,peak-60*day],[79,peak-10*day],
  [89,peak-2*day],[96,peak-36000],[103,peak-8300],[112,peak],[121,peak+8300],[128,peak+36000],[135,peak+2*day],[144,length]
 ]
 // Monotone cubic time interpolation. Slow down near departure and periapsis
 // while traversing hundreds of days of interplanetary coast in under a minute.
 const slopes=marks.slice(1).map(([time,t],i)=>(t-marks[i][1])/(time-marks[i][0]))
 const rate=marks.map((_,i)=>i===0?slopes[0]:i===slopes.length?slopes[i-1]:2/(1/slopes[i-1]+1/slopes[i]))
 const duration=marks.at(-1)![0]
 function time(position:number){
  let i=0
  while(i<marks.length-2&&marks[i+1][0]<position)i++
  const [a,t]=marks[i],[b,u]=marks[i+1],f=clamp((position-a)/(b-a)),g=1-f
  return t+(u-t)*f*f*(3-2*f)+(b-a)*f*g*(rate[i]*g-rate[i+1]*f)
 }
 function begin(f:Flight){
  const setup=new Flight('earth','pl01').snapshot()
  setup.ephemeris=seed(0)
  setup.began=start;setup.target='jupiter'
  if(!f.resumeSnapshot(setup))throw Error('Departure state could not be restored')
  sample(f,0)
 }
 function sample(f:Flight,t:number){
  const q=state(t=clamp(t,0,length)),s=f.s,e=f.e
  const epoch=start+t
  const last=f.time
  if(e.time>epoch||epoch-e.time>=stride||e.time<start)e.restore(seed(t))
  e.at(epoch)
  const sun=e.get('sun')
  s.primary=e.nearest(q.p.clone().add(sun.p),'sun')
  const b=e.get(s.primary)
  s.p.copy(q.p).add(sun.p).sub(b.p)
  s.u.copy(q.v).add(sun.v).sub(b.v)
  s.prop=q.prop
  s.impulse=s.exhaust*Math.log((spec.propellant+spec.dry)/s.mass)
  s.throttle=0
  const firing=t<burn
  s.burn=firing?Math.min(1,s.mass*spec.accelLimit/spec.thrust):0
  s.load=s.burn*spec.thrust/s.mass/9.80665
  s.control='hold'
  const align=orient(s.u,s.p)
  s.q.copy(orient(dir,cross(cross(s.p,dir),dir).negate())).slerp(align,clamp((t-burn)/25))
  f.target='jupiter';f.clockLag=q.lag;f.shipTime=t-q.lag
  f.d=instruments(s,e)
  return Math.max(0,epoch-last)
 }
 function reference(t:number,body:'earth'|'jupiter'):State{
  const k=clamp(Math.round(t/stride),0,count-1)*channels
  const i=k+(body==='earth'?6:18)
  return {p:v().fromArray(samples,i).sub(v().fromArray(samples,k)),v:v().fromArray(samples,i+3).sub(v().fromArray(samples,k+3))}
 }
 return {start,length,peak,dv,burn,rp,speed,duration,marks,dir,reference,state,seed,begin,sample,time}
}
export type Cruise=ReturnType<typeof decode>
