import {localScore} from './local-score'
import {SECOND_SUN,swarmAge} from '../odyssey/state'
import {galilean} from '../sim/jovian'
import type {Sound} from '../ui/sound'
import {clamp} from '../sim/math'
import type {Flight} from '../sim/flight'
import {isCompact,regionOf} from '../sim/world'
import {alarm,survival} from './survival'
import {galaxyAddress} from './galaxy/ids'
import {isExternalAddress} from './deep/systems'

export const cues=['Traces','Meridian','Redshift','Aerobrake','Passage','Beyond','Penumbra','Selene'] as const
export type Cue=typeof cues[number]
type Playing={cue:Cue,source:AudioBufferSourceNode,gain:GainNode,start:number,end:number,freeze?:number,synced:boolean}
// Match the last 26 real seconds of the approach. The landing computer
// changes time compression as it brakes. Leave the orchestra at concert pitch.
export function seleneTime(f:Flight){
 const approach=f.guidance?.selene
 if(!approach?.onFinal||f.s.primary!=='moon'||f.jump||f.s.destroyed||f.s.onGround)return -1
 const t=Math.max(0,approach.remaining)
 // Below 50 m the physics engine enforces real time, even in auto.
 const floor=f.s.vehicle==='eagle'?27.8:f.s.vehicle==='starship'?13.25:9.3
 const auto=(t:number)=>
  Math.min(t,9.3)+clamp(t-9.3,0,6.7)/1.5+clamp(t-16,0,21)/2.8+Math.max(0,t-37)/2.3
 const seconds=f.autoTime?Math.min(t,floor)+auto(t)-auto(Math.min(t,floor)):
  t/Math.max(1,f.actualRate)
 return 26-seconds
}
export function soundtrack(f:Flight,galaxy=false,walking=false):Cue{
 const h=survival(f)
 if(galaxy)return 'Meridian'
 if(f.falling||isCompact(f.s.primary))return 'Redshift'
 if(f.jump)return 'Passage'
 if(!walking&&seleneTime(f)>=0)return 'Selene'
 if(h&&alarm(h)||!walking&&!f.s.onGround&&(f.d.pressure>1e3||f.s.burn>.25||f.s.heat>1e5))return 'Aerobrake'
 const age=swarmAge(f)
 if(age>=0&&age<SECOND_SUN&&!f.s.deep&&(f.s.primary==='jupiter'||galilean(f.s.primary)))return 'Penumbra'
 if(f.s.deep||isExternalAddress(galaxyAddress(f.d.id)??0))return 'Beyond'
 if(f.s.onGround||walking||regionOf(f.d.id)!=='sol')return 'Meridian'
 return 'Traces'
}
// At most one decoded music bed and its immediate successor. The compressed
// mixes are only requested after a user gesture has enabled music.
export class Score {
 enabled=false
 level=.54
 manual?:Cue
 private main?:GainNode
 private active?:Playing
 private loading?:AbortController
 private wanted?:Cue
 private pending=''
 private defer=0
 private seq=0
 private retry=0
 private attenuation=-1
 private clock=0
 private jump=false
 private releaseAt=0
 error=false
 constructor(private sound:Sound){
  try{
   const item=JSON.parse(localStorage.getItem('perilune.music')||'{}')
   this.enabled=item.enabled===true
   if(Number.isFinite(item.level))this.level=clamp(item.level)
  }catch{}
 }
 async setSelene(file:File|null){
  if(file){
   if(file.size>8*1024*1024)throw Error('Choose an audio file under 8 MB.')
   await this.sound.unlock()
   const clip=await this.sound.ctx!.decodeAudioData(await file.arrayBuffer())
   if(clip.duration<27||clip.duration>35)throw Error('Choose a 27–35 second cue.')
  }
  await localScore(file?file.slice(0,file.size,file.type):null)
  if(this.wanted==='Selene'){
   this.seq++;this.loading?.abort();this.loading=undefined
  }
  if(this.active?.cue==='Selene')this.finish(.25)
  this.retry=0
  if(file){this.select();this.toggle(true)}
 }
 get now(){return this.active?.cue}
 get output(){return this.main}
 remember(){
  try{localStorage.setItem('perilune.music',JSON.stringify({enabled:this.enabled,level:this.level}))}catch{}
 }
 toggle(on=!this.enabled){
  this.enabled=on;this.error=false;this.retry=0;this.remember()
  if(on){void this.sound.unlock().catch(()=>this.error=true);return}
  this.select()
  this.seq++;this.loading?.abort();this.loading=undefined;this.wanted=undefined
  this.finish(.3)
 }
 volume(val:number){if(Number.isFinite(val))this.level=clamp(val);this.remember()}
 select(cue?:Cue){
  this.manual=cue;this.clock=0;this.defer=0;this.pending=''
  if(cue&&!this.enabled)this.toggle(true)
 }
 private ramp(cur:Playing,volume:number,t:number,dt:number){
  const param=cur.gain.gain
  if(typeof param.cancelAndHoldAtTime==='function')param.cancelAndHoldAtTime(t)
  else {const vol=param.value;param.cancelScheduledValues(t);param.setValueAtTime(vol,t)}
  param.linearRampToValueAtTime(volume,t+dt)
 }
 private finish(dt:number){
  const cur=this.active
  if(!cur)return
  this.active=undefined
  const t=cur.gain.context.currentTime
  this.ramp(cur,0,t,dt)
  cur.source.stop(t+dt+.02)
 }
 private age(name:Cue,f:Flight){
  return name==='Selene'?seleneTime(f):swarmAge(f)
 }
 private syncCue(name:Cue,age:number){
  if(name==='Selene')return !this.manual&&age>=0
  return name==='Penumbra'&&!this.manual&&age>=0&&age<SECOND_SUN
 }
 private start(ctx:AudioContext,name:Cue,clip:AudioBuffer,f:Flight){
  const age=this.age(name,f),synced=this.syncCue(name,age)
  const offset=synced?Math.min(age,Math.max(0,clip.duration-.1)):0
  const t=ctx.currentTime,fade=synced?.32:this.active?(name==='Passage'?1.1:2.6):.88
  this.finish(fade)
  const source=ctx.createBufferSource(),gain=ctx.createGain()
  source.buffer=clip
  gain.gain.value=0;gain.gain.setValueAtTime(0,t)
  if(!synced||!f.paused)gain.gain.linearRampToValueAtTime(1,t+fade)
  source.connect(gain);gain.connect(this.main!)
  source.onended=()=>{
   source.disconnect();gain.disconnect()
   if(this.active?.source===source)this.active=undefined
  }
  source.start(t,offset)
  this.active={cue:name,source,gain,start:t-offset,end:t-offset+clip.duration,synced}
  if(synced&&f.paused){
   source.playbackRate.value=0
   this.active.freeze=t
  }
 }
 // The ignition is timed to the score. Pause with the scene and recover
 // from a seek or a time-lapse without pitching up the orchestra.
 private align(ctx:AudioContext,f:Flight,cur:Playing){
  const t=ctx.currentTime
  if(f.paused){
   if(cur.freeze===undefined){
    // A stopped playhead holds its last sample, which can be nonzero.
    this.ramp(cur,0,t,.02)
    cur.freeze=t;cur.source.playbackRate.value=0
   }
   return
  }
  if(cur.freeze!==undefined){
   cur.start+=t-cur.freeze;cur.end+=t-cur.freeze
   cur.source.playbackRate.value=1;cur.freeze=undefined
   this.ramp(cur,1,t,.032)
  }
  const age=this.age(cur.cue,f)
  if(cur.source.buffer&&(cur.cue==='Selene'||f.actualRate===1)&&Math.abs(t-cur.start-age)>1.3&&age<SECOND_SUN-1)
   this.start(ctx,cur.cue,cur.source.buffer,f)
 }
 private async load(ctx:AudioContext,name:Cue,f:Flight){
  const seq=++this.seq
  this.loading?.abort()
  const controller=this.loading=new AbortController()
  this.wanted=name
  try{
   const local=name==='Selene'?await localScore().catch(()=>undefined):undefined
   let clip=local?await ctx.decodeAudioData(await local.arrayBuffer()).catch(()=>undefined):undefined
   if(!clip){
    const r=await fetch(import.meta.env.BASE_URL+'score/'+name.toLowerCase()+'.mp3',{signal:controller.signal})
    if(!r.ok)throw Error()
    clip=await ctx.decodeAudioData(await r.arrayBuffer())
   }
   if(this.seq!==seq||!this.enabled)return
   this.start(ctx,name,clip,f)
   this.error=false
  }catch{
   if(seq===this.seq&&this.enabled){this.error=true;this.retry=ctx.currentTime+30}
  }finally{if(seq===this.seq)this.loading=undefined}
 }
 tick(f:Flight,galaxy:boolean,walking:boolean,voice:boolean,quiet:boolean){
  if(!this.enabled)return
  const ctx=this.sound.ctx
  if(!ctx||ctx.state!=='running')return
  const t=ctx.currentTime
  if(!this.main){this.main=ctx.createGain();this.main.gain.value=0;this.main.connect(ctx.destination)}
  const level=this.level**1.5*(voice?.035:quiet?.45:.92)
  if(level!==this.attenuation){
   this.main.gain.setTargetAtTime(level,t,voice?.05:.32)
   this.attenuation=level
  }
  if(f.jump&&!this.jump)this.releaseAt=t+9
  this.jump=!!f.jump
  let goal=this.manual??soundtrack(f,galaxy,walking)
  if(!this.manual&&t<this.releaseAt&&!f.falling&&!galaxy&&goal!=='Penumbra'&&goal!=='Selene')goal='Passage'
  if(this.pending!==goal){
   this.pending=goal
   this.defer=t+(this.manual||!this.active||goal==='Passage'||goal==='Redshift'||goal==='Penumbra'||goal==='Selene'?0:goal==='Aerobrake'?.6:3)
  }
  if(t<this.defer||t<this.retry){
   if(this.active?.cue==='Selene'&&this.active.synced&&this.active.freeze!==undefined&&!f.paused)this.finish(.05)
   return
  }
  if(this.loading&&this.wanted===goal)return
  if(this.active?.cue===goal){
   if(this.loading){this.seq++;this.loading.abort();this.loading=undefined}
   const cur=this.active,buffer=cur.source.buffer
   if(cur.synced!==this.syncCue(goal,this.age(goal,f))&&buffer)this.start(ctx,goal,buffer,f)
   else if(cur.synced)this.align(ctx,f,cur)
   else if(cur.end-t<2.8&&buffer)this.start(ctx,goal,buffer,f)
   return
  }
  if(t<this.clock)return
  this.clock=t+.2
  void this.load(ctx,goal,f)
 }
}
