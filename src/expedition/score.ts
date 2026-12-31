import type {Sound} from '../ui/sound'
import {clamp} from '../sim/math'
import type {Flight} from '../sim/flight'
import {isCompact,regionOf} from '../sim/world'
import {alarm,survival} from './survival'
import {galaxyAddress} from './galaxy/ids'
import {isExternalAddress} from './deep/systems'

export const cues=['Traces','Meridian','Redshift','Aerobrake','Passage','Beyond'] as const
export type Cue=typeof cues[number]
type Playing={cue:Cue,source:AudioBufferSourceNode,gain:GainNode,start:number,end:number}
export function soundtrack(f:Flight,galaxy=false,walking=false):Cue{
 const h=survival(f)
 if(galaxy)return 'Meridian'
 if(f.falling||isCompact(f.s.primary))return 'Redshift'
 if(f.jump)return 'Passage'
 if(h&&alarm(h)||!walking&&!f.s.onGround&&(f.d.pressure>1e3||f.s.burn>.25||f.s.heat>1e5))return 'Aerobrake'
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
 private finish(dt:number){
  const cur=this.active
  if(!cur)return
  this.active=undefined
  const t=cur.gain.context.currentTime
  const param=cur.gain.gain
  if(typeof param.cancelAndHoldAtTime==='function')param.cancelAndHoldAtTime(t)
  else {const vol=param.value;param.cancelScheduledValues(t);param.setValueAtTime(vol,t)}
  param.linearRampToValueAtTime(0,t+dt)
  cur.source.stop(t+dt+.02)
 }
 private start(ctx:AudioContext,name:Cue,clip:AudioBuffer){
  const t=ctx.currentTime,fade=this.active?(name==='Passage'?1.1:2.6):.88
  this.finish(fade)
  const source=ctx.createBufferSource(),gain=ctx.createGain()
  source.buffer=clip
  gain.gain.value=0;gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(1,t+fade)
  source.connect(gain);gain.connect(this.main!)
  source.onended=()=>{
   source.disconnect();gain.disconnect()
   if(this.active?.source===source)this.active=undefined
  }
  source.start(t)
  this.active={cue:name,source,gain,start:t,end:t+clip.duration}
 }
 private async load(ctx:AudioContext,name:Cue){
  const seq=++this.seq
  this.loading?.abort()
  const controller=this.loading=new AbortController()
  this.wanted=name
  try{
   const r=await fetch(import.meta.env.BASE_URL+'score/'+name.toLowerCase()+'.mp3',{signal:controller.signal})
   if(!r.ok)throw Error()
   const clip=await ctx.decodeAudioData(await r.arrayBuffer())
   if(this.seq!==seq||!this.enabled)return
   this.start(ctx,name,clip)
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
  if(!this.manual&&t<this.releaseAt&&!f.falling&&!galaxy)goal='Passage'
  if(this.pending!==goal){
   this.pending=goal
   this.defer=t+(this.manual||!this.active||goal==='Passage'||goal==='Redshift'?0:goal==='Aerobrake'?.6:3)
  }
  if(t<this.defer||t<this.retry)return
  if(this.loading&&this.wanted===goal)return
  if(this.active?.cue===goal){
   if(this.loading){this.seq++;this.loading.abort();this.loading=undefined}
   if(this.active.end-t<2.8&&this.active.source.buffer)this.start(ctx,goal,this.active.source.buffer)
   return
  }
  if(t<this.clock)return
  this.clock=t+.2
  void this.load(ctx,goal)
 }
}
