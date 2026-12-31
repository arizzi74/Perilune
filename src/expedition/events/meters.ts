import {flightCamera,isCloud,clouds} from '../environment/routes'
import {fmt} from '../../ui/icons'
import {AstroEvent,progress,duration,eventTime} from './model'
import {geometryAt} from './geometry'
import {apophisAltitude} from './apophis'
import {solarActivity} from './solar'
import {cometPoint} from './orrery'
import {B} from '../../sim/world'
import {clamp,smooth,type V} from '../../sim/math'

export function meter(e:AstroEvent,time:number,other=false,offset?:V){
 if(isCloud(e.id)){
  const r=flightCamera(e.id,time,{yaw:0,pitch:0,other,offset}).eye.length()*clouds[e.id].radius
  return {label:'Distance to center',value:fmt(r,2)+' ly'}
 }
 if(e.id==='belt')return {label:'Solar orbit',value:'2.67 AU'}
 if(e.id==='67p')return {label:'Larger lobe',value:'4.1 km'}
 if(e.alignment){
  const a=geometryAt(e.alignment,time).angles
  return {label:e.alignment.local?'Disk obscured':e.id==='eclipse'?'Sun obscured':'Moon obscured',value:fmt(a.obscured*100,1)+'%',ratio:a.obscured}
 }
 if(e.id==='flyby'){
  const alt=apophisAltitude(time)
  return {label:'Altitude over Earth',value:fmt(alt)+' km',ratio:clamp(alt/265000)}
 }
 if(e.id==='comet'){
  const alt=(cometPoint(time).length()-1)*B.jupiter.r/1000
  return {label:'Modeled altitude',value:fmt(alt)+' km',ratio:clamp(alt/520000)}
 }
 if(e.id==='meteors')return {label:'Meteor speed',value:'≈ 35 km/s'}
 if(e.id==='flare'||e.id==='cme'){
  const a=solarActivity(time)
  return e.id==='flare'?{label:'Relative emission',value:fmt(a.flare*100)+'%',ratio:a.flare}:
   {label:'Outward front',value:fmt((.925+(.24+5.25*a.reach)*1.5),2)+' R☉',ratio:a.reach}
 }
 const key=e.id==='collision'?'impact':e.id==='disruption'?'encounter':e.id==='kilonova'?'merger':'breakout'
 return {label:(time<0?'Until ':'Since ')+key,value:duration(time,true)}
}

export function timelinePath(e:AstroEvent){
 if(meter(e,e.start).ratio===undefined)return ''
 const p=Array.from({length:168},(_,i)=>i/167)
 for(const [t] of e.marks)p.push(progress(e,t))
 p.sort((a,b)=>a-b)
 const path=p.map((u,i)=>(i?'L':'M')+fmtPath(u*1000)+' '+fmtPath(28-25*(meter(e,eventTime(e,u)).ratio??0))).join('')
 return '<svg class="ev-curve" viewBox="0 0 1000 30" preserveAspectRatio="none" aria-hidden="true"><path d="'+path+'V30H0Z"/><path d="'+path+'" vector-effect="non-scaling-stroke"/></svg>'
}
const fmtPath=(x:number)=>x.toFixed(2)
