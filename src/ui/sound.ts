import {OdysseyAudio} from '../odyssey/sound'
import {Acoustics,type Field} from '../expedition/equipment/acoustic'
import {isGiant} from '../sim/world'
import {fieldSurge} from '../sim/drive'
import {ThunderClock} from '../view/weather-clock'
import type {Flight} from '../sim/flight'
import type {Surface} from '../view/surface'
import {isPort,linerFrame,toBore,approachZ,type PassagePilot} from '../sim/heighliner'
import {hasDedicatedDrive,isDuneVehicle,type VehicleId,type WarpShip} from '../sim/vehicles'
import {clamp,seeded,smooth} from '../sim/math'
import {ImperialAudio} from './imperial-audio'
import {pwaStatus} from '../pwa'
type AudioSessionType='playback'|'play-and-record'
type AudioSessionNavigator=Navigator&{audioSession?:{type:string}}
type Band={gain:GainNode,filter:BiquadFilterNode}
type DriveVoice={
 active:boolean,trim:Band,plasma:Band,port:Band,starboard:Band,resonance:OscillatorNode,carrier:GainNode,
}
type PannedBand=Band&{pan:StereoPannerNode}
type LinerVoice={proximity:PannedBand,thrum:PannedBand,seam:PannedBand}
type HardwareFrame={flight:Flight,ship:Flight['s'],carrier:Flight['carrier'],start:number,time:number,audible:boolean,
 countdown?:number,progress?:number,recovering:boolean,gearDown:boolean,gear:number,ground:boolean}
// Mechanical sound is heard through the hull. No external sound in a vacuum.
export class Sound{
 enabled=false
 field?:()=>Field
 spatial=true
 intercom=false
 private effects?:Acoustics
 mixSettings(){
  this.effects?.setHeadphones(this.spatial)
  this.effects?.setRadio(this.intercom)
 }
 notify(text:string){if(this.enabled&&this.ctx?.state==='running')this.effects?.notify(text)}
 voice=true
 ctx?:AudioContext
 master?:GainNode
 engine?:GainNode
 air?:GainNode
 private airCut?:BiquadFilterNode
 fold?:Band
 junction?:GainNode
 thunder?:Band
 private echoes=new ThunderClock()
 rumble?:BiquadFilterNode
 private noise?:AudioBuffer
 private machinery?:{hull:Band,pump:Band,flutter:BiquadFilterNode}
 private burning=false
 private drives=new Map<WarpShip,DriveVoice>()
 private imperial?:ImperialAudio
 private odyssey?:OdysseyAudio
 private liner?:LinerVoice
 private previousLinerPilot?:PassagePilot
 private previousLinerHere?:string
 private previousLinerArrival?:string
 private previousShip?:Flight['s']
 private previousCarrier?:Flight['s']
 private hardware?:{bus:GainNode,rail:Band,prior?:HardwareFrame}
 radio?:GainNode
 playing=new Set<AudioBufferSourceNode>()
 until=0
 private capturing=false
 private routeAudio(type:AudioSessionType){
  if(typeof navigator==='undefined'||!pwaStatus().ios)return
  try{
   const session=(navigator as AudioSessionNavigator).audioSession
   if(session&&session.type!==type)session.type=type
  }catch{
   // Older WebKit builds may expose the API without supporting both modes.
  }
 }
 setVoiceCapture(active:boolean){
  if(this.capturing===active)return
  this.capturing=active
  this.routeAudio(active?'play-and-record':'playback')
 }
 async unlock(){
  this.routeAudio(this.capturing?'play-and-record':'playback')
  if(!this.ctx){
   const ctx=this.ctx=new AudioContext({latencyHint:'interactive'})
   this.master=ctx.createGain();this.master.connect(ctx.destination)
   this.master.gain.value=this.enabled?.57:0
   this.radio=ctx.createGain();this.radio.connect(ctx.destination)
   const buf=this.noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),data=buf.getChannelData(0),rand=seeded(88)
   for(let i=0;i<data.length;i++)data[i]=rand()*2-1
   if(this.field&&typeof ctx.createPanner==='function'){
    this.effects=new Acoustics(ctx,buf,this.master,this.radio,this.spatial)
    this.mixSettings()
   }
   const gen=(hz:number,q:number,out:AudioNode=this.master!)=>{
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
    source.buffer=buf;source.loop=true;filter.type='lowpass';filter.frequency.value=hz;filter.Q.value=q
    gain.gain.value=0;source.connect(filter).connect(gain).connect(out);source.start()
    return {gain,filter}
   }
   const linerBand=(hz:number,q:number,pan:number,type:BiquadFilterType):PannedBand=>{
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain(),panner=ctx.createStereoPanner()
    source.buffer=buf;source.loop=true;filter.type=type;filter.frequency.value=hz;filter.Q.value=q
    gain.gain.value=0;panner.pan.value=pan
    source.connect(filter).connect(gain).connect(panner).connect(this.master!)
    source.start()
    return {gain,filter,pan:panner}
   }
   this.liner={
    proximity:linerBand(310,1.25,-.2,'lowpass'),
    thrum:linerBand(122,2.1,0,'lowpass'),
    seam:linerBand(630,1.6,0,'bandpass')
   }
   const engine=gen(230,2.4,this.effects?.drive)
   this.engine=engine.gain;this.rumble=engine.filter
   const air=gen(1700,.48)
   this.air=air.gain;this.airCut=air.filter
   this.thunder=gen(95,5.1,this.effects?.weather)
   this.fold=gen(420,3.8)
   this.junction=gen(85,7.3).gain
   const bus=ctx.createGain()
   bus.connect(this.master)
   this.hardware={bus,rail:gen(138,1.32,bus)}
  }
  if(this.ctx.state!=='running')await this.ctx.resume()
  return this.ctx
 }
 // Two independently looping bands, with slightly different stereo positions
 // and periods. Slow filtered pressure fluctuations shake the pump housing.
 private machineNoise(ctx:AudioContext,noise:AudioBuffer,master:GainNode){
  const band=(offset:number,pan:number,q:number,modulator?:GainNode)=>{
   const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain(),panner=ctx.createStereoPanner()
   source.buffer=noise;source.loop=true;source.loopEnd=noise.duration-offset*.25
   filter.type='bandpass';filter.Q.value=q
   gain.gain.value=0;panner.pan.value=pan
   source.connect(filter)
   if(modulator)filter.connect(modulator).connect(gain)
   else filter.connect(gain)
   gain.connect(panner).connect(master);source.start(ctx.currentTime,offset)
   return {gain,filter}
  }
  const source=ctx.createBufferSource(),flutter=ctx.createBiquadFilter(),pressure=ctx.createGain(),vibration=ctx.createGain()
  source.buffer=noise;source.loop=true;source.playbackRate.value=.021
  flutter.type='lowpass';flutter.frequency.value=12;pressure.gain.value=1.8
  source.connect(flutter).connect(pressure).connect(vibration.gain);source.start(ctx.currentTime)
  const hull=band(.43,-.23,1.8),pump=band(1.71,.26,3.2,vibration)
  return {hull,pump,flutter}
 }
 // Each filter band is driven by its own offset into the pressure noise.
 // The field's quiet oscillator represents a single changing hull resonance.
 private driveVoice(ctx:AudioContext,noise:AudioBuffer,master:GainNode,enterprise:boolean):DriveVoice{
  const band=(hz:number,q:number,offset:number,pan:number,type:BiquadFilterType,out:AudioNode):Band=>{
   const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain(),panner=ctx.createStereoPanner()
   source.buffer=noise;source.loop=true;source.loopEnd=noise.duration-offset*.15
   filter.type=type;filter.Q.value=q;filter.frequency.value=hz
   gain.gain.value=0;panner.pan.value=pan
   source.connect(filter).connect(gain).connect(panner).connect(out)
   source.start(ctx.currentTime,offset)
   return {gain,filter}
  }
  const conduction=this.effects?.drive??master
  const trim=band(enterprise?104:224,enterprise?2.3:1.55,.18,0,enterprise?'lowpass':'bandpass',conduction)
  const plasma=band(enterprise?410:910,enterprise?1.9:.82,1.31,0,'bandpass',conduction)
  const port=band(enterprise?106:53,enterprise?1.4:3.1,.64,-.51,'bandpass',master)
  const starboard=band(enterprise?346:243,enterprise?1.55:1.1,2.13,.53,'bandpass',master)
  const resonance=ctx.createOscillator(),carrier=ctx.createGain()
  resonance.type=enterprise?'sine':'triangle';resonance.frequency.value=enterprise?73:42
  carrier.gain.value=0;resonance.connect(carrier).connect(master);resonance.start()
  return {active:false,trim,plasma,port,starboard,resonance,carrier}
 }
 private silenceDrive(voice:DriveVoice,t:number){
  if(!voice.active)return
  voice.active=false
  for(const band of [voice.trim,voice.plasma,voice.port,voice.starboard])band.gain.gain.setTargetAtTime(0,t,.045)
  voice.carrier.gain.setTargetAtTime(0,t,.045)
 }
 private mixDrive(vehicle:VehicleId,trim:number,field:number,junction:number,t:number,surge:number){
  for(const [id,voice] of this.drives)if(id!==vehicle||!trim&&!field||!this.enabled)this.silenceDrive(voice,t)
  if(!this.enabled||!hasDedicatedDrive(vehicle)||!trim&&!field)return
  const enterprise=vehicle==='enterprise'
  let voice=this.drives.get(vehicle)
  if(!voice){
   voice=this.driveVoice(this.ctx!,this.noise!,this.master!,enterprise)
   this.drives.set(vehicle,voice)
  }
  voice.active=true
  const {port,starboard,plasma,resonance,carrier}=voice,body=voice.trim
  const flutter=1+.09*Math.sin(t*(enterprise?41:64))+.06*Math.sin(t*(enterprise?13:19))
  const phase=1+.13*Math.sin(t*(enterprise?9.5:15.3))+.09*Math.sin(t*(enterprise?5.7:8.7))
  body.filter.frequency.setTargetAtTime(enterprise?98+91*trim:203+133*trim,t,.08)
  body.gain.gain.setTargetAtTime(trim*(enterprise?.96:.61)*flutter,t,.074)
  plasma.filter.frequency.setTargetAtTime(enterprise?352+263*trim:720+730*trim,t,.075)
  plasma.gain.gain.setTargetAtTime(trim*(enterprise?.16:.33),t,.08)
  // When the high field opens, the two mechanical resonances separate.
  // A cut or an approach makes them settle with the actual field speed.
  port.filter.frequency.setTargetAtTime((enterprise?89+53*field-30*junction:46+33*field-16*junction)*(1-.24*surge),t,.078)
  starboard.filter.frequency.setTargetAtTime((enterprise?267+199*field+148*junction:167+132*field-87*junction)*(1+.89*surge),t,.077)
  port.gain.gain.setTargetAtTime(field*(enterprise?.54:1.09)*phase+.48*junction,t,.09)
  starboard.gain.gain.setTargetAtTime(field*(enterprise?.43:.37)/phase+.17*junction,t,.088)
  resonance.frequency.setTargetAtTime((enterprise?68+31*field-14*junction:38+17*field-10*junction)*(1+.43*surge),t,.10)
  carrier.gain.setTargetAtTime(field*(enterprise?.036:.021)*phase,t,.072)
 }
 private mixEngine(vehicle:VehicleId,power:number,quiet:boolean,field=0,junction=0,surge=0,f?:Flight,rotation?:Field['rotation'],surface?:Surface){
  const ctx=this.ctx
  if(!ctx||ctx.state!=='running'||!this.master||!this.noise||!this.engine||!this.rumble)return
  const t=ctx.currentTime,demand=Math.sqrt(clamp(power))
  this.master.gain.setTargetAtTime(this.enabled?(quiet?.065:.57):0,t,.045)
  this.mixDrive(vehicle,demand,Math.sqrt(clamp(field)),junction,t,surge)
  const dune=isDuneVehicle(vehicle)
  if(dune&&this.enabled&&!f?.paused&&!f?.s.destroyed&&!f?.tesseract){
   this.imperial??=new ImperialAudio(ctx,this.noise,this.master)
   this.imperial.update(vehicle,power,this.spatial,f,field,rotation,surface)
  }else this.imperial?.fade()
  const amount=hasDedicatedDrive(vehicle)||dune?0:demand
  const carrier=vehicle==='galactica',rocket=vehicle==='starship',fusion=vehicle==='aurora',plasma=vehicle==='lyra',viper=vehicle==='viper'
  const cutoff=carrier ? 54+48*amount : fusion ? 78+81*amount : plasma ? 94+58*amount : rocket ? 112+125*amount : viper ? 172+171*amount : 125+180*amount
  this.rumble.frequency.setTargetAtTime(cutoff,t,.07)
  // Let the active release envelope finish, including the shorter one when
  // returning directly from a full-power hangar preview to a coasting ship.
  if(!amount&&!this.burning)return
  this.burning=amount>0
  this.engine.gain.setTargetAtTime(amount*(carrier ? 1.19 : fusion ? 1.02 : rocket ? .91 : viper ? .65 : .81),t,carrier||fusion ? .24 : viper ? .065 : .097)
  if(!this.machinery&&this.enabled&&vehicle!=='pl01'&&amount>0)
   this.machinery=this.machineNoise(ctx,this.noise,this.master)
  if(!this.machinery)return
  const {hull,pump,flutter}=this.machinery
  if(vehicle!=='pl01'){
   flutter.frequency.setTargetAtTime(carrier?3.7:fusion?8.2:plasma?12.3:viper?32:23,t,.09)
   hull.filter.frequency.setTargetAtTime(carrier?115+66*amount:fusion?125+95*amount:132+164*amount,t,.12)
   pump.filter.frequency.setTargetAtTime(carrier?278+117*amount:fusion?370+300*amount:plasma?650+545*amount:490+885*amount,t,carrier||fusion ? .32 : .08)
  }
  hull.gain.gain.setTargetAtTime(amount*(carrier ? .42 : rocket ? .32 : vehicle==='pl01'?0:.18),t,carrier ? .19 : .075)
  pump.gain.gain.setTargetAtTime(amount*(carrier ? .22 : rocket ? .19 : vehicle==='pl01'?0:.12),t,carrier ? .28 : .12)
 }
 private mechanicalHit(ctx:AudioContext,out:GainNode,delay:number,hz:number,q:number,level:number,duration:number,attack=.009,fallTo=0){
  const t=ctx.currentTime+delay,source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
  source.buffer=this.noise!
  filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=q
  if(fallTo){
   filter.frequency.setValueAtTime(hz,t)
   filter.frequency.exponentialRampToValueAtTime(fallTo,t+duration*.55)
  }
  gain.gain.setValueAtTime(0,t)
  gain.gain.linearRampToValueAtTime(level,t+attack)
  gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
  gain.gain.linearRampToValueAtTime(0,t+duration+.01)
  source.connect(filter).connect(gain).connect(out)
  source.start(t,delay*6);source.stop(t+duration+.015)
  source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect()}
 }
 // Short, damped impacts from the flight pod. On release the latch opens
 // before the pneumatic bleed. On docking the collar seats before locking.
 private latch(ctx:AudioContext,recovery:boolean){
  const {master,noise}=this
  if(!this.enabled||!master||!noise)return
  const hit=(delay:number,hz:number,q:number,level:number,duration:number,attack=.004)=>
   this.mechanicalHit(ctx,master,delay,hz,q,level,duration,attack)
  if(recovery){
   hit(0,108,1.4,2,.56)
   hit(.014,377,1.5,.76,.23)
   hit(.127,860,2.1,.78,.15)
   hit(.137,182,1.75,1.1,.34)
  }else{
   hit(0,738,1.2,.92,.16)
   hit(.048,165,1.4,1.36,.4)
   hit(.067,1630,.75,.19,.53,.026)
  }
 }
 private flightHardware(f:Flight,ctx:AudioContext,still:boolean){
  const hardware=this.hardware
  if(!hardware)return
  const {s,carrier}=f,{bus,rail,prior}=hardware,t=ctx.currentTime
  const audible=this.enabled&&!still&&!f.jump&&!f.tesseract
  const progress=f.viperLaunchProgress,countdown=f.viperLaunchCountdown
  const recovering=f.viperReturning,selene=f.seleneLander&&s.vehicle==='pl01'&&s.primary==='moon'
  const phase=progress===undefined?0:Math.sqrt(progress)
  const running=audible&&progress!==undefined&&countdown===0
  rail.filter.frequency.setTargetAtTime(138+146*phase,t,.077)
  rail.gain.gain.setTargetAtTime(running?(.18+.11*phase)*clamp(s.load/3.35):0,t,running?.065:.042)
  bus.gain.setTargetAtTime(audible?1:0,t,.022)
  hardware.prior={flight:f,ship:s,carrier,start:f.startCount,time:f.time,audible,progress,countdown,recovering,
   gearDown:s.gearDown,gear:s.gear,ground:s.onGround}
  if(!audible||!prior?.audible||prior.flight!==f||prior.start!==f.startCount||prior.time>f.time)return
  const hit=(delay:number,hz:number,level:number,duration:number,fallTo=0)=>
   this.mechanicalHit(ctx,bus,delay,hz,1.25,level,duration,.009,fallTo)
  if(s.vehicle==='viper'&&carrier===prior.ship&&countdown!==undefined){
   hit(0,395,.38,.16,220)
   hit(.032,119,.44,.28,81)
  }else if(s.vehicle==='galactica'&&prior.ship.vehicle==='viper'&&s===prior.carrier&&!carrier){
   hit(0,98,.37,.31,65)
   hit(.085,375,.29,.19,173)
  }else if(prior.ship===s){
   if(countdown!==undefined&&(prior.countdown??0)>1&&countdown<=1)hit(0,504,.24,.14,241)
   if(running&&(prior.countdown??0)>0)hit(0,178,.37,.24,98)
   if(prior.progress!==undefined&&progress===undefined&&carrier===prior.carrier&&carrier){
    hit(0,562,.29,.16,330)
    hit(.019,130,.42,.29,72)
   }
   if(recovering&&!prior.recovering){
    hit(0,420,.27,.15,296)
    hit(.039,190,.33,.32,108)
   }
   if(selene){
    if(s.onGround&&!prior.ground&&f.lastContact>0){
     const load=.36+.23*clamp(f.lastContact/5.5)
     hit(0,115,load,.37,61)
     hit(.047,320,.29,.24,125)
    }else if(s.gearDown&&!prior.gearDown){
     hit(0,500,.27,.19,360)
     hit(.06,265,.37,.59,160)
    }else if(s.gearDown&&prior.gear<.99&&s.gear>=.99)hit(0,240,.29,.24,124)
   }
  }
 }
 tick(state=false){
  if(!this.enabled||!this.ctx||!this.master)return
  const c=this.ctx,osc=c.createOscillator(),gain=c.createGain(),now=c.currentTime
  osc.type='sine';osc.frequency.setValueAtTime(state?1170:660,now)
  osc.frequency.exponentialRampToValueAtTime(360,now+.041)
  gain.gain.setValueAtTime(.052,now);gain.gain.exponentialRampToValueAtTime(.0001,now+.053)
  osc.connect(gain).connect(this.master);osc.start(now);osc.stop(now+.06)
 }
 private fadeFlight(t:number){
  this.odyssey?.stop()
  this.effects?.fade()
  this.air?.gain.setTargetAtTime(0,t,.035)
  this.fold?.gain.gain.setTargetAtTime(0,t,.035)
  this.junction?.gain.setTargetAtTime(0,t,.035)
  if(this.hardware){
   this.hardware.prior=undefined
   this.hardware.rail.gain.gain.setTargetAtTime(0,t,.035)
   this.hardware.bus.gain.setTargetAtTime(0,t,.035)
  }
  if(this.liner)for(const band of Object.values(this.liner)){
   band.gain.gain.cancelScheduledValues(t)
   band.gain.gain.setTargetAtTime(0,t,.035)
  }
  if(this.thunder){
   this.thunder.gain.gain.cancelScheduledValues(t)
   this.thunder.gain.gain.setTargetAtTime(0,t,.035)
  }
 }
 // When the render loop is suspended, a looping source must not hold
 // its last peak until the user gets back from signing in.
 fadeCabin(){
  if(!this.ctx||!this.master)return
  const t=this.ctx.currentTime
  this.master.gain.cancelScheduledValues(t)
  this.master.gain.setTargetAtTime(0,t,.035)
  this.burning=false
  this.engine?.gain.setTargetAtTime(0,t,.035)
  this.machinery?.hull.gain.gain.setTargetAtTime(0,t,.035)
  this.machinery?.pump.gain.gain.setTargetAtTime(0,t,.035)
  for(const voice of this.drives.values())this.silenceDrive(voice,t)
  this.imperial?.fade()
  this.fadeFlight(t)
 }
 previewEngine(vehicle:VehicleId,power:number,quiet=false,field=0){
  if(!this.ctx||this.ctx.state!=='running')return
  this.fadeFlight(this.ctx.currentTime)
  this.mixEngine(vehicle,Number.isFinite(power)?power:0,quiet,Number.isFinite(field)?field:0)
 }
 update(f:Flight,quiet=false,surface?:Surface){
  const ctx=this.ctx
  const linerPilot=f.liners.pilot
  const seam=linerPilot?this.previousLinerPilot===linerPilot&&!!this.previousLinerHere&&this.previousLinerHere!==linerPilot.here:
   !this.previousLinerPilot&&!!f.liners.arrived&&f.liners.arrived!==this.previousLinerArrival
  this.previousLinerPilot=linerPilot
  this.previousLinerHere=linerPilot?.here
  this.previousLinerArrival=f.liners.arrived
  // Follow the same carrier across a handover. Resetting the scenario or
  // attempting an unsafe docking must not trigger the catches.
  const release=f.s.vehicle==='pl01'&&!!f.carrier&&f.carrier===this.previousShip
  const recovery=this.previousShip?.vehicle==='pl01'&&f.s===this.previousCarrier&&!f.carrier
  this.previousShip=f.s;this.previousCarrier=f.carrier
  if(!ctx||ctx.state!=='running'||!this.master||!this.engine||!this.air||!this.rumble||!this.fold||!this.junction)return
  const t=ctx.currentTime
  const still=f.paused||!!f.s.destroyed
  if(release||recovery)this.latch(ctx,recovery)
  this.flightHardware(f,ctx,still)
  if(this.enabled&&f.odyssey){
   this.odyssey??=new OdysseyAudio(ctx,this.master)
   this.odyssey.update(f,this.spatial)
  }else this.odyssey?.stop()
  const view=this.effects&&this.field?this.field():undefined
  const passage=f.paused?0:(f.jump?.intensity||0)
  const contact=passage*Math.exp(-(((f.jump?.fraction||0)-.554)**2)*99)
  const fieldJump=f.jump?.prism===3||f.jump?.prism===4
  const field=hasDedicatedDrive(f.s.vehicle)&&f.s.fieldSpeed>0
  const burn=still?0:f.s.burn
  this.mixEngine(f.s.vehicle,fieldJump||field?0:burn,quiet||!!view?.drive,
   still?0:fieldJump?passage:field?burn:0,fieldJump&&!still?contact:0,field?fieldSurge(f.s.fieldSpeed):0,f,view?.rotation,surface)
  const giant=isGiant(f.d.id)
  if(this.thunder){
   const listener=giant&&view?{rotation:view.rotation,d:f.d}:undefined
   const {snap,roll}=this.echoes.sample(f.d.id,f.startCount,f.clock,f.d.air.pressure,f.d.air.sound,still||!giant,listener)
   const desert=this.imperial?.desertRoll??0
   this.thunder.filter.frequency.setTargetAtTime(desert?62+44*desert:82+116*snap+22*roll,t,.055)
   const gain=this.thunder.gain.gain
   gain.cancelScheduledValues(t)
   gain.setTargetAtTime(Math.min(1.45,1.52*snap+roll+desert),t,still||!giant&&!desert?.035:snap>.2?.022:.21)
   // Bound the crack even if WebGL stalls during a shader compilation.
   gain.setTargetAtTime(0,t+.17,.24)
  }
  if(this.enabled&&view)this.effects!.update(f,view,giant?this.echoes.direction:undefined)
  else this.effects?.fade()
  // Keep the wind tied to dynamic pressure. In giant cloud layers,
  // buffeting varies even during a long descent at terminal velocity.
  const wind=still?0:clamp(Math.sqrt(f.d.pressure/3e4))
  const bars=giant?f.d.air.pressure*1e-5:0,depth=smooth(bars,18,340)
  const phase=f.clock
  const gust=bars>.12?smooth(bars,.12,1)*(.45*Math.sin(1.83*phase+.54*Math.sin(.63*phase))
    +.31*Math.sin(.97*phase)+.24*Math.sin(4.29*phase)):0
  this.airCut?.frequency.setTargetAtTime(1700-610*depth+190*gust,t,.2)
  const dune=isDuneVehicle(f.s.vehicle)
  this.air.gain.setTargetAtTime(wind*(dune?.19:.33)*(1-.12*depth+.135*gust),t,dune&&!wind?.055:.26)
  const fold=fieldJump?0:passage,pulse=fieldJump?0:contact
  this.fold.filter.frequency.setTargetAtTime(220+510*fold-570*pulse,t,.065)
  this.fold.gain.gain.setTargetAtTime(.38*fold,t,.09)
  this.junction.gain.setTargetAtTime(.22*fold+1.36*pulse,t,.067)
  this.mixLiner(f,t,still,quiet||!!view?.drive,seam)
 }
 private mixLiner(f:Flight,t:number,still:boolean,quiet:boolean,seam:boolean){
  const voice=this.liner
  if(!voice)return
  const pilot=f.liners.pilot
  let proximity=0,pan=0
  if(!pilot&&isPort(f.s.primary)){
   const distance=f.liners.distance(f.s,f.time)
   if(Number.isFinite(distance)&&distance<70000){
    const local=toBore(linerFrame(f.s.primary,f.time),f.s.p)
    proximity=1-smooth(distance,7000,70000)
    pan=clamp(local.x/7000,-.58,.58)
   }
  }
  const interior=pilot?1-smooth(Math.abs(pilot.p.z),5000,approachZ):0
  const lateral=pilot?clamp(Math.hypot(pilot.p.x,pilot.p.y)/4300,0,1):0
  const scale=still?0:quiet?.32:1
  const near=proximity*scale,inside=interior*(1-.42*lateral)*scale
  voice.proximity.filter.frequency.setTargetAtTime(190+220*proximity,t,.24)
  voice.proximity.gain.gain.setTargetAtTime(near*.052,t,.28)
  voice.proximity.pan.pan.setTargetAtTime(this.spatial?pan:0,t,.19)
  voice.thrum.filter.frequency.setTargetAtTime(76+93*interior+54*lateral,t,.22)
  voice.thrum.gain.gain.setTargetAtTime(inside*.085,t,.24)
  voice.thrum.pan.pan.setTargetAtTime(this.spatial&&pilot?clamp(pilot.p.x/6200,-.32,.32):0,t,.18)
  voice.seam.pan.pan.setTargetAtTime(this.spatial&&pilot?clamp(pilot.p.x/6200,-.24,.24):0,t,.025)
  if(seam&&!still&&this.enabled){
   const gain=voice.seam.gain.gain
   gain.cancelScheduledValues(t);gain.setValueAtTime(0,t)
   gain.linearRampToValueAtTime(quiet?.022:.068,t+.028)
   gain.exponentialRampToValueAtTime(.0001,t+.48)
   gain.linearRampToValueAtTime(0,t+.51)
  }else if(still||!this.enabled){
   voice.seam.gain.gain.cancelScheduledValues(t)
   voice.seam.gain.gain.setTargetAtTime(0,t,.035)
  }
 }
 stopSpeech(){
  for(const s of this.playing)try{s.stop()}catch{}
  this.playing.clear();this.until=0
 }
 speak(data:ArrayBuffer){
  const ctx=this.ctx
  if(!ctx||!this.radio||!this.voice||!data.byteLength)return
  const pcm=new Int16Array(data)
  const buffer=ctx.createBuffer(1,pcm.length,24000),out=buffer.getChannelData(0)
  for(let i=0;i<pcm.length;i++)out[i]=pcm[i]/32768
  const node=ctx.createBufferSource()
  node.buffer=buffer;node.connect(this.radio)
  const start=this.until>ctx.currentTime?this.until:ctx.currentTime+.095
  node.start(start);this.until=start+buffer.duration
  this.playing.add(node);node.onended=()=>this.playing.delete(node)
 }
}
