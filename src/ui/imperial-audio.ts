import type {Flight} from '../sim/flight'
import type {DuneVehicle} from '../sim/vehicles'
import {clamp,mix,smooth,Q,v} from '../sim/math'
import type {Surface} from '../view/surface'
import {kiteBench,kiteMotion} from '../sim/kite-flight'
import {imperiumById} from '../imperium/worlds'
import {stormWind,stormLightning} from '../imperium/storm'
import {shaftDepth,liftDuration,type VerniiLift} from '../imperium/lift'
import {swallowedAt,swallowMotion,wormCountry} from '../imperium/hunt'
import {wormSound} from '../imperium/worm-path'

const strokeAt=(age:number)=>Math.min(19,Math.floor((age+1e-6)/1.2))

// Reuse the cabin's deterministic pressure noise. The short grain envelope
// turns rare peaks into scattered sand or spray impacts against the glazing.
function impacts(ctx:AudioContext,noise:AudioBuffer){
 const data=noise.getChannelData(0),grain=ctx.createBuffer(1,data.length,ctx.sampleRate)
 const output=grain.getChannelData(0),decay=Math.exp(-1/(.0027*ctx.sampleRate))
 let level=0
 for(let i=0;i<data.length;i++){
  const peak=Math.abs(data[i])
  level=peak>.9975?2.45*(peak-.9975)/.0025:level*decay
  output[i]=level*data[(i+1543)%data.length]
 }
 return grain
}

function band(ctx:AudioContext,buffer:AudioBuffer,out:AudioNode,offset:number,q:number,type:BiquadFilterType='bandpass'){
 const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain(),pan=ctx.createStereoPanner()
 source.buffer=buffer;source.loop=true;source.loopEnd=buffer.duration-offset*.13
 filter.type=type;filter.Q.value=q;gain.gain.value=0
 source.connect(filter).connect(gain).connect(pan).connect(out)
 source.start(ctx.currentTime,offset)
 return (hz:number,level:number,bearing:number,time=.065)=>{
  const t=ctx.currentTime
  filter.frequency.setTargetAtTime(hz,t,time)
  gain.gain.setTargetAtTime(level,t,time)
  pan.pan.setTargetAtTime(bearing,t,.13)
 }
}

// One set of pressure bands for the entire desert sound field. The
// slow pressure fluctuations also shake the audible throat noise,
// so the irregular pulses carry through small speakers. All layers share
// the same dry pressure samples with different offsets and loop lengths.
function burrow(ctx:AudioContext,noise:AudioBuffer,grit:AudioBuffer,bus:AudioNode){
 const pressure=band(ctx,noise,bus,.92,3.8,'lowpass')
 const throat=band(ctx,noise,bus,1.88,1.87)
 const gust=band(ctx,noise,bus,.26,.81)
 const spill=band(ctx,grit,bus,1.13,1.16)
 let active=false
 return {
  hush(){
   if(!active)return
   active=false
   for(const set of [pressure,throat,gust,spill])set(120,0,0,.033)
  },
  move(time:number,rumble:number,roar:number,distance:number,pan:number,open:boolean,hunt=-1){
   active=true
   // The ground gives way in two stages, then the mouth closes. Read
   // simulation time even for the short accents so an escape, pause or
   // restore can never leave a delayed collapse in the audio queue.
   const motion=hunt>=0?swallowMotion(hunt):undefined
   const sink=motion?.collapse??0
   const seal=(motion?.closing??0)*smooth(hunt,28,25)
   const blow=motion?Math.exp(-(((hunt-17.91)/.19)**2))+.7*Math.exp(-(((hunt-19.32)/.28)**2))+
    1.15*Math.exp(-(((hunt-swallowedAt)/.14)**2)):0
   // Distance removes the grit and high hiss of sand first. The cockpit
   // and the enclosing jaws both pass the deeper vibration.
   const near=Math.exp(-distance/1450),air=near*(open?1:.72)*(1-.83*seal)
   const pulse=.47*Math.sin(time*8.64)+.33*Math.sin(time*13.4)+.20*Math.sin(time*23.75)
   const rasp=Math.max(0,.61*Math.sin(time*17.8)+.39*Math.sin(time*6.28+.3))
   const swell=1+.22*pulse
   pressure(28+35*rumble+8*pulse+37*blow-22*seal,rumble*(.99*swell+.6*blow),.33*pan,.069)
   throat((97+154*roar+37*rumble)*swell*(1-.64*seal),(.25*rumble+.64*roar)*swell,.78*pan,.058)
   gust(268+air*(237+684*roar+127*pulse),air*(.045*rumble+.32*roar)*swell,pan,.077)
   spill(1290+air*(1650+833*rasp),air*((.042+.12*rasp)*roar+(.075*sink+.25*blow)*rumble),pan,.034)
  }
 }
}

// Pressure from two unequal, opposed downstrokes per crank revolution.
// Modulate filtered air at audio rate so the sound keeps its real rhythm
// even if the display takes longer than one stroke to present a frame.
function wingWash(ctx:AudioContext,noise:AudioBuffer,bus:AudioNode,hz:number){
 const t=ctx.currentTime,air=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
 const motor=ctx.createOscillator(),pulse=ctx.createGain(),amount=ctx.createGain(),volume=ctx.createGain()
 const wave=ctx.createPeriodicWave(new Float32Array([0,.44,1,.13,.33]),new Float32Array([0,0,.24,.05,.1]))
 motor.setPeriodicWave(wave)
 motor.frequency.value=hz
 air.buffer=noise;air.loop=true
 filter.type='bandpass';filter.frequency.value=345;filter.Q.value=1.36
 amount.gain.value=.47;pulse.gain.value=.49;volume.gain.value=0
 motor.connect(amount).connect(pulse.gain)
 air.connect(filter).connect(pulse).connect(volume).connect(bus)
 motor.start(t);air.start(t,.78)
 return {
  set(rate:number,stroke:number){
   const now=ctx.currentTime
   motor.frequency.setTargetAtTime(rate,now,.032)
   filter.frequency.setTargetAtTime(138+rate*16+236*stroke,now,.051)
   volume.gain.setTargetAtTime(.48*stroke,now,.036)
  },
  stop(){
   const now=ctx.currentTime
   volume.gain.setTargetAtTime(0,now,.017)
   air.stop(now+.12);motor.stop(now+.12)
  }
 }
}

export class ImperialAudio {
 desertRoll=0
 private bus:GainNode
 private mass:ReturnType<typeof band>
 private drive:ReturnType<typeof band>
 private gust:ReturnType<typeof band>
 private grains:ReturnType<typeof band>
 private grit:AudioBuffer
 private sand?:ReturnType<typeof burrow>
 private reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
 private right=v()
 private inverse=new Q()
 private rotor:OscillatorNode
 private shaft:GainNode
 private wash?:ReturnType<typeof wingWash>
 private ship?:Flight['s']
 private thumperTime=-1
 private thumper?:Flight['port']
 private impact?:{source:AudioBufferSourceNode,gain:GainNode,end:number}
 private contact=false
 private audible=false
 constructor(private ctx:AudioContext,private noise:AudioBuffer,master:GainNode){
  const bus=this.bus=ctx.createGain()
  bus.gain.value=0;bus.connect(master)
  this.mass=band(ctx,noise,bus,.45,1.9,'lowpass')
  this.drive=band(ctx,noise,bus,1.35,2.1)
  this.gust=band(ctx,noise,bus,2.11,.86)
  this.grit=impacts(ctx,noise)
  this.grains=band(ctx,this.grit,bus,.07,1.35)
  this.rotor=ctx.createOscillator()
  this.shaft=ctx.createGain();this.shaft.gain.value=0
  this.rotor.connect(this.shaft).connect(bus);this.rotor.start()
 }
 fade(){
  if(!this.audible)return
  this.wash?.stop();this.wash=undefined
  this.sand?.hush()
  this.damp()
  this.desertRoll=0
  this.audible=false;this.ship=undefined
  this.bus.gain.setTargetAtTime(0,this.ctx.currentTime,.028)
  this.shaft.gain.setTargetAtTime(0,this.ctx.currentTime,.035)
  for(const band of [this.gust,this.grains,this.drive,this.mass])band(160,0,0,.035)
 }
 private damp(){
  const hit=this.impact,t=this.ctx.currentTime
  if(hit&&t<hit.end){
   const volume=hit.gain.gain
   if(typeof volume.cancelAndHoldAtTime==='function')volume.cancelAndHoldAtTime(t)
   else{const current=volume.value;volume.cancelScheduledValues(t);volume.setValueAtTime(current,t)}
   volume.setTargetAtTime(0,t,.007)
   hit.source.stop(t+.046)
  }
  this.impact=undefined
 }
 // A striker seats in the sand, then a lower pressure pulse reaches
 // the suit through the ground. Each source lasts for a single impact.
 private strike(n:number,level:number){
  const {ctx}=this,t=ctx.currentTime
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
  source.buffer=this.noise
  filter.type='lowpass';filter.Q.value=5
  filter.frequency.setValueAtTime(154,t)
  filter.frequency.exponentialRampToValueAtTime(69,t+.12)
  filter.frequency.exponentialRampToValueAtTime(46,t+.47)
  gain.gain.setValueAtTime(0,t)
  gain.gain.linearRampToValueAtTime(1.05*level,t+.007)
  gain.gain.exponentialRampToValueAtTime(.11*level,t+.11)
  gain.gain.linearRampToValueAtTime(.49*level,t+.164)
  gain.gain.exponentialRampToValueAtTime(.0001,t+.65)
  source.connect(filter).connect(gain).connect(this.bus)
  source.start(t,n*.137%1.92);source.stop(t+.68)
  this.impact={source,gain,end:t+.68}
 }
 // Two pressure-pad catches close in order. A freshly spawned or restored
 // ship that is already on the ground must stay silent.
 private seat(heavy:boolean,spatial:boolean){
  const {ctx,noise}=this
  const pad=(delay:number,hz:number,level:number,seconds:number,side:number)=>{
   const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain(),pan=ctx.createStereoPanner()
   const t=ctx.currentTime+delay
   source.buffer=noise;filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=1.6
   gain.gain.setValueAtTime(0,t)
   gain.gain.linearRampToValueAtTime(level,t+.007)
   gain.gain.exponentialRampToValueAtTime(.0001,t+seconds)
   pan.pan.value=spatial?side:0
   source.connect(filter).connect(gain).connect(pan).connect(this.bus)
   source.start(t,delay*3);source.stop(t+seconds+.008)
  }
  pad(0,heavy?67:123,1.15,heavy?.65:.41,-.09)
  pad(.054,heavy?325:593,.32,.15,-.41)
  pad(heavy?.19:.125,heavy?247:418,.37,.22,.38)
 }
 // Once the deck has the weight of the ship, its machinery is conducted
 // through the landing feet. Use lift position for joints and clutches so
 // that pausing, loading a save and reversing need no scheduled sounds.
 private vernii(lift:VerniiLift,time:number,wide:number){
  const {depth,speed,remaining,ascending}=lift,t=this.ctx.currentTime
  const height=shaftDepth-depth,run=Math.sqrt(clamp(Math.abs(speed)/50))
  const city=smooth(depth,208,411),elapsed=liftDuration-remaining
  const bell=(x:number,w:number)=>Math.exp(-((x/w)**2))
  const release=lift.moving?bell(elapsed-.22,.067)+.58*bell(elapsed-.44,.088):0
  const lock=lift.moving?bell(remaining-.37,.081)+.71*bell(remaining-.18,.057):0
  const clutch=release+lock
  const piston=lift.moving?bell(elapsed-.87,.48)+bell(remaining-.97,.51):0
  // One muffled crossing for each expansion joint, then the open hall.
  const joint=run*bell(((depth+16)%32)-16,2.1)
  const shiver=1+.07*Math.sin(depth*1.14)+.13*Math.sin(depth*.231)
  // The two large teardrops sweep through the forward sight line at
  // 63 and 84 seconds on the same planet clock as the animated models.
  const high=bell(height-449,119),low=bell(height-67,127)
  const upper=(time-63)*-.129,lower=(time-84)*.115
  const over=high*bell(1-Math.cos(upper),.54)+low*bell(1-Math.cos(lower),.54)
  const side=wide*(high*Math.sin(upper)+low*Math.sin(lower))
  const load=(.34*run+.092*Math.abs(lift.acceleration)/4)*shiver
  this.mass(48+34*run+74*clutch,.14*city+load+.32*joint+.71*clutch,.09*side,.036)
  this.drive(123+176*run+46*over+337*clutch,
   .052*city+.124*run+.12*over+.22*clutch,.41*side+wide*.26*(release-lock),.031)
  this.gust(349+539*piston+243*over,.039*city+.051*run+.151*piston+.07*over,
   .72*side+wide*(ascending?-.29:.29)*piston,.081)
  this.grains(1380+714*piston,.043*joint+.055*piston+.15*clutch,wide*.51*(lock-release),.025)
  this.rotor.frequency.setTargetAtTime(54+(ascending?118:89)*run+13*over+1.6*Math.sin(time*5.7),t,.085)
  this.shaft.gain.setTargetAtTime(.016*run+.004*city+.006*over,t,.062)
  this.desertRoll=0
 }
 private desert(f:Flight|undefined,density:number,wide:number,rotation?:Q,surface?:Surface){
  const p=f?.port
  if(!f||!p||!wormCountry(p.id)||!density||f.d.air.sound<=0||surface?.travelling){
   this.sand?.hush()
   return
  }
  // The walker and rover use district-local positions. Outside the city
  // chart an encounter is instead relative to the parked spacecraft.
  const eye=surface?.observer,offset=surface?.survey?.offset
  const x=(p.remote?0:offset??p.p.x)+(eye?.x??0)
  const z=(p.remote||offset!==undefined?0:p.p.z)+(eye?.z??0)
  const y=p.hunt?f.s.spec.gearHeight:eye?eye.y+(eye.x**2+eye.z**2)/(2*p.r):p.p.y
  const wave=wormSound(p.id,f.time,x,y,z,p.thumperAge,p.thumperSite,!!this.reduced?.matches,p.remote,p.hunt)
  if(wave.rumble+wave.roar<.0001){this.sand?.hush();return}
  // Rotate the horizontal bearing into the listener's ears. Use the
  // original exhibit viewpoint when no camera is supplying the mix.
  let side=-wave.side
  if(wide&&rotation){
   const right=this.right.set(1,0,0).applyQuaternion(rotation).applyQuaternion(this.inverse.copy(p.frame).invert())
   side=right.x*wave.side+right.z*wave.dirZ
  }
  this.sand??=burrow(this.ctx,this.noise,this.grit,this.bus)
  this.sand.move(f.time,density*wave.rumble,density*wave.roar,wave.distance,wide*clamp(side,-1,1),!!eye,p.hunt?.age)
 }
 update(id:DuneVehicle,power:number,spatial:boolean,f?:Flight,previewFold=0,rotation?:Q,surface?:Surface){
  const t=this.ctx.currentTime,phase=f?.clock??t
  if(!this.audible){
   this.bus.gain.setTargetAtTime(1,t,.032)
   this.audible=true
  }
  const heavy=id==='lighter',kite=id==='ornithopter'
  const wing=kite?f?kiteMotion(f):kiteBench(power,previewFold):undefined
  if(wing&&wing.amplitude>.003){
   this.wash??=wingWash(this.ctx,this.noise,this.bus,wing.hz)
   this.wash.set(wing.hz,wing.amplitude)
  }else if(this.wash){
   this.wash.stop();this.wash=undefined
  }
  if(f&&f.s===this.ship&&!this.contact&&f.s.onGround)this.seat(heavy,spatial)
  this.contact=!!f?.s.onGround;this.ship=f?.s
  const wide=spatial?1:0
  const density=f?smooth(f.d.air.density,.002,.21):0
  const ground=f?1-smooth(f.d.height,12,2400):0
  const airflow=f?clamp(Math.sqrt(f.d.pressure/21000)):0
  const world=f&&imperiumById.get(f.d.id)
  const powerLevel=Math.sqrt(clamp(power))
  const thrust=Math.max(powerLevel,f?.port&&!this.contact?.11:0)
  const gyro=1+.09*Math.sin(phase*8.46)+.05*Math.cos(phase*13.7)
  const shift=Math.sin(phase*.94+.8*Math.cos(phase*.67))
  const port=f?.port
  this.desert(f,density,wide,rotation,surface)
  const age=this.contact&&port?.landed&&port.id==='arrakis'&&!port.offPad&&port.district.id===port.thumperSite?port.thumperAge:-1
  if(this.thumper&&(age<0||this.thumper!==port)){
   this.damp()
   this.thumper=undefined
   this.thumperTime=-1
  }
  if(f&&port?.id==='ix'&&port.lift){
   this.vernii(port.lift,f.time%100000,wide)
   return
  }
  if(age>=0){
   // Follow the physical clock. Pausing, restoring sound or skipping
   // frames must never replay a string of old blows.
   const stroke=strokeAt(age),previous=this.thumperTime
   if(stroke!==strokeAt(previous)&&age-1.2*stroke<.42){
    const eye=surface?.observer,kit=surface?.survey?.specimen
    const range=eye&&kit?Math.hypot(eye.x-kit.x,eye.z-kit.z):0
    if(!surface?.travelling&&range<100)this.strike(stroke,1/(1+(range/10)**2))
   }
   this.thumper=port
   this.thumperTime=age
   this.mass(48,0,0,.045)
   this.drive(123,0,0,.045)
   this.shaft.gain.setTargetAtTime(0,t,.021)
  }else if(wing){
   // The gear train loads up in flight. Rocket power in a vacuum
   // excites the cabin through the mounts without an aerodynamic pulse.
   const stroke=wing.amplitude
   this.mass(83+34*thrust+29*stroke,.43*thrust+.13*stroke,0,.04)
   this.drive(288+497*thrust+110*stroke,.11*thrust+.036*stroke,.26*wide*wing.bank,.036)
   this.rotor.frequency.setTargetAtTime(mix(56+37*thrust,6*wing.hz,stroke),t,.043)
   this.shaft.gain.setTargetAtTime(.009*thrust+.008*stroke,t,.027)
  }else if(heavy){
   // Broad low pressure in the cargo deck and a slower turbine spin-up.
   this.mass(44+48*thrust,.87*thrust*gyro,0,.22)
   this.drive(142+88*thrust,.34*thrust,.15*wide*shift,.18)
   this.rotor.frequency.setTargetAtTime(37+21*thrust+gyro,t,.31)
   this.shaft.gain.setTargetAtTime(.026*thrust*gyro,t,.15)
  }else{
   // The annular courier has one continuously shifting field resonance.
   const charge=Math.max(thrust,f?.jump?.intensity??0)
   this.mass(60+61*charge,.52*charge,0,.075)
   this.drive(432+708*charge,.145*charge*gyro,-.33*wide*shift,.115)
   this.rotor.frequency.setTargetAtTime(92+136*charge+5*gyro,t,.21)
   this.shaft.gain.setTargetAtTime(.014*charge*gyro,t,.079)
  }
  const sea=world?.biome==='ocean',sand=world?.biome==='desert',storm=world?.biome==='storm'
  const local=density*ground
  const gust=clamp(.47+.25*shift+.14*Math.sin(phase*2.08)+.15*Math.cos(phase*.33))
  const swell=.5+.5*Math.sin(phase*.81+.42*shift)
  const wake=local*(.16+.84*Math.max(airflow,thrust))
  const level=storm?(.09+.26*gust)*density:sand?(.085+.12*gust)*wake:sea?(.046+.092*swell)*local:0
  const grit=sand?(.018+.037*gust)*wake:storm?.038*local*gust:sea?.013*local*swell:0
  this.desertRoll=0
  if(f&&port?.lighting==='storm'&&sand&&density&&port.dust>0){
   // Lower the wind band as the front engulfs the cabin. Irregular
   // bursts of grains stream across the upwind side of the glazing.
   const {p,stormClock:time,stormX,yaw}=port
   const wind=density*stormWind(time,stormX,p.x,p.y,p.z)/79
   const cover=clamp(wind),eddy=Math.sin(2.61*time+.033*p.x-.048*p.z)
   const burst=Math.max(0,.68*eddy+.32*Math.sin(7.7*time+.024*p.z))**3
   const side=wide*(.55*Math.sin(yaw+.18)+.21*eddy)
   this.gust(mix(368+422*gust,173+48*eddy,cover),level*(1-cover)+wind*(.46+.085*eddy),side,.115)
   this.grains(mix(2600+900*gust,1630+650*burst,cover),grit*(1-cover)+wind*(.016+.102*burst),side,.04)
   // The sound of the nearest channel travels about 900 metres. Read
   // the flash envelope in simulation time so no timers survive a reset.
   if(f.d.air.sound>0){
    const echo=time-900/f.d.air.sound
    this.desertRoll=cover*(.69*stormLightning(echo)+.43*stormLightning(echo-.42)+.22*stormLightning(echo-1.09))
   }
   return
  }
  this.gust(sea?137+121*swell:storm?229+212*gust:368+422*gust,level,.57*wide*shift,density?.15:.035)
  this.grains(sand?2600+900*gust:1400+500*swell,grit,-wide*(.21+.31*shift),density?.088:.035)
 }
}
