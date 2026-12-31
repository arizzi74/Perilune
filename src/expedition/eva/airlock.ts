import {clamp,smooth} from '../../sim/math'

// A time-compressed two-door pressure cycle. There is deliberately no
// state in which a pressure differential and an open hatch can coexist.
export class Airlock{
 private travel=0
 private direction=0
 private readonly period=3.65
 get pressure(){return 1-smooth(this.travel,.2,.77)}
 get outer(){return smooth(this.travel,.78,1)}
 get inner(){return 1-smooth(this.travel,0,.19)}
 get busy(){return this.direction!==0}
 get open(){return this.travel>=1}
 get repressurizing(){return this.direction<0}
 get progress(){return this.travel}
 reset(){this.travel=0;this.direction=0}
 vent(){if(!this.busy&&!this.open)this.direction=1}
 returnInside(){if(!this.busy&&this.open)this.direction=-1}
 update(dt:number){
  if(!this.direction)return false
  this.travel=clamp(this.travel+dt*this.direction/this.period)
  if(this.travel>0&&this.travel<1)return false
  this.direction=0
  return true
 }
}
