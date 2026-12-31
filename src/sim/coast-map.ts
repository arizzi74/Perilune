import {Flight,type Snapshot} from './flight'
import {parkingPass,type ParkingEvent} from '../expedition/burn/predict'
import {B,radius,type Key} from './world'

// Absolute simulator time, Cartesian metres in the current frame and
// altitude above the same ellipsoid as the cockpit altimeter.
export type CoastPoint=[number,number,number,number,number]
export type CoastRequest={coast:true,seed:Snapshot}
export type CoastTrack={
 id:Key,start:number,end:number,path:CoastPoint[],event?:Pick<ParkingEvent,'body'|'kind'>
}
export function coastTrack(seed:Snapshot):CoastTrack|null{
 const f=Flight.branch(seed),id=f.s.primary
 if(f.s.destroyed||f.s.throttle||f.s.onGround||(f.d.b.atmos?f.d.alt<=f.d.b.atmos:f.d.height<=0))return null
 const path:CoastPoint[]=[]
 const event=parkingPass(f,x=>{
  const {p}=x.s
  path.push([x.time,p.x,p.y,p.z,x.d.alt])
 })
 if(event){
  const {p,time}=event
  path.push([time,p.x,p.y,p.z,p.length()-radius(B[id],p.clone().normalize())])
 }
 if(path.length<2||path.at(-1)![0]<=f.time)return null
 // Keep each bin's vertical extrema and their actual sample times.
 // A short, sharp atmospheric pass must survive plot compression.
 const stride=Math.ceil(path.length/420),result:CoastPoint[]=[path[0]]
 for(let i=1;i<path.length-1;i+=stride){
  let low=i,high=i
  for(let j=i+1;j<Math.min(i+stride,path.length-1);j++){
   if(path[j][4]<path[low][4])low=j
   if(path[j][4]>path[high][4])high=j
  }
  result.push(path[Math.min(low,high)])
  if(low!==high)result.push(path[Math.max(low,high)])
 }
 result.push(path.at(-1)!)
 return {id,start:f.time,end:path.at(-1)![0],path:result,event:event&&{kind:event.kind,body:event.body}}
}
