import type {Copilot} from '../expedition/copilot'
import {flightStatus} from '../expedition/briefing'
import {canLandVehicle,isCarrier,carrierName,hasDedicatedDrive} from '../sim/vehicles'
import {driveName,fieldLock,validDrive} from '../sim/drive'
import {availableDestination} from '../sim/world'
import {knownVehicle} from './fleet'
import {vehicles} from '../sim/vehicles'
import {compactReadings} from '../sim/telemetry'
import {Flight} from '../sim/flight'
import {flyCourse,gearLock,imperialOrder,plotOrder} from './imperial-orders'
import {imperialIntent} from '../shared/imperial-commands.mjs'
import {courseIntent,specialFlightActions,specialFlightIntent} from '../shared/pilot.mjs'
import {echoes} from '../sim/tesseract'
import {isGiant,Id,B,jumpClearance,destinations as ids,exotic,systems,regionOf,LIGHT_YEAR,solid,isCompact,isHole,isFrontier,isMassiveHole,fictionalLink} from '../sim/world'
import {secondsToCrest} from '../sim/terrain'
import {elements} from '../sim/orbit'
import {Attitude} from '../sim/ship'
import {clamp} from '../sim/math'
import {CameraMode} from '../view/rig'
import {Hud,modeNames} from './hud'
import {Sound} from './sound'
import {SpeechGate} from './speech-gate'
import {LiveConversation} from '../ai/live-conversation'
import {plan} from '../ai/planner.mjs'
import {safeIssue} from '../ai/openai.mjs'
import {VoiceAccess} from './voice-access'
import {localPilot} from './local-pilot'
import { $,esc,icon,fmt,dist } from './icons'
const base=import.meta.env.BASE_URL
type Chat={role:'user'|'assistant',content:string,voice?:boolean,luna?:boolean}
type Command={action:string,target?:Id|null,mode?:string|null,propulsion?:string|null,district?:string|null,amount?:number|null,inclination?:number|null,message:string}
const atlasAction=(action:string)=>['course','heighliner','gate-order','imperium','imperium-orbit','imperium-descent','port'].includes(action)
const round=(n:number)=>Number.isFinite(n)?Number(n.toFixed(3)):'escape'
export function currentState(hud:Hud){
 const f=hud.f,{d,s}=f,fall=f.falling
 const hull={...flightStatus(f),vehicle:s.vehicle,vehicleName:s.spec.name,hullLengthM:s.spec.length,
  fieldLevel:hasDedicatedDrive(s.vehicle)?s.fieldLevel:undefined}
 if(f.tesseract)return {...hull,primary:d.id,target:f.target,phase:f.phase,playback:f.playback,paused:f.paused,
  echoWorld:echoes[f.tesseract.echo],rotation4D:round(f.tesseract.angle),observerOnly:true,camera:f.tesseract.inside?'inside':'outside'}
 if(fall)return {...hull,primary:d.id,target:f.target,phase:f.phase,insideHorizon:fall.crossed,observerOnly:fall.hullLost,
   properTimeS:fall.properTime,toHorizonS:fall.toHorizon,centerInS:fall.remaining,radiusRs:fall.radiusRs,tideMS2:fall.tideMS2,
   playback:f.playback,paused:f.paused,camera:hud.view.rig.mode}
 const el=elements(d.b,s.p,s.u)
 return {...hull,primary:d.id,target:f.target,gateTarget:f.gateTarget,system:systems[regionOf(d.id)].name,targetSystem:systems[regionOf(f.target)].name,
  distanceLY:!fictionalLink(d.id,f.target)&&regionOf(d.id)!==regionOf(f.target)?round(f.distance/LIGHT_YEAR):undefined,phase:f.phase,altitudeKm:round(d.alt/1000),
  speedKmS:round(d.speed/1000),radialMS:round(d.vr),groundMS:round(d.horizontal),distanceKm:fictionalLink(d.id,f.target)?undefined:round(f.distance/1e3),
  apoapsisKm:round(el.ap/1e3),periapsisKm:round(el.pe/1e3),inclinationDeg:round(el.inc*180/Math.PI),
  requestedInclinationDeg:f.pending?.inc??f.guidance?.inc,
  carrierPrimary:f.carrier?.primary,carrierName:f.carrier?carrierName(f.carrier.vehicle):undefined,
  canDeploy:f.canDeployLander,canRecover:f.canRecoverLander,canRendezvous:f.canRendezvous,
  ...(s.vehicle==='galactica'?{canLaunchViper:f.canLaunchViper}:{}),
  ...(s.vehicle==='viper'?{canReturnViper:f.canReturnViper,canRecoverViper:f.canRecoverViper,viperReturning:f.viperReturning}:{}),
  podDistanceM:Number.isFinite(f.carrierPortDistance)?round(f.carrierPortDistance):undefined,
  carrierRelativeMS:Number.isFinite(f.carrierSpeed)?round(f.carrierSpeed):undefined,
  propellantCapacityKg:s.spec.propellant,totalMassKg:Math.round(s.mass),thrustN:s.spec.thrust,offloadedKg:Math.round(s.offloaded),
  propellantKg:Math.round(s.prop),deltaVMS:Math.round(s.deltaV),heatFluxKW:round(s.heat/1e3),peakHeatFluxKW:round(s.peakHeat/1e3),
  pressurePa:round(d.air.pressure),dynamicPressurePa:round(d.pressure),mach:round(d.mach),airspeedMS:round(d.airspeed),
  eastWindMS:d.air.pressure>0?round(d.wind):undefined,
  atmosphere:d.air.layer,airK:round(d.air.temperature),hullK:round(s.skin),altitudeAGLM:!solid(d.id)?undefined:round(d.height),
  loadG:round(s.load),peakLoadG:round(s.peakG),throttlePct:round(s.throttle*100),enginePct:round(s.burn*100),
  chute:s.vehicle!=='pl01'?'unavailable':s.chutesSpent?'released':['stowed',isGiant(d.id)?'pilot':'drogue','main'][s.chuteStage],course:f.pending?.mode||f.guidance?.mode,
  destination:f.liners.pilot?.to??f.pending?.target??f.guidance?.target,requestedKm:f.pending?.km??(f.guidance?round(f.guidance.altitude/1000):undefined),
  timeFactor:f.actualRate,elapsedS:Math.round(f.elapsed),paused:f.paused,gear:s.gearDown,shield:s.shieldOpen,
  ...(isCompact(d.id)?compactReadings(d):{}),
  ...(isHole(d.id)?{orbitPeriodS:f.orbitPeriod,orbitPhaseDeg:f.orbitPhase,watchingOrbit:!!f.lap}:{}),
  nextCrestS:d.id==='miller'&&s.onGround?round(secondsToCrest(d.n,d.base,f.e.axes('miller'),f.time)):undefined,
  weatherBody:hud.view.rig.weather?hud.view.rig.weatherId:undefined,
  cloudRate:hud.view.rig.weather?hud.view.rig.weatherSpeed:hud.view.sky.weatherRate,
  camera:hud.view.rig.iceSky?'sky':hud.view.rig.mode,attitude:s.control,
  autopilot:f.port?.auto?'Landing at '+f.port.site:f.liners.pilot?.auto?'Heighliner to '+B[f.liners.pilot.to].name:f.viperReturning?'Viper recovery assist':f.guidance?.label||'off'}
}
export class Computer{
 copilot?:Copilot
 log:Chat[]=[]
 active=false
 workletLoaded=false
 readonly access:VoiceAccess
 private sequence=0
 private stream?:MediaStream
 private source?:MediaStreamAudioSourceNode
 private worker?:AudioWorkletNode
 private conversation?:LiveConversation
 private request?:AbortController
 useLuna=false
 get thinking(){return !!this.request}
 private resumeTimer=0
 private captionTimer=0
 private muteTimer=0
 private emptyTurns=0
 private pendingInput=''
 private pendingReply=''
 private liveResult=''
 private gate?:SpeechGate
 changed=()=>{}
 constructor(public hud:Hud,public sound:Sound,public action:(key:string)=>void){
  this.access=new VoiceAccess(text=>this.voiceNotice(text))
  this.access.onSessionEnd=()=>{
   const capturing=this.active
   this.useLuna=false
   this.log=this.log.filter(m=>!m.voice&&!m.luna)
   this.cancel()
   if(capturing)this.voiceNotice('Voice session ended. Tap Voice mode to reconnect.')
  }
 }
 private remember(role:Chat['role'],content:string,voice=false,luna=false){
  this.log.push({role,content:content.trim().slice(0,600),voice,luna})
  if(this.log.length>42)this.log.shift()
  this.changed()
 }
 reset(){
  this.log=[];this.cancel()
 }
 execute(command:Command){
  const f=this.hud.f
  const {action,target,mode,amount,message}=command
  if(atlasAction(action))return 'Unrecognized flight command.'
  const id=target&&availableDestination(target)?target:f.target
  const km=amount!=null&&amount>0?amount:undefined
  const n=()=>{this.hud.update(true)}
  if(action==='explore'&&this.copilot){
   const text=this.copilot.run(mode,target,message)
   this.copilot.tick()
   return text
  }
  if(this.copilot?.busy&&action!=='answer'){
   if(action==='flight')return this.copilot.run('returnView',null,'')
   return 'Flight controls are locked during this activity. Say “Return to flight” first.'
  }
  if(action==='hangar'){
   this.action('preview-vehicle/'+(knownVehicle(mode)?mode:''))
   return (knownVehicle(mode)?'Inspecting '+vehicles[mode].name+'. ':'Vehicle hangar open. ')+'Choose a starting orbit on screen to begin a new flight.'
  }
  if(action==='drive'){
   if(this.hud.view?.hangar?.open)return 'Start a flight before selecting a drive.'
   if(!hasDedicatedDrive(f.s.vehicle)||mode!==f.s.vehicle||amount==null||!validDrive(f.s.vehicle,amount)||
     target!=null||command.inclination!=null)return 'Drive unavailable for the current vehicle.'
   if(f.jump||f.plunge||f.falling||f.s.destroyed||f.ap)return 'Select propulsion in manual flight.'
   const lock=amount?fieldLock(f.s):''
   if(lock)return lock+' · Use '+driveName(f.s.vehicle,0)
   const prior=f.events[0]
   this.action('drive/'+amount)
   return f.events[0]!==prior?f.events[0].text:'Drive selection unavailable.'
  }
  if(this.hud.view?.hangar?.open&&action!=='answer'){
   if(specialFlightActions.includes(action))return 'Return to the active flight before giving this order.'
   this.action('close')
  }
  if(f.falling&&!['answer','pause','resume','camera','telemetry','flight','rate'].includes(action))return 'Free fall is one-way. Select New flight to start again.'
  switch(action){
   case 'deployLander':case 'recoverLander':case 'rendezvous':{
    const why=action==='deployLander'?f.landerUnavailable:action==='recoverLander'?f.recoveryUnavailable:f.rendezvousUnavailable
    if(why)return why
    this.action('flight-silent')
    this.action(action==='deployLander'?'deploy-lander':action==='recoverLander'?'recover-lander':'rendezvous')
    return f.events[0]?.text||'Check the flight log.'
   }
   case 'launchViper':case 'returnViper':case 'recoverViper':{
    if(action==='returnViper'&&f.viperReturning)return 'Viper recovery assist is active.'
    const why=action==='launchViper'?f.viperLaunchUnavailable:action==='returnViper'?f.viperReturnUnavailable:f.viperRecoveryUnavailable
    if(why)return why
    this.action('flight-silent')
    this.action(action==='launchViper'?'launch-viper':action==='returnViper'?'return-viper':'recover-viper')
    return f.events[0]?.text||'Check the flight log.'
   }
   case 'landAtSelene':{
    if(!canLandVehicle(f.s.vehicle)||f.s.descent)return 'Choose a vehicle with lunar landing gear.'
    if(f.s.primary!=='moon'&&target!=='moon')return 'From here, say “Jump to the Moon and land at Selene Terminal” to request both steps.'
    this.action('land-selene')
    return f.events[0]?.text||'Check the flight log.'
   }
   case 'horizon':{
    const hole=target&&isHole(target)?target:isHole(f.d.id)?f.d.id:isFrontier(f.d.id)?'gargantua':isHole(id)?id:'cygnus'
    if(f.jump||f.s.onGround||f.s.destroyed)return 'Start from a clear orbit first.'
    this.action('horizon/'+hole)
    return 'Review the one-way descent at '+B[hole].name+' and confirm on screen.'
   }
   case 'randomPoint':{
    if(f.jump||f.s.onGround||f.s.destroyed||f.d.height<jumpClearance(f.d.id)||f.d.alt<f.d.b.atmos)return 'A random jump requires clear space above the atmosphere or surface.'
    this.action(this.hud.map?'close':'map');this.action('map-random'+(target?'/'+target:''))
    return 'Random arrival preview on the map. Choose Jump to confirm.'
   }
   case 'watchOrbit':{
    if(f.lap)return 'Already watching one orbit.'
    const result=f.watchOrbit()
    if(f.lap)this.action('close')
    return result
   }
   case 'stopOrbit':if(f.lap)return f.watchOrbit();return 'Orbit time-lapse is off.'
   case 'select':return f.select(id)
   case 'orbit':case 'transfer':case 'return':case 'entry':case 'land':
   case 'jump':case 'launch':{
    const goal=action==='launch'?f.s.primary as Id:id
    if(!availableDestination(goal))return 'No launch site here.'
    const inc=command.inclination??undefined
    if(action==='jump'){
     const result=flyCourse(f,{...command,target:goal,mode:'orbit',propulsion:'jump'},this.action)
     n();return result
    }
    if((action==='orbit'||action==='land'||action==='entry')&&(f.s.deep||goal!==f.s.primary))
     return plotOrder(goal,action,this.action,km,inc)
    const res=f.navigate(action,goal,km,inc)
    if(f.guidance&&f.events[0]?.kind!=='warn'){
     this.action('flight-silent')
     const alt=f.pending?f.pending.km*1000:f.guidance.altitude
     const height=isMassiveHole(goal)?fmt(1+alt/B[goal].r,2)+' Schwarzschild radii':dist(alt)+(action==='transfer'&&goal==='jupiter'?' target periapsis':' target altitude')
     return res+(['orbit','transfer','launch'].includes(action)?' · '+height:'')+(inc!=null?' · '+fmt(inc,1)+'° inclination':'')
    }
    return res
   }
   case 'cancel':return f.cancel()
   case 'attitude':if(mode&&Object.hasOwn(modeNames,mode)){
    if(mode==='target'&&target)f.target=target
    return f.setAttitude(mode as Attitude)
   }break
   case 'throttle':
    if(typeof amount==='number'&&!f.s.destroyed&&!f.jump){
     f.setThrottle(amount/100);n()
     return 'Throttle set to '+fmt(clamp(amount,0,100))+'%'
    }
    break
   case 'rate':if(typeof amount==='number'){
     if(f.falling){
      f.setPlayback(amount);n()
      return (f.tesseract?'Tesseract':'Free-fall')+' playback is at '+f.playback+'×'
     }
     f.setRate(amount);n()
     return 'Requested '+f.rate+'× simulation speed'
    }break
   case 'pause':case 'resume':
    if(!f.s.destroyed||f.tesseract){
     f.paused=action==='pause';n()
     return f.paused?'Simulation paused':'Resuming simulation'
    }break
   case 'chute':
    if(f.s.vehicle!=='pl01')return 'Only the PL-01 carries parachutes.'
    if(mode==='on'||mode==='off')return f.setParachutes(mode==='on')
    break
   case 'entryData':
    if(!f.record.count)return 'No entry data recorded yet.'
    this.action('flight-silent');this.action('record')
    return 'Showing atmospheric entry data.'
   case 'gear':case 'shield':
    if(action==='gear'&&f.s.vehicle==='viper'&&(mode==='on'||mode==='off'))
     return f.setViperGear(mode==='on')??'Recovery gear is locked during this phase.'
    const locked=action==='gear'&&gearLock(f)
    if(locked)return locked
    if(action==='gear'&&f.s.descent)return 'The landing gear stayed with the descent stage.'
    if(isCarrier(f.s.vehicle))return carrierName(f.s.vehicle)+' is designed for orbit. Deploy the PL-01 to operate landing systems.'
    if(!canLandVehicle(f.s.vehicle,!!f.d.b.atmos))return f.s.spec.name+' has no landing mode here.'
    if(f.s.vehicle!=='pl01'&&f.s.vehicle!=='starship'&&action==='shield')return 'This lander has no deployable heat shield.'
    if(f.s.vehicle==='starship'&&action==='shield')return 'Starship uses fixed ceramic tiles. Aim the tiled belly into the airflow.'
    if(mode==='on'||mode==='off'){
     if(f.ap||f.s.onGround)return 'Manual deployment unavailable during autopilot or ground contact.'
     if(action==='gear')f.s.gearDown=mode==='on'
     else f.s.shieldOpen=mode==='on'
     return (action==='gear'?'Landing gear':'Heat shield')+(mode==='on'?' deploying':' retracting')
    }break
   case 'camera':
    if(f.tesseract){
     if(mode==='inside'||mode==='outside'){
      if(f.tesseract.inside!==(mode==='inside'))this.action('change-camera')
      else this.action('flight-silent')
      return mode==='inside'?'Inside the tesseract. Drag to look around.':'Viewing the tesseract from outside.'
     }
     if(mode==='projection'||mode==='target'){
      const index=echoes.findIndex(world=>world===target)
      if(index<0)return 'Choose Earth, Miller, Mann or Edmunds.'
      this.action('flight-silent')
      this.action('echo/'+index)
      return 'Showing the projection of '+B[echoes[index]].name+'.'
     }
     return 'Try “Go inside”, “Go outside” or “Show Mann”.'
    }
    if(mode==='sky'){
     if(f.d.id!=='mann'||!f.s.onGround||f.jump)return 'The frozen sky view is available after landing on Mann.'
     this.action('ice-sky')
     return 'Looking up from Mann. Tap the eye to return.'
    }
    if(mode==='inside'||mode==='outside'||mode==='projection')return 'That view is available in the tesseract at the end of the Gargantua descent.'
    if(f.falling&&(f.falling.hullLost||mode==='target'||mode==='weather'))return 'Drag to look around in free fall.'
    if(mode==='target'&&target==='gargantua'&&isFrontier(f.s.primary)){
     this.action('watch-disk');return 'Tracking Gargantua from '+f.d.b.name+'.'
    }
    if(mode==='weather'){
     if(!this.hud.view.rig.observe(f,target||undefined))return 'Coast with autopilot off, then choose a local world with clouds from Camera.'
     this.action('flight-silent')
     return 'Showing '+B[this.hud.view.rig.weatherId].name+' cloud motion in daylight.'
    }
    if(mode&&['chase','orbit','target','cockpit'].includes(mode)){
     if(target)f.target=target
     this.hud.view.rig.change(mode as CameraMode);this.action('flight-silent')
     return 'Camera set to '+mode
    }break
   case 'clocks':
    if(regionOf(f.d.id)!=='gargantua')return 'Compare clocks is available in the Gargantua system.'
    this.action('clocks')
    if(target&&isFrontier(target))this.action('compare/'+target)
    return 'Showing the clock comparison.'
   case 'atlas':this.action('atlas');return 'Showing the star atlas.'
   case 'interstellar':this.action('map-stars');return 'Showing the interstellar map.'
   case 'map':case 'flight':this.action(action);return 'Showing '+action+' view'
   case 'telemetry':if(f.falling){this.action('fall-info');return f.tesseract?'Tesseract details on screen.':'Free-fall data on screen.'}
    this.action('flight');if(!this.hud.showData)this.hud.toggleData();return 'Flight data on screen.'
   case 'answer':return message||'Please repeat your request.'
  }
  return 'Unable to execute. Check the current flight mode.'
 }
 type(input:string){
  const text=input.trim().slice(0,600)
  if(!text||this.active||this.thinking)return
  if(/\bsk-[a-zA-Z0-9_-]{8,}/.test(text)){
   this.remember('assistant','Add a key through Settings → OpenAI API key. It was not added to the conversation.')
   return
  }
  if(this.useLuna)return this.askLuna(text)
  this.remember('user',text)
  const cmd=localPilot(text,currentState(this.hud)),seq=this.sequence
  if(atlasAction(cmd.action)){
   const result=this.atlasRequest(cmd)
   this.remember('assistant',result)
   if((cmd.action==='course'||cmd.action==='gate-order')&&!document.querySelector('#chat-log'))this.caption(result)
   return
  }
  const reply=()=>{
   if(this.sequence!==seq)return
   const response=this.execute(cmd)
   this.remember('assistant',response)
   if(!document.querySelector('#chat-log'))this.caption(response)
  }
  const calculation=this.copilot?.prepare(cmd.action,cmd.mode)
  if(calculation)return calculation.then(reply)
  reply()
 }
 async setLuna(on:boolean){
  if(this.active)return
  if(!on){this.request?.abort();this.request=undefined}
  else if(!await this.access.requireKey('luna')||!this.access.valid||document.hidden)return
  this.useLuna=on
  this.changed()
 }
 private async askLuna(text:string){
  if(!this.access.valid||this.request){this.useLuna=false;this.changed();return}
  const job=this.request=new AbortController()
  const prior=this.log.filter(m=>m.luna).slice(-6)
  this.remember('user',text,false,true)
  try{
   const result=await this.interpret(text,prior,job.signal)
   if(this.request!==job)return
   this.remember('assistant',result,false,true)
   if(!document.querySelector('#chat-log'))this.caption(result)
  }catch(error){
   if(this.request===job)this.remember('assistant',safeIssue(error))
  }finally{if(this.request===job){this.request=undefined;this.changed()}}
 }
 private async interpret(text:string,history:Chat[],signal:AbortSignal){
  const f=this.hud.f,initial=f.startCount,vehicle=f.s
  const command:Command=await plan(text,currentState(this.hud),history,signal,this.access.key())
  const stale=()=>signal.aborted||!this.access.valid||f.startCount!==initial||f.s!==vehicle
  if(stale())return 'Flight changed. Please repeat your request.'
  const result=this.copilot?.prepare(command.action,command.mode)
  if(result)await result
  if(stale())return 'Flight changed. Please repeat your request.'
  const state={primary:f.d.id,target:f.target,gateTarget:f.gateTarget,phase:f.phase,destination:f.liners.pilot?.to,vehicle:f.s.vehicle}
  const special=specialFlightIntent(text,state)
  if(special||specialFlightActions.includes(command.action)){
   if(!special||special.action!==command.action||(special.target??null)!==(command.target??null))
    return 'No flight changes made. Please repeat the order.'
   return this.execute(special)
  }
  const course=courseIntent(text,state)
  const order:Command|undefined=course??imperialIntent(text,f.d.id,f.target,state)
  if(atlasAction(command.action)||order&&atlasAction(order.action)||course){
   // An AI reply cannot substitute a different drive, arrival or gate.
   // Reconstruct a literal order against the current flight state.
   const same=order&&['action','target','mode','propulsion','district','amount','inclination'].every(k=>
    (order[k as keyof Command]??null)===(command[k as keyof Command]??null))
   if(!order||!same)return 'No flight changes made. Please repeat the destination.'
   return atlasAction(order.action)?this.atlasRequest(order):this.execute(order)
  }
  return this.execute(command)
 }
 private atlasRequest(command:Command){
  const run=command.action==='course'?flyCourse:imperialOrder
  const result=run(this.hud.f,command,this.action,this.copilot?.busy)
  if(command.action==='gate-order'||command.action==='course')this.hud.update(true)
  return result
 }
 private caption(value:string,ms=5000){
  const c=$('#captions')
  c.textContent=value;c.hidden=!value||!!document.querySelector('#chat-log')
  clearTimeout(this.captionTimer)
  this.captionTimer=window.setTimeout(()=>c.hidden=true,ms)
 }
 private voiceNotice(text:string,kind='info'){
  if(this.copilot?.voiceNotice(text,kind))return
  this.hud.toast(text,kind)
  $('#toast').classList.add('radio-notice')
 }
 private voiceStatus(s:string){
  const on=this.active
  const exit=!on&&document.activeElement?.classList.contains('voice-exit')?document.activeElement.id:''
  for(const el of document.querySelectorAll<HTMLButtonElement>('[data-action="talk"]')){
   const label=on||el.classList.contains('voice-exit')?'Stop voice mode':'Start voice mode'
   el.classList.toggle('live',on)
   el.setAttribute('aria-pressed',String(on))
   el.setAttribute('aria-label',label)
   el.title=label+' (V)'
  }
  $('#talk-text').textContent=s
  if(on)$<HTMLButtonElement>('#fall-mic').disabled=false
  $('#fall-mic span').textContent=on?'Stop':'Voice'
  $('#voice-stop').hidden=!on
  if(exit){
   const next=exit==='panel-stop'?'#panel .panel-top [data-action=close]':exit==='nav-stop'?'#view-switch .chosen':'#restore'
   document.querySelector<HTMLElement>(next)?.focus({preventScroll:true})
  }
  this.changed()
 }
 private stopCapture(){
  clearTimeout(this.resumeTimer);clearTimeout(this.muteTimer)
  this.stream?.getTracks().forEach(t=>t.stop())
  if(this.worker){
   this.worker.port.onmessage=null
   this.worker.port.postMessage('stop')
   this.worker.port.close?.()
  }
  this.source?.disconnect();this.worker?.disconnect()
  this.worker=undefined;this.source=undefined;this.stream=undefined
  this.gate=undefined
  this.sound.setVoiceCapture(false)
 }
 cancel(){
  this.sequence++;this.active=false
  this.request?.abort();this.request=undefined
  this.conversation?.close();this.conversation=undefined
  this.stopCapture()
  this.sound.stopSpeech()
  this.pendingInput=this.pendingReply=this.liveResult=''
  this.voiceStatus('Voice mode')
  this.caption('')
 }
 private listen(seq:number){
  if(this.sequence!==seq||!this.active)return
  if(!this.gate||!this.stream?.getTracks().some(t=>t.readyState==='live')){
   this.cancel()
   this.voiceNotice('Microphone disconnected. Tap Voice mode to reconnect.','warn')
   return
  }
  if(!this.access.valid){
   this.cancel()
   this.voiceNotice('Unlock your OpenAI key in Settings.')
   return
  }
  this.gate?.resume()
  this.voiceStatus('Listening…')
 }
 private conversationFor(seq:number){
  const live=()=>this.sequence===seq&&this.active
  return new LiveConversation(this.sound,{
   key:()=>this.access.key(),
   status:status=>{if(live())this.voiceStatus(status)},
   heard:text=>{
    if(!live())return
    this.pendingInput=text
    this.caption(text,7000);this.changed()
   },
   act:async(text,signal)=>{
    if(!live())return ''
    const result=await this.interpret(text,this.log.filter(m=>m.voice).slice(-6),signal)
    if(live()){
     this.liveResult=result
     this.caption(result,6500);this.changed()
    }
    return result
   },
   spoken:reply=>{
    if(!live())return
    this.pendingReply=reply;this.caption(reply,6300);this.changed()
   },
   done:clear=>{
    if(!live())return
    const question=this.pendingInput,reply=this.pendingReply||this.liveResult
    this.pendingInput=this.pendingReply=this.liveResult=''
    if(question)this.remember('user',question,true)
    if(reply)this.remember('assistant',reply,true)
    if(clear)this.emptyTurns=0
    else if(++this.emptyTurns>=2){
     this.cancel()
     this.voiceNotice('Voice stopped after two unclear turns. Tap to retry.','warn')
     return
    }else this.voiceNotice('No speech detected. Listening again.','warn')
    this.resumeTimer=window.setTimeout(()=>this.listen(seq),240)
   },
   failure:message=>{
    if(!live())return
    if(this.pendingInput)this.remember('user',this.pendingInput,true)
    if(this.liveResult)this.remember('assistant',this.liveResult,true)
    this.remember('assistant',message,true)
    this.cancel();this.voiceNotice(message,'warn')
   }
  })
 }
 async toggle(){
  if(this.access.shown)return
  if(this.active){this.cancel();return}
  if(document.hidden||document.querySelector('#display-error,#boot'))return
  // A previous disconnect warning must not suggest capture is still off
  // after the pilot explicitly requests a new connection.
  this.copilot?.clearVoiceNotice()
  if($('#toast').classList.contains('radio-notice'))$('#toast').hidden=true
  if(this.thinking)return
  if(!this.access.valid&&!await this.access.requireKey())return
  if(document.hidden||!this.access.valid||this.active||document.querySelector('#display-error,#boot'))return
  const seq=++this.sequence
  if(!window.RTCPeerConnection){
   this.voiceNotice('Voice needs WebRTC. You can use Luna in the flight computer.','warn')
   return
  }
  if(!navigator.mediaDevices?.getUserMedia){
   this.voiceNotice('Microphone unavailable. Type a command instead.','warn')
   if(!document.querySelector('#chat-log'))this.action('computer')
   return
  }
  this.emptyTurns=0
  this.active=true;this.sound.stopSpeech()
  this.voiceStatus('Connecting…')
  let stream:MediaStream|undefined
  try{
   this.sound.setVoiceCapture(true)
   const run=this.sound.unlock().catch(()=>null)
   stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false})
   if(this.sequence!==seq){stream.getTracks().forEach(t=>t.stop());return}
   this.stream=stream
   const disconnected=()=>{
    if(this.sequence===seq){this.cancel();this.voiceNotice('Microphone disconnected.','warn')}
   }
   for(const track of stream.getTracks()){
    track.onended=disconnected
    track.onmute=()=>{
     if(this.sequence!==seq)return
     clearTimeout(this.muteTimer)
     this.muteTimer=window.setTimeout(()=>{if(track.muted)disconnected()},3500)
    }
    track.onunmute=()=>{if(this.sequence===seq)clearTimeout(this.muteTimer)}
   }
   const ctx=await run
   if(this.sequence!==seq)return
   if(!ctx)throw Error('Audio unavailable')
   if(!this.workletLoaded){await ctx.audioWorklet.addModule(base+'microphone.js');this.workletLoaded=true}
   if(this.sequence!==seq)return
   const worker=this.worker=new AudioWorkletNode(ctx,'perilune-mic')
   worker.onprocessorerror=disconnected
   const live=this.conversation=this.conversationFor(seq)
   const gate=this.gate=new SpeechGate(()=>live.begin(),frame=>live.feed(frame),()=>live.end())
   worker.port.onmessage=e=>{
    if(this.sequence===seq&&e.data instanceof ArrayBuffer)gate.push(e.data)
   }
   const source=this.source=ctx.createMediaStreamSource(stream)
   this.listen(seq)
   source.connect(worker).connect(ctx.destination)
  }catch{
   stream?.getTracks().forEach(t=>t.stop())
   if(this.sequence!==seq)return
   this.cancel()
   this.voiceNotice('Microphone unavailable. Allow microphone access or type a command.','warn')
   if(!document.querySelector('#chat-log'))this.action('computer')
  }
 }
 messages(){
  const rows=this.log.slice(-32)
  if(this.pendingInput)rows.push({role:'user',content:this.pendingInput})
  if(this.pendingReply||this.liveResult)rows.push({role:'assistant',content:this.pendingReply||this.liveResult})
  if(!rows.length&&!this.active)return '<div class="chat-info">'+icon('AudioWaveform',32)+'<h3>Flight computer</h3><p>'+(this.useLuna?'Ask Luna about your flight or give a navigation order.':'Type a flight command or select Luna to ask in your own words.')+' Tap the mic to start or stop voice.</p></div>'
  return rows.map(({role,content})=>'<div class="msg '+role+'"><small>'+(role==='user'?'Pilot':'Computer')+'</small><p>'+esc(content)+'</p></div>').join('')+(this.thinking?'<small class="thinking">Processing…</small>':'')
 }
}
