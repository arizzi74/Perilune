import {onEuropa} from '../odyssey/europa'
import {atMonolith,inViewingOrbit,receivedReply} from '../odyssey/contact'
import type {Flight} from '../sim/flight'
import {availableDestination,B,isGiant,isFrontier,isCompact,luminous,canLand,type Id} from '../sim/world'
import {isPort} from '../sim/heighliner'
import {canLandVehicle,isDuneVehicle} from '../sim/vehicles'
import {deepName} from '../expedition/deep/model'
import {RoamBook,safeStop,type Mark,type Stop} from '../expedition/roam'
import {supplyLimit,served} from '../expedition/port-service'
import {boardLink} from './boarding'
import {canRelaunch} from '../expedition/ascent/relaunch'
import {canEngageLocal} from '../imperium/approach'
import {isImperial} from '../imperium/orbits'
import {icon as i,esc,fmt,dist,elapsed,type Icon} from './icons'
import {thumb} from './layout'
import './roam.css'

export type Neighbors='nearby'|'pins'|'recent'
const name=(id:Id,gate=false)=>esc(B[id].name)+(gate?' Heighliner':'')
const button=(key:string,label:string,mark:Icon,primary=false)=>'<button data-action="'+key+'" class="'+(primary?'primary':'secondary')+'">'+i(mark,16)+label+'</button>'
function command(key:string,label:string,detail:string,mark:Icon){
 return '<button class="option roam-line" data-action="'+key+'">'+i(mark,18)+'<span>'+label+'<small>'+detail+'</small></span>'+i('ChevronRight',15)+'</button>'
}
function date(utc:number){
 return new Date(utc).toLocaleString('en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})
}
export function recover(book:RoamBook,index=0){
 const point:Stop|undefined=book.stops[index]
 if(!point)return ''
 const title=esc(point.location)
 return command('continue/'+index,(index?'Previous stop · ':'Resume · ')+title,
  esc(point.vehicle)+' · '+esc(point.phase)+' · '+date(point.atUtc),index?'RotateCcw':'PlayCircle')
}
export function roamShortcut(f:Flight){
 const here=f.s.deep?deepName(f.s.deep.id):f.interstellar?'Interstellar space':f.d.b.name
 return '<button data-action="roam" class="roam-entry">'+i('Compass',22)+'<span>Free roam<small>Explore from '+esc(here)+' in '+esc(f.s.spec.name)+'</small></span>'+i('ChevronRight',16)+'</button>'
}
export function pinButton(book:RoamBook,id:Id,gate=false){
 const marked=book.marked(id,gate)
 const title=(marked?'Unpin ':'Pin ')+name(id,gate)
 return '<button class="save-place" title="'+title+'" aria-label="'+title+'" aria-pressed="'+marked+'" data-action="pin/'+id+(gate?'/gate':'')+'">'+i('MapPin',16)+'</button>'
}
function neighbor(f:Flight,book:RoamBook,{id,gate=false}:Mark,range?:number){
 const local=!f.s.deep&&f.s.primary===id
 const distance=range??f.s.relative(f.e,id).length()
 const detail=gate?'Station approach · '+(range==null?'Linked to '+name(f.liners.links[id as keyof typeof f.liners.links]):dist(distance)):
  local?'Current primary':f.s.deep?'Plan a return jump':dist(distance)+' away'
 return '<div class="roam-neighbor"><button data-action="'+(gate?'gate-target/':'plot/')+id+'">'+
  '<span class="'+(gate?'gate-lens':'roam-planet')+'"><img alt="" src="'+thumb(id)+'"></span><span><b>'+name(id,gate)+'</b><small>'+detail+'</small></span>'+i('ChevronRight',15)+'</button>'+
  pinButton(book,id,gate)+'</div>'
}
export function relaunchButton(f:Flight){
 if(!canRelaunch(f))return ''
 return command('relaunch','Launch from Starbase',f.s.vehicle==='pl01'?'Return to orbit as cargo on a Starship stack':'Refit Starship and mount a fresh Super Heavy booster','Rocket')
}
function actions(f:Flight){
 const {s,d,port}=f,id=s.primary
 if(s.destroyed)return command('ended','Flight report','Review the incident or recover a previous stop','Activity')
 if(f.plunge)return command('fall-info','Free-fall observer','Inspect the one-way trajectory','Orbit')
 if(f.ap)return command('abort','Take control',esc(f.guidance?.label||f.phase)+' · Stop automatic guidance','ShipWheel')
 if(f.liners.pilot)return command('liner/guide','Fly through',name(f.liners.pilot.here)+' → '+name(f.liners.pilot.far),'Waypoints')
 if(s.deep)return command('beyond','Intergalactic atlas','Galaxies, voids and the Choir','Telescope')
 if(f.interstellar)return command('atlas','Find a system','Select a destination from the star atlas','Telescope')
 if(!availableDestination(id))return ''
 if(s.onGround){
  return command('spacewalk','Open the airlock','Explore on foot or deploy a surface vehicle','Footprints')+
   (canRelaunch(f)?relaunchButton(f):port?.lift?command('port/vernii','Return to the surface','Rejoin the flight deck','ArrowUpFromLine'):
    command('launch','Launch to orbit','Use the current vehicle and its remaining fuel','ArrowUpFromLine'))
 }
 if(port)return port.world.gasGiant?command('port/land','Return to pad','Fly to the designated platform','ArrowDownToLine'):
  command('port/field','Land here','Brake and settle on clear, level terrain','MapPin')+
  command('port/land','Return to pad',esc(port.site)+' · '+dist(port.range),'Target')
 if(canEngageLocal(f))return command('imperium-land','Engage local flight','Hover, land here or find a spaceport','Plane')
 if(isCompact(id)||luminous(id))return command('plot/'+id,'Plan a closer pass','Select orbital radius and inclination','Orbit')
 if(s.vehicle==='galactica'&&f.canLaunchViper)
  return command('launch-viper','Launch Viper Mark VIIb','Starboard catapult · Pilot the fighter','Rocket')+command('plot/'+id,'Adjust orbit','Set altitude and orbital plane','Orbit')
 if(s.vehicle==='viper'&&f.carrier)
  return command('craft','Galactica · Flight pod',f.canRecoverViper?'Capture and board':'Recovery assist and approach display','Target')
 if(canLandVehicle(s.vehicle)&&!s.descent&&id==='moon'&&!f.carrier)
  return command('land-selene','Selene Terminal','Land on Pad 10B from a low equatorial orbit','ArrowDownToLine')+command('plot/moon/land','Land on open terrain','Review a powered approach from this orbit','MapPin')
 const giant=isGiant(id)
 const landing=canLandVehicle(s.vehicle,!!d.b.atmos)&&(canLand(id)||d.b.atmos>0)&&(s.vehicle==='pl01'||!giant)
 if(!landing)return command('plot/'+id,'Adjust orbit','Set altitude and orbital plane','Orbit')
 const arrival=!d.b.atmos||isFrontier(id)||isImperial(id)&&isDuneVehicle(s.vehicle)?'land':'entry'
 return command('plot/'+id+'/'+arrival,giant?'Explore the atmosphere':'Land on '+name(id),giant?'Review the one-way descent':'Review a powered approach from this orbit','ArrowDownToLine')
}
function odyssey(f:Flight){
 if(f.odyssey?.chapter==='jupiter'){
  return (inViewingOrbit(f)||onEuropa(f)?command('odyssey/frame','Watch Jupiter','Frame the encounter from your position','Eye'):'')+
   command('odyssey/restore','Restore Jupiter','Return to the normal Solar System from here','Orbit')
 }
 if(atMonolith(f))return command('odyssey/frame','Lunar monolith','Inspect the signal or leave the lander','Radio')
 if(receivedReply(f))return command('odyssey/frame','Lunar signal','Reopen the reply from Jupiter','Radio')
 if(inViewingOrbit(f))return command('odyssey/local','Summon the swarm','Fiction · Begin the nova from your current orbit','Sparkles')
 if(f.d.id==='moon'||f.d.id==='jupiter')return command('journey/odyssey','A Space Odyssey','New flight · Find the lunar monolith','Moon')
 return ''
}
export function roam(f:Flight,book:RoamBook,tab:Neighbors,mission:boolean){
 const {s,d}=f,id=s.primary,here=s.deep?deepName(s.deep.id):f.interstellar?'Interstellar space':d.b.name
 const local=!s.deep&&!f.interstellar&&availableDestination(id)
 const places=book.places(f)
 const level=fmt(100*s.prop/s.spec.propellant,0)+'%'
 const service=supplyLimit(f)
 const weather=s.onGround?(d.water?'Afloat':'Surface'):dist(Math.max(0,d.alt))+' altitude'
 const tag=s.deep?'Deep space':f.interstellar?dist(d.r)+' from '+d.b.name:f.port?f.port.status:s.onGround?weather:f.phase+' · '+weather
 const hero='<div class="roam-hero"><span class="roam-backdrop" aria-hidden="true">'+(local?'<img alt="" src="'+thumb(id)+'">':'')+'</span><div><small>'+esc(s.spec.name)+'</small><h3>'+esc(here)+'</h3><span>'+esc(tag)+'</span></div>'+
  (local?pinButton(book,id):i('Sparkles',48))+
  '<footer><span>Fuel <b>'+level+'</b></span><span>Δv <b>'+fmt(s.deltaV/1000,2)+' km/s</b></span><span>MET <b>'+elapsed(f.elapsed)+'</b></span></footer></div>'
 const disabled=!!f.plunge||!!s.destroyed
 const controls=disabled?'':'<div class="roam-tools">'+button('route','Autopilot','Navigation',true)+button('atlas','Atlas','Telescope')+button('map','Map','Orbit')+'</div>'
 const serviceLink=service||mission?'':command('supply',s.onGround?'Service at pad':'Call fuel tender',s.onGround?'Repair, restock and fill the tanks':'Refuel in orbit · 2 min 30 s at 1×','Wrench')
 const tending=!serviceLink&&!mission&&!disabled&&!s.onGround&&!f.ap&&s.prop<s.spec.propellant*.6&&served(id)&&service?
  '<p class="roam-tip">'+esc(service)+'</p>':''
 const nearby=(places.gate?neighbor(f,book,places.gate,places.gate.range):'')+
  places.nearby.map(o=>neighbor(f,book,o,o.range)).join('')
 const paths=tab==='pins'?places.pins.map(o=>neighbor(f,book,o)).join(''):tab==='recent'?places.recent.map(id=>neighbor(f,book,{id})).join(''):nearby
 const tabs=(['nearby','pins','recent'] as const).map((key,j)=>'<button data-action="neighbors/'+key+'" aria-pressed="'+(tab===key)+'">'+
  ['Nearby','Pinned'+(places.pins.length?' · '+places.pins.length:''),'Visited'][j]+'</button>').join('')
 const tip=tab==='pins'?'Use the pin beside a destination to save it here.':tab==='recent'?'This list fills as you arrive at new worlds.':'Open the atlas to find a star system.'
 const next=mission?command('unguided','Leave mission','Keep this ship and location. End the checklist.','Compass'):''
 const log=(!mission&&safeStop(f)?button('roam-save','Save this stop','MapPin'):'')+button('expedition/journal','Journal','BookOpen')
 return hero+controls+(book.stops.length&&!book.onCurrentFlight&&!mission?recover(book):'')+next+(disabled||mission?'':odyssey(f))+actions(f)+serviceLink+(mission?'':boardLink(f))+tending+
  (disabled?'':'<div class="roam-tabs">'+tabs+'</div><div class="roam-list">'+(paths||'<p class="roam-tip">'+tip+'</p>')+'</div>')+
  '<div class="eyebrow">'+(book.persistent?'Saved on this device':'Saved for this session')+'</div>'+
  (book.onCurrentFlight||mission?recover(book):'')+recover(book,1)+
  '<div class="roam-tools">'+log+'</div>'+
  command('scenario','Start a new flight','Choose another ship or starting orbit','Rocket')
}
