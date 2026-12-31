import {clamp,smooth} from '../sim/math'

// The pad is a freight elevator. Its centre follows the gravity vector,
// while any offset at touchdown remains fixed in the rotating deck frame.
// The ends of the run are reserved for the guardrails and bridge latches.
export const shaftDepth=960
const latch=1.8,run=36
export const liftDuration=run+2*latch
export type LiftSave={at:number,rising:boolean}

export class VerniiLift{
 private at=0
 private rising=false
 get moving(){return this.rising?this.at>0:this.at<liftDuration}
 get bottom(){return this.at===liftDuration&&!this.rising}
 get top(){return this.at===0&&this.rising}
 get ascending(){return this.rising}
 get remaining(){return this.rising?this.at:liftDuration-this.at}
 get railing(){return smooth(this.at,.05,latch-.1)}
 get bridge(){return smooth(this.at,liftDuration-latch,liftDuration-.14)}
 private get t(){return clamp((this.at-latch)/run)}
 // A minimum-jerk curve has zero speed and acceleration at both ends.
 get depth(){
  const t=this.t
  return shaftDepth*t*t*t*(10+t*(6*t-15))
 }
 get speed(){
  const t=this.t
  return (this.rising?-1:1)*shaftDepth/run*30*t*t*(1-t)*(1-t)
 }
 get acceleration(){
  const t=this.t
  return shaftDepth/(run*run)*60*t*(1-t)*(1-2*t)
 }
 ascend(){
  if(!this.bottom)return false
  this.rising=true
  return true
 }
 step(dt:number){
  if(dt>0&&this.moving)this.at=clamp(this.at+(this.rising?-dt:dt),0,liftDuration)
 }
 save():LiftSave{return {at:this.at,rising:this.rising}}
 static from({at,rising}:LiftSave){
  const lift=new VerniiLift()
  lift.at=at;lift.rising=rising
  return lift
 }
}

export function liftValid(save:LiftSave){
 return !!save&&Number.isFinite(save.at)&&save.at>=0&&save.at<=liftDuration&&
  typeof save.rising==='boolean'&&(!save.rising||save.at>0)
}
