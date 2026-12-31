import {clamp,smooth,v,type V} from '../../sim/math'
import {noise} from '../../sim/terrain'
import type {DriveInput,RideMotion} from './mobility'

// Hypothetical basal survey after delivery through the ice. Sample stations
// and lamps stand in for instruments sent down ahead of a SWIM-like probe.
// https://www.nasa.gov/directorates/stmd/niac/swarm-of-tiny-swimming-robots-could-look-for-life-on-distant-worlds/
export class RiftSurvey{
 readonly origin:V
 readonly alongX:number
 readonly alongZ:number
 private readonly phase:number
 readonly stations:V[]
 readonly sampled=[false,false,false]
 automatic=true
 complete=false
 private controls:DriveInput={forward:.88,right:0,vertical:0,boost:true,brake:false}
 constructor(state:RideMotion){
  this.origin=state.p.clone()
  this.phase=state.site.terrain.body==='enceladus'?7.421:0
  // Keep the passage inside the radio fence even if the astronaut
  // launches at the edge of the survey area. A cardinal axis means the
  // collision grid can be concentrated along the whole length of the route.
  const x=state.p.x-state.site.center.x,z=state.p.z-state.site.center.z
  const far=state.distance>92
  this.alongX=far&&Math.abs(x)>Math.abs(z)?-Math.sign(x):0
  this.alongZ=this.alongX?0:far?-Math.sign(z):-1
  this.stations=[23,67,116].map(s=>this.at(s))
  state.p.y=-this.depth(0)
  const target=this.at(8)
  state.heading=Math.atan2(state.p.x-target.x,state.p.z-target.z)
 }
 private bend(s:number){return 6.24*Math.sin(.049*s)+1.85*Math.sin(.113*s)}
 private depth(s:number){return 14.62+3.1*Math.sin(.075*s)+1.55*Math.cos(.131*s)}
 private progress(x:number,z:number){
  return (x-this.origin.x)*this.alongX+(z-this.origin.z)*this.alongZ
 }
 at(s:number,offset=0){
  const u=this.bend(s)+offset
  return v(this.origin.x+this.alongX*s-this.alongZ*u,-this.depth(s),this.origin.z+this.alongZ*s+this.alongX*u)
 }
 roof(x:number,z:number){
  const s=this.progress(x,z)
  const u=(z-this.origin.z)*this.alongX-(x-this.origin.x)*this.alongZ-this.bend(s)
  const grain=noise(x*.204,17.41+this.phase,z*.204)
  const mottling=noise(x*.054,8.52+this.phase,z*.054)
  const width=3.55*grain+4.8*mottling-4.11
  const d=Math.abs(u)+width*smooth(Math.abs(u),2.2,6)
  const cove=1-smooth(s,121,147)
  const ridge=smooth(d,4.05,12.3)*(1-smooth(d,21,39))*cove
  const tip=Math.pow(Math.abs(Math.cos(s*.26+u*.44+.72*grain)),7)
  const rough=noise(x*.58,5.83+this.phase,z*.58)
  const edges=1.6*rough+3.42*mottling+1.6*grain
  const lobes=noise(x*.087,3.54+this.phase,z*.087)
  const pillar=(1-cove)*smooth(lobes,.58,.96)*smooth(Math.abs(u),4,11)
  return -.41-edges-ridge*(16.8+10.4*mottling+6.5*tip+5.33*Math.sin(s*.081+u*.25)+6.2*rough)-pillar*23
 }
 get count(){return +this.sampled[0] + +this.sampled[1] + +this.sampled[2]}
 advance(state:RideMotion,dt:number,input:DriveInput){
  if(input.brake||Math.abs(input.forward)+Math.abs(input.vertical)+Math.abs(input.right)>.08)this.automatic=false
  const {p}=state,c=this.controls
  for(let left=dt;left>1e-8;){
   const h=Math.min(left,1/60),s=this.progress(p.x,p.z)
   if(this.automatic){
    // Steer the same motion controller as the pilot, aiming at a point
    // a couple of seconds ahead. The camera remains entirely free.
    const u=this.bend(s+7)
    const x=this.origin.x+this.alongX*(s+7)-this.alongZ*u
    const z=this.origin.z+this.alongZ*(s+7)+this.alongX*u
    const angle=Math.atan2(p.x-x,p.z-z)-state.heading
    c.brake=s>=132
    c.right=c.brake?0:clamp(-Math.atan2(Math.sin(angle),Math.cos(angle))*2.7,-1,1)
    c.vertical=clamp((-this.depth(s+3.4)-p.y)*.25,-.73,.73)
    c.forward=.93-.38*smooth(s,122,132)
   }
   state.tick(h,this.automatic?c:input)
   for(let j=0;j<this.stations.length;j++){
    if(!this.sampled[j]&&p.distanceToSquared(this.stations[j])<24)this.sampled[j]=true
   }
   this.complete=this.count===this.stations.length
   left-=h
  }
 }
}
