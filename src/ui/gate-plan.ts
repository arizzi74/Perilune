import type {Flight,Course} from '../sim/flight'
import {boardLink} from './boarding'
import {hasDedicatedDrive} from '../sim/vehicles'
import {fieldPicker} from './power-plan'
import {departureGate,networkPort,routeConstraint} from '../sim/propulsion'
import type {Mission} from '../sim/guidance'
import {isPort,linerFrame,ports,solarPorts,type PortId} from '../sim/heighliner'
import {B,fictionalLink,type Id} from '../sim/world'
import {dist,esc,icon} from './icons'
import {thumb} from './layout'
import './gate-plan.css'

const solar=new Set<PortId>(solarPorts)
const other=ports.filter(key=>!solar.has(key)).sort((a,b)=>B[a].name.localeCompare(B[b].name))
const label=(id:Id)=>esc(B[id].name)
function stationPicker(role:'host'|'exit',id:PortId,exclude?:PortId){
 const caption=role==='host'?'Orbital station':'Through to'
 const options=(set:readonly PortId[])=>set.filter(key=>key!==exclude).map(key=>'<option value="'+key+'"'+(key===id?' selected':'')+'>'+label(key)+'</option>').join('')
 return '<label class="planet-select hx-picker-row">'+icon(role==='host'?'Orbit':'Waypoints',16)+'<span>'+caption+'</span><strong>'+label(id)+'</strong>'+
  '<select id="gate-'+role+'" aria-label="'+caption+'"><optgroup label="Solar System">'+options(solarPorts)+'</optgroup>'+
  '<optgroup label="Fictional systems">'+options(other)+'</optgroup></select>'+icon('ChevronDown',16)+'</label>'
}
function lens(to:PortId){
 return '<span class="gate-lens"><img src="'+thumb(to)+'" alt=""></span>'
}
export function gateJourney(f:Flight,course:Course){
 const from=departureGate(f),to=networkPort(course.target)
 if(!from||!to||from===to||routeConstraint(f,course))return gateShortcut(f,course.target)
 const toward=to===course.target?(course.mode==='land'?'Landing':course.mode==='entry'?'Entry':'Orbit'):'Exit'
 const waypoint=(port:PortId,tag:string)=>'<div>'+lens(port)+'<span><small>'+tag+'</small><b>'+label(port)+'</b></span></div>'
 const tag=f.liners.pilot?'At gate':from===f.s.primary?'Approach':'Connect'
 return '<div class="passage-strip" role="group" aria-label="Heighliner route">'+waypoint(from,tag)+
  '<div class="ribbon-bore" aria-hidden="true"><i></i><i></i><i></i>'+icon('ChevronsRight',16)+'</div>'+waypoint(to,toward)+'</div>'
}
export function gateShortcut(f:Flight,id:Id){
 if(f.port||f.s.onGround||f.liners.pilot)return ''
 // The initial flight targets the Moon. Keep the local station one click
 // away even when the selected world has no gate of its own.
 const port=isPort(id)?id:!f.s.deep&&isPort(f.s.primary)?f.s.primary:undefined
 if(!port)return ''
 const link=f.liners.links[port]
 return '<button class="gate-shortcut" data-action="gate-target/'+port+'">'+lens(link)+
  '<span><strong>'+label(port)+' Heighliner</strong><small>Approach station · Linked to '+label(link)+'</small></span>'+icon('ChevronRight',16)+'</button>'
}
export function gatePlan(f:Flight,id:PortId,mode:Mission,to:PortId,course?:Course,mission=false){
 const remote=f.s.primary!==id,method=course?.propulsion??(remote||mode==='gate-jump'?'jump':'conventional')
 const jump=method==='jump',warp=method==='warp',linked=f.liners.links[id]
 const separation=f.s.relative(f.e,id).add(linerFrame(id,f.time).p).length()
 const range=fictionalLink(id,f.d.id)?'Fictional system':dist(separation)+' to station'
 const title=label(id)+' Heighliner'
 const pick=(choice:Mission,mark:'Route'|'ChevronsRight',name:string)=>'<button data-action="maneuver/'+choice+'" aria-pressed="'+(choice==='gate-jump'?jump:!warp&&!jump)+'" class="'+((choice==='gate-jump'?jump:!warp&&!jump)?'selected':'')+'">'+icon(mark,16)+name+'</button>'
 const body=jump?'Jump outside the station, then close on thrusters.':warp?'Warp into orbit, then intercept the station on thrusters.':(remote?'Fly a powered transfer first. ':'')+'Wait for the departure window, burn to intercept, then match the station’s orbit.'
 const powered=!remote||course&&!routeConstraint(f,{...course,propulsion:'conventional'})
 const warpButton='<button data-action="propulsion/warp" aria-pressed="'+warp+'" class="'+(warp?'selected':'')+'">'+icon('Wind',16)+'Warp</button>'
 const change=to===linked?'':'<p class="note gate-link-change">Engaging also pairs '+label(linked)+' with '+label(f.liners.links[to])+'.</p>'
 return '<section class="gate-plot" aria-label="Heighliner approach">'+
  '<button class="system-picker" data-action="choose/'+id+'">'+icon('Globe',16)+'<strong>'+label(id)+'</strong><span>Planetary flight</span>'+icon('ChevronRight',15)+'</button>'+
  '<div class="destination">'+lens(to)+'<div><h3>'+title+'</h3><span>'+range+'</span></div>'+
  '<button class="target-only" data-action="select" title="Track the station without firing thrusters">'+icon('Crosshair',16)+' Target</button></div>'+
  stationPicker('host',id)+stationPicker('exit',to,id)+change+
  '<div class="maneuvers approach-drives" aria-label="Approach propulsion">'+(powered?pick('heighliner','Route',remote?'Engines':'From orbit'):'')+warpButton+pick('gate-jump','ChevronsRight','Jump approach')+'</div>'+
  (warp?fieldPicker(f,course?.fieldLevel):'')+(!mission&&warp&&!hasDedicatedDrive(f.s.vehicle)?boardLink(f,true):'')+
  '<div class="plan-note">'+icon(jump?'ChevronsRight':'Navigation',18)+'<div><strong>'+(jump?'Dimensional jump + thrusters':warp?'Warp + rendezvous':'Powered rendezvous')+'</strong><p class="note">'+body+
  ' Hold 10 km outside the entrance. Fly through manually or engage passage guidance.</p></div></div>'+
  '<div class="route-footer"><div id="forecast" aria-live="polite"></div><div class="execute">'+
  '<button class="primary expand" data-action="engage">'+icon('Navigation',17)+(jump?'Jump and approach':warp?'Warp and approach':'Approach Heighliner')+'</button></div></div></section>'
}
