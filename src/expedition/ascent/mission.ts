import {RAD,clamp} from '../../sim/math'
import {LaunchPhysics} from './physics'
import type {Relaunch} from './relaunch'

export const windows={
 dawn:{name:'Dawn',hours:4.53},day:{name:'Day',hours:7.25},
 sunset:{name:'Sunset',hours:14.42},night:{name:'Night',hours:0}
} as const
export type Lighting=keyof typeof windows
export function launchWindow(choice:string):Lighting{
 return Object.hasOwn(windows,choice)?choice as Lighting:'day'
}
export const speeds=[0,1,2,5,10,25,60] as const
export const checkpoints={
 ignition:[-2.7,'Booster ignition'],tower:[2.5,'Liftoff'],sound:[46,'Through Mach 1'],
 staging:[138,'Hot staging'],separation:[144.65,'Booster camera'],upper:[195,'Upper stage'],
 climb:[290.5,'Above the Gulf'],orbit:[574,'Orbit insertion']
} as const
export type LaunchStep=keyof typeof checkpoints
export function stamp(t:number){
 const units=Math.round(Math.abs(t)*10)
 return 'T'+(t<-.049?'−':'+')+String(Math.floor(units/600)).padStart(2,'0')+':'+
  String(Math.floor(units/10)%60).padStart(2,'0')+'.'+units%10
}

// Auto pace is only a way of viewing the integration. No physical state
// is interpolated, and the same physics runs through every speed change.
export function pace(s:LaunchPhysics){
 if(!s.auto)return 1
 switch(s.stage){
  case 'countdown':case 'hot':return 1
  case 'booster':
   if(s.time<8)return 1
   if(s.time<30)return 4
   if(s.time<46)return 6
   if(s.time<63)return 2
   if(s.time<118)return 9
   if(s.time<135)return 5
   return 1
  case 'upper':{
   const t=s.time-s.separatedAt
   if(t<8)return 1
   if(t<32)return 4
   return 14
  }
  case 'coast':return 20
  case 'insertion':return 2
  default:return 1
 }
}

export function phase(s:LaunchPhysics,started=true):[number,string]{
 const t=s.time
 switch(s.stage){
  case 'failed':return [-1,'Flight ended']
  case 'orbit':return [6,'Orbit achieved']
  case 'coast':return [4,'Coast to apogee']
  case 'insertion':return [5,'Orbit insertion']
  case 'upper':
   if(t-s.separatedAt<10)return [3,'Stage separation']
   if(s.alt<100000)return [3,'Starship ascent']
   if(s.alt<113000)return [3,'100 km · Kármán line']
   return [3,'Starship ascent']
  case 'hot':return [2,'Hot staging']
  case 'countdown':
   if(!started)return [0,'Ready on the pad']
   return t < -2 ? [0,'Countdown'] : [0,'Booster ignition']
  case 'booster':
   if(t<7)return [0,'Liftoff']
   if(s.time<24)return [0,'Clearing the tower']
   if(s.mach<.98&&s.alt<12000)return [0,'Pitch program']
   if(s.alt<17000&&s.mach<1.09)return [1,'Transonic flight']
   if(s.dynamicPressure>25500&&s.dynamicPressure>s.peakQ*.94)return [1,'Peak dynamic pressure']
   if(s.dynamicPressure>13500)return [1,'Through max Q']
   if(s.booster.prop<485000)return [1,'Preparing to stage']
   return [1,'Super Heavy ascent']
 }
}

export class AscentRun{
 state:LaunchPhysics
 started=false
 paused=false
 rate:number=0
 constructor(public window:Lighting='day',readonly recovery?:Relaunch){
  this.state=new LaunchPhysics(recovery?.seed.time??windows[window].hours*3600,recovery)
 }
 get finished(){
  return this.state.stage==='orbit'||this.state.stage==='failed'
 }
 get running(){return this.started&&!this.paused&&!this.finished}
 get speed(){return this.rate||pace(this.state)}
 start(){
  if(!this.started){this.started=true;this.paused=false}
 }
 // A lesson link opens on the actual integrated trajectory, including
 // propellant, heating and the separated booster. The pilot resumes it.
 practice(step:string){
  if(this.started||!Object.hasOwn(checkpoints,step))return false
  const [time]=checkpoints[step as LaunchStep]
  this.state.advance(time-this.state.time)
  this.started=true;this.paused=true
  return true
 }
 setManual(manual:boolean){
  if(this.finished)return
  const s=this.state
  if(s.auto===manual){
   // Take over the existing command, including a deliberate coast at zero
   // power. Give the pilot real time on the first frame after taking over.
   if(manual)this.rate=0
   s.auto=!manual
  }
 }
 steer(pitch:number,throttle:number){
  const s=this.state
  if(s.auto||this.finished||!Number.isFinite(pitch+throttle))return
  s.requestedPitch=clamp(pitch,-90,90)*RAD
  s.requestedThrottle=clamp(throttle,0,100)*.01
 }
 tick(dt:number){
  if(!this.running||!Number.isFinite(dt)||dt<=0)return
  this.state.advance(Math.min(dt,.25)*this.speed)
 }
}
