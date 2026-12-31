import type {Flight} from '../../sim/flight'
import {Craft} from '../../sim/ship'
import {v} from '../../sim/math'
import type {ExpeditionId} from '../../sim/vehicles'
import {Hardware,type HardwareFrame} from './hardware'
import {apollo,dragon,soyuz} from './capsules'
import {eagle,descentHardware} from './eagle'
import {orbiter} from './orbiter'
import {modular,nuclear} from './interplanetary'

const construct={apollo,dragon,soyuz,eagle,shuttle:orbiter,modular,nuclear}
export class ExpeditionCraft{
 private readonly build=new Hardware()
 private readonly passive:HardwareFrame
 readonly group=this.build.group
 constructor(readonly id:ExpeditionId){
  this.passive={s:new Craft(id),clock:0,translation:v(),jetDemand:v()}
  construct[id](this.build)
  this.build.commission(id==='nuclear'||id==='modular')
 }
 update(f:Flight){
  for(const move of this.build.motions)move(f)
 }
 stowed(jets?:number[],clock=0){
  this.passive.portOpen=!!jets
  this.passive.clock=clock
  if(jets)this.passive.translation.fromArray(jets)
  else this.passive.translation.setScalar(0)
  for(const move of this.build.motions)move(this.passive)
 }
}
export function rescueAdapter(){
 const p=new Hardware()
 p.adapter(0,.728)
 // The capture face stays at the simulated port. Extend its tapered
 // base through the deepest recess on the orbiter and the cruiser.
 const depth=1.94
 p.tube([0,0,.4],[0,0,depth],.72,p.m.liner,20,1.1)
 for(let i=0;i<5;i++){
  const z=.45+i*.213
  p.rim([0,0,z],.725+.38*(z-.4)/(depth-.4),.037,i===1?p.m.brass:p.m.grey)
 }
 p.commission()
 return p.group
}
export function abandonedStage(){
 const p=new Hardware(),s=new Craft('eagle')
 descentHardware(p);p.commission()
 s.gear=1
 for(const move of p.motions)move({s,clock:0,translation:v(),jetDemand:v()})
 return p.group
}
