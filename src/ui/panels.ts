import {boardLink,boarding,boardingOptions,type HeldPlan} from './boarding'
import {roam,roamShortcut,recover,pinButton,relaunchButton,type Neighbors} from './roam'
import {RoamBook} from '../expedition/roam'
import {driveControls} from './drive'
import {installPanel,watchInstall} from './install'
import {sandLoss} from '../imperium/hunt'
import {isImperial,imperialIds} from '../imperium/orbits'
import {canLandVehicle,isDuneVehicle,isCarrier,carrierName,vacuumHull,hasDedicatedDrive} from '../sim/vehicles'
import {availableDestination} from '../sim/world'
import {carrierControls,vehiclePicker,hangar} from './fleet'
import {VehicleId} from '../sim/vehicles'
import {vehicleClearance,parkingAltitude} from '../sim/carrier'
import {flightPicks} from './flight-picks'
import {Atlas,worldPicker,lookup,characteristics} from './catalog'
import {bindSurvey} from './survey-profile'
import {candidate,otherGiant} from '../sim/survey'
import {solar,isAdded} from '../sim/solar'
import {Flight,vehicleForScenario,Scenario,playbackRates,sondes} from '../sim/flight'
import {HoleId,Plunge} from '../sim/plunge'
import {interval,pace,periodLabel} from './horizon'
import {isGiant,Id,Key,B,ids,destinations,exotic,canLand,isHole,isMassiveHole,isFrontier,isCompact,luminous,regionOf,regions,systems,limits,catalog,orbitHeight,farVector,fictionalLink,compactGM} from '../sim/world'
import type {Propulsion,Course} from '../sim/flight'
import {defaultMethod,networkPort,routeConstraint} from '../sim/propulsion'
import {warpLevel} from '../sim/warp-pilot'
import {propulsionPicker,travelDetails} from './power-plan'
import {gateMission} from '../sim/liner-approach'
import {isPort,type PortId} from '../sim/heighliner'
import {gateJourney,gateShortcut,gatePlan} from './gate-plan'
import {Mission} from '../sim/guidance'
import {Attitude,rates} from '../sim/ship'
import {RAD} from '../sim/math'
import {CameraMode,weatherBodies,windRates} from '../view/rig'
import {polarTarget,poles} from '../expedition/optics/polar'
import {smallDevice} from '../view/assets'
import {icon as i,iconBtn,Icon,$,esc,fmt,dist,elapsed} from './icons'
import {Hud,modeNames,telemetry} from './hud'
import {Computer} from './computer'
import {Sound} from './sound'
import {thumb} from './layout'
import {Clocks} from './clocks'
import {EntryPlot} from './entry-plot'

export type Panel='boarding'|'roam'|'hangar'|'clocks'|'atlas'|'scenario'|'time'|'route'|'settings'|'help'|'science'|'camera'|'computer'|'attitude'|'ended'|'log'|'craft'|'record'|'horizon'|'fall-info'
export const titles:Record<Panel,string>={
 boarding:'Change ship',roam:'Free roam',hangar:'Vehicle hangar',clocks:'Compare clocks',horizon:'Enter the event horizon','fall-info':'Free-fall observer',
 atlas:'Star atlas',scenario:'Start a flight',time:'Simulation speed',route:'Autopilot',settings:'Settings',help:'Flight controls',science:'Flight model',camera:'Camera',computer:'Flight computer',attitude:'Attitude control',ended:'Flight ended',log:'Flight log',craft:'Spacecraft',record:'Entry data'
}
const icons:Record<Panel,Icon>={boarding:'Rocket',roam:'Compass',hangar:'Rocket',clocks:'Timer',atlas:'Telescope',scenario:'Globe',time:'Timer',route:'Navigation',settings:'Settings',help:'Keyboard',science:'BookText',camera:'Camera',computer:'AudioLines',attitude:'Crosshair',ended:'Radio',log:'BookOpen',craft:'Plane',record:'Activity',horizon:'Orbit','fall-info':'Info'}
const scenarios:[Scenario,Id,string,string][]=[
 ['earth','earth','Earth orbit','420 km · Lunar departure'],
 ['io','io','Io orbit','130 km · Jupiter system'],
 ['moon','moon','Lunar orbit','100 km · Landing practice'],
 ['jupiter','jupiter','Jupiter orbit','144,000 km · Io and Europa shadows'],
 ['earth-entry','earth','Earth entry','122 km · Low orbit return'],
 ['jupiter-entry','jupiter','Jupiter entry','1,029 km · Galileo approach']
]
export const isPanel=(a:string):a is Panel=>Object.hasOwn(titles,a)
const attHelp:Record<Attitude,string>={
 hold:'Damp rotation and hold inertial attitude',free:'Coast with rotational inertia',
 prograde:'Point along the flight path',retrograde:'Point against the flight path',
 radial:'Point away from the primary',nadir:'Point toward the primary',
 normal:'Point along orbital angular momentum',antinormal:'Face the opposite orbital pole',target:'Track the selected body'
}
const cams:[CameraMode,string,Icon,string][]=[
 ['chase','Chase','Camera','Follow the spacecraft from outside'],
 ['cockpit','Cockpit','Scan','Pitch ladder, heading and flight path'],
 ['orbit','Free camera','Move','Orbit the ship independently of attitude'],
 ['target','Target view','Telescope','Track the selected body and zoom in']
]
const act=(k:string,label:string,ic:Icon,variant='secondary')=>`<button class="${variant}" data-action="${k}">${i(ic,17)}${label}</button>`
const row=(k:string,label:string,desc:string,ic:Icon|Id,selected=false)=>`<button class="option ${selected?'selected':''}" data-action="${k}">
${availableDestination(ic as Id)?'<img alt="" src="'+thumb(ic as Id)+'">':i(ic as Icon,19)}
<span>${label}${desc?'<small>'+desc+'</small>':''}</span>${i(selected?'Check':'ChevronRight',16)}</button>`
const reference=(file:string,label:string,desc:string,icon:Icon)=>`<a class="option" target="_blank" rel="noopener" href="${import.meta.env.BASE_URL}${file}">
${i(icon,19)}<span>${label}<small>${desc}</small></span>${i('ArrowUpRight',16)}</a>`
const switcher=(action:string,name:string,on:boolean)=>`<button class="switch" role="switch" aria-checked="${on}" data-action="${action}">${name}<span></span></button>`
const stormLink=(id:Id)=>row('storm/'+id,'Storm descent','New flight under parachute at 1 bar','Cloud')
const info=(name:string,text:string)=>'<div class="read"><small>'+name+'</small><span>'+text+'</span></div>'
const paragraph=(s:string)=>'<p class="note">'+s+'</p>'
function group(name:string){return '<div class="eyebrow">'+name+'</div>'}
function bodyInfo(id:Id){
 if(isAdded(id))return solar[id].description
 if(exotic(id))return catalog[id].description
 return ({earth:'Oceans and a nitrogen–oxygen atmosphere. The return sequence controls drag, parachutes and the final burn.',
 moon:'Airless rock and regolith. A powered descent cancels orbital speed before touchdown.',
 jupiter:'A hydrogen–helium atmosphere with no solid landing site. Entry is a one-way descent.',
 io:'Sulfur plains and active volcanic vents. Its thin exosphere provides negligible braking.',
 europa:'Fractured water ice. Use engines throughout descent and watch your speed near the surface.',
 ganymede:'The largest moon in the Solar System, with bright icy grooves and dark older terrain.',
 callisto:'Ancient, densely cratered ice and rock in the outer Galilean system.'})[id]
}
export class Panels{
 readonly clocks=new Clocks()
 readonly book=new RoamBook()
 nearby:Neighbors='nearby'
 transferShip:VehicleId='asterion'
 retained?:HeldPlan
 resumeOrder(plan:HeldPlan){
  const c=plan.course
  this.show('route',c.target)
  this.maneuver=gateMission(c.mode)?'heighliner':hasDedicatedDrive(this.f.s.vehicle)?'orbit':c.mode
  this.method=c.propulsion;this.fuelStop=!!c.refuel;this.gateExit=plan.exit;this.inc=c.inc;this.fieldLevel=c.fieldLevel??warpLevel(this.f.s)
  this.km=Math.max(vehicleClearance(c.target,this.f.s.vehicle)/1000,c.km)
  this.paint()
 }
 mission=()=>false
 name?:Panel
 previewCapsule=false
 previewVehicle:VehicleId='pl01'
 private probeChoice=''
 private filterText=''
 plot?:EntryPlot
 destination:Id='moon'
 hole:HoleId='quasar'
 maneuver:Mission='orbit'
 gateExit?:PortId
 method?:Propulsion
 fieldLevel=8
 fuelStop=false
 inc?:number
 course():Course{
  const {f}=this,target=this.destination,local=f.s.primary===target
  const mode=f.s.onGround&&local&&!gateMission(this.maneuver)?'launch':this.maneuver
  const propulsion=mode==='launch'?'conventional':this.method??defaultMethod(f,target,mode)
  const inc=mode==='orbit'&&propulsion!=='heighliner'&&(local||propulsion!=='conventional')?this.inc:undefined
  const km=mode==='orbit'||mode==='transfer'?this.km:parkingAltitude(target,f.s.vehicle)/1000
  return {target,mode,km,inc,propulsion,refuel:propulsion==='heighliner'&&!this.mission()&&this.fuelStop||undefined,vehicle:f.s.vehicle,fieldLevel:propulsion==='warp'?this.fieldLevel:undefined}
 }
 setMethod(method:Propulsion){
  this.method=method
  if(gateMission(this.maneuver))this.maneuver=method==='jump'?'gate-jump':'heighliner'
  else if(this.maneuver==='transfer'||this.maneuver==='return')this.maneuver='orbit'
  this.paint()
 }
 km=100
 focus?:HTMLElement
 element=$('#panel')
 previous?:Panel
 constructor(public hud:Hud,public computer:Computer,public sound:Sound){
  this.computer.changed=()=>this.refreshChat()
  this.computer.access.onChange=()=>{
   if(this.name==='settings')this.paint()
   else this.refreshChat()
  }
  watchInstall()
 }
 get f(){return this.hud.f}
 private photography(){
  const o=this.hud.view.optics
  const choices=[['auto','Automatic'],['ultra','Native WebGPU'],['cinema','Cinema · WebGL 2'],['standard','Direct WebGL 2']]
  const controls=!o.capable?info('Flight optics','Direct WebGL 2'):
   '<label class="setting">Flight optics<select id="optics">'+choices.map(([v,label])=>
   '<option value="'+v+'" '+(v===o.mode?'selected':'')+(v==='ultra'&&!navigator.gpu?' disabled':'')+'>'+label+'</option>').join('')+'</select></label>'+
   '<details id="optical-meter" '+(o.mode==='standard'?'hidden':'')+'><summary>Exposure & glare <span id="optical-status">'+o.status+'</span></summary>'+
   switcher('metering','Adaptive exposure',o.metering)+
   '<label class="setting">Exposure bias<select id="exposure">'+Array.from({length:9},(_,i)=>{
    const ev=(i-4)/2
    return '<option value="'+ev+'" '+(o.ev===ev?'selected':'')+'>'+(ev>0?'+':'')+ev+' EV</option>'
   }).join('')+'</select></label>'+switcher('glow','Highlight glow',o.glow)+
   paragraph('Automatic uses WebGPU on supported hardware. Cinema uses HDR lighting in WebGL 2. You can switch renderers during flight.')+'</details>'
  return controls+'<details id="graphics-stats"><summary>Graphics performance</summary>'+
    '<div class="read"><small>Renderer</small><span id="render-api">—</span></div>'+
    '<div class="read"><small>Image size</small><span id="render-size">—</span></div>'+
    '<div class="read"><small>Frame rate</small><span id="render-fps">—</span></div>'+
    '<div class="read" id="render-time-row" hidden><small>GPU time</small><span id="render-time">—</span></div>'+
    paragraph('Readings reflect this device and view. Frame rate counts rendered flight frames. GPU time measures a sampled frame when the browser supports timing.')+'</details>'
 }
 private lightning(){
  const sky=this.hud.view.sky
  return sky.reduceFlashes.matches?info('Lightning flashes','Off · Reduced motion'):switcher('lightning','Lightning flashes',sky.lightning)
 }
 get altUnit(){return isMassiveHole(this.destination)?B[this.destination].r/1000:1}
 altitude(value:number){return (value-(isMassiveHole(this.destination)?1:0))*this.altUnit}
 private cloudSpeed(){
  const rate=this.hud.view.sky.weatherRate
  return '<label class="setting">Cloud motion<select id="cloud-motion">'+windRates.slice(0,4).map(n=>
   '<option value="'+n+'" '+(n===rate?'selected':'')+'>'+(n===1?'Simulation time':fmt(n)+'× time-lapse')+'</option>').join('')+'</select></label>'
 }
 private lensInfo(){
  const {f,hud}=this,rig=hud.view.rig
  if(f.jump||rig.mode!=='chase'||!isCompact(f.d.id))return ''
  const {fov,aspect}=rig.camera
  const horizontal=2*Math.atan(Math.tan(.5*fov*RAD)*aspect)/RAD
  const angle=(a:number)=>fmt(a,a<1?3:1)+'°'
  return info('Field of view',angle(horizontal)+' × '+angle(fov))+
   paragraph('Chase turns to follow '+f.d.b.name+'. With a narrow field of view, even a slow turn sweeps stars across the screen. Free camera holds a fixed direction.')
 }
 private weatherViews(){
  const list=weatherBodies(this.f),rig=this.hud.view.rig
  if(!list.length)return ''
  if(this.f.ap||this.f.s.throttle||this.f.s.destroyed)return paragraph('Weather cameras are available while coasting with autopilot off.')
  return group('Weather cameras')+list.map(id=>row('weather/'+id,B[id].name,
   candidate(id)?'Illustrative ocean, ice and storm clouds':otherGiant(id)?'Illustrative bands and convection':id==='saturn'?'Zonal winds and the polar hexagon':id==='uranus'?'Methane haze and high ice clouds':id==='neptune'?'Dark vortices and high cirrus':id==='venus'?'Fast super-rotating cloud deck':id==='titan'?'Methane clouds and orange haze':id==='mars'?'Water ice clouds and suspended dust':id==='jupiter'?'Cloud belts and the Great Red Spot':id==='earth'?'Storms, jet streams and cirrus':id==='miller'?'Ocean squalls and storm fronts':id==='mann'?'Ice clouds and polar ridges':id==='edmunds'?'Dust and high clouds over the desert':'Cloud bands under two suns',id,rig.weather&&rig.weatherId===id)).join('')+
   paragraph('Drag the globe and pinch or scroll to zoom. Tap the wind speed to cycle the time-lapse. Your ship keeps flying at the selected simulation speed.')+
   (list.some(polarTarget)?group('Auroral cameras')+list.filter(polarTarget).map(id=>row('giant-aurora/'+id,B[id].name,
    poles[id].band+' · '+poles[id].title,id,rig.weather&&rig.polar?.id===id)).join('')+
    paragraph('False-color emission over a dim daylight globe. Switch north and south to compare poles. At Jupiter tap Moons to locate each moon’s magnetic footprint. The time-lapse advances a separate orbit calculation.'):'')
 }
 readonly catalog=new Atlas()
 private atlas(){
  return act('beyond','Intergalactic atlas','Waypoints','secondary expand beyond-entry')+this.catalog.html(this.f.s.primary)+
   paragraph('Choose a system or world to plan a jump with your current ship. Starting a new flight gives you a full tank.')+act('scenario','Start a flight','RotateCcw','secondary expand')
 }
 get open(){return !!this.name}
 private focusInside(target?:HTMLElement){
  if(!target)target=this.element.querySelector<HTMLButtonElement>('.panel-top [data-action="close"]')!
  target.focus({preventScroll:true})
  if(!target.closest('.panel-top'))target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
 }
 // Panel controls change with voice state, vehicle, open details and
 // screen size. Resolve the visible order at each keyboard traversal.
 tab(backward:boolean){
  const elements=Array.from(this.element.querySelectorAll<HTMLElement>('button,a[href],input,select,textarea,summary,[tabindex]'))
   .filter(el=>el.tabIndex>=0&&!el.matches(':disabled,details:not([open]) :not(summary)')&&!el.closest('[inert]')&&
    el.getClientRects().length&&getComputedStyle(el).visibility==='visible')
  if(!elements.length)return
  const index=elements.indexOf(document.activeElement as HTMLElement)
  const next=backward?(index<=0?elements.length-1:index-1):(index+1)%elements.length
  this.focusInside(elements[next])
 }
 private sizeWatch?:ResizeObserver
 private showHangar(){
  this.hud.view.hangar.attach($('#hangar-stage'),this.previewVehicle,this.previewCapsule)
  // The launch controls stay still while a short screen scrolls the details.
  const details=$('.bay-details'),more=$<HTMLButtonElement>('.bay-specs')
  const layout=()=>{
   const left=details.scrollHeight-details.clientHeight
   more.hidden=left<3
   details.classList.toggle('more-below',left-details.scrollTop>3)
  }
  more.onclick=()=>{
   details.focus({preventScroll:true})
   details.scrollTo({top:details.scrollHeight,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  }
  details.onscroll=layout
  this.sizeWatch?.disconnect()
  this.sizeWatch=new ResizeObserver(layout)
  this.sizeWatch.observe(details)
  this.sizeWatch.observe($('.bay-stats'))
  layout()
 }
 private leaveHangar(){
  if(this.name!=='hangar')return
  this.sizeWatch?.disconnect();this.sizeWatch=undefined
  document.body.classList.remove('in-hangar')
  this.hud.view.hangar.close()
  this.sound.fadeCabin()
 }
 private rememberPicker(){
  if(this.name!=='scenario')return
  this.probeChoice=$<HTMLSelectElement>('#probe-picker')?.value??''
  this.filterText=$<HTMLInputElement>('#catalog-search')?.value??''
 }
 pickVehicle(id:VehicleId|'selene'){
  if(this.name!=='hangar'&&this.name!=='scenario')return
  if(this.previewVehicle===id&&!this.previewCapsule)return
  this.rememberPicker()
  this.previewCapsule=id==='selene'
  this.previewVehicle=id==='selene'?'pl01':id
  this.paint()
 }
 markPresets(){
  if(this.name!=='scenario')return
  for(const button of this.element.querySelectorAll<HTMLButtonElement>('#start-results [data-action^="start/"]')){
   const sc=button.dataset.action!.split('/')[1] as Id
   if(vehicleForScenario(sc,this.previewVehicle)!==this.previewVehicle){
    const desc=button.querySelector('span>span')
    if(desc)desc.textContent='Uses PL-01 · Carrier clearance too low'
   }
  }
 }
 refreshPod(){
  for(const container of this.element.querySelectorAll<HTMLElement>('.pod-controls')){
   const panel=this.name==='route'
   const html=carrierControls(this.f,panel,this.hud.dockingMode)
   if(!html){container.remove();continue}
   const updated=document.createElement('template')
   updated.innerHTML=html
   const fresh=updated.content
   const nav=container.querySelector('.pod-nav')
   if(nav)nav.textContent=fresh.querySelector('.pod-nav')?.textContent||''
   if(container.outerHTML!==fresh.firstElementChild?.outerHTML)container.replaceWith(fresh)
  }
 }
 close(){
  this.leaveHangar()
  this.hud.planning.cancelPreview()
  $('#scrim').hidden=true
  this.element.hidden=true
  this.element.innerHTML='';this.name=undefined;this.plot=undefined
  this.focus?.focus({preventScroll:true});this.focus=undefined
 }
 toggle(name:Panel){this.name===name?this.close():this.show(name)}
 show(name:Panel,destination?:Id,gate?:{id:PortId,to?:PortId}){
  const active=document.activeElement
  if(!this.name)this.focus=active instanceof HTMLElement&&active.matches('button,a[href],input[type=range],[tabindex="0"]')?active:undefined
  const old=this.name
  if(name==='hangar'||name==='scenario'){
   if(old==='scenario')this.rememberPicker()
   else if(old!=='hangar'){
    this.probeChoice='';this.filterText=''
    this.previewVehicle=this.f.s.vehicle
    this.previewCapsule=this.f.seleneLander
   }
  }
  this.leaveHangar()
  if(name==='hangar'){
   document.body.classList.add('in-hangar')
   this.sound.fadeCabin()
  }
  this.previous=old;this.name=name
  if(name==='clocks')this.clocks.open(this.f)
  if(name==='roam')this.nearby='nearby'
  if(name==='boarding'){
   this.retained=old==='route'?{course:this.course(),exit:this.gateExit}:undefined
   const offered=boardingOptions(this.f,this.retained)
   this.transferShip=offered[0]??'pl01'
  }
  if(name==='horizon'){
   const target=destination??this.f.d.id
   this.hole=isHole(target)?target:'quasar'
  }
  if(name==='route'){
   this.method=undefined;this.fuelStop=false;this.fieldLevel=warpLevel(this.f.s);this.inc=undefined
   this.destination=destination||this.f.target
   const station=gate?.id??(!destination?this.f.gateTarget:undefined)
   this.gateExit=station&&gate?.to&&station!==gate.to?gate.to:undefined
   this.km=parkingAltitude(this.destination,this.f.s.vehicle)/1000;this.maneuver=station?'heighliner':'orbit'
  }
  if(name==='ended')this.computer.cancel()
  $('#scrim').hidden=false
  this.element.hidden=false
  this.element.dataset.kind=name
  const title=name==='time'&&this.f.falling?'Playback speed':name==='fall-info'&&this.f.tesseract?'Inside the tesseract':titles[name]
  this.element.setAttribute('aria-label',title)
  const voice=this.computer.active
  const stop=name==='computer'?'':`<button id="panel-stop" class="voice-exit${voice?' live':''}" data-action="talk" aria-label="Stop voice mode" aria-pressed="${voice}">${i('Mic',14)} Stop</button>`
  const controls=name==='hangar'?`<span class="hangar-pause">${i('Pause',12)}Flight on hold</span><button class="tool" data-action="hangar-audio" title="Cabin sound" aria-label="Cabin sound" aria-pressed="${this.sound.enabled}">${i(this.sound.enabled?'Volume2':'VolumeX',18)}</button>`:''
  this.element.innerHTML=`<div class="panel-top">${i(icons[name],20)}<h2>${title}</h2>${stop}${controls}${iconBtn('close','X','Close','',20)}</div><div class="panel-body"></div>`
  this.paint()
  // Focus the first safe action without raising a phone's keyboard.
  this.focusInside()
  if(name==='computer'){
   this.refreshChat()
   if(!voice&&!matchMedia('(pointer:coarse)').matches)$<HTMLInputElement>('#chat-input').focus()
  }
  this.element.scrollTop=0
 }
 choose(id:Id){
  if(gateMission(this.maneuver))this.method=undefined
  this.gateExit=undefined;this.inc=undefined;this.fuelStop=false
  this.destination=id;this.km=parkingAltitude(id,this.f.s.vehicle)/1000;this.maneuver='orbit'
  this.paint()
 }
 refreshChat(){
  if(this.name!=='computer')return
  const log=$('#chat-log')
  log.innerHTML=this.computer.messages()
  log.scrollTop=log.scrollHeight
  const send=$<HTMLButtonElement>('#chat-send')
  const {active:voice,thinking,useLuna,access}=this.computer
  const mic=$<HTMLButtonElement>('#chat-mic'),input=$<HTMLInputElement>('#chat-input')
  const local=$<HTMLButtonElement>('#chat-local'),luna=$<HTMLButtonElement>('#chat-luna')
  local.disabled=luna.disabled=voice
  local.setAttribute('aria-pressed',String(!useLuna))
  luna.setAttribute('aria-pressed',String(useLuna))
  $('#chat-key-state').textContent=access.valid?'Key ready':access.configured?'Unlock key':'Add key'
  mic.disabled=thinking
  input.disabled=send.disabled=voice||thinking
  for(const chip of this.element.querySelectorAll<HTMLButtonElement>('#quick-commands button,#flight-examples button'))chip.disabled=voice||thinking
  input.placeholder=voice?'Voice mode is on':thinking?'Waiting for Luna…':useLuna?'Ask Luna…':'Give a command…'
  mic.classList.toggle('live',voice);mic.setAttribute('aria-pressed',String(voice));mic.setAttribute('aria-label',voice?'Stop voice mode':'Start voice mode')
  $('#chat-hint').textContent=voice?$('#talk-text').textContent+' · OpenAI audio':thinking?'Select Local to cancel.':useLuna?'Luna sends requests to OpenAI. API charges apply.':'Text stays on this device. Voice and Luna use your OpenAI key.'
 }
 private route(){
  const {f}=this,id=this.destination,b=B[id],distant=f.s.primary!==id,lim=limits(id)
  const mode=this.maneuver,air=b.atmos>0
  if(gateMission(mode)&&isPort(id))return gatePlan(f,id,mode,this.gateExit??f.liners.links[id],this.course(),this.mission())
  const imperial=isImperial(id)&&isDuneVehicle(f.s.vehicle)
  const metricLabel=isMassiveHole(id)?'Orbit radius':isHole(id)?'Above horizon':this.course().propulsion==='conventional'&&distant&&id==='jupiter'?'Periapsis altitude':'Orbit altitude'
  const unit=this.altUnit,add=isMassiveHole(id)?1:0
  const targetValue=unit===1?this.km:Math.round((this.km/unit+add)*1e5)/1e5
  const heavy=isCarrier(f.s.vehicle),upper=f.s.vehicle==='starship',giantRestricted=upper&&isGiant(id)
  const min=unit===1?Math.max(lim.min,vehicleClearance(id,f.s.vehicle)/1000):Math.round(lim.min/unit+add)
  const max=unit===1?lim.max:Math.round(lim.max/unit+add)
  const option=(op:Mission,str:string,ic:Icon)=>`<button class="${mode===op?'selected':''}" data-action="maneuver/${op}">${i(ic,16)}${str}</button>`
  const tooLarge=vacuumHull(f.s.vehicle)&&vehicleForScenario(id,f.s.vehicle)!==f.s.vehicle
  const course=this.course(),method=course.propulsion
  const ship=f.s.onGround&&(!distant||f.s.primary==='earth')
  const note=f.d.id==='earth'?'Earth recovery complete. Service the vehicle to fly again.':'Launch to local orbit, or choose another world above to include liftoff in your route.'
  const exit=method==='heighliner'&&!this.mission()&&!routeConstraint(f,course)?networkPort(id):undefined
  const metric=mode==='orbit'&&method!=='heighliner'
  const {engage,description}=travelDetails(f,course)
  return `
    <div class="route-pick">${worldPicker(id)}</div>
    <div class="destination">
      <img src="${thumb(id)}" alt=""><div><h3>${b.name}</h3><span>${distant?(fictionalLink(id,f.d.id)?'Fictional system':dist(f.s.relative(f.e,id).length())+' away'):'Current primary'} · ${isCompact(id)||luminous(id)?(id==='gargantua'?'100 million':id==='quasar'?fmt(b.mu/compactGM/1e9,2)+' billion':fmt(b.mu/compactGM,id==='k16a'||id==='k16dwarf'?3:1))+' M☉':fmt(b.mu/(b.r*b.r),2)+' m/s²'}</span></div>
      <button class="target-only" data-action="select" aria-label="Select target only" title="Select target only">${i('Crosshair',16)} Target</button>${pinButton(this.book,id)}
    </div>
    ${method==='heighliner'&&!ship?gateJourney(f,course):gateShortcut(f,id)}

    ${tooLarge?paragraph('This orbit is too small for '+f.s.spec.name+'. '+(heavy?'Deploy your PL-01 in a stable orbit, then jump here in the lander.':'Choose an orbit with more clearance.'))+carrierControls(f,true):''}
    ${!canLand(id)&&!air&&!luminous(id)&&!isCompact(id)?paragraph('Guided landing exceeds this vehicle’s maneuvering budget.') :''}
    ${tooLarge?'':ship?paragraph(note)+(f.d.id==='earth'?(relaunchButton(f)||act('scenario','Start a new flight','Orbit','primary expand')):'<div id="forecast" aria-live="polite"></div>'+act('launch','Launch into orbit','ArrowUpFromLine','primary expand')):`
    ${propulsionPicker(f,course)}
    <div class="maneuvers">${option('orbit','Orbit','Orbit')}${isHole(id)?act('horizon/'+id,'Enter horizon','ArrowDownToLine',''):!canLandVehicle(f.s.vehicle,air)||giantRestricted?'':imperial||isFrontier(id)?option('land',id==='miller'?'Splash down':'Land','ArrowDownToLine'):air?option('entry',isGiant(id)||id==='earth'?'Entry':'Entry & landing','Flame'):canLand(id)?option('land','Land','ArrowDownToLine'):''}</div>
    ${id==='moon'&&canLandVehicle(f.s.vehicle)&&!f.s.descent&&!f.s.onGround?act('land-selene',f.d.id==='moon'?'Land at Selene · Pad 10B':'Jump & land at Selene · 10B','ArrowDownToLine','secondary expand'):''}
    ${metric?`<div class="${distant&&method==='conventional'?'alt-only':'orbit-fields'}"><label class="orbit-height"><span>${metricLabel}</span>
      <div><input id="altitude" type="number" inputmode="decimal" min="${min}" max="${max}" step="any" value="${targetValue}" aria-label="${isMassiveHole(id)?'Orbit radius in Schwarzschild radii':'Orbit altitude in kilometers'}"><em>${isMassiveHole(id)?'Rₛ':'km'}</em></div></label>
      ${method!=='conventional'||!distant?'<label class="orbit-height"><span>Inclination</span><div><input id="inclination" type="number" inputmode="decimal" min="0" max="180" step="any" placeholder="Auto" value="'+(this.inc??'')+'" aria-label="Inclination in degrees"><em>°</em></div></label>':''}</div>`:''}
    ${exit?switcher('fuel-stop','Refuel at '+esc(B[exit].name)+' exit',this.fuelStop):''}
    ${!this.mission()&&method==='warp'&&!hasDedicatedDrive(f.s.vehicle)?boardLink(f,true):''}
    <div class="route-footer">
     <div id="forecast" aria-live="polite"></div>
     <div class="execute">${act('engage',engage,'Navigation','primary expand')}</div>
    </div>
    ${description}
    ${heavy||f.carrier?carrierControls(f,true):''}
    ${!heavy&&!canLandVehicle(f.s.vehicle,air)&&(air||canLand(id))?paragraph(f.s.spec.name+(canLandVehicle(f.s.vehicle)?' can land on airless bodies only.':' supports orbital operations only.')):''}
    ${giantRestricted?paragraph('Starship cannot survive a deep sounding. Start a PL-01 descent under parachute to explore this atmosphere.'):''}
    ${(mode==='entry'||giantRestricted)&&isGiant(id)?stormLink(id):''}
    `}
    <details class="course-info" id="course-info"><summary>About ${b.name}</summary>${characteristics(id)}${paragraph(bodyInfo(id))}</details>
    ${f.ap?act('abort','Disengage autopilot','X','danger expand'):!ship&&!f.s.onGround&&!distant&&!f.s.destroyed&&!isCompact(id)&&!luminous(id)?row('burn','Plan a burn','Choose direction, ignition and Δv','Flame'):''}
  `
 }
 viewModel(){
  const {name,f,hud}=this
  if(name==='hangar')return hangar(f,this.previewVehicle,this.previewCapsule)
  const fall=f.falling
  if(fall){
   if(name==='time')return '<div class="tempo-grid playback-rates">'+playbackRates.map(r=>
    '<button data-action="playback/'+r+'" class="secondary '+(f.playback===r?'selected':'')+'">'+pace(r)+'</button>').join('')+'</div>'+
    paragraph(f.tesseract?'Change the speed of the projection. Slide 4D rotation to freeze a moment, then press Play to continue.':'Playback changes the viewing pace. The observer’s clock follows the free-fall trajectory. The white tick marks the horizon.')+
    (fall.id==='gargantua'&&!f.jump&&!f.tesseract?act('skip-tesseract','Skip to tesseract','ChevronsUp','secondary expand'):'')
   if(f.tesseract&&['fall-info','craft','attitude'].includes(name||''))return paragraph('You’re viewing a fictional continuation of the descent. The flight model stopped at '+fall.endRs+' Rₛ, after the hull failed. The final readings are frozen.')+
    paragraph('This is a three-dimensional projection of a four-dimensional cube. Its 16 corners are joined by 32 edges. As you turn the fourth axis, the inner and outer cubes exchange places.')+
    paragraph('Choose a world to bring its image into the center. Select Inside or press C to pass between the light strands and see moments from four flights. Drag to look around. Pinch or scroll to zoom.')+
    paragraph('Move the 4D slider to hold any angle. Press Play to resume.')+
    info('Proper time to horizon',interval(fall.properTime+fall.toHorizon))+info('Inside horizon',interval(fall.toHorizon))+
    act('close','Back to the tesseract','ArrowLeft','primary expand')+
    act('computer','Flight computer','MessageSquare','secondary expand')+
    act('replay-fall','Replay descent','RotateCcw','secondary expand')+
    act('start/gargantua','Start in Gargantua orbit','Orbit','secondary expand')
   if(name==='camera'&&f.tesseract)return row('change-camera',f.tesseract.inside?'Outside':'Inside',f.tesseract.inside?'Orbit the projected cube':'Go between the light strands','Camera')+
    act('recenter','Recenter view','Scan','secondary expand')
   if(name==='camera')return (fall.hullLost?'':cams.slice(0,3).map(([m,label,ic,desc])=>row('view/'+m,label,m==='orbit'?'Unobstructed observer view':desc,ic,hud.view.rig.mode===m)).join(''))+
    paragraph('Drag to look around or use W, A, S and D. Pinch or scroll to zoom.')+act('recenter','Recenter view','Scan','secondary expand')
   if(name==='ended')return '<div class="report"><img src="'+thumb(fall.id)+'" alt=""><div><small>'+f.d.b.name+' · Inside the horizon</small><h3>End of free fall</h3></div></div>'+
    paragraph('The ship exceeded its tidal limit '+(fall.id==='cygnus'?'before':'after')+' the crossing. The virtual observer continued inward until the last modeled radius.')+
    info('Proper time to horizon',interval(fall.properTime+fall.toHorizon))+info('Inside horizon',interval(fall.toHorizon))+
    info('Last radius',fall.endRs+' Rₛ')+act('replay-fall','Replay descent','RotateCcw','primary expand')+
    act('start/'+fall.id,'Start in '+f.d.b.name+' orbit','Orbit','secondary expand')+act('scenario','Choose another flight','Globe','secondary expand')
   if(name==='fall-info'||name==='craft'||name==='attitude')return '<div id="observer-readings">'+telemetry(f)+'</div>'+
    paragraph('Rₛ is the radius of the event horizon. Time is measured along the falling observer’s path. The tidal reading shows the difference in acceleration across the length of your ship.')+
    paragraph('The hull breaks at a simulated 9 g difference. A virtual observer continues inward. Separation factors follow the relative motion of nearby particles released together. Panel cracks, elastic flex and tumbling are illustrative.')+
    paragraph('The model assumes radial free fall around a nonrotating black hole in vacuum. It omits disk collisions and radiation damage.')+
    act('computer','Flight computer','MessageSquare','secondary expand')+
    act('close','Return to free fall','ArrowLeft','primary expand')
  }
  switch(name){
   case 'horizon':{
    const p=new Plunge(this.hole,undefined,f.s.spec.length)
    return '<div class="horizon-plan"><small>One-way flight</small><strong>'+B[p.id].name+' · Radial free fall</strong>'+
     info('Jump insertion',p.startRs+' Rₛ')+info('Proper time to horizon',interval(p.toHorizon))+
     info('Inside horizon',interval(p.remaining-p.toHorizon))+'</div>'+
     paragraph('Jump onto an inward trajectory. After the jump connects, engines and the jump drive are unavailable. Start a new flight to leave this descent.')+
     paragraph(p.id==='cygnus'?'Tidal forces will tear the ship apart before the horizon. A virtual observer will continue through it.':'The ship will cross the horizon before the tidal forces tear it apart. A virtual observer follows the final stretch.')+
     (p.id==='gargantua'?paragraph('The crossing uses a nonrotating approximation. Cinematic light trails lead into an interactive tesseract after the last modeled radius. This ending is fictional.'):'')+
     paragraph('Free fall lasts 52 seconds at normal playback. Drag to look around, zoom or pause at any time.'+(p.id==='gargantua'?' Open Playback speed during free fall to skip to the tesseract.':''))+
     act('begin-fall','Begin one-way descent','ArrowDownToLine','primary expand horizon-go')+act('close','Cancel','X','secondary expand')
   }
   case 'atlas':return this.atlas()
   case 'boarding':return boarding(f,this.transferShip,this.retained)
   case 'route':return this.route()
   case 'roam':return roam(f,this.book,this.nearby,this.mission())
   case 'camera':return (f.d.id==='mann'&&f.s.onGround?row('ice-sky','Frozen sky','Look up from the landing site · tap the eye to return','Cloud'):'')+
    (isFrontier(f.d.id)&&!f.jump?row('watch-disk','Look at Gargantua',
    f.d.n.dot(f.e.sunDir(f.d.id))<0&&f.d.alt<20000?'Now below the local horizon':f.d.alt<f.d.b.atmos?'Track the disk through the atmosphere':'Track the disk from your ship','gargantua',hud.view.rig.trackingDisk):'')+
    cams.map(([mode,label,ic,desc])=>row('view/'+mode,label,desc,ic,hud.view.rig.mode===mode&&!hud.view.rig.trackingDisk)).join('')+
    row('studio','Director','Moving cameras, replay and capture','Clapperboard')+this.lensInfo()+paragraph('Drag to look around. Scroll or pinch to zoom. Double-tap the view to recenter.')+
    this.weatherViews()+act('recenter','Recenter view','Scan','secondary expand')
   case 'attitude':return (smallDevice()||innerHeight<=520?switcher('translate','Use touch controls for translation',hud.translationMode):'')+group('Point the spacecraft')+Object.entries(modeNames).map(([m,v])=>row('lock/'+m,v,attHelp[m as Attitude],m==='target'?'Target':m==='free'?'Move':'Crosshair',m===f.s.control)).join('')+
    paragraph('Prograde and retrograde follow airspeed in an atmosphere, surface velocity near an airless landing and orbital velocity elsewhere.')+
    paragraph('Manual steering releases directional locks. A free spacecraft continues to rotate until you counter the motion.')
   case 'clocks':return this.clocks.html()
   case 'time':return (regionOf(f.d.id)==='gargantua'?row('clocks','Compare clocks','Local time, distant time and extreme spin','Timer'):'')+
    (isMassiveHole(f.d.id)&&!f.jump?row('watch-orbit',f.lap?'Stop time-lapse':'Watch one orbit',periodLabel(f.orbitPeriod)+' per orbit · '+interval(f.orbitPeriod/f.lapRate)+' of playback','Orbit',!!f.lap):'')+
    `<div class="tempo-grid">${rates.map(r=>`<button data-action="speed/${r}" class="secondary ${!f.lap&&(!f.autoTime&&f.rate===r||f.autoTime&&!f.ap&&r===1)?'selected':''}">${fmt(r)}×</button>`).join('')}</div>`+
    row('speed/auto','Automatic','Adapt speed to the current maneuver','Timer',f.autoTime)+paragraph('Flight time slows near the surface, in the atmosphere and during manual control. A dimensional jump always takes 3.45 seconds. Compact-object orbits also limit time acceleration.')+
    (weatherBodies(f).length?group('Atmosphere')+this.cloudSpeed()+(!f.ap&&!f.s.throttle?row('camera','Weather cameras','Watch clouds in daylight without speeding up flight','Cloud'):''):'')
   case 'scenario':return roamShortcut(f)+(!this.book.onCurrentFlight&&!this.mission()?recover(this.book):'')+vehiclePicker(f,this.previewVehicle,this.previewCapsule)+lookup(true)+'<div id="start-results"></div><div id="start-options">'+
    row('ascent','Launch Starship','Starbase, Texas · Pad to orbit','Rocket')+
    paragraph('Starting a flight replaces your current flight.')+flightPicks()+
    group('Storm descent · 1 bar · PL-01')+'<label class="setting">Atmosphere<select id="probe-picker">'+sondes((this.probeChoice||f.d.id) as Id).map(id=>'<option value="'+id+'" '+((this.probeChoice||f.d.id)===id?'selected':'')+'>'+B[id].name+'</option>').join('')+'</select></label>'+
    this.lightning()+act('probe','Start under parachute','Cloud','secondary expand storm-start')+
    group('Orbital flights')+scenarios.slice(0,4).map(([sc,id,label,desc])=>row('start/'+sc,label,desc,id,f.scenario===sc)).join('')+
    group('Entry simulations')+scenarios.slice(4).map(([sc,id,label,desc])=>row('start/'+sc,label,vehicleForScenario(sc,this.previewVehicle)!==this.previewVehicle?'Uses PL-01 · '+desc:sc==='earth-entry'&&this.previewVehicle==='starship'?'122 km · Belly entry and landing flip':desc,id,f.scenario===sc)).join('')+
    group('Featured destinations')+'<div class="outer-starts">'+(['saturn','neptune','trappiste','proximab','siriusb','betapic','kepler16b','cygnus','lich','quasar','betelgeuse','cancrie'] as const).map((id,j)=>{
      const hint=['Rings','Ice giant','Temperate candidate','Temperate candidate','White dwarf','Dust disk','Binary suns','Black hole','Pulsar','Quasar','Supergiant','Lava world'][j]
      return `<button data-action="start/${id}" class="outer-start"><img loading="lazy" src="${thumb(id)}" alt=""><span>${B[id].name}<small>${hint}</small></span></button>`
    }).join('')+'</div>'+
    group('Gargantua · Fictional system')+'<div class="outer-starts frontier-starts">'+systems.gargantua.members.map(id=>
     '<button data-action="start/'+id+'" class="outer-start"><img loading="lazy" src="'+thumb(id)+'" alt=""><span>'+B[id].name+'<small>'+
     (id==='miller'?'Tidal ocean':id==='mann'?'Ice world':id==='edmunds'?'Desert planet':'Black hole')+'</small></span></button>').join('')+'</div>'+
    act('reset','Restart current flight','RotateCcw','secondary expand')+'</div>'
   case 'ended':
    if(f.s.destroyed===sandLoss&&f.port?.hunt?.finished)return '<div class="report"><img src="'+import.meta.env.BASE_URL+'imperium/wormsign.webp" alt="">'+
     '<div><small>'+f.d.b.name+' · '+esc(f.s.spec.name)+'</small><h3>'+sandLoss+'</h3></div></div>'+
     paragraph('The worm followed vibrations through the sand. Pause between steps, use a marked landing pad or lift off before the ground gives way.')+
     act('sand-return','Return to a quiet landing','Footprints','primary expand')+
     act('sand-return/call','Replay the encounter','RotateCcw','secondary expand')+
     recover(this.book)+act('scenario','Start another flight','Orbit','secondary expand')
    return `<div class="report"><img src="${thumb(f.d.id==='sun'?'earth':f.d.id)}" alt="">
    <div><small>${f.d.b.name} · ${elapsed(f.elapsed)}</small><h3>${esc(f.s.destroyed)}</h3></div></div>`+
    paragraph(isGiant(f.d.id)&&f.d.air.pressure>=1e8?'The atmosphere continues to thicken below the cloud tops. This vehicle cannot withstand deeper pressures.':'Try another approach or select a new starting orbit.')+
    info('Peak load',fmt(f.s.peakG,1)+' g')+info('Peak heating',fmt(f.s.peakHeat/1e6,2)+' MW/m²')+
    info(isGiant(f.d.id)?f.d.alt<0?'Depth below 1 bar':'Altitude above 1 bar':'Altitude',dist(isGiant(f.d.id)?Math.abs(f.d.alt):f.d.alt))+info('Pressure',fmt(f.d.air.pressure/100000,2)+' bar')+
    (f.record.count?act('record','Review entry data','Activity','secondary expand'):'')+
    (isGiant(f.d.id)&&f.d.air.pressure<1e8?stormLink(f.d.id):'')+
    recover(this.book)+act('reset','Restart flight','RotateCcw','primary expand')+act('scenario','Select starting orbit','Orbit','secondary expand')
   case 'settings':return installPanel()+
    row('voice-account','OpenAI API key',this.computer.access.valid?'Ready for voice and Luna · Manage key':this.computer.access.configured?'Locked · Unlock for voice and Luna':'Optional · Enable voice and Luna','Shield')+
    group('Flight')+roamShortcut(f)+row('expedition','Expedition','Galaxy, surface, crew and journal','Compass')+row('hangar','Vehicle hangar',f.s.spec.name+' · Inspect or change vehicle','Rocket')+row('scenario','Starting orbit','Start or restart a simulation','Orbit')+
    row('craft','Spacecraft',isCarrier(f.s.vehicle)||f.carrier?'Attitude and flight pod':f.s.vehicle==='starship'?'Attitude, landing gear and thermal tiles':f.s.vehicle==='pl01'?'Attitude, gear, heat shield and parachutes':'Attitude and vehicle systems','Plane')+row('camera','Camera',hud.view.rig.weather?'Weather · '+B[hud.view.rig.weatherId].name:cams.find(a=>a[0]===hud.view.rig.mode)![1],'Camera')+
    (f.record.count?row('record','Entry data','Heating, g-load and pressure history','Activity'):'')+
    row('log','Flight log','Events and telemetry','BookOpen')+
    group('Display & audio')+row('expedition/director','Director & music','Set up the camera and soundtrack','Clapperboard')+
    `<label class="setting">Graphics<select id="quality">${[['auto','Automatic'],['high','High'],['low','Performance']].map(([q,l])=>`<option value="${q}" ${hud.view.quality===q?'selected':''}>${l}</option>`).join('')}</select></label>`+
    this.photography()+this.cloudSpeed()+this.lightning()+switcher('tags','Target marker',hud.showTags)+switcher('sounds','Cabin sound',this.sound.enabled)+
    switcher('spatial','Spatial sound for headphones',this.sound.spatial)+switcher('voice','Spoken replies',this.sound.voice)+
    switcher('intercom','Radio filter for spoken replies',this.sound.intercom)+
    '<div class="inline">'+act('hud','Hide HUD','EyeOff')+act('full','Fullscreen','Maximize')+'</div>'+
    group('Reference')+row('help','Flight controls','','Keyboard')+
    reference('pilot-guide.pdf','Pilot guide','Illustrated flight manual · PDF','BookOpen')+
    reference('second-sun-guide.pdf','A second sun','Moon to Europa · Illustrated flight guide · PDF','Orbit')+
    reference('tour.html?lesson=heighliners','Heighliners','Earth to Saturn aboard Asterion · 20 seconds','PlayCircle')+
    reference('heighliners-chart.pdf','Heighliner flight chart','8 Solar routes and 240 fictional worlds · PDF','Orbit')+
    reference('tour.html?lesson=spacetime','Spacetime','Seven playable scenes · 20 seconds','PlayCircle')+
    reference('tour.html?lesson=beyond','Beyond','Eight intergalactic flights · 42 seconds','PlayCircle')+
    reference('tour.html?lesson=webgpu','Passage','Native WebGPU flight preview · 18 seconds','PlayCircle')+
    reference('tour.html?lesson=return','Coming home','40-second lesson · Fly a return to Earth','PlayCircle')+
    reference('tour.html','Expedition film','18 scenes with flight links','Clapperboard')+
    reference('preview.mp4','Flight preview','Video · 42 seconds','Play')+
    reference('fleet.mp4','Vehicle tour','Video · 30 seconds','Play')+
    reference('gargantua.mp4','Gargantua tour','Video · 26 seconds','Play')+
    reference('fall.mp4','Mann and the tesseract','Silent video · 27 seconds','Play')+
    row('science','Physics & data sources','','BookText')
   case 'record':return '<div id="entry-plot"></div>'+(f.s.destroyed?act('ended','Back to flight summary','ArrowLeft','secondary expand'):'')
   case 'log':return (f.record.count?row('record','Entry data','Inspect the descent or export a CSV','Activity'):'')+telemetry(f)+group('Recent events')+(f.events.map(n=>'<div class="event"><small>'+elapsed(n.time)+'</small>'+esc(n.text)+'</div>').join('')||paragraph('No events recorded yet.'))
   case 'craft':return group(f.s.spec.name+' · Vehicle systems')+(this.mission()?'':boardLink(f))+driveControls(f)+row('eva',f.s.vehicle==='galactica'?'Visit observation deck':'Open airlock','Suit up for an excursion','Footprints')+row('expedition/crew','Crew systems','Manage resources and repair damage','HeartPulse')+carrierControls(f,false,hud.dockingMode)+row('attitude','Attitude control',f.ap?'Under autopilot':modeNames[f.s.control],'Crosshair')+
    (f.s.vehicle==='aurora'?info('Sublight drive','Hydrogen fusion torch')+info('Drive heat',fmt(100*f.s.driveHeat,0)+'%')+
     paragraph('Radiators cool the drive while coasting. Sustained high thrust heats the coolant and automatically limits engine output.'):
     f.s.vehicle==='galactica'?paragraph('The carrier is designed for orbit. Galactica carries a Viper and a PL-01. Aurora carries a PL-01.'):
     f.s.vehicle==='viper'?switcher('gear','Recovery skids',f.s.gearDown)+paragraph('Rotation and velocity are independent. Release thrust to coast. Use Free rotation to tumble, then Hold to damp rotation with the jets. Recovery assist operates near Galactica with throttle at zero.'):
     f.s.vehicle==='lyra'?info('Sublight drive','Magnetic plasma nozzle')+paragraph('The field sails deploy during dimensional jumps. Keep Lyra above the atmosphere.'):
     !canLandVehicle(f.s.vehicle,!!f.d.b.atmos)?paragraph(canLandVehicle(f.s.vehicle)?'Land on airless worlds only.':'This spacecraft is configured for orbital operations.'):
     f.s.descent?paragraph('Ascent stage. The landing gear stayed on the Moon.'):
     switcher('gear','Landing gear',f.s.gearDown)+(isDuneVehicle(f.s.vehicle)?paragraph('On Dune worlds, suspensors support the final approach. Hover holds your position and uses propellant. Choose Auto land to touch down on the pad.'):
     f.s.vehicle!=='pl01'&&f.s.vehicle!=='starship'?paragraph('Vacuum lander. Use the descent engine for a gentle vertical touchdown.'):f.s.vehicle==='starship'?
     info('Heat shield','Fixed ceramic tiles')+info('Entry offload',fmt(f.s.offloaded/1000,1)+' t')+
     paragraph('Aim the black tiles into the airflow. Guidance steers the flaps and flips to an engine-first landing. Legs are a simulated landing option.'):switcher('shield','Heat shield',f.s.shieldOpen)+(f.s.chutesSpent?info('Parachutes','Released'):switcher('chute','Parachutes',!!f.s.chuteStage))+
    paragraph('Point the nose against the airflow for heat protection. Deploy parachutes at subsonic speeds. The main canopy opens automatically. Toggle again to release them. The ship carries one set. On land, touch down engines first below 5.5 m/s with gear down.')))+
    info('Total mass',fmt(f.s.mass)+' kg')+info('Propellant',fmt(f.s.prop)+' kg')+info('Remaining Δv',fmt(f.s.deltaV/1000,2)+' km/s')+
    act('cut','Cut thrust','Power','secondary expand')+row('hangar','Vehicle hangar','Compare vehicles and start a flight','Rocket')
   case 'computer':return `<div id="chat-options">
    <div role="group" aria-label="Text commands">
     <button id="chat-local" data-action="chat-mode/local">${i('Keyboard',15)}Local</button>
     <button id="chat-luna" data-action="chat-mode/luna">${i('Sparkles',15)}Luna</button>
    </div>
    <button id="chat-key" data-action="voice-account" aria-label="Manage OpenAI API key">${i('Shield',15)}<span id="chat-key-state"></span></button>
    </div><div id="chat-log" aria-live="polite"></div>
    <div id="quick-commands">${(f.tesseract?['Report status',f.tesseract.inside?'Go outside':'Go inside','Show Mann']:fall?['Report status','Explain the tides','Pause']:isHole(f.d.id)?
     [isMassiveHole(f.d.id)?f.lap?'Stop time-lapse':'Watch orbit':'Report status',f.d.id==='gargantua'?'Land on Miller':'Random jump point','Enter horizon']:
     f.s.onGround&&f.d.id==='mann'?['Report status','Show frozen sky','Launch']:
     isFrontier(f.d.id)?['Report status',f.s.onGround?'Launch':'Land on '+f.d.b.name,'Orbit Gargantua']:
     ['Report status','Orbit the Moon','Jump to Cygnus X-1']).map(txt=>'<button data-action="sample/'+txt+'">'+txt+'</button>').join('')}</div>
    <form id="chat-form" autocomplete="off">
    <button id="chat-mic" type="button" class="tool" data-action="talk" aria-pressed="false" aria-label="Start voice mode">${i('Mic',20)}</button>
    <input id="chat-input" type="text" aria-label="Flight command" maxlength="600" placeholder="Give a command…" enterkeyhint="send">
    <button id="chat-send" type="submit" class="tool" aria-label="Send command">${i('Send',18)}</button>
    </form><p class="note" id="chat-hint"></p>
    ${fall?'':'<details id="flight-examples"><summary>Try an expedition command</summary><div>'+
      ['Open guided missions','Approach the local Heighliner','Target the Ix gate','Heighliner to Arrakis','Show Giedi Prime on the map','Land on Ix','What is my next objective?','Scan for biosignatures','Find a habitable planet with two suns','Plan a Jupiter gravity assist without warp','When is my next eclipse?','Show eclipses from here','Give me a power report','Show Saturn’s rings','Send a probe into Gargantua','Show a supernova','Open the airlock','Clock report','What should I see next?','Report crew status','Preview Apollo','Open the journal','Where have we been?'].map(cmd=>'<button data-action="sample/'+cmd+'">'+cmd+'</button>').join('')+
      '</div><p>To record a note, start with “Journal note” and describe your observation. “Save my position” stores a local checkpoint while coasting or landed.</p></details>'}`
   case 'help':return group('Getting started')+paragraph('Choose a starting orbit at the top left. Select Autopilot or type “Land on Io” in the flight computer. Local text commands work offline. To use Luna or voice, add your own OpenAI API key in Settings. API charges apply. Tap the microphone once to listen and again to stop.')+
    row('mission','Guided missions','Fly a lunar round trip, dock at the ISS or explore other worlds.','Compass')+
    paragraph('Open Expedition to check your next objective, visit the Science instruments or save a checkpoint in the Journal. Crew emergencies and the soundtrack are optional. Switch them on in Crew and Director.')+
    row('expedition/journeys','Interstellar journeys','Explore '+imperialIds.length+' fictional worlds and recover local artefacts.','Globe')+
    paragraph('Start a flight, Atlas and Voyages mix guided journeys with other destinations. Search for Ix or select a landing site from Expedition. Pick Fly approach for local flight or Start in orbit for a powered descent. In the Kite, look sideways to see the wings and check their rate on the cockpit panel.')+
    paragraph('Choose Land here to touch down on open terrain, or Auto land to return to a pad. On Arrakis and Qelso, vibration on open sand attracts worms. Choose Make noise to draw one closer. Lift off before it erupts under the hull.')+
    row('heighliner','Heighliner routes','Connect the eight Solar System planets and the worlds of Dune.','Orbit')+
    paragraph('Choose a Heighliner in Autopilot or search for a gate in Atlas. Set the exit and choose From orbit to intercept the moving station. Jump approach skips the long transfer. Both stop 10 km outside the entrance. Follow the open center lane between the ships.')+
    paragraph('Press comma for the route picker. Rendezvous opens the flight plan. Start at gate moves you to the entrance. Steer with the stick or W/A/S/D and hold Thrust or Space. Press the period key to toggle guidance. X stops you within the field.')+
    paragraph('Saturn is visible from the Earth entrance. Choose Look back after you cross to see Earth. In Exterior, choose Other end to switch orbits without moving the ship. Free flight releases you from the field and allows hull impacts.')+
    row('beyond','Intergalactic atlas','Explore other galaxies and the space between them','Waypoints')+
    paragraph('In Beyond, choose a galaxy or plot a jump. Expand the system beneath a galaxy to orbit a planet. For first contact, jump to the Choir Gate, send a beacon and wait for their reply.')+
    paragraph('In Atlas, search for a body or browse by system. Temperate lists planets that might have suitable conditions for liquid water. Tap a destination, choose an orbit or entry, then review the route.')+
    paragraph('Use the interstellar map to explore the systems. On the map, choose Pick point or Random, review the arrival and confirm the jump. Watch orbit plays the default 23.7-day orbit of Gargantua or 272.5-day orbit of 3C 273 in about a minute. All three black holes offer a one-way descent through the event horizon.')+
    paragraph('At Gargantua, choose Miller for splashdown or land on Mann or Edmunds. Tap the simulation speed and choose Compare clocks. Try Camera → Look at Gargantua to track the disk in the sky. On Mann, tap Sky after touchdown to see the frozen clouds. Tap the eye to bring the instruments back. On Miller, watch for the next wave crest.')+
    paragraph('At Gargantua, choose Enter horizon and confirm the descent. The 52-second fall leads to a fictional tesseract. Select Inside to see scenes from four flights, then drag the 4D slider to freeze the projection. Playback speed lets you skip ahead during the fall.')+
    paragraph('Try Jupiter orbit to watch the shadows of Io and Europa move across the clouds. Use 100× or 500× time to see the motion.')+
    paragraph('Open Camera while coasting to watch clouds in motion. Choose Start a flight → Storm descent to begin among the clouds of any giant planet. Tap the wind speed to change the time-lapse. In Settings, Cloud motion controls the same effect from the ship.')+
    paragraph('Drag to look around. Scroll or pinch to zoom and double-click to recenter. Tap the attitude sphere for a direction lock.')+
    paragraph('To fly without a jump, choose Moon → Transfer from Earth orbit. From lunar orbit, choose Earth → Return to fly through the atmosphere. Automatic time acceleration is on by default.')+
    paragraph('Inclination is measured from the equator. Enter 0° for an equatorial orbit, 90° for a polar orbit or 180° for retrograde. Leave it on Auto to keep the current plane locally or accept the default jump arrival.')+
    paragraph('From a Galilean moon, Transfer puts you in orbit around another moon or an elliptical orbit around Jupiter. A jump matches orbital speed on arrival. It does not refill your tanks.')+
    paragraph('On a moon or one of Gargantua’s planets, tap the target name and choose another world. Liftoff is included. Check the estimated Δv left before landing. The map shows a dashed amber line for the planned route and a blue line for your current orbit.')+
    group('Manual flight')+paragraph('In vacuum, cutting the engine preserves your momentum. Burn prograde to raise the opposite side of your orbit. Burn retrograde to lower it.')+
    paragraph('In the cockpit, the white crosshair marks the nose. A green circle shows your direction of travel. An amber cross marks the opposite direction. The pitch ladder follows the local horizon.')+
    paragraph('On a phone use the left stick for pitch and yaw, the two curved arrows for roll and the right pad for thrust. Drag the throttle bar to maintain power. Tap the attitude sphere to switch the stick to RCS translation. The arrows then move you forward and aft.')+
    paragraph('During atmospheric entry, open Settings → Entry data to chart the descent. Tap a peak or drag the cursor. Save the CSV before starting another flight.')+
    row('hangar','Vehicle hangar','Inspect the fleet and choose a new flight','Rocket')+
    paragraph('Steering and translation use propellant. For manual Earth entry in the PL-01, deploy the shield, face retrograde and roll to steer the lift vector. The spacecraft panel includes parachute controls.')+
    [['W / S','Pitch down / up'],['A / D','Yaw left / right'],['Q / E','Roll left / right'],['Space','Hold for full thrust'],['Shift / Ctrl','Increase / decrease throttle'],['X','Engine cutoff'],['I K / J L / U O','Translate up, down, sideways, forward, aft'],['R','Rotation damping on / off'],['G / B','Gear / heat shield'],['Y','Deploy / release parachutes'],['C / M','Change view / orbital map'],['Home','Free roam and nearby destinations'],['N / Enter','Autopilot / computer'],['V','Toggle voice mode'],['P / [ ]','Pause / change time scale'],['Backquote','Intergalactic atlas'],['0','Vehicle hangar'],['1 / 2','Expedition or objective / Galaxy'],['3','Cabin, airlock and surface vehicles'],['4 / 5','Camera studio / instant replay'],['6','Astronomical events'],['7 / 8','Kerr observatory / probe downlink'],['H / F','Hide HUD / fullscreen'],['Esc','Close panel or cancel autopilot']].map(([k,v])=>'<div class="key-row"><kbd>'+k+'</kbd><span>'+v+'</span></div>').join('')+
    act('science','Physics & data','BookOpen','secondary expand')
   case 'science':return group('Gravity and motion')+
    paragraph('The Sun, Earth, Moon, Jupiter and four Galilean moons start from JPL Horizons state vectors for 22 December 2026 at 09:00 TDB. Gravity includes Earth’s flattening, Jupiter’s zonal harmonics through degree ten and the permanent tidal bulge of Io. Additional planets, moons and small bodies use sampled JPL ephemerides with an approximate continuation. The map shows instantaneous two-body orbits. Jupiter orbit begins 3 hours and 35 minutes after the reference epoch during a double shadow transit.')+
    group('Spacecraft')+paragraph('The PL-01 is a hypothetical 66.1 t craft with 54 t of propellant, 1.58 MN of thrust and 451 s vacuum specific impulse. Attitude jets, aerodynamics and thermal protection are simplified. The fictional jump drive connects two locations directly and matches orbital velocity. Time acceleration applies to ordinary flight.')+
    paragraph('Starship uses SpaceX upper-stage dimensions, propellant capacity and thrust. Its inert mass, efficiency, thermal limits, landing legs and automatic propellant offload are estimates for the simulator. The fictional 1,440 m carrier can deploy a PL-01 from orbit.')+
    group('Outside the Solar System')+paragraph('Binary and planetary motion follows idealized Kepler orbits. Survey planets use NASA Exoplanet Archive data where available. Temperate candidates are speculative. Surface appearance, weather and landing conditions are illustrative. Compact object flight uses a spherical, nonrotating metric. Pulsar beams and hot gas are shown in false color. Radiation damage is omitted. Rₛ is the Schwarzschild radius.')+
    group('Field drives')+paragraph('Asterion uses an Alcubierre bubble. Enterprise-D has impulse and warp engines. Open Vehicle systems to select local thrust or a field speed. Hold Space or use the throttle to move. Cut power with X. The field transports the ship along its heading without adding impulse. Gravity and attitude jets still act. For distant systems, plot a jump from the atlas.')+
    group('Between galaxies')+paragraph('The atlas uses approximate galaxy distances and directions. The planets outside our galaxy, the Choir and the warp drive are fictional. Outside star systems the ship coasts without modeled gravity. Jump factor sets how quickly the passage opens. For continuous flight up to 1,000,000 c, choose Warp on Enterprise-D or Alcubierre on Asterion.')+
    reference('sources.html#beyond','Beyond the Milky Way','Galaxy data and flight model','BookText')+
    group('Gargantua')+paragraph('This fictional system places three planets at 6, 24 and 72 Rₛ from a black hole of 100 million solar masses. The inner planet uses an isolated gravity model for local flight. Planet sizes, atmospheres, orbits, waves and terrain are designed for exploration.')+
    paragraph('The image approximates a rotating black hole with a spin-dependent shadow and spherical light bending. Compare clocks includes a separate near-extreme Kerr orbit. The flight chart and horizon descent use spherical gravity.')+
    group('Atmospheres')+paragraph('Earth uses the 1976 U.S. Standard Atmosphere and a Sutton–Graves estimate for convective heating. PL-01 guidance regulates lift and deploys parachutes. Starship uses a powered landing flip. Jupiter uses Galileo probe measurements with an approximate wind and heating model. For Kepler-16 b we assume a hydrogen–helium atmosphere with two cloud decks. All giants use the 1-bar level as zero altitude. Below the last Galileo measurement near 22 bar, the Jupiter model continues along a dry adiabat. The reinforced pressure hull is rated to 1,000 bar.')+
    paragraph('Gas giant descents use the PL-01. The Jupiter preset adopts Galileo’s initial speed and angle. Clouds, surface relief below map resolution and lighting are illustrative. Use the simulation for exploration. Engineering predictions require more detailed models.')+
    '<a class="source" target="_blank" rel="noopener" href="'+import.meta.env.BASE_URL+'sources.html">Read source notes and image credits '+i('ArrowUpRight',16)+'</a>'
   default:return ''
  }
 }
 estimate(){
  const target=this.element.querySelector<HTMLElement>('#forecast')
  this.hud.planning.cancelPreview()
  if(!target||this.name!=='route')return
  const field=this.element.querySelector<HTMLInputElement>('#altitude')
  const tilt=this.element.querySelector<HTMLInputElement>('#inclination')
  if(field&&field.valueAsNumber>0)this.km=orbitHeight(this.destination,this.altitude(+field.value))/1000
  if(tilt)this.inc=tilt.value?+tilt.value:undefined
  const course=this.course()
  const reason=routeConstraint(this.f,course)
  const engage=this.element.querySelector<HTMLButtonElement>('[data-action="engage"]')
  if(engage)engage.disabled=!!reason
  const footer=target.closest('.route-footer')
  this.element.querySelector('.range-offer')?.remove()
  if(reason){target.innerHTML='<span class="alert">'+esc(reason)+'</span>';return}
  this.hud.planning.preview(course,target,error=>{
   if(!footer||!error||this.mission()||course.propulsion==='warp'||
      !/Δv|propellant|engine|fuel|brak|thrust/i.test(error))return
   const offer=boardLink(this.f,false,{course})
   if(offer)footer.insertAdjacentHTML('beforebegin','<div class="range-offer">'+offer+'</div>')
  })
 }
 paint(){
  const body=this.element.querySelector<HTMLElement>('.panel-body')
  const focused=document.activeElement as HTMLElement|null
  const restore=focused&&body?.contains(focused)&&focused.matches(':focus-visible')
  const open=body?.querySelector<HTMLDetailsElement>('details[open]')?.id
  if(body)body.innerHTML=this.viewModel()
  if(body)bindSurvey(body)
  const rail=body?.querySelector<HTMLElement>('.route-pick .destination-list')
  const selected=rail?.querySelector<HTMLElement>('.world.selected')
  if(rail&&selected&&rail.scrollWidth>rail.clientWidth)
   rail.scrollLeft=selected.getBoundingClientRect().left-rail.getBoundingClientRect().left+(selected.clientWidth-rail.clientWidth)/2
  if(open&&body){
   const detail=body.querySelector<HTMLDetailsElement>('details#'+open)
   if(detail)detail.open=true
  }
  if(body&&this.name==='hangar')this.showHangar()
  if(body&&this.name==='scenario'&&this.filterText){
   $<HTMLInputElement>('#catalog-search').value=this.filterText
   this.catalog.search(this.element,this.f.s.primary,this.filterText,true)
   this.markPresets()
  }
  if(body&&this.name==='clocks')this.clocks.update(this.f,true)
  this.plot=this.name==='record'&&this.f.record.count?new EntryPlot($('#entry-plot'),this.f.record):undefined
  this.estimate()
  if(restore&&body){
   // The next/previous vehicle actions point at a different ID after
   // every selection. Retain the same control through the repaint.
   const action=focused.dataset.action,step=action?.match(/^pick-vehicle\/[^/]+\/(next|previous)$/)?.[1]
   const options=Array.from(body.querySelectorAll<HTMLElement>('[id],[data-action]'))
   const next=options.find(el=>step?el.dataset.action?.endsWith('/'+step):
    focused.id?el.id===focused.id:action&&el.dataset.action===action)
   this.focusInside(next)
  }
 }
}
