import {clamp,v} from '../../sim/math'

export type Profile='pad'|'stick'
export type Binding={slot:number,sign:number}
export const axes=['pitch','yaw','roll','throttle','lookX','lookY'] as const
export type PadAxis=typeof axes[number]
export const axisTitle=['Pitch','Yaw','Roll','Throttle','Look right','Look down']
export const standard:Record<PadAxis,Binding>={
 pitch:{slot:1,sign:1},yaw:{slot:0,sign:-1},roll:{slot:-1,sign:1},throttle:{slot:-1,sign:1},lookX:{slot:2,sign:1},lookY:{slot:3,sign:1}
}
export const joystick:Record<PadAxis,Binding>={
 pitch:{slot:1,sign:1},yaw:{slot:2,sign:-1},roll:{slot:0,sign:-1},throttle:{slot:3,sign:-1},lookX:{slot:-1,sign:1},lookY:{slot:-1,sign:1}
}
export type PadState={buttons:readonly {value:number,pressed:boolean}[],axes:readonly number[],id:string,index:number}
export function normalize(value:number,dead=.13){
 if(!Number.isFinite(value)||Math.abs(value)<=dead)return 0
 const x=clamp((Math.abs(value)-dead)/(1-dead))
 return Math.sign(value)*x*(.58+.42*x)
}
const actions:Record<Profile,Record<number,string>>={
 pad:{0:'stabilize',1:'cut',2:'gear',3:'change-camera',8:'abort',9:'pause',11:'recenter'},
 stick:{1:'cut',2:'stabilize',3:'change-camera',4:'gear',5:'pause',6:'abort',7:'recenter'}
}
export class Mapper{
 profile:Profile='pad'
 dead=.13
 mapping=structuredClone(standard)
 private pressed:boolean[]=[]
 private ready=false
 private start=-1
 private device=''
 axes=v()
 travel=v()
 look=v()
 throttle?:number
 reset(){
  this.ready=false;this.start=-1;this.device='';this.pressed=[];this.clear()
 }
 private clear(){
  this.axes.setScalar(0);this.travel.setScalar(0);this.look.setScalar(0);this.throttle=undefined
 }
 get armed(){return this.ready}
 configure(profile:Profile){
  this.profile=profile;this.mapping=structuredClone(profile==='pad'?standard:joystick);this.reset()
 }
 use(pad:PadState){
  const key=pad.index+' '+pad.id
  this.clear()
  if(key!==this.device){this.reset();this.device=key}
  const raw=(name:PadAxis)=>{const bind=this.mapping[name];return (pad.axes[bind.slot]??0)*bind.sign}
  const a=(name:PadAxis)=>normalize(raw(name),this.dead)
  const value=(slot:number)=>clamp(pad.buttons[slot]?.value||0)
  const stick=this.profile==='stick'
  let throttle=0
  if(this.mapping.throttle.slot>=0&&this.mapping.throttle.slot<pad.axes.length)throttle=clamp((raw('throttle')+1)/2)
  else if(!stick)throttle=value(7)
  const manual=Math.max(0,normalize(throttle,Math.min(this.dead,.08)))
  const demand=stick?Math.max(manual,value(0)):manual
  const forward=stick?0:(pad.buttons[10]?.pressed?1:0)-value(6)
  this.axes.set(a('pitch'),a('yaw'),a('roll')+(stick?0:value(4)-value(5))).clampLength(0,1.73206)
  this.axes.z=clamp(this.axes.z,-1,1)
  this.travel.set(stick?0:value(15)-value(14),stick?0:value(12)-value(13),forward)
  this.look.set(a('lookX'),a('lookY'),0)
  const keys:string[]=[]
  if(!this.ready){
   // A connected controller may already have the trigger down. Suppress
   // every channel until the controls have returned to neutral together.
   if(this.axes.lengthSq()+this.travel.lengthSq()===0&&demand===0&&!pad.buttons.some(b=>b.pressed))this.ready=true
   this.pressed=pad.buttons.map(b=>b.pressed)
   this.clear()
   return keys
  }
  pad.buttons.forEach((b,index)=>{
   const cmd=actions[this.profile][index]
   if(cmd&&b.pressed&&!this.pressed[index])keys.push(cmd)
  })
  this.pressed=pad.buttons.map(b=>b.pressed)
  if(demand>0||this.start>0)this.throttle=demand
  this.start=demand
  if(keys.includes('cut')||keys.includes('abort'))this.reset()
  return keys
 }
}
