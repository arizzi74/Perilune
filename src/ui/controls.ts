import {promptInstall} from './install'
import {boardingOptions,type HeldPlan} from './boarding'
import {handover,handoverLimit,supply,supplyLimit} from '../expedition/port-service'
import {canRelaunch} from '../expedition/ascent/relaunch'
import {isMethod,routeConstraint} from '../sim/propulsion'
import {districtFor} from '../imperium/districts'
import {ImperiumControl} from './imperium'
import {gearLock} from './imperial-orders'
import {requestedQuality} from '../webgpu/device'
import {isScenicPass} from '../expedition/optics/routes'
import type {OpticsMode} from '../expedition/optics'
import {field} from '../expedition/equipment/acoustic'
import {Copilot} from '../expedition/copilot'
import {canLandVehicle} from '../sim/vehicles'
import {availableDestination} from '../sim/world'
import {knownVehicle,shortVehicle} from './fleet'
import {withinReach} from './docking'
import {Flight,Scenario,playbackRates,sondes} from '../sim/flight'
import {Id,destinations as ids,B,limits,orbitHeight,systems,Region} from '../sim/world'
import {V,v,clamp} from '../sim/math'
import {gateMission} from '../sim/liner-approach'
import {isPort} from '../sim/heighliner'
import {Mission} from '../sim/guidance'
import {Attitude,rates} from '../sim/ship'
import {CameraMode,windRates} from '../view/rig'
import {Hud,telemetry} from './hud'
import {Panels,Panel,isPanel} from './panels'
import {Sound} from './sound'
import {Computer} from './computer'
import {icon,$,fmt} from './icons'
import {FlightMap} from './map'
import {Eva} from '../expedition/eva'
import {GalaxyExplorer} from '../expedition/galaxy'
import {EventCalendar} from '../expedition/events'
import {Expedition} from '../expedition'
import {Spacetime} from '../expedition/spacetime'
import {HeighlinerControl} from './heighliner'

const keyActions:Record<string,string>={
 Home:'roam',Backslash:'spacetime',Comma:'heighliner',Period:'liner/guide',
 Backquote:'beyond',Digit0:'hangar',KeyP:'pause',KeyR:'stabilize',KeyM:'toggle-map',KeyN:'route',KeyC:'change-camera',KeyG:'gear',KeyB:'shield',KeyY:'chute',Digit1:'expedition',Digit2:'galaxy',Digit3:'eva',Digit4:'studio',Digit5:'replay',Digit6:'events',Digit7:'gravity',Digit8:'downlink',
 Digit9:'burn',KeyF:'full',KeyH:'hud',KeyX:'cut',Slash:'help',KeyT:'time',BracketLeft:'slower',BracketRight:'faster',Enter:'computer',Escape:'escape',KeyZ:'full-throttle'
}
const manualKeys=['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','ShiftLeft','ShiftRight','ControlLeft','ControlRight','Space','KeyI','KeyJ','KeyK','KeyL','KeyU','KeyO','ArrowLeft','ArrowUp','ArrowDown','ArrowRight']
export class Controls{
 f:Flight
 sound=new Sound()
 computer:Computer
 panels:Panels
 map:FlightMap
 eva:Eva
 galaxy:GalaxyExplorer
 events:EventCalendar
 exp:Expedition
 spacetime:Spacetime
 heighliner:HeighlinerControl
 imperium:ImperiumControl
 keys=new Set<string>()
 stick=v()
 spacePower=0
 private exchange?:{meeting:NonNullable<Flight['handover']>,plan?:HeldPlan,start:number}
 private heldCraft?:Flight['s']
 private heldPointers=new Map<number,{code:string,button:HTMLElement}>()
 private stickPointer?:number
 pointers=new Map<number,[number,number]>()
 lastTap=0
 displayedEnd=false
 touching=false
 lastView=0
 private nextReading=0
 private podRefresh=0
 // A renderer link or an automatic recovery is scoped to the current
 // flight. Only an explicit change in Settings should alter the next one.
 private preferredOptics:OpticsMode='auto'
 private preferredQuality='auto'
 private previewSpeed=3600
 private priorTranslation=false
 constructor(public hud:Hud){
  this.f=hud.f
  this.computer=new Computer(hud,this.sound,k=>this.action(k))
  this.computer.access.beforeShow=()=>{
   this.release()
   this.sound.fadeCabin()
   if(this.computer.active||this.computer.thinking)this.computer.cancel()
  }
  this.panels=new Panels(hud,this.computer,this.sound)
  this.map=new FlightMap(hud,id=>this.panels.show('route',id),point=>{
   this.f.navigate('warp',point.target,undefined,undefined,point)
   if(this.f.jump){
    if(this.map.isBeltPass(point))hud.view.rig.trackBelt(this.f.jump)
    this.release();this.screen(false)
   }
  })
  hud.view.optics.changed=()=>this.refreshOptics()
  hud.view.optics.fallback=()=>{
   this.refreshOptics()
   hud.toast('WebGPU unavailable. Flight continues in WebGL 2.','warn')
  }
  this.restoreSettings()
  hud.view.quality=requestedQuality()??this.preferredQuality
  this.eva=new Eva(hud,this.sound,action=>this.action(action),()=>this.exp.studio.tape.cut())
  this.galaxy=new GalaxyExplorer(this.f,{
   onAtlas:query=>{
    this.action('atlas')
    if(this.panels.name!=='atlas')return
    const input=this.panels.element.querySelector<HTMLInputElement>('#catalog-search')!
    input.value=query
    input.dispatchEvent(new Event('input',{bubbles:true}))
   },
   onPath:id=>this.action('events/'+id),
   onClose:()=>{this.release();hud.update(true)},
   onJump:()=>{this.release();hud.view.rig.change('chase')},
   onDiscovery:visit=>this.exp.found(visit),
   toast:msg=>hud.toast(msg)
  })
  this.exp=new Expedition(this)
  this.panels.mission=()=>this.exp.missions.active
  const keep=()=>this.panels.book.observe(this.f,this.exp.missions.active,true)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)keep()})
  window.addEventListener('pagehide',keep)
  if(this.panels.book.stops.length){
   $('#location').dataset.resume='true'
   $('#location .roam-link').textContent='Free roam · Resume'
  }
  this.spacetime=new Spacetime(this)
  this.heighliner=new HeighlinerControl(this)
  this.imperium=new ImperiumControl(this)
  this.events=new EventCalendar(this.f,{
   onBeltPass:()=>this.action('belt-pass'),
   onRingPass:()=>this.action('ring-pass'),
   onClose:()=>{this.release();hud.update(true)},
   onObservation:text=>this.exp.journal.add(text,'science'),
   toast:text=>hud.toast(text)
  })
  this.computer.copilot=new Copilot(this)
  this.sound.field=()=>field(this)
  this.inputEvents()
 }
 private refreshOptics(){
  const o=this.hud.view.optics,dialog=this.panels.element
  const picker=dialog.querySelector<HTMLSelectElement>('#optics')
  if(!picker)return
  picker.value=o.mode
  const meter=dialog.querySelector<HTMLElement>('#optical-meter')!
  meter.hidden=o.mode==='standard'
  const status=dialog.querySelector<HTMLElement>('#optical-status')!
  status.textContent=o.status
 }
 private restoreSettings(){
  try{
   const data=JSON.parse(localStorage.getItem('perilune.settings')||'{}')
   if(['standard','cinema','ultra'].includes(data.optics))this.preferredOptics=data.optics
   if(['auto','low','high'].includes(data.quality))this.preferredQuality=data.quality
   const o=this.hud.view.optics
   o.metering=data.metering!==false
   if(Number.isFinite(data.ev))o.ev=clamp(data.ev,-2,2)
   o.glow=data.glow!==false
   if(windRates.slice(0,4).includes(data.cloud))this.hud.view.sky.weatherRate=data.cloud
   if(windRates.includes(data.previewSpeed))this.previewSpeed=this.hud.view.rig.weatherSpeed=data.previewSpeed
   this.hud.view.sky.lightning=data.lightning!==false
   this.hud.showTags=data.tags!==false
   this.sound.enabled=data.audio===true
   this.sound.voice=data.voice!==false
   this.sound.spatial=data.spatial!==false
   this.sound.intercom=data.intercom===true
   this.sound.mixSettings()
   this.hud.view.resize()
  }catch{}
  const cabin=$('[data-action="sound"]')
  cabin.innerHTML=icon(this.sound.enabled?'Volume2':'VolumeX')
  cabin.setAttribute('aria-pressed',String(this.sound.enabled))
  cabin.setAttribute('aria-label',this.sound.enabled?'Mute cabin sound':'Enable cabin sound')
 }
 save(){
  const {metering,glow,ev}=this.hud.view.optics
  const {preferredOptics:optics,previewSpeed}=this
  try{localStorage.setItem('perilune.settings',JSON.stringify({optics,metering,glow,ev,quality:this.preferredQuality,cloud:this.hud.view.sky.weatherRate,previewSpeed,lightning:this.hud.view.sky.lightning,tags:this.hud.showTags,audio:this.sound.enabled,voice:this.sound.voice,spatial:this.sound.spatial,intercom:this.sound.intercom}))}catch{}
 }
 release(restoreThrottle=true){
  if(restoreThrottle&&this.keys.has('Space'))this.restorePower()
  this.exp?.equipment?.rest(restoreThrottle)
  this.heldCraft=undefined
  for(const [id,{button}] of this.heldPointers)if(button.hasPointerCapture(id))button.releasePointerCapture(id)
  this.heldPointers.clear()
  const stick=$('#stick'),id=this.stickPointer
  this.stickPointer=undefined
  if(id!==undefined&&stick.hasPointerCapture(id))stick.releasePointerCapture(id)
  this.keys.clear();this.pointers.clear();this.stick.set(0,0,0)
  stick.classList.remove('active');$('#stick i').style.transform=''
  this.f.axes.set(0,0,0);this.f.translation.set(0,0,0)
  document.querySelectorAll('[data-hold]').forEach(x=>x.removeAttribute('aria-pressed'))
 }
 private restorePower(){
  if(this.heldCraft===this.f.s&&!this.f.ap)this.f.setThrottle(this.spacePower)
 }
 private hold(key:string,on:boolean){
  if(this.heldCraft&&this.heldCraft!==this.f.s)this.release()
  if(on===this.keys.has(key))return
  if(on){this.heldCraft=this.f.s;this.keys.add(key)}else this.keys.delete(key)
  if(key==='Space'){
   if(on){
    // The trigger is temporary too. Release it before saving the pilot's
    // throttle so an overlapping keyboard hold cannot latch gamepad power.
    this.exp.equipment.rest()
    this.spacePower=this.f.ap?0:this.f.s.throttle;this.f.setThrottle(1)
   }else this.restorePower()
  }
  if(!this.keys.size&&this.stickPointer===undefined)this.heldCraft=undefined
  document.querySelectorAll<HTMLElement>('[data-hold="'+key+'"]').forEach(el=>el.setAttribute('aria-pressed',String(on)))
 }
 private translation(on:boolean){
  this.hud.translationMode=on
  $('#stick i').textContent=on?'RCS':''
  $('#stick').setAttribute('aria-label',on?'Drag for lateral and vertical thrust':'Drag to pitch and yaw')
  $('#rolls').innerHTML=on?
   '<button data-hold="KeyU" aria-label="Translate forward">'+icon('ArrowUp',18)+'</button><button data-hold="KeyO" aria-label="Translate aft">'+icon('ArrowDown',18)+'</button>':
   '<button data-hold="KeyQ" aria-label="Roll left">'+icon('RotateCcw',18)+'</button><button data-hold="KeyE" aria-label="Roll right">'+icon('RotateCw',18)+'</button>'
 }
 private guide(on:boolean){
  if(on===this.hud.dockingMode)return
  this.release()
  if(on)this.priorTranslation=this.hud.translationMode
  this.hud.dockingMode=on
  this.translation(on||this.priorTranslation)
 }
 frame(dt:number){
  const {f,keys}=this
  if(this.heldCraft&&(this.heldCraft!==f.s||f.paused||this.panels.open||this.hud.map))this.release()
  if(this.hud.dockingMode&&!withinReach(f))this.guide(false)
  const down=(...k:string[])=>Number(k.some(a=>keys.has(a)))
  const trans=this.hud.translationMode
  f.axes.set(down('KeyS','ArrowDown')-down('KeyW','ArrowUp')+(trans?0:this.stick.y),down('KeyA','ArrowLeft')-down('KeyD','ArrowRight')-(trans?0:this.stick.x),down('KeyQ')-down('KeyE'))
  f.translation.set(down('KeyL')-down('KeyJ'),down('KeyI')-down('KeyK'),down('KeyO')-down('KeyU'))
  if(trans){f.translation.x+=this.stick.x;f.translation.y-=this.stick.y;f.translation.clampLength(0,1)}
  const change=down('ShiftLeft','ShiftRight')-down('ControlLeft','ControlRight')
  if(change)f.setThrottle(f.s.throttle+change*dt*.5)
  this.exp.equipment.apply(dt)
  if(f.falling){
   if(f.axes.x||f.axes.y)this.hud.view.rig.drag(-f.axes.y*dt*195,f.axes.x*dt*220)
   f.axes.setScalar(0);f.translation.setScalar(0)
   if(!f.tesseract&&this.panels.name==='fall-info'&&performance.now()>this.nextReading){
    $('#observer-readings').innerHTML=telemetry(f)
    this.nextReading=performance.now()+120
   }
  }
  const entering=f.plunge&&!f.falling,wasEcho=!!f.tesseract,assisted=f.liners.pilot
  f.advance(dt)
  const journey=this.exchange
  if(journey&&f.handover!==journey.meeting){
   this.exchange=undefined
   const {meeting,plan}=journey
   if(meeting.aboard&&meeting.progress===1&&journey.start===f.startCount&&
      f.s.vehicle===meeting.to&&!f.s.destroyed&&!this.exp.missions.active){
    this.panels.book.capture(f)
    if(plan&&!this.panels.open&&!this.hud.map&&!this.hud.clean&&!f.ap)this.panels.resumeOrder(plan)
   }
  }
  this.panels.book.observe(f,this.exp.missions.active)
  if(this.panels.book.onCurrentFlight&&$('#location').dataset.resume){
   delete $('#location').dataset.resume
   $('#location .roam-link').textContent='Free roam'
  }
  if(assisted&&!f.liners.pilot){
   // The liner released us into a coasting orbit. Discard any saved
   // keyboard or trigger setting from inside the guidance field.
   this.spacePower=0
   this.release(false)
  }
  this.heighliner.update()
  this.imperium.update()
  this.exp.studio.tape.record(f,dt)
  if(!wasEcho&&f.tesseract){
   if(['time','fall-info','camera'].includes(this.panels.name||''))this.panels.close()
   this.release()
  }
  if(entering&&f.falling){
   if(this.hud.map)this.screen(false)
   if(this.panels.open&&this.panels.name!=='scenario')this.panels.close()
   this.release()
  }
  if(this.hud.map)this.hud.view.sky.weather.update(f,this.hud.view.sky.weatherRate)
  this.sound.update(f,this.computer.active)
  this.panels.plot?.update()
  if(this.panels.name==='clocks')this.panels.clocks.update(f)
  if((this.panels.name==='craft'||this.panels.name==='route')&&performance.now()>this.podRefresh){
   this.panels.refreshPod()
   this.podRefresh=performance.now()+360
  }
  if(this.hud.map)this.map.draw()
  if(this.hud.view.rig.iceSky&&(!f.s.onGround||f.d.id!=='mann')&&this.hud.clean)this.hud.toggle()
  if(f.s.destroyed&&!f.tesseract&&!this.displayedEnd){
   this.displayedEnd=true;this.panels.show('ended')
  }
  if(!f.s.destroyed)this.displayedEnd=false
 }
 private inputEvents(){
  const {f,panels:p,hud,computer}=this
  const rig=hud.view.rig
  const sound=()=>{if(this.sound.enabled||this.exp.score.enabled)void this.sound.unlock().catch(()=>{})}
  window.addEventListener('keydown',e=>{
   if(this.spacetime.shown||this.heighliner.shown||this.imperium.shown)return
   if(this.exp.score.enabled&&this.sound.ctx?.state!=='running')sound()
   if(computer.access.shown||this.eva.active||this.galaxy.shown||this.events.shown||this.exp.exclusive)return
   if(e.metaKey||e.altKey)return
   const focused=e.target instanceof Element?e.target:document.body
   if(e.code==='Tab'&&!e.ctrlKey){
    if(this.keys.size)this.release()
    if(p.open){e.preventDefault();p.tab(e.shiftKey)}
    return
   }
   if((e.code==='Enter'||e.code==='Space')&&focused.matches('a[href],button,summary,input[type=range]')){
    if(e.repeat)e.preventDefault()
    return
   }
   if(e.repeat)return
   if(focused.matches('input:not([type=range]),select,textarea,[contenteditable=true]')){
    if(e.code==='Escape')this.action('escape')
    return
   }
   if(e.ctrlKey&&!manualKeys.includes(e.code))return
   if(p.name==='hangar'&&!['Escape','Digit0','KeyV'].includes(e.code))return
   // A pilot moving keyboard focus or adjusting a slider should not be
   // applying throttle or steering the ship at the same time.
   if(/^(Arrow|Shift|Control)/.test(e.code)&&focused.matches('button,a[href],summary,input[type=range]'))return
   sound()
   if(f.port&&e.code==='Period'){e.preventDefault();this.imperium.action(f.port.landed?'lift':f.port.auto?'brake':'land');return}
   if(keyActions[e.code]){e.preventDefault();this.action(keyActions[e.code]);return}
   if(e.code==='KeyV'){e.preventDefault();void computer.toggle();return}
   if(p.open||hud.map||f.paused)return
   if(manualKeys.includes(e.code)){e.preventDefault();this.hold(e.code,true)}
  })
  window.addEventListener('keyup',e=>{
   if(this.keys.has(e.code))this.hold(e.code,false)
  })
  const interrupt=()=>{this.release();this.eva.releaseInputs();this.exp.headset.releaseInputs();this.lastTap=0}
  let portrait=innerHeight>innerWidth
  window.addEventListener('resize',()=>{
   const next=innerHeight>innerWidth
   if(portrait!==next){portrait=next;interrupt()}
  })
  window.screen.orientation?.addEventListener?.('change',interrupt)
  window.addEventListener('orientationchange',interrupt)
  window.addEventListener('blur',interrupt)
  hud.view.canvas.addEventListener('webglcontextlost',interrupt)
  window.addEventListener('pagehide',()=>{interrupt();computer.cancel();this.sound.fadeCabin()})
  document.addEventListener('visibilitychange',()=>{
   if(document.hidden){interrupt();computer.cancel();void this.sound.ctx?.suspend()}
   else if(this.sound.ctx&&!document.querySelector('#display-error[open]'))void this.sound.ctx.resume()
  })
  document.addEventListener('fullscreenchange',()=>{$('[data-action="full"]').innerHTML=icon(document.fullscreenElement?'Minimize':'Maximize');hud.view.resize()})
  const held=this.heldPointers
  document.addEventListener('pointerdown',e=>{
   const el=e.target as HTMLElement
   if(this.spacetime.shown){
    // Let the audio button handle its own initial unlock. Resuming on
    // pointerdown here could make the pending click mute it again.
    if(!el.closest('[data-st="audio"]'))sound()
    return
   }
   sound()
   if(computer.access.shown||this.eva.active||this.galaxy.shown||this.events.shown||this.exp.exclusive)return
   if(el.closest('#scrim')){p.close();return}
   const b=el.closest<HTMLElement>('[data-hold]')
   if(b&&!p.open&&!hud.map&&!f.paused){
    if(this.heldCraft&&this.heldCraft!==f.s)this.release()
    e.preventDefault();b.setPointerCapture(e.pointerId)
    const code=b.dataset.hold!;held.set(e.pointerId,{code,button:b})
    this.hold(code,true)
    return
   }
   if(el.closest('button'))this.sound.tick()
   if(hud.showData&&!el.closest('#data-expanded,#data-btn,.bar-block'))hud.toggleData()
  })
  const unhold=(e:PointerEvent)=>{
   if(e.type==='pointerup'&&e.pointerType==='touch'&&this.sound.ctx?.state!=='running')sound()
   const press=held.get(e.pointerId);if(!press)return
   held.delete(e.pointerId)
   if(![...held.values()].some(other=>other.code===press.code))this.hold(press.code,false)
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'] as const)document.addEventListener(name,unhold)
  document.addEventListener('click',e=>{
   const target=(e.target as HTMLElement).closest<HTMLButtonElement>('[data-action]')
   if(!target||target.disabled)return
   if(e.detail&&target.matches('button'))target.blur()
   const act=target.dataset.action!
   // Stop-only buttons can receive a second activation before the browser
   // has finished hiding them. They must never start another capture.
   if(act==='talk'&&target.classList.contains('voice-exit')){
    if(computer.active)computer.cancel()
    return
   }
   if(act==='route'&&target.closest('#course-buttons')){
    if(f.ap){this.action('abort');return}
    if(f.s.onGround){this.action(f.d.id==='earth'?'roam':'launch');return}
   }
   this.action(act)
  })
  $('#echo-range').addEventListener('input',e=>{
   if(!f.tesseract)return
   f.tesseract.seek((e.currentTarget as HTMLInputElement).valueAsNumber)
   f.paused=true;hud.update(true)
  })
  $('#throttle').addEventListener('input',e=>f.setThrottle(+(e.target as HTMLInputElement).value/100))
  $('#throttle').addEventListener('pointerup',()=>$('#throttle').blur())
  $('#throttle').addEventListener('pointercancel',()=>$('#throttle').blur())
  p.element.addEventListener('input',e=>{
   if((e.target as HTMLElement).matches('#altitude,#inclination'))p.estimate()
   if((e.target as HTMLElement).id==='catalog-search'){
    p.catalog.search(p.element,f.s.primary,(e.target as HTMLInputElement).value,p.name==='scenario')
    p.markPresets()
   }
  })
  p.element.addEventListener('change',e=>{
   const el=e.target as HTMLInputElement
   if(el.id==='fleet-select'&&(el.value==='selene'||knownVehicle(el.value))){
    p.pickVehicle(el.value)
    p.element.querySelector<HTMLSelectElement>('#fleet-select')?.focus({preventScroll:true})
   }
   if(el.id==='cruise-level'){
    p.fieldLevel=Number(el.value);p.estimate()
   }
   if(el.id==='gate-host'&&isPort(el.value))p.show('route',el.value,{id:el.value})
   if(el.id==='gate-exit'&&isPort(el.value)&&el.value!==p.destination){p.gateExit=el.value;p.paint()}
   if(el.id==='solar-choice'&&availableDestination(el.value as Id))p.choose(el.value as Id)
   if(el.id==='cloud-motion'&&windRates.slice(0,4).includes(+el.value)){
    hud.view.sky.weatherRate=+el.value;this.save()
   }
   if(el.id==='optics'){
    this.preferredOptics=hud.view.optics.mode=el.value as OpticsMode
    this.refreshOptics();this.save()
   }
   if(el.id==='exposure'){
    hud.view.optics.ev=clamp(+el.value,-2,2);this.save()
   }
   if(el.id==='quality'){
    this.preferredQuality=hud.view.quality=el.value;this.save()
   }
   if(el.id==='altitude'){p.km=orbitHeight(p.destination,p.altitude(+el.value))/1000;el.value=String(p.altUnit===1?p.km:Math.round((p.km/p.altUnit+1)*1e5)/1e5)}
  })
  p.element.addEventListener('submit',e=>{
   e.preventDefault()
   if((e.target as HTMLElement).id==='chat-form'){
    const input=$<HTMLInputElement>('#chat-input')
    if(!computer.active&&!computer.thinking){void computer.type(input.value);input.value=''}
   }
  })
  const canvas=hud.view.canvas
  const separation=()=>{const [a,b]=this.pointers.values();return a&&b?Math.hypot(a[0]-b[0],a[1]-b[1]):0}
  canvas.addEventListener('contextmenu',e=>e.preventDefault())
  canvas.addEventListener('wheel',e=>{if(this.eva.active||this.galaxy.shown||this.events.shown||this.exp.exclusive)return;e.preventDefault();rig.zoomBy(Math.exp(clamp(e.deltaY,-150,150)*.0011))},{passive:false})
  canvas.addEventListener('pointerdown',e=>{
   if(this.eva.active||this.galaxy.shown||this.events.shown||this.exp.exclusive)return
   this.pointers.set(e.pointerId,[e.clientX,e.clientY]);canvas.setPointerCapture(e.pointerId)
   if(e.timeStamp-this.lastTap<290&&this.pointers.size===1){rig.change(rig.mode,rig.trackingDisk);this.lastTap=0}
   else this.lastTap=e.timeStamp
  })
  canvas.addEventListener('pointermove',e=>{
   const p=this.pointers.get(e.pointerId);if(!p)return
   const old=separation()
   this.pointers.set(e.pointerId,[e.clientX,e.clientY])
   if(this.pointers.size===1)rig.drag(e.clientX-p[0],e.clientY-p[1])
   if(this.pointers.size===2)rig.zoomBy(old/Math.max(1,separation()))
   this.lastTap=0
  })
  canvas.addEventListener('lostpointercapture',e=>this.pointers.delete(e.pointerId))
  const stick=$('#stick'),knob=$('#stick i')
  const move=(e:PointerEvent)=>{
   if(this.stickPointer!==e.pointerId||!stick.hasPointerCapture(e.pointerId))return
   const r=stick.getBoundingClientRect()
   this.stick.set((e.clientX-r.left-r.width/2)/(.32*r.width),(e.clientY-r.top-r.height/2)/(.32*r.height),0).clampLength(0,1)
   knob.style.transform='translate('+(this.stick.x*75)+'%,'+this.stick.y*75+'%)'
  }
  stick.addEventListener('pointerdown',e=>{
   if(this.stickPointer!==undefined||f.paused||hud.map||p.open||this.exp.exclusive||this.eva.active||computer.access.shown)return
   if(this.heldCraft&&this.heldCraft!==f.s)this.release()
   e.preventDefault();this.heldCraft=f.s;this.stickPointer=e.pointerId
   stick.setPointerCapture(e.pointerId);stick.classList.add('active');move(e)
  })
  stick.addEventListener('pointermove',move)
  for(const name of ['pointerup','pointercancel','lostpointercapture'] as const)stick.addEventListener(name,e=>{
   if(this.stickPointer!==e.pointerId)return
   this.stickPointer=undefined
   if(!this.keys.size)this.heldCraft=undefined
   this.stick.set(0,0,0);knob.style.transform='';stick.classList.remove('active')
  })
  window.addEventListener('contextmenu',e=>{if((e.target as Element).closest('#talk,#chat-mic,#fall-mic,#stick,[data-hold]'))e.preventDefault()})
 }
 screen(map:boolean){
  if(map)this.release()
  this.hud.map=map
  $('#map-panel').hidden=!map
  $('#hud').hidden=map
  document.body.classList.toggle('map-view',map)
  $('[data-action="map"]').classList.toggle('chosen',map)
  $('[data-action="flight"]').classList.toggle('chosen',!map)
  if(map){this.map.open();this.map.draw(true)}
  else this.map.coast.close()
 }
 prepareOverlay(stopVoice=true){
  this.release()
  this.guide(false)
  if(this.panels.open)this.panels.close()
  this.screen(false)
  if(this.hud.clean)this.hud.toggle()
  if(this.hud.showData)this.hud.toggleData()
  if(stopVoice&&(this.computer.active||this.computer.thinking))this.computer.cancel()
  this.sound.fadeCabin()
 }
 action(key:string):void{
  const {hud,panels:p,f,sound,computer}=this
  const rig=hud.view.rig
  const [a,opt]=key.split('/')
  const close=()=>p.close()
  const back=()=>{if(p.open)p.paint();hud.update(true)}
  if(a==='continue'){
   const index=opt==='1'?1:0
   if(!p.book.restore(f,index)){hud.toast('No compatible free flight saved on this device.','warn');return}
   this.prepareOverlay();this.exp.missions.clear();computer.reset()
   rig.change('chase');this.displayedEnd=false
   this.heighliner.update(true);this.imperium.update(true);hud.update(true)
   hud.toast('Back at '+p.book.stops[index].location+' · Paused');return
  }
  if(a==='roam-save'){
   if(!this.exp.missions.active&&p.book.capture(f)){
    hud.toast(p.book.persistent?'Free flight saved on this device':'Saved for this session');p.paint()
   }else hud.toast('Finish guidance and coast in a stable orbit, or land to save.','warn')
   return
  }
  if(a==='neighbors'){
   if(opt==='nearby'||opt==='recent'||opt==='pins'){p.nearby=opt;p.paint()}
   return
  }
  if(a==='pin'&&availableDestination(opt)){
   const gate=key.split('/')[2]==='gate'
   if(!p.book.toggle(opt,gate)){hud.toast('Unpin a place to make room.','warn');return}
   if(p.name==='route'){
    const el=p.element.querySelector<HTMLElement>('.save-place')
    if(el){
     const active=p.book.marked(opt,gate)
     el.setAttribute('aria-pressed',String(active));el.title=(active?'Unpin ':'Pin ')+B[opt].name
     el.setAttribute('aria-label',el.title)
    }
   }else if(p.open)p.paint()
   return
  }
  if(a==='unguided'){
   this.exp.missions.clear()
   if(p.open)p.paint()
   hud.toast('Free roam · Checklist closed');return
  }
  if(a==='relaunch'){
   if(canRelaunch(f)){
    if(!this.exp.missions.active)p.book.capture(f)
    this.exp.launch.open('relaunch')
   }else hud.toast('Return the vehicle to Earth before relaunching.','warn')
   return
  }
  if(a==='boarding'){
   if(this.exp.missions.active){hud.toast('End the checklist before changing ship.','warn');return}
   this.release();p.show('boarding')
   return
  }
  if(a==='board-back'){
   if(p.retained)p.resumeOrder(p.retained)
   else p.show('roam')
   return
  }
  if(a==='board-pick'||a==='board-ship'){
   if(p.name!=='boarding'||this.exp.missions.active||!knownVehicle(opt)||!boardingOptions(f,p.retained).includes(opt))return
   if(a==='board-pick'){p.transferShip=opt;p.paint();return}
   if(opt!==p.transferShip)return
   const reason=handoverLimit(f,opt)
   if(reason){hud.toast(reason,'warn');p.paint();return}
   const plan=p.retained
   // Only prepare the requested hull. It shares the hangar's cached mesh.
   hud.view.fleet.model(opt)
   p.book.capture(f)
   this.prepareOverlay(false)
   if(!rig.first)rig.change('chase')
   const text=handover(f,opt)
   if(f.handover)this.exchange={meeting:f.handover,start:f.startCount,plan}
   this.exp.journal.add(text,'flight');hud.update(true);return
  }
  if(a==='supply'){
   if(this.exp.missions.active){hud.toast('End the mission to access free-roam service.','warn');return}
   const error=supplyLimit(f)
   if(error){hud.toast(error,'warn');return}
   this.prepareOverlay(false)
   if(!f.s.onGround)rig.change('chase')
   const text=supply(f)
   this.exp.journal.add(text,'flight')
   if(!f.ap)p.book.capture(f)
   hud.update(true);return
  }
  if(a==='install-app'){void promptInstall();return}
  if(a==='sand-return'){
   close();this.release();computer.reset()
   if(f.restartHunt(opt==='call')){
    this.displayedEnd=false;rig.change('chase')
    this.screen(false)
    if(hud.clean)hud.toggle()
    this.imperium.update(true);hud.update(true)
   }else p.show('ended')
   return
  }
  if(a==='imperium'){this.imperium.open(opt,key.split('/')[2]);return}
  if(a==='imperium-descent'){this.imperium.approach(opt,key.split('/')[2],'day',districtFor(opt,key.split('/')[3]).id);return}
  if(a==='imperium-district'){this.imperium.move(opt);return}
  if(a==='imperium-land'){this.imperium.descendHere();return}
  if(a==='imperium-orbit'){this.imperium.orbit(opt,key.split('/')[2]);return}
  if(a==='port'){if(p.name==='roam')close();this.imperium.action(opt);return}
  if(f.port&&a==='change-camera'){this.imperium.action('view');return}
  if(a==='heighliner'){this.heighliner.open(opt);return}
  if(a==='liner'){this.heighliner.action(opt);return}
  if(a==='spacetime'){this.spacetime.open(opt);return}
  if(this.exp?.action(key))return
  if(a==='earth-pass'&&isScenicPass(opt)){
   this.prepareOverlay(false);this.screen(true);this.map.reviewEarthPass(opt);return
  }
  if(a==='belt-pass'){this.prepareOverlay(false);this.screen(true);this.map.reviewBeltPass();return}
  if(a==='ring-pass'){this.prepareOverlay(false);this.screen(true);this.map.reviewRingPass();return}
  if(a==='events'){this.prepareOverlay(false);this.events.open(opt);return}
  if(a==='eva'||a==='spacewalk'||a==='galaxy'){
   if(f.jump||f.falling||f.plunge){hud.toast('Wait until the current flight sequence ends.');return}
   this.prepareOverlay(false)
   if(a==='galaxy')this.galaxy.open(opt)
   else this.eva.open(a==='spacewalk')
   return
  }
  if(a==='preview-vehicle'){
   this.release()
   if(p.name!=='hangar')p.show('hangar')
   if(opt==='selene'||knownVehicle(opt))p.pickVehicle(opt)
   return
  }
  if(a==='talk'){void computer.toggle();return}
  if(a==='chat-mode'){void computer.setLuna(opt==='luna');return}
  if(a==='voice-account'){
   if(computer.active)computer.cancel()
   computer.access.manage()
   return
  }
  if(f.plunge&&!f.falling&&['map','toggle-map','route','atlas','horizon'].includes(a)){
   hud.toast('Jump in progress. Abort before the crossing to change course.')
   return
  }
  if(f.falling&&['map','toggle-map','atlas','route','system','select','engage','launch','warp','abort','gear','shield','chute','attitude','lock','stabilize','cut','full-throttle','horizon'].includes(a)){
   if(f.tesseract)p.show('fall-info')
   else if(f.s.destroyed)p.show('ended')
   else hud.toast('Free fall is one-way. Choose New flight to restart.')
   return
  }
  if(a==='horizon'){
   const hole=opt||f.d.id
   if(hole!=='cygnus'&&hole!=='quasar'&&hole!=='gargantua')return
   this.release();p.show('horizon',hole);return
  }
  if(a==='map-stars'){close();this.screen(true);this.map.action('map-stars');return}
  if(isPanel(a)){
   if(f.s.destroyed&&a==='route'){p.show('ended');return}
   this.release();p.toggle(a);return
  }
  switch(a){
   case 'pick-vehicle':
    if(opt==='selene'||knownVehicle(opt))p.pickVehicle(opt)
    break
   case 'turntable':hud.view.hangar.rotate(!hud.view.hangar.auto);break
   case 'test-engine':hud.view.hangar.engines();break
   case 'inspect-gear':hud.view.hangar.gear();break
   case 'inspect-belly':hud.view.hangar.underside();break
   case 'inspect-reset':hud.view.hangar.reset();break
   case 'dock-guide':{
    const show=!hud.dockingMode
    if(show&&!withinReach(f)){p.refreshPod();break}
    this.guide(show)
    close();this.screen(false)
    if(show){
     if(hud.clean)hud.toggle()
     if(hud.showData)hud.toggleData()
     if(rig.mode==='target'||rig.weather)rig.change('chase')
     if(f.rate>1||f.actualRate>1){f.setTimeAuto();f.actualRate=1}
     hud.toast(matchMedia('(pointer:coarse)').matches?'RCS · Slide to translate, arrows for forward and aft':'RCS · I K and J L to slide, U O for forward and aft')
    }
    break
   }
   case 'watch-carrier':
    if(f.carrier&&f.carrierDistance<=150000){
     close();this.screen(false);rig.change('chase');rig.trackingCarrier=true
    }
    break
   case 'rendezvous':
    f.rendezvousCarrier()
    if(f.jump?.rendezvous){this.guide(false);close();this.release();this.screen(false)}
    else p.refreshPod()
    break
   case 'land-selene':{
    const reply=f.landAtSelene()
    if(f.guidance?.selene){close();this.release();this.screen(false);rig.change('chase');hud.update(true)}
    else hud.toast(reply,'warn')
    break
   }
   case 'launch-viper':case 'return-viper':case 'stop-return':case 'recover-viper':{
    this.release()
    if(a==='launch-viper')f.launchViper()
    else if(a==='recover-viper')f.recoverViper()
    else if(a==='return-viper')f.returnViper()
    else f.cancelViperReturn()
    this.guide(false);this.screen(false);close();rig.update(f,0)
    hud.update(true);break
   }
   case 'deploy-lander':case 'recover-lander':{
    const route=p.name==='route',deploy=a==='deploy-lander'
    const boarded=deploy?f.canDeployLander:f.canRecoverLander
    if(deploy)f.deployLander();else f.recoverLander()
    if(!boarded){p.refreshPod();break}
    this.guide(false)
    this.release()
    this.screen(false)
    if(route&&deploy)p.show('route',p.destination)
    else close()
    hud.update(true)
    break
   }
   case 'close':close();break
   case 'escape':
    if(p.open)close()
    else if(hud.clean)hud.toggle()
    else if(hud.map&&this.map.choosing)this.map.action('map-cancel')
    else if(hud.map)this.screen(false)
    else if(rig.weather)rig.change('chase')
    else if(hud.showData)hud.toggleData()
    else if(f.ap)f.cancel()
    else if(f.tesseract)p.show('fall-info')
    else if(f.s.destroyed)p.show('ended')
    else p.show('settings')
    break
   case 'show-picks':{
    const track=p.element.querySelector<HTMLElement>('.journey-scroll')
    if(!track)break
    const end=track.scrollWidth-track.clientWidth,next=opt==='next'
    const step=(track.firstElementChild?.clientWidth??161)+10
    const offset=Math.max(1,Math.floor(track.clientWidth/step))*step*(next?1:-1)
    const left=next&&track.scrollLeft>=end-2?0:!next&&track.scrollLeft<=1?end:track.scrollLeft+offset
    track.scrollTo({left,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
    break
   }
   case 'filter':case 'family':p.catalog.select(p.element,a,opt,f.s.primary);break
   case 'browse':if(availableDestination(opt as Id))p.show('route',opt as Id);break
   case 'storm':
    if(sondes(opt as Id).some(id=>id===opt)){
     this.release();p.show('scenario')
     const picker=$<HTMLSelectElement>('#probe-picker')
     // A charted target can be in another system than this flight.
     if(!Array.from(picker.options).some(option=>option.value===opt))
      picker.add(new Option(B[opt as Id].name,opt))
     picker.value=opt
    }
    break
   case 'probe':{
    const id=$<HTMLSelectElement>('#probe-picker')?.value
    if(id&&sondes(id as Id).some(body=>body===id))this.action('start/'+id+'-storm')
    else hud.toast('Select a giant planet for the storm descent.')
    break
   }
   case 'start':case 'reset':{
    if(a==='reset'&&!opt&&f.seleneMission&&f.s.primary==='moon'&&!f.surfaceStart){
     this.action('journey/moonbase');break
    }
    if(a==='reset'&&!opt&&f.s.vehicle==='viper'&&f.carrier?.vehicle==='galactica'){
     const world=f.carrier.primary
     if(availableDestination(world)){
      close();this.release();computer.reset();this.guide(false)
      f.reset(world,'galactica');f.launchViper()
      this.displayedEnd=false;this.screen(false);rig.update(f,0);hud.update(true);break
     }
    }
    const choose=a==='start'&&(p.name==='scenario'||p.name==='hangar')
    const vehicle=choose?p.previewVehicle:f.s.vehicle
    this.guide(false)
    close();this.release();computer.reset()
    const capsule=choose?p.previewCapsule:f.seleneLander
    f.reset((opt||f.scenario) as Scenario,vehicle)
    f.seleneLander=capsule&&f.s.vehicle==='pl01'
    if(choose&&f.s.vehicle===vehicle){
     try{localStorage.setItem('perilune.vehicle',capsule?'selene':vehicle)}catch{}
    }
    hud.showData=false;$('#data-expanded').hidden=true
    this.displayedEnd=false;this.screen(false)
    if(hud.clean)hud.toggle()
    if(f.s.vehicle===vehicle)hud.toast(shortVehicle[f.s.vehicle]+' · '+f.d.b.name+(f.s.offloaded?' · 75 t landing propellant':''))
    hud.update(true)
    break
   }
   case 'begin-fall':case 'replay-fall':{
    const hole=f.falling?.id??p.hole
    close();this.release()
    if(a==='replay-fall'){computer.reset();f.reset(hole);this.displayedEnd=false}
    hud.showData=false;$('#data-expanded').hidden=true
    this.screen(false)
    if(hud.clean)hud.toggle()
    f.enterHorizon(hole)
    break
   }
   case 'skip-tesseract':
    close();this.release();f.skipToTesseract();hud.update(true);break
   case 'echo':
    f.tesseract?.select(+opt,f.paused);hud.update(true);break
   case 'watch-orbit':close();f.watchOrbit();break
   case 'playback':f.setPlayback(Number(opt));close();break
   case 'system':p.show('route',systems[opt as Region].main);break
   case 'plot':{
    const [,,goal,method,km,inc]=key.split('/')
    if(!availableDestination(opt))break
    this.release();p.show('route',opt)
    if(goal==='land'||goal==='entry')p.maneuver=goal
    if(p.maneuver==='orbit'){
     if(km&&Number.isFinite(+km)&&+km>0)p.km=orbitHeight(opt,+km)/1000
     if(inc&&Number.isFinite(+inc)&&+inc>=0&&+inc<=180)p.inc=+inc
    }
    if(isMethod(method))p.setMethod(method)
    else if(km||inc||p.maneuver!=='orbit')p.paint()
    break
   }
   case 'gate-target':{
    const to=key.split('/')[2]
    if(isPort(opt))p.show('route',opt,{id:opt,to:isPort(to)?to:undefined})
    break
   }
   case 'choose':p.choose(opt as Id);break
   case 'propulsion':if(isMethod(opt))p.setMethod(opt);break
   case 'fuel-stop':if(p.name==='route'&&!this.exp.missions.active){p.fuelStop=!p.fuelStop;p.paint()}break
   case 'maneuver':
    if(gateMission(opt))p.setMethod(opt==='gate-jump'?'jump':'conventional')
    else if(opt==='transfer')p.setMethod('conventional')
    else{p.maneuver=opt as Mission;p.paint()}
    break
   case 'select':
    if(gateMission(p.maneuver))f.selectGate(p.destination)
    else f.select(p.destination)
    close();break
   case 'engage':{
    const input=$<HTMLInputElement>('#altitude')
    const tilt=$<HTMLInputElement>('#inclination')
    if(tilt&&!tilt.reportValidity()||input&&!input.reportValidity())return
    if(input)p.km=orbitHeight(p.destination,p.altitude(+input.value))/1000
    if(tilt)p.inc=tilt.value?+tilt.value:undefined
    const order=p.course(),m=p.maneuver,id=p.destination
    if(routeConstraint(f,order)){p.estimate();return}
    close();this.screen(false)
    if(f.s.destroyed)p.show('ended')
    else{
     const previous=f.guidance
     if(!this.exp.missions.active&&!p.book.stops.length)p.book.capture(f)
     f.route(order)
     if(gateMission(m)&&f.guidance&&f.guidance!==previous&&isPort(id)){
      if(p.gateExit)f.liners.connect(id,p.gateExit)
      if(!rig.first)rig.change('chase')
     }
    }
    break
   }
   case 'launch':close();this.screen(false);if(canRelaunch(f)){this.action('relaunch');break}if(availableDestination(f.s.primary as Id))f.navigate('launch',f.s.primary as Id);break
   case 'warp':close();this.screen(false);f.navigate(f.gateTarget?'gate-jump':'warp',f.target);break
   case 'abort':close();this.release();f.cancel();break
   case 'drive':
    this.release();this.spacePower=0;f.setDrive(Number(opt));back();break
   case 'cut':
    this.release();this.spacePower=0
    if(f.liners.pilot){f.holdLiner();f.note('Holding position in the guidance field')}
    else{f.setThrottle(0);f.note(f.s.fieldLevel?'Field disengaged':'Engine cutoff')}
    break
   case 'full-throttle':this.release();f.setThrottle(1);break
   case 'translate':{
    const trans=!hud.translationMode
    this.guide(false)
    this.release()
    this.translation(trans)
    close();hud.toast(trans?'RCS · Slide to translate, arrows for forward and aft':'Stick · Pitch and yaw, arrows for roll')
    break
   }
   case 'lock':close();f.setAttitude(opt as Attitude);break
   case 'stabilize':f.setAttitude(f.s.control==='free'?'hold':'free');break
   case 'shield':case 'chute':case 'gear':{
    if(a==='gear'&&f.s.vehicle==='viper'){f.setViperGear(!f.s.gearDown);back();break}
    const locked=a==='gear'&&gearLock(f)
    if(locked){hud.toast(locked);break}
    if(a==='gear'&&f.s.descent){hud.toast('The landing gear stayed on the Moon.');break}
    if(f.s.vehicle==='galactica'){hud.toast('Deploy the PL-01 to operate landing systems.');break}
    if(!canLandVehicle(f.s.vehicle,!!f.d.b.atmos)){hud.toast(f.s.spec.name+' has no landing mode here.');break}
    if(f.s.vehicle!=='pl01'&&f.s.vehicle!=='starship'&&a!=='gear'){hud.toast('This vehicle has no atmospheric entry systems.');break}
    if(f.s.vehicle==='starship'&&a!=='gear'){hud.toast(a==='shield'?'The ceramic heat shield is fixed.':'Starship uses a powered landing.');break}
    if(f.ap||f.s.onGround){hud.toast(f.ap?'Autopilot is controlling deployment.':'Launch to change gear.','warn');break}
    if(a==='gear'){f.s.gearDown=!f.s.gearDown;f.note('Gear '+(f.s.gearDown?'down':'up'))}
    if(a==='shield'){f.s.shieldOpen=!f.s.shieldOpen;f.note('Heat shield '+(f.s.shieldOpen?'deployed':'retracted'))}
    if(a==='chute')f.setParachutes(!f.s.chuteStage)
    back();break
   }
   case 'practice-resume':if(hud.practice&&f.paused){this.release();f.paused=false}break
   case 'pause':if(f.s.destroyed&&!f.tesseract)p.show('ended');else{this.release();f.paused=!f.paused}break
   case 'faster':case 'slower':{
    if(f.falling){
     const next=playbackRates.indexOf(f.playback)+(a==='faster'?1:-1)
     f.setPlayback(playbackRates[next]??f.playback)
     break
    }
    const speed=f.actualRate
    f.setRate((a==='faster'?rates.find(k=>k>speed):[...rates].reverse().find(k=>k<speed))||speed);break
   }
   case 'compare':if(p.name==='clocks'){p.clocks.select(f,opt);p.paint()}break
   case 'speed':if(opt==='auto')f.setTimeAuto();else f.setRate(+opt);close();break
   case 'telemetry':hud.toggleData();break
   case 'map':case 'flight':case 'toggle-map':case 'flight-silent':close();if(rig.weather&&(a==='flight'||a==='map'||a==='toggle-map'))rig.change('chase');this.screen(a==='toggle-map'?!hud.map:a==='map');break
   case 'polar-band':
    if(rig.weather)this.action((rig.polar?'weather/':'giant-aurora/')+rig.weatherId)
    break
   case 'polar-side':
    if(rig.polar){rig.polar.south=!rig.polar.south;rig.change('weather');hud.update(true)}
    break
   case 'polar-pick':
    if(rig.polar?.id==='jupiter'){
     rig.polar.selection=rig.polar.selection===3?-1:rig.polar.selection+1
     hud.update(true)
    }
    break
   case 'giant-aurora':
   case 'weather':
    if(rig.observe(f,opt,a==='giant-aurora')){close();this.screen(false);hud.update(true)}
    else hud.toast('Coast with autopilot off to view local weather.')
    break
   case 'wind':
    this.previewSpeed=rig.weatherSpeed=windRates[(windRates.indexOf(rig.weatherSpeed)+1)%windRates.length]
    this.save();hud.update(true);break
   case 'ice-sky':
    if(f.d.id!=='mann'||!f.s.onGround||f.jump)break
    close();this.screen(false);rig.change('chase');rig.iceSky=true
    if(!hud.clean)hud.toggle()
    break
   case 'watch-disk':close();this.screen(false);rig.change('target',true);break
   case 'view':close();this.screen(false);rig.change(f.falling?.hullLost?'chase':opt as CameraMode);break
   case 'recenter':this.exp.equipment.gyro.recenter();rig.change(rig.mode,rig.trackingDisk);close();break
   case 'change-camera':{
    if(this.heighliner.inFlight&&!hud.map){
     close()
     const next=rig.first?'aft':rig.linerAngle==='aft'?'exterior':rig.linerAngle==='exterior'?'forward':'cockpit'
     if(next==='cockpit')rig.change('cockpit')
     else rig.setLinerAngle(f,next)
     this.heighliner.update(true)
     hud.update(true)
     break
    }
    if(f.tesseract){
     close();rig.change('chase')
     f.tesseract.toggleView(f.paused||matchMedia('(prefers-reduced-motion: reduce)').matches)
     hud.update(true)
     break
    }
    const modes:CameraMode[]=f.falling?(f.falling.hullLost?['chase']:['chase','cockpit','orbit']):['chase','cockpit','orbit','target']
    close();this.screen(false);rig.change(modes[(modes.indexOf(rig.mode)+1)%modes.length]);hud.toast('Camera · '+rig.mode);break
   }
   case 'tags':hud.showTags=!hud.showTags;this.save();back();break
   case 'metering':case 'glow':{
    const o=hud.view.optics
    o[a]=!o[a];this.save()
    p.element.querySelector('[data-action="'+a+'"]')?.setAttribute('aria-checked',String(o[a]))
    break
   }
   case 'lightning':{
    const sky=hud.view.sky
    sky.lightning=!sky.lightning
    this.save()
    // Keep the planet selected in the scenario picker.
    p.element.querySelector('[data-action="lightning"]')?.setAttribute('aria-checked',String(sky.lightning))
    hud.update(true)
    break
   }
   case 'hangar-audio':case 'sound':case 'sounds':sound.enabled=!sound.enabled
    if(sound.enabled)void sound.unlock().then(()=>sound.tick(true)).catch(()=>{})
    this.save();this.restoreSettings()
    if(a==='hangar-audio'){
     const key=$('[data-action="hangar-audio"]')
     key.setAttribute('aria-pressed',String(sound.enabled))
     key.innerHTML=icon(sound.enabled?'Volume2':'VolumeX',18)
    }else back()
    break
   case 'spatial':case 'intercom':
    sound[a]=!sound[a];sound.mixSettings();this.save();back();break
   case 'voice':sound.voice=!sound.voice;if(!sound.voice)sound.stopSpeech();this.save();back();break
   case 'full':
    if(document.fullscreenElement)void document.exitFullscreen()
    else if(document.fullscreenEnabled)void document.documentElement.requestFullscreen().catch(()=>hud.toast('Fullscreen is unavailable in this browser.','warn'))
    else hud.toast('Add to your home screen for a full-screen view.')
    break
   case 'hud':close();this.screen(false);hud.toggle();break
   case 'sample':void computer.type(opt);break
   default:if(a.startsWith('map-'))this.map.action(a,availableDestination(opt as Id)?opt as Id:undefined);break
  }
  hud.update(true)
 }
}
