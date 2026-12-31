import type {Controls} from './controls'
import {HeighlinerRoutes} from './heighliner-routes'
import {isPort,linerFrame,toBore,halfBore,approachZ,linerClearance,clearRadius,type PortId} from '../sim/heighliner'
import {B} from '../sim/world'
import {isImperial} from '../imperium/orbits'
import {isDuneVehicle,vehicles,type DuneVehicle} from '../sim/vehicles'
import {districtFor,type DistrictId} from '../imperium/districts'
import {clamp,RAD} from '../sim/math'
import {$,dist,fmt,icon} from './icons'
import './heighliner.css'

type Choice='link'|'approach'|'auto'|'plot'
type Staging={vehicle:DuneVehicle,district:DistrictId}
const labels=(name:string,text:string)=>{
 const el=$('#hx-'+name)
 if(el.textContent!==text)el.textContent=text
}
const aim='Hold Space to fly'
const controlLabel='Heighliner flight controls'
export class HeighlinerControl{
 private routes?:HeighlinerRoutes
 private console=document.createElement('section')
 private marker=document.createElement('div')
 private paused=false
 private wasMap=false
 private active=false
 private pointer=matchMedia('(pointer:coarse)')
 private next=0
 get shown(){return !!this.routes?.shown}
 get inFlight(){return this.active}
 constructor(private controls:Controls){
  const panel=this.console
  panel.id='hx-flight'
  panel.setAttribute('aria-label',controlLabel)
  panel.hidden=true
  panel.innerHTML=
   '<div class="hx-readouts">'+
    '<button data-action="heighliner" class="hx-path" title="Heighliner routes (comma)" aria-label="Change Heighliner route">'+
     '<span class="hx-world"><img alt="" id="hx-depart"><b id="hx-from"></b></span>'+
     '<span class="hx-route-line"><i></i><i></i><i></i><b></b><em></em></span>'+
     '<span class="hx-world"><b id="hx-to"></b><img alt="" id="hx-arrive"></span>'+
    '</button>'+
    '<div class="hx-readings"><span id="hx-progress"></span><span id="hx-motion"></span></div>'+
   '</div>'+
   '<div class="hx-helm">'+
    '<button data-action="liner/guide" id="hx-guide" title="Toggle Heighliner autopilot (period)"><i>'+icon('Navigation',16)+'</i><i>'+icon('Pause',16)+'</i><span id="hx-helm-text"></span></button>'+
    '<button data-action="liner/reverse" id="hx-reverse" aria-label="Turn back and return to the departure orbit" title="Turn around and return">'+icon('RotateCcw',17)+'<span>Turn back</span></button>'+
    '<button id="hx-land" hidden>'+icon('ArrowDownToLine',17)+'<span>Land</span></button>'+
    '<button data-action="liner/aft" id="hx-aft" title="Look back through the tunnel" aria-label="Look back">'+icon('Eye',18)+'<span id="hx-aft-text">Look back</span></button>'+
    '<button data-action="liner/exterior" id="hx-outside" title="View the Heighliner from outside" aria-label="Exterior view">'+icon('Camera',18)+'<span id="hx-view-text">Exterior</span></button>'+
    '<button data-action="liner/cockpit" id="hx-cockpit" title="Cockpit" aria-label="Cockpit">'+icon('Scan',18)+'<span id="hx-cockpit-text">Cockpit</span></button>'+
    '<button data-action="liner/leave" id="hx-leave" aria-label="Leave guidance and resume free flight" title="Release into free flight">'+icon('LogOut',17)+'<span>Free flight</span></button>'+
   '</div>'
  this.marker.id='hx-beacon'
  this.marker.hidden=true
  this.marker.innerHTML='<button data-action="heighliner" title="Open Heighliner routes"><i>'+icon('ChevronUp',20)+'</i>'+
   icon('Orbit',21)+'<span>Heighliner<b id="hx-range"></b></span></button>'+
   '<button data-action="liner/untrack" title="Hide gate marker" aria-label="Hide gate marker">'+icon('X',15)+'</button>'
  $('#hud').append(panel,this.marker)
 }
 private local(){
  const s=this.controls.f.s
  return !s.deep&&isPort(s.primary)?s.primary:undefined
 }
 start(params:URLSearchParams){
  // A shared approach always starts stationary in the lane. A URL may
  // select a route and view but cannot turn on autopilot or thrust.
  const from=params.get('from')||this.local()||'earth',to=params.get('heighliner')
  if(!isPort(to)||!isPort(from)||to===from){this.open();return}
  if(!this.choose(from,to,'approach',Number(params.get('linerAt')))){this.open();return}
  const angle=params.get('linerView'),{hud,f}=this.controls
  if(angle==='aft'||angle==='exterior')hud.view.rig.setLinerAngle(f,angle)
  else if(angle==='cockpit')hud.view.rig.change('cockpit')
  this.update(true)
 }
 request(target:string,from?:string){
  if(!isPort(target))return false
  this.open(target,from)
  return this.shown
 }
 private landing(id?:PortId){
  const {f}=this.controls,pilot=f.liners.pilot
  if(!isImperial(id)||f.linerBlocked||pilot&&(pilot.auto||!pilot.atDeparture))return
  const powered=isDuneVehicle(f.s.vehicle)
  const district=id==='arrakis'?districtFor(id,f.arrakisSite):undefined
  const place=B[id].name+(district?' · '+district.label:'')
  const shuttle='imperium-descent/'+id+(district&&district.id!=='shield'?'//'+district.id:'')
  return {
   action:powered?'liner/land':shuttle,
   label:'Land on '+place+(powered?'':' by local shuttle'),
   title:powered?'Powered landing on '+place+' in the '+f.s.spec.name:'Fly a local shuttle to '+place,
   choose:()=>{
    if(!powered){this.controls.action(shuttle);return}
    // At a stationary departure the lane still owns the ship. Release
    // it first. An arrival is already a free orbit with its own fuel.
    if(f.liners.pilot)f.releaseLiner()
    this.controls.action('imperium-land')
   }
  }
 }
 private blocked(staging?:Staging){
  const {f}=this.controls,{s}=f
  // The atlas offers a fresh flight from a survey site. Re-linking a
  // gate and boarding from ordinary atmospheric flight still need orbit.
  if(staging&&f.port&&this.local()===f.port.id&&!f.jump&&!f.plunge&&!f.tesseract&&!s.destroyed&&
     !s.station&&!s.rescue&&!s.sortie&&!s.rescued?.abandoned&&!f.carrier&&!f.guidance)return
  return f.linerBlocked
 }
 open(target?:string,departure?:string,staging?:Staging){
  if(this.shown)return
  const {f,hud}=this.controls
  const local=this.local()
  // Free flight inside the bore can rejoin the current, locked lane
  // without staging or changing frames. Guidance still needs a click.
  if(!staging&&local&&f.inLiner&&!f.liners.pilot&&!f.s.destroyed&&!f.jump&&!f.plunge){
   this.controls.prepareOverlay()
   f.liners.beacon=local
   this.update(true)
   if(this.active){
    hud.toast('Current link locked · Select Fly through for guidance')
    return
   }
  }
  this.wasMap=hud.map
  this.controls.prepareOverlay()
  this.paused=f.paused
  f.paused=true
  const from=isPort(departure)?departure:local??'earth'
  const to=isPort(target)&&target!==from?target:f.liners.links[from]
  this.routes??=new HeighlinerRoutes(()=>{
   f.paused=this.paused
   if(this.wasMap)this.controls.screen(true)
   hud.update(true)
  })
  const land=this.landing(local)
  const notice=staging?'Start at gate and Fly through '+(f.port||staging.vehicle!==f.s.vehicle
   ? 'start a new flight in the '+vehicles[staging.vehicle].name+'.'
   : 'move your '+vehicles[staging.vehicle].name+' to the gate.'):undefined
  this.routes.open(from,to,{
   local:f.port&&staging?undefined:local,blocked:this.blocked(staging),
   near:f.liners.distance(f.s,f.time)<100000,canPlot:!staging&&!f.port&&!f.liners.pilot&&!f.inLiner,links:f.liners.links,land,notice,
   choose:(a,b,action)=>this.choose(a,b,action,0,staging),
  })
 }
 private choose(from:PortId,to:PortId,action:Choice,at=0,staging?:Staging){
  const {f,hud}=this.controls
  this.controls.release()
  if(action==='plot'){
   this.controls.screen(false)
   this.controls.panels.show('route',from,{id:from,to})
   return true
  }
  if(staging&&action!=='link'){
   const blocked=this.blocked(staging)
   if(blocked){hud.toast(blocked);return false}
   if(f.port||staging.vehicle!==f.s.vehicle){
    const links=f.liners.links
    f.reset(from,staging.vehicle)
    f.liners.links=links
   }
  }
  if(!f.chooseLiner(from,to,action,at))return false
  if(staging&&action!=='link')f.arrakisSite=staging.district
  this.controls.screen(false)
  const rig=hud.view.rig
  if(action!=='link')rig.setLinerAngle(f,'forward')
  else if(rig.weather||rig.mode==='target')rig.change('chase')
  rig.update(f,0)
  hud.update(true)
  this.update(true)
  this.controls.imperium.update(true)
  return true
 }
 action(option:string){
  const {f,hud}=this.controls,rig=hud.view.rig
  if(this.shown||hud.map||this.controls.panels.open||!f.liners.focus)return
  if(option==='leave'||option==='guide'||option==='reverse')this.controls.release()
  switch(option){
   case 'land':this.landing(this.local())?.choose();return
   case 'untrack':
    if(!f.liners.pilot)f.liners.beacon=f.liners.arrived=undefined
    break
   case 'leave':
    if(f.liners.pilot)hud.toast('Guidance released · Free flight')
    f.releaseLiner()
    if(rig.linerExterior)rig.change('chase')
    break
   case 'guide':case 'reverse':
    if(!(option==='guide'?f.guideLiner():f.reverseLiner())){
     this.open()
     return
    }
    if(!rig.first&&(rig.linerAngle==='aft'||rig.mode!=='chase'))rig.setLinerAngle(f,'forward')
    break
   case 'cockpit':
    if(rig.first)rig.setLinerAngle(f,'forward')
    else rig.change('cockpit')
    break
   case 'aft':case 'exterior':
    if(option==='aft'&&rig.linerExterior){
     const next=f.liners.links[rig.linerExterior]
     rig.setLinerAngle(f,'exterior',next)
     hud.toast(B[next].name+' · Exterior view')
     break
    }
    rig.setLinerAngle(f,rig.linerAngle===option?'forward':option)
    break
  }
  this.update(true)
  hud.update(true)
 }
 private beacon(port:PortId){
  const {hud,f}=this.controls,cam=hud.view.rig.camera
  const rel=linerFrame(port,f.time).p.sub(f.s.p).sub(cam.position)
  const length=rel.length()
  rel.applyQuaternion(cam.quaternion.clone().invert())
  const w=innerWidth,h=innerHeight,half=h*.5/Math.tan(cam.fov*.5*RAD)
  const insetX=Math.max(0,w*.5-113)
  const insetY=Math.max(25,h*.5-(h<520?108:w<761?204:171))
  const k=half/Math.max(1,Math.abs(rel.z))
  let x=rel.x*k,y=-rel.y*k
  if(rel.z>=0&&Math.hypot(x,y)<.1)y=1
  const t=Math.max(Math.abs(x)/insetX,Math.abs(y)/insetY)
  const edge=t>1||rel.z>=0
  if(edge){x/=t;y/=t}
  this.marker.classList.toggle('edge',edge)
  this.marker.style.left=(w*.5+x)+'px'
  const shift=edge?0:y>0?-43:43
  this.marker.style.top=(h*.5+y+shift)+'px'
  this.marker.style.setProperty('--pin',-shift+'px')
  this.marker.style.setProperty('--bearing',Math.atan2(x,-y)+'rad')
  labels('range',dist(length)+' · '+B[f.liners.links[port]].name)
 }
 update(force=false){
  const {f,hud}=this.controls
  const {liners,s}=f,pilot=liners.pilot,local=this.local()
  const tracked=!!local&&liners.focus===local&&!f.jump&&!s.destroyed&&!f.plunge
  if(!tracked&&!this.active&&this.marker.hidden)return
  const frame=tracked&&!pilot?linerFrame(local,f.time):undefined
  const position=frame&&toBore(frame,s.p)
  const nearby=!f.guidance&&!!position&&Math.abs(position.z)<=approachZ+4800&&Math.hypot(position.x,position.y)<=clearRadius-linerClearance(s)-80
  const active=tracked&&(!!pilot||nearby)
  if(active!==this.active){
   this.active=active
   this.console.hidden=!active
   document.body.classList.toggle('hx-inflight',active)
   force=true
  }
  const cue=tracked&&!active&&f.guidance?.rendezvous?.leg!=='close'&&!hud.map&&!hud.clean&&!hud.showData&&!hud.view.rig.weather
  if(this.marker.hidden===cue){
   this.marker.hidden=!cue
   document.body.classList.toggle('hx-tracking',cue)
  }
  if(!active&&!cue)return
  const now=performance.now()
  if(!force&&now<this.next)return
  this.next=now+(active?46:20)
  if(cue&&local)this.beacon(local)
  if(!active||!local)return
  const rig=hud.view.rig,arrival=liners.arrived===local
  const from=pilot?.from??(arrival?liners.links[local]:local),to=pilot?.to??(arrival?local:liners.links[local])
  const route=from+'/'+to
  if(this.console.dataset.route!==route){
   this.console.dataset.route=route
   labels('from',B[from].name);labels('to',B[to].name)
   this.console.classList.toggle('hx-long',Math.max(B[from].name.length,B[to].name.length)>9)
   this.console.querySelector('.hx-path')!.setAttribute('aria-label','Change Heighliner route from '+B[from].name+' to '+B[to].name)
   $<HTMLImageElement>('#hx-depart').src=import.meta.env.BASE_URL+'thumbs/'+from+'.webp'
   $<HTMLImageElement>('#hx-arrive').src=import.meta.env.BASE_URL+'thumbs/'+to+'.webp'
  }
  const percent=pilot?.progress??(arrival?1:0)
  this.console.style.setProperty('--hx-progress',(100*clamp(percent)).toFixed(2)+'%')
  const underway=pilot&&(pilot.velocity.length()>.3||s.throttle>.01||pilot.auto)
  let stage=pilot?.stage??(arrival?B[local].name+' orbit':'Near entrance')
  if(f.paused)stage='Paused'
  else if(pilot?.edge)stage='Clearance limit'
  else if(pilot&&!underway)stage=this.pointer.matches?'Hold Thrust to fly':aim
  else if(pilot&&Math.abs(pilot.p.z)<1000)stage='Crossing link'
  labels('progress',stage)
  const speed=pilot?fmt(Math.abs(pilot.speed)<5?0:pilot.speed/1000,2)+' km/s':''
  const range=pilot?dist(Math.max(0,approachZ+pilot.p.z))+' left':dist(Math.abs(Math.abs(position?.z??approachZ)-halfBore))+' from rim'
  labels('motion',speed?speed+'  ·  '+range:range)
  const auto=!!pilot?.auto
  labels('helm-text',auto?'Take control':pilot?'Autopilot':arrival?'Fly back':'Fly through')
  $('#hx-guide').setAttribute('aria-pressed',String(auto))
  $('#hx-reverse').hidden=!pilot||pilot.progress<.004
  const land=$('#hx-land'),offer=this.landing(local)
  land.hidden=!offer
  this.console.classList.toggle('hx-arrival',arrival&&!!offer)
  if(offer){
   land.dataset.action=offer.action
   land.setAttribute('aria-label',offer.label)
   land.title=offer.title
  }
  const aft=rig.linerAngle==='aft',outside=rig.linerAngle==='exterior'
  for(const [id,on,name] of [['aft',aft,outside?'Other end':'Look back'],['outside',outside,'Exterior'],['cockpit',rig.first,'Cockpit']] as const){
   const el=$('#hx-'+id),label=on?'Chase view':name
   labels(id==='outside'?'view-text':id+'-text',label)
   el.setAttribute('aria-label',label)
   el.setAttribute('aria-pressed',String(on))
   el.title=label
  }
 }
}
