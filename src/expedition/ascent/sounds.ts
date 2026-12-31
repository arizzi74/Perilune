import {clamp,forward,mix,seeded,smooth,v} from '../../sim/math'
import type {Sound} from '../../ui/sound'
import type {LaunchCamera} from './camera'
import type {AscentRun} from './mission'
import {superHeavy} from './physics'

const soundSpeed=343,padRange=7500
type Thrust={time:number,power:number}
type Bus={gain:GainNode,sources:Set<AudioScheduledSourceNode>}

export class LaunchAudio{
 private history:Thrust[]=[]
 private state?:AscentRun['state']
 private time=-10
 private started=false
 private separated=false
 private bus?:Bus
 private noise?:AudioBuffer
 private nextBuffet=0
 private random=seeded(3647)
 private nozzle=v()
 private disposed=false

 constructor(private sound:Sound){}

 frame(run:AscentRun,rig:LaunchCamera,_dt:number){
  if(this.disposed)return
  const s=run.state,t=s.time,reset=s!==this.state||t<this.time
  const tick=t<0&&(reset||!this.started||Math.floor(t+1e-8)>Math.floor(this.time+1e-8))
  const release=!reset&&!this.separated&&s.separated
  if(reset)this.history=[]
  this.state=s;this.time=t;this.started=run.started;this.separated=s.separated
  const last=this.history.at(-1)
  if(!last||t-last.time>=.033)this.history.push({time:t,power:s.booster.throttle})
  while(this.history.length>1&&this.history[1].time<t-padRange/soundSpeed)this.history.shift()

  const {ctx,master,enabled}=this.sound
  if(!run.running||!enabled||ctx?.state!=='running'||!master){this.mute();return}
  if(!this.bus){
   const gain=ctx.createGain();gain.connect(master)
   this.bus={gain,sources:new Set()}
  }
  const ground=rig.lens==='tower'||rig.lens==='range'
  const booster=rig.lens==='booster'||rig.lens==='up'||rig.lens==='interstage'
  let power=.57*Math.max(.78*s.throttle,s.booster.throttle)
  if(ground){
   // Sample at the emission time. Time warp compresses the travel delay
   // along with the rest of the launch, and changing lenses uses the same history.
   const distance=this.nozzle.copy(s.booster.p).sub(rig.origin)
    .addScaledVector(forward(s.booster.q),-superHeavy.length/2).distanceTo(rig.camera.position)
   const attenuation=(1-smooth(distance,3500,padRange))/(1+(distance/420)**1.7)
   power=.42*attenuation*this.delayedThrust(t-distance/soundSpeed,s.booster.throttle)
  }else if(booster&&s.separated)power=0
  this.sound.previewEngine('starship',power)

  if(tick){
   const tone=ctx.createOscillator()
   tone.frequency.value=t>=-3.1?920:660
   this.pulse(ctx,tone,tone,.048,.077)
  }
  if(ground)return
  if(release){
   // The latches snap before the load change rings through the hull.
   this.rattle(ctx,730,1.3,.28,.14)
   this.rattle(ctx,128,1.6,.72,.44,.028)
   this.rattle(ctx,385,1.2,.30,.28,.057)
  }
  // Dynamic pressure drives these overlapping bursts. The transonic
  // interval adds a higher band, and the sound falls away with the air load.
  const pressure=booster&&s.separated?0:smooth(s.dynamicPressure,1800,32500)
  if(pressure>.005&&ctx.currentTime>=this.nextBuffet){
   const transonic=1-smooth(Math.abs(s.mach-1),.05,.42)
   const flicker=this.random()
   this.nextBuffet=ctx.currentTime+.09+.09*flicker
   this.rattle(ctx,83+45*flicker+90*transonic,.9,pressure*(.23+.19*flicker),.24,0,.026)
   if(transonic>.02)this.rattle(ctx,465+160*flicker,.83,pressure*transonic*.14,.16,.017,.024)
  }
 }

 private delayedThrust(time:number,power:number){
  if(time>=this.time)return power
  let next={time:this.time,power}
  for(let i=this.history.length-1;i>=0;i--){
   const sample=this.history[i]
   if(sample.time>=next.time)continue
   if(time>=sample.time)return mix(sample.power,next.power,clamp((time-sample.time)/(next.time-sample.time)))
   next=sample
  }
  return 0
 }

 private rattle(ctx:AudioContext,hz:number,q:number,level:number,duration:number,delay=0,attack=.007){
  if(!this.noise){
   const buffer=this.noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate),data=buffer.getChannelData(0)
   const rand=seeded(222)
   for(let i=0;i<data.length;i++)data[i]=rand()*2-1
  }
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
  source.buffer=this.noise
  filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=q
  source.connect(filter)
  this.pulse(ctx,source,filter,level,duration,delay,attack)
 }

 private pulse(ctx:AudioContext,source:AudioScheduledSourceNode,input:AudioNode,level:number,duration:number,delay=0,attack=.004){
  const t=ctx.currentTime+delay,gain=ctx.createGain(),bus=this.bus!
  gain.gain.setValueAtTime(0,t)
  gain.gain.linearRampToValueAtTime(level,t+attack)
  gain.gain.exponentialRampToValueAtTime(.00001,t+duration)
  source.onended=()=>{
   bus.sources.delete(source)
   if(source!==input)source.disconnect()
   input.disconnect();gain.disconnect()
   if(bus!==this.bus&&!bus.sources.size)bus.gain.disconnect()
  }
  input.connect(gain).connect(bus.gain)
  source.start(t);source.stop(t+duration+.01)
  bus.sources.add(source)
 }

 mute(){
  const bus=this.bus
  if(!bus)return
  const ctx=this.sound.ctx!,t=ctx.currentTime
  this.bus=undefined;this.nextBuffet=0
  bus.gain.gain.setTargetAtTime(0,t,.008)
  for(const source of bus.sources)source.stop(t+.05)
  if(!bus.sources.size)bus.gain.disconnect()
  this.sound.fadeCabin()
 }

 dispose(){
  this.mute();this.disposed=true
  this.history=[];this.noise=undefined;this.state=undefined
 }
}
