import {clamp,Q,v,seeded,smooth,type V} from '../../sim/math'
import {isGiant} from '../../sim/world'
import {alarm,survival} from '../survival'
import type {Flight} from '../../sim/flight'
import type {Controls} from '../../ui/controls'

export function field(c:Controls){
 const {hud:{view},f,eva}=c
 const ride=eva.active&&eva.transport?.active
 const submerged=!!view.ground.submerged
 const surface=view.ground.group.visible&&!submerged
 return {rotation:view.rig.camera.quaternion,storm:surface?view.ground.storm:0,flash:surface?view.ground.flash:0,
  rain:surface?view.ground.rain:0,sea:surface&&view.ground.water&&f.s.onGround,submerged,
  suited:eva.outside,sealed:eva.active&&eva.interior,pump:eva.active&&eva.lock.busy,
  breathing:eva.outside?eva.oxygen:1,jet:eva.outside?eva.suit.propellant:0,
  ride:ride?eva.transport!.label:'',speed:ride?Math.abs(eva.transport!.speed):eva.surface?eva.suit.speed:eva.active?eva.walk.velocity.length():0,
  drive:c.computer.active,manual:f.jetDemand.length()+f.translationDemand.length()}
}
export type Field=ReturnType<typeof field>
type Channel={volume:GainNode,cut:BiquadFilterNode,position:PannerNode}
const directional=(ctx:AudioContext,node:AudioNode,x:number,y:number,z:number,headphones:boolean)=>{
 const p=ctx.createPanner()
 p.panningModel=headphones?'HRTF':'equalpower'
 p.distanceModel='inverse';p.rolloffFactor=0
 p.refDistance=1
 p.positionX.value=x;p.positionY.value=y;p.positionZ.value=z
 p.connect(node)
 return p
}
const place=(p:PannerNode,x:number,y:number,z:number,t:number)=>{
 p.positionX.setTargetAtTime(x,t,.045)
 p.positionY.setTargetAtTime(y,t,.045)
 p.positionZ.setTargetAtTime(z,t,.045)
}
// Effects are heard inside the module or conducted through the suit.
// Spatial coordinates use the current camera orientation. The listener
// remains at the Web Audio origin, looking down negative Z.
export class Acoustics{
 readonly drive:PannerNode
 readonly weather:PannerNode
 private jet:Channel
 private spray:Channel
 private ground:Channel
 private drop=0
 private air:Channel
 private metal:Channel
 private limiter: DynamicsCompressorNode
 private toneFilter:BiquadFilterNode
 private direct:GainNode
 private intercom:GainNode
 private orientation=new Q()
 private axis=v()
 private flight=-1
 private priorFuel=0
 private warning=''
 private prior=0
 private boot=0
 private foot=0
 private pending=Infinity
 private lastFlash=0
 private random=seeded(5174)
 private cooldown=0
 private failure=false
 private sided=true
 private pressure=false
 private radioActive=false
 private recoveryBus?:GainNode
 private recoveryCraft?:Flight['s']
 private priorTime=-1
 private priorShield=false
 private priorStage=0
 private priorGround=false
 constructor(private ctx:AudioContext,private noise:AudioBuffer,private master:GainNode,radio:GainNode,private headphones:boolean){
  this.drive=directional(ctx,master,0,0,1,headphones)
  this.weather=directional(ctx,master,.48,.6,-.65,headphones)
  const loop=(hz:number,q:number,start:number,pan:number):Channel=>{
   const source=ctx.createBufferSource(),cut=ctx.createBiquadFilter(),volume=ctx.createGain(),position=directional(ctx,master,pan,0,-1,false)
   source.buffer=noise;source.loop=true;source.loopEnd=noise.duration-start*.11
   cut.type='bandpass';cut.frequency.value=hz;cut.Q.value=q
   volume.gain.value=0;source.connect(cut).connect(volume).connect(position);source.start(ctx.currentTime,start)
   return {volume,cut,position}
  }
  this.jet=loop(2610,.83,.47,.06)
  this.air=loop(660,2.4,.91,-.06)
  this.metal=loop(79,6,.22,.21)
  this.ground=loop(460,.72,1.14,-.38)
  this.spray=loop(1660,.56,.25,.36)
  this.direct=ctx.createGain();this.direct.gain.value=1
  this.intercom=ctx.createGain();this.intercom.gain.value=0
  this.limiter=ctx.createDynamicsCompressor()
  const low=this.toneFilter=ctx.createBiquadFilter(),high=ctx.createBiquadFilter()
  high.type='highpass';high.frequency.value=225;high.Q.value=.7
  low.type='lowpass';low.frequency.value=3950;low.Q.value=.7
  this.limiter.threshold.value=-16;this.limiter.knee.value=9;this.limiter.ratio.value=2.1
  this.limiter.attack.value=.004;this.limiter.release.value=.13
  radio.disconnect()
  radio.connect(this.direct).connect(ctx.destination)
  radio.connect(high).connect(low).connect(this.limiter).connect(this.intercom).connect(ctx.destination)
 }
 setHeadphones(on:boolean){
  this.headphones=on;this.drive.panningModel=on?'HRTF':'equalpower';this.weather.panningModel=this.drive.panningModel
 }
 setRadio(on:boolean){
  if(this.radioActive===on)return
  this.radioActive=on
  this.direct.gain.setTargetAtTime(on?0:1,this.ctx.currentTime,.015)
  this.intercom.gain.setTargetAtTime(on?.86:0,this.ctx.currentTime,.015)
 }
 private filtered(ch:Channel,hz:number,gain:number,time=.09){
  ch.cut.frequency.setTargetAtTime(hz,this.ctx.currentTime,time)
  ch.volume.gain.setTargetAtTime(gain,this.ctx.currentTime,time)
 }
 fade(){
  const t=this.ctx.currentTime
  this.clearRecovery()
  for(const band of [this.jet,this.ground,this.air,this.metal,this.spray]){
   band.volume.gain.cancelScheduledValues(t)
   band.volume.gain.setTargetAtTime(0,t,.038)
  }
  this.pending=Infinity
 }
 private hit(hz:number,q:number,level:number,duration:number,pan:number,delay=0,attack=.011,fallTo=0){
  const c=this.ctx,t=c.currentTime+delay,source=c.createBufferSource(),cut=c.createBiquadFilter(),gain=c.createGain()
  source.buffer=this.noise
  cut.type='bandpass';cut.frequency.value=hz;cut.Q.value=q
  let output=this.master
  if(fallTo){
   // Keep the longer recovery tails on a bus we can fade on seek.
   if(!this.recoveryBus){
    this.recoveryBus=c.createGain()
    this.recoveryBus.connect(this.master)
   }
   output=this.recoveryBus
   cut.frequency.setValueAtTime(hz,t)
   cut.frequency.exponentialRampToValueAtTime(fallTo,t+attack+.22*duration)
  }
  const position=directional(c,output,pan,-.18,-.48,this.headphones)
  gain.gain.setValueAtTime(0,t)
  gain.gain.linearRampToValueAtTime(level,t+attack)
  gain.gain.exponentialRampToValueAtTime(.00001,t+duration)
  gain.gain.linearRampToValueAtTime(0,t+duration+.01)
  source.connect(cut).connect(gain).connect(position)
  source.start(t,this.random()*.55);source.stop(t+duration+.017)
  source.onended=()=>{source.disconnect();cut.disconnect();gain.disconnect();position.disconnect()}
 }
 private clearRecovery(){
  this.recoveryCraft=undefined
  this.recoveryBus?.gain.setTargetAtTime(0,this.ctx.currentTime,.009)
  this.recoveryBus=undefined
 }
 // Only compare adjacent observations of the same live craft. Loading a
 // descent, scrubbing back or resuming audio must not re-fire the hardware.
 private recovery(f:Flight,reset:boolean){
  const {s,d}=f
  if(s.vehicle!=='pl01'){if(this.recoveryCraft)this.clearRecovery();return}
  if(reset||s!==this.recoveryCraft||f.time<this.priorTime)this.clearRecovery()
  else{
   if(this.priorShield!==s.shieldOpen){
    // Latch, ring flex and pneumatic fill or vent.
    this.hit(1400,1.8,.14,.18,-.34,0,.005,580)
    this.hit(265,1.2,.72,.48,.21,.036,.005,110)
    this.hit(s.shieldOpen?690:2100,.8,s.shieldOpen?.17:.11,.98,-.04,.024,.065,s.shieldOpen?260:730)
   }
   if(this.priorStage<s.chuteStage){
    // Drogue extraction snaps the lines taut. The main risers load
    // separately as air fills the larger canopies.
    if(s.chuteStage===1){
     this.hit(1650,.86,.27,.25,-.42,0,.004,670)
     this.hit(540,1.6,.47,.42,.33,.022,.005,265)
     this.hit(185,.94,1.4,.58,0,.056,.018,110)
    }else{
     this.hit(145,.93,1.65,.83,0,0,.014,75)
     this.hit(620,.96,.46,.85,-.35,.04,.049,320)
     this.hit(216,1,1.24,1.03,.39,.118,.026,104)
     this.hit(480,.71,.3,1.24,.15,.145,.12,170)
    }
   }
   if(!this.priorGround&&s.onGround&&d.water&&f.lastContact>0){
    // A conducted hull slap followed by spray around the flotation ring.
    const force=.72+.12*Math.sqrt(Math.min(9,f.lastContact))
    this.hit(140,.8,1.48*force,.75,.03,0,.009,67)
    this.hit(680,.74,.34*force,1.2,-.37,.012,.049,225)
    this.hit(1550,.73,.2*force,1.52,.38,.07,.07,525)
    this.hit(2400,.88,.097*force,1.72,-.15,.145,.14,1130)
   }
  }
  this.recoveryCraft=s;this.priorTime=f.time
  this.priorShield=s.shieldOpen;this.priorStage=s.chuteStage;this.priorGround=s.onGround
 }
 private pip(hz:number,delay=0,loud=false){
  const c=this.ctx,t=c.currentTime+delay,o=c.createOscillator(),gain=c.createGain()
  o.type='sine';o.frequency.value=hz
  gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(loud?.075:.042,t+.008)
  gain.gain.setTargetAtTime(0,t+.061,.012)
  o.connect(gain).connect(this.master);o.start(t);o.stop(t+.176)
 }
 notify(text:string){
  const t=this.ctx.currentTime
  if(t<this.cooldown)return
  if(/^(Docked at |Undocked|Apollo acquired|Crew aboard |Stage separation|Eagle released|Installed |Delivered |Rescue craft|Crew rescued|EVA started|EVA complete|Surveyed |Window open|Intercept secured)/.test(text)){
   this.hit(1260,.83,.092,.146,.1)
   this.pip(1060,.03)
   if(/^(Docked|Crew |Stage |Eagle|Undocked)/.test(text)){
    this.hit(105,1.4,1.08,.42,-.57)
    this.hit(383,1.8,.44,.28,.6,.085)
   }
   this.cooldown=t+.24
  }
 }
 update(f:Flight,a:Field,strike?:V){
  const t=this.ctx.currentTime,dt=clamp(t-this.prior,0,.24)
  const reset=f.startCount!==this.flight
  if(reset){
   this.flight=f.startCount;this.warning=''
   this.drop=0;this.failure=false;this.boot=0;this.priorFuel=a.jet;this.pending=Infinity;this.lastFlash=0
  }
  this.prior=t
  if(f.paused||f.s.destroyed||f.jump||f.tesseract){this.fade();this.priorFuel=a.jet;return}
  this.recovery(f,reset)
  const {s,d}=f,listener=this.orientation.copy(a.rotation).invert(),p=this.axis
  p.set(0,0,1).applyQuaternion(s.q).applyQuaternion(listener)
  place(this.drive,p.x,p.y,p.z,t)
  if(strike)p.copy(d.east).multiplyScalar(strike.x).addScaledVector(d.north,strike.y).addScaledVector(d.n,strike.z)
  else p.set(.76,.43,-.28).applyQuaternion(s.q)
  p.applyQuaternion(listener)
  place(this.weather,p.x,p.y,p.z,t)
  const h=survival(f),warning=h?alarm(h):''
  if(warning&&warning!==this.warning){this.pip(774,0,true);this.pip(774,.22,true)}
  this.warning=warning
  const lost=!!f.falling?.hullLost,stress=f.falling?clamp(f.falling.tideMS2/88.26):clamp(s.load/6)
  if(lost&&!this.failure){
   this.hit(132,1.4,1.12,.84,-.64)
   this.hit(453,.9,.42,.67,.67,.114)
   this.hit(1580,2.5,.17,.4,.32,.178)
  }
  this.failure=lost
  const pressure=clamp(d.air.pressure/2e4)
  const moving=a.speed>.13
  let rumble=0,hz=96
  if(a.ride){
   const water=a.submerged||/probe|sub|boat|catamaran|skiff|sea|dive|ocean|ice/i.test(a.ride)
   const drive=Math.sqrt(clamp(a.speed/(water?4:11)))
   if(/balloon/i.test(a.ride)){rumble=.031+.045*drive;hz=86}
   else if(a.submerged){rumble=.082+.22*drive;hz=65+32*drive}
   else {rumble=.061+drive*(water?.24:.43);hz=water?95+42*drive:73+102*drive}
  }else if(a.pump){rumble=.23;hz=151}
  else if(a.sealed){rumble=.078;hz=121}
  if(a.pump!==this.pressure){this.hit(680,.78,.24,.31,-.42);this.pressure=a.pump}
  const gust=pressure*clamp(a.storm)
  const rain=pressure*clamp(a.rain??0)
  const dust=d.id==='mars'&&d.air.pressure>0?clamp(a.storm):0
  const waves=a.sea&&pressure>0?.55+Math.sin(t*1.41+Math.sin(t*.72))*.45:0
  const wet=!!a.submerged
  const hydro=wet?clamp(a.speed/4):0,titan=d.id==='titan'
  const turbulent=wet?.66+.19*Math.sin(t*2.7)+.15*Math.sin(t*3.1):0
  // The planet changes the material striking the hull. The sub's
  // hydrophone instead transmits local flow, machinery and cavitation.
  if(t>this.drop&&(rain>.02||dust>.08)){
   const strength=rain+dust*.45
   this.drop=t+(.038+this.random()*.14)*(titan?1.7:1)/strength
   this.hit((titan?675:dust?2180:1440)*(.66+this.random()*.76),
    1.08+this.random()*1.75,strength*(.038+this.random()*.068),titan?.17:.092,(this.random()-.5)*1.37,0,.002)
  }
  const rattle=d.air.pressure?clamp(Math.sqrt(d.pressure/110000)):0
  const stressNoise=lost?0:stress*.21+rattle*.19
  // Low hull resonance becomes more prominent as the probe sinks
  // past the weather decks. Use the existing mechanical noise band.
  if(d.air.pressure>4e6&&isGiant(d.id)){
   const compression=smooth(d.air.pressure,4e6,9.3e7)
   hz+=compression*(53+13*Math.sin(f.clock*2.35))
   rumble+=compression*(.105+.043*Math.sin(.73*f.clock+Math.sin(2.73*f.clock)))
  }
  this.filtered(this.metal,hz+Math.sin(t*7)*6,rumble+stressNoise)
  this.filtered(this.ground,wet?125+32*hydro:200+510*gust+(a.ride?215:0)+340*dust,
   wet?.068+.29*turbulent*hydro:gust*.22+dust*.088+waves*.088+(a.ride&&moving?.042:0))
  const wash=waves*(titan?.039:.06)*(.3+.7*clamp(a.speed/8))
  this.filtered(this.spray,wet?320+530*hydro:titan?980+190*rain:2180+580*rain+380*dust,
   wet?turbulent*hydro*.122:rain*(titan?.078:.063)+dust*.022+wash)
  const breath=.5+.5*Math.sin(t*(a.speed>.7?2.36:1.55))
  this.filtered(this.air,510+340*breath,a.suited&&!a.ride?.036+breath*.117:0)
  const jet=a.suited&&a.jet<this.priorFuel-1e-6
  this.priorFuel=a.jet
  this.filtered(this.jet,jet?2450:1830,jet?.152:!a.suited?clamp(a.manual)*.06:0,.04)
  if(a.suited||a.sealed){
   if(moving&&!a.ride&&(a.sealed||f.s.onGround)&&!jet)this.boot+=a.speed*dt
   if(this.boot>(a.sealed?.85:1.17)){
    this.boot=0;this.sided=!this.sided
    const side=this.sided?-.29:.29
    this.hit(a.sealed?105:82,1.65,.48,.31,side)
    this.hit(a.sealed?570:1010,2,.08,.19,side,.024)
   }
  }else this.boot=0
  if(wet)this.pending=Infinity
  if(a.flash>.27&&this.lastFlash<=.27&&gust>.04&&!Number.isFinite(this.pending))this.pending=t+.47+this.random()*1.04
  this.lastFlash=a.flash
  if(t>this.pending){
   if(pressure>.01){
    const x=this.random()-.5
    this.hit(165,.6,.51,1.12,x,0,.034)
    this.hit(87,2,1.58,2.14,x*.68,.105,.097)
   }
   this.pending=Infinity
  }
 }
}
