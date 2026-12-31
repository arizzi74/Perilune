import type {Flight} from '../sim/flight'
import {smooth} from '../sim/math'
import {galilean} from '../sim/jovian'
import {B} from '../sim/world'
import {ENCLOSURE,lunarAge,swarmAge,type Odyssey} from './state'
import {shockArrival} from './nova-model'

type Clip='pulse'|'relay'|'impact'
type Voice={node:AudioBufferSourceNode,gain:GainNode,pan:StereoPannerNode}

// A receiver in the cabin, plus vibration carried by the hull. All three
// samples are local to the game. They never use the voice API or mic.
export class OdysseyAudio{
 private buffers=new Map<Clip,AudioBuffer>()
 private retryAt=new Map<Clip,number>()
 private current?:Voice
 private phase?:Clip
 private encounter?:Odyssey
 constructor(private ctx:AudioContext,private output:AudioNode){}

 private load(clip:Clip){
  if((this.retryAt.get(clip)??0)>this.ctx.currentTime)return
  this.retryAt.set(clip,Infinity)
  void fetch(import.meta.env.BASE_URL+'effects/'+clip+'.mp3')
   .then(r=>r.ok?r.arrayBuffer():Promise.reject())
   .then(bytes=>this.ctx.decodeAudioData(bytes))
   .then(sound=>this.buffers.set(clip,sound))
   .catch(()=>this.retryAt.set(clip,this.ctx.currentTime+12))
 }
 stop(){
  const cur=this.current
  if(!cur)return
  const t=this.ctx.currentTime
  cur.gain.gain.cancelScheduledValues(t)
  cur.gain.gain.setTargetAtTime(0,t,.018)
  cur.node.stop(t+.12)
  this.current=undefined
 }
 private emit(clip:Clip,offset:number,level:number,side=0){
  if(clip!==this.phase){this.stop();this.phase=clip}
  const sound=this.buffers.get(clip),loop=clip==='relay'
  if(!sound||offset<0||!loop&&offset>=sound.duration||level<=0){this.stop();return}
  const t=this.ctx.currentTime
  if(!this.current){
   const node=this.ctx.createBufferSource(),gain=this.ctx.createGain(),pan=this.ctx.createStereoPanner()
   node.buffer=sound;node.loop=loop
   node.connect(pan).connect(gain).connect(this.output)
   gain.gain.value=0
   node.onended=()=>{
    node.disconnect();gain.disconnect();pan.disconnect()
    if(this.current?.node===node)this.current=undefined
   }
   node.start(t,offset%sound.duration)
   this.current={node,gain,pan}
  }
  const {gain,pan}=this.current
  gain.gain.setTargetAtTime(level,t,loop?.08:.01)
  pan.pan.setTargetAtTime(side,t,.08)
 }
 update(f:Flight,spatial:boolean){
  if(!f.odyssey||f.jump||f.s.deep||f.s.destroyed||f.paused||f.actualRate>2){this.stop();return}
  if(f.odyssey!==this.encounter){this.stop();this.encounter=f.odyssey}
  if(f.odyssey.chapter!=='jupiter'){
   if(f.s.primary!=='moon'){this.stop();return}
   this.load('pulse')
   const age=lunarAge(f)
   this.emit('pulse',age,.86,spatial?.48*Math.sin(age*3.4):0)
   return
  }
  if(f.s.primary!=='jupiter'&&!galilean(f.s.primary)){this.stop();return}
  const age=swarmAge(f)
  if(age>ENCLOSURE+33){this.stop();return}
  const dist=f.s.relative(f.e,'jupiter').length(),attenuate=1-smooth(dist/B.jupiter.r,8,55)
  if(attenuate<=0){this.stop();return}
  this.load('impact')
  if(age<54){
   this.load('relay')
   const growth=(.18+.45*smooth(age,1,25))*(1-smooth(age,43,54))
   this.emit('relay',age,growth*attenuate,spatial?.72*Math.sin(age*.65):0)
   return
  }
  const crossing=shockArrival(dist),offset=age-ENCLOSURE-crossing
  this.emit('impact',offset+.12,.93*attenuate*(1-smooth(crossing,15,27)))
 }
}
