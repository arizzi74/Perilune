import type {Flight,Course} from '../sim/flight'
import type {PortId} from '../sim/heighliner'
import {handoverLimit,transfers} from '../expedition/port-service'
import {canLandVehicle,hasDedicatedDrive,vehicles,type VehicleId} from '../sim/vehicles'
import {B,isGiant} from '../sim/world'
import {esc,fmt,icon} from './icons'
import {shortVehicle} from './fleet'
import {G0} from '../sim/math'
import './boarding.css'

export type HeldPlan={course:Course,exit?:PortId}
const roles:Partial<Record<VehicleId,string>>={
 asterion:'Alcubierre field',enterprise:'Warp and impulse',starship:'Earth reentry',pl01:'Lander and deep sounding',
 ornithopter:'Winged surface flight',lighter:'Heavy lander',ixian:'Long-range courier'
}
export function boardingOptions(f:Flight,plan?:HeldPlan){
 const course=plan?.course,landing=course?.mode==='land'||course?.mode==='entry'
 const choices=transfers.filter(id=>id!==f.s.vehicle&&(course?.propulsion!=='warp'||hasDedicatedDrive(id))&&
  (!landing||canLandVehicle(id,!!B[course.target].atmos)&&(!isGiant(course.target)||id==='pl01')))
 if(course&&course.propulsion!=='warp')choices.sort((a,b)=>Number(b==='ixian')-Number(a==='ixian'))
 return choices
}
export function boardLink(f:Flight,warp=false,retained?:HeldPlan){
 const available=boardingOptions(f,retained).some(id=>(!warp||hasDedicatedDrive(id))&&!handoverLimit(f,id))
 if(!available)return ''
 return '<button class="option roam-line transfer-link" data-action="boarding">'+icon('Rocket',18)+
  '<span>Change ship<small>'+(warp?'Board a warp ship and keep this plan':retained?'Compare fuel reserves and keep this plan':'Transfer to another vessel in this orbit')+'</small></span>'+icon('ChevronRight',15)+'</button>'
}
export function boarding(f:Flight,id:VehicleId,plan?:HeldPlan){
 const spec=vehicles[id],range=spec.isp*G0*Math.log1p(spec.propellant/spec.dry)/1000
 const condition=handoverLimit(f,id),warp=plan?.course.propulsion==='warp'
 const img=(ship:VehicleId)=>'<img src="'+import.meta.env.BASE_URL+'vehicles/'+ship+'.webp" alt="">'
 const options=boardingOptions(f,plan).map(ship=>{
  const reason=handoverLimit(f,ship)
  return '<button data-action="board-pick/'+ship+'" aria-pressed="'+(ship===id)+'"'+(reason?' title="'+esc(reason)+'"':'')+'>'+
   img(ship)+'<span>'+shortVehicle[ship]+'</span></button>'
 }).join('')
 const goal=plan?esc(B[plan.course.target].name)+(plan.course.mode==='heighliner'?' Heighliner':''):''
 const action=condition?'<p class="roam-tip">'+esc(condition)+'</p>':'<button class="primary" data-action="board-ship/'+id+'">'+icon('ArrowUpRight',18)+'Board '+shortVehicle[id]+'</button>'
 return '<section class="crew-exchange"><div class="crew-route">'+icon('Orbit',16)+'<span>'+esc(f.d.b.name)+' orbit</span><em>2 min 40 s at 1×</em></div>'+
  '<div class="crew-portrait"><span class="crew-orbit" aria-hidden="true"></span><small>'+esc(roles[id]||'')+'</small>'+img(id)+'<h3>'+esc(spec.name)+'</h3>'+
  '<div><span>Length <b>'+fmt(spec.length,0)+' m</b></span><span>Δv <b>'+fmt(range,2)+' km/s</b></span></div></div>'+
  '<div class="crew-options'+(warp?' warp':'')+'" role="group" aria-label="Choose vessel">'+options+'</div>'+
  '<p class="note">'+esc(f.s.spec.name)+' will depart after you board. The new ship arrives fully fuelled. '+
  (plan?'Review your route to '+goal+' after the transfer.'+(hasDedicatedDrive(id)?' Warp ships stay in orbit.':''):'Your clock, destinations and Heighliner connections stay with you.')+'</p>'+
  '<div class="crew-actions"><button class="secondary" data-action="board-back">'+icon('ArrowLeft',16)+'Back</button>'+action+'</div></section>'
}
