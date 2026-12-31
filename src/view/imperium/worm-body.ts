import * as T from 'three'
import {clamp,smooth,v} from '../../sim/math'
import type {Burrow} from '../../imperium/worm-path'
import {DesertWorm} from './worm-model'

export type Ground=(x:number,z:number)=>number

// Arc length is constant, even at the crest and when diving nose first.
// Rather than stretching a skinned model between a moving lip and fixed
// tail, roll the trailing segments down under the surface. The throat
// remains straight during ingestion and the bend starts behind the hull.
export function centreline(points:T.Vector3[],b:Burrow,floor:number,time:number){
 const d=b.diameter,ds=.13*d
 let pitch=b.pitch,yaw=b.yaw
 const first=points[0].set(b.x,floor+b.height,b.z)
 for(let i=1;i<points.length;i++){
  const wave=Math.sin(time*1.12-.091*i)
  const slack=smooth(i,3,14)*(1-b.straight)+smooth(i,9,16)*b.straight
  const lift=clamp(1.59+.17*wave-pitch,-.09,.076+.036*smooth(i,10,19))
  const bend=lift*(1-b.straight*(1-smooth(i,8,15)))
  const slope=pitch+.5*bend,step=ds*Math.cos(slope)
  const last=points[i-1]
  points[i].set(last.x-step*Math.sin(yaw),last.y-ds*Math.sin(slope),last.z+step*Math.cos(yaw))
  pitch+=bend
  yaw+=slack*(.037*Math.sin(.28*time-.16*i)-.013)
 }
 return first
}

export class WormBody{
 readonly animal:DesertWorm
 readonly points=Array.from({length:49},()=>v())
 readonly foot=v()
 readonly group=new T.Group()
 private frame=NaN
 private lastFar=false
 constructor(diameter:number,seed:number,low:boolean){
  this.animal=new DesertWorm(diameter,seed,low)
  this.group.add(this.animal.group)
 }
 draw(b:Burrow,t:number,floor:Ground,far:boolean){
  if(this.frame===t&&this.lastFar===far)return
  this.lastFar=far;this.frame=t
  const h=floor(b.x,b.z)
  const tip=centreline(this.points,b,h,t)
  const {foot,points}=this
  foot.set(b.x,h,b.z)
  let above=false
  for(let i=0;i<points.length;i++){
   const k=points[i]
   if(k.y+.61*b.diameter>=h)above=true
   if(k.y>=h&&points[i+1]&&points[i+1].y<h){
    foot.copy(k).lerp(points[i+1],clamp((k.y-h)/(k.y-points[i+1].y)))
    foot.y=floor(foot.x,foot.z)
    break
   }
  }
  this.animal.group.visible=above||tip.y>h
  if(this.animal.group.visible)this.animal.pose(points,b.open,t,far,b.swallow)
 }
 dispose(){
  this.animal.dispose()
  this.group.removeFromParent()
 }
}
