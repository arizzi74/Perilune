import * as T from 'three'
import {Q,v,TAU,type V} from '../../sim/math'
import {shipExclusion} from '../../sim/imperial-hulls'
import type {VehicleId} from '../../sim/vehicles'
import type {PortFlight} from '../../imperium/approach'
import {padRadius,riverZ,seaWorld} from '../../imperium/terrain'
import {fieldSurfaceDry} from '../../imperium/field'
import {districts,padX} from '../../imperium/districts'
import {portSurface} from './port-terrain'
import type {Field,Site} from './field'
import {surveyKit} from './survey-kit'

const axis=v(0,0,1)
const stepWidth=6.5
const reach=padRadius+stepWidth
// The rail stands at 109.2 m. Leave room inside it for the suited walker
// and for the rover's outer wheels even when the vehicle turns in place.
const verniiRim=107

// The coordinates here are metres from the centre of the selected pad.
// The flight chart and the obstruction atlas, by contrast, use the primary
// pad as their origin. Keep the two frames distinct on the outer districts.
export class PortSurvey{
 readonly platform:boolean
 readonly offPad:boolean
 readonly crossings:Site[]=[]
 private readonly bank:number
 readonly underground:boolean
 readonly liftSide:number
 readonly offset:number
 readonly specimen:Site
 readonly lookout:Site
 readonly lamp:Site
 private readonly rotation=new Q()
 private kit?:ReturnType<typeof surveyKit>
 readonly x:number
 readonly z:number
 constructor(readonly port:PortFlight,readonly vehicle:VehicleId,field:Field){
  const {world,r,district}=port
  this.offPad=!!port.offPad
  this.underground=!!port.lift?.bottom
  this.platform=this.underground||!!world.gasGiant||!this.offPad&&seaWorld(world)
  this.offset=district.x
  this.rotation.setFromAxisAngle(axis,-this.offset/r)
  const x=this.x=port.p.x-this.offset,z=this.z=port.p.z
  this.bank=port.p.z<riverZ(port.p.x)?-1:1
  const keep=shipExclusion(vehicle)
  if(!this.platform){
   const sites=port.id==='arrakis'?districts:[port.district]
   for(const district of sites){
    const dx=district.x-this.offset
    if(dx||this.offPad)this.crossings.push({
     id:'pad-'+district.id,label:port.id==='arrakis'?district.label+' pad':'Landing pad',
     x:dx,y:-dx*dx/(2*r),z:0,radius:5})
   }
  }
  // Prefer starboard. A manual touchdown near the edge can put the lift
  // outside the deck, in which case use the opposite side of the hull.
  const side=this.liftSide=this.offPad?
   this.blocked(x+keep+1.4,z)||this.blocked(x+keep+1.4,z-1.75)?-1:1:
   Math.hypot(x+keep+6,z)>padRadius-4?-1:1
  // Give the sightline to the sand crossing extra room to clear the lift.
  const outer=x+side*(keep+10.5)
  const sx=port.id==='arrakis'&&Math.hypot(outer,Math.abs(z)-14)<padRadius-3?
   outer:x+side*(keep+5)
  this.specimen={id:'specimen',label:world.artifact,x:sx,z:z-14,y:0,radius:.66}
  if(Math.hypot(sx,z-14)>padRadius-3)this.specimen.z=z+14
  const open=(u:number,w:number)=>Math.hypot(u-x,w-z)>keep+8&&
   Math.hypot(u-sx,w-this.specimen.z)>10
  // The rangefinder faces the settlement, normally beyond the far rim.
  const name=port.site.split(' · ')[0]
  this.lookout={id:'lookout',label:this.underground?'Vernii viewfinder':name+' lookout',x:0,z:-91,y:0,radius:.73}
  for(let i=0;i<16;i++){
   const a=(i%2?1:-1)*Math.ceil(i*.5)*TAU/16
   const u=91*Math.sin(a),w=-91*Math.cos(a)
   if(open(u,w)){this.lookout.x=u;this.lookout.z=w;break}
  }
  // Standing just inside the base of the 14 m guide tower keeps the
  // observer off its footprint. Floating platforms use their flush rim
  // lights instead, so no route leads across open water or cloud.
  const nearest=x<0?-1:1
  const u=nearest*125,w=-93
  if(!this.platform&&Math.hypot(u-x,w-z)<242&&!this.blocked(u,w)){
   this.lamp={id:'beacon',label:nearest>0?'East approach light':'West approach light',
    x:u,y:this.height(u,w),z:w,radius:1}
  }else{
   // Fit the ring of actual perimeter lamps. The Vernii console is
   // portable, so prefer the forward quadrant on the boarding side.
   const lower=this.underground
   const ring=lower?97:world.id==='enfeil'?101:104
   this.lamp={id:'beacon',label:lower?'Lift depth console':'Perimeter light',x:0,y:0,z:ring,radius:lower?.85:1}
   const n=lower?16:world.id==='enfeil'?12:8
   for(let i=0;i<n;i++){
    const a=lower?side*TAU*(i+5)/16:TAU*(i+1)/n+(n===12?.089:0)
    const x=ring*Math.sin(a),z=ring*Math.cos(a)
    if(open(x,z)&&Math.hypot(this.lookout.x-x,this.lookout.z-z)>12){
     this.lamp.x=x;this.lamp.z=z;break
    }
   }
  }
  field.clear()
  if(this.offPad)return
  field.sites.push(this.specimen,this.lookout,this.lamp)
  for(const p of [this.specimen,this.lookout])field.block(p.x,p.z,p.radius)
  if(this.underground)field.block(this.lamp.x,this.lamp.z,this.lamp.radius)
 }
 matches(port:PortFlight,ship:VehicleId){
  return this.port===port&&this.vehicle===ship&&this.offPad===!!port.offPad&&this.underground===!!port.lift?.bottom&&this.offset===port.district.x&&
   this.x===port.p.x-this.offset&&this.z===port.p.z
 }
 // A district's geometry has both a radial drop and a tilted tangent.
 // Use the identical transform for the helmet, the survey kit and wheels.
 align(group:T.Group,position:V){
  const {frame,r,depth}=this.port,x=this.offset
  group.position.set(x,r-depth-x*x/(2*r),0).applyQuaternion(frame).sub(position)
  group.quaternion.copy(frame).multiply(this.rotation)
 }
 mount(group:T.Group){
  this.kit??=surveyKit(this,reach)
  group.add(this.kit.group)
 }
 set visible(value:boolean){if(this.kit)this.kit.group.visible=value}
 update(eye:V,reduced:boolean){this.kit?.update(eye,reduced)}
 thumperAction(eye:V){
  const {port,specimen}=this
  if(this.offPad||port.id!=='arrakis'||!port.landed)return
  if(port.thumperAge>=0)return port.thumperSite===port.district.id?'watch':undefined
  if(Math.hypot(eye.x-specimen.x,eye.y-1.78,eye.z-specimen.z)<3.86)return 'start'
 }
 startThumper(eye:V){
  return this.thumperAction(eye)==='start'&&this.port.startThumper()
 }
 dispose(){this.kit?.dispose();this.kit=undefined}
 private roof(x:number,z:number){
  const globalX=this.offset+x,localX=padX(this.port.id,globalX)
  const dx=x-localX,tilt=dx*(.5*dx+localX)/this.port.r
  return (this.port.heightAt?.(globalX,z)??-Infinity)-tilt
 }
 height(x:number,z:number){
  if(this.underground)return 0
  const {r,id}=this.port
  const globalX=this.offset+x,localX=padX(id,globalX)
  const d=localX**2+z*z
  // Other districts share this terrain but their pads are tangent to
  // the planet at their own meridians. Use the actual sloping aprons.
  if(d<reach**2){
   const dx=x-localX,y=dx?-dx*(.5*dx+localX)/r:0
   if(d<=padRadius**2)return y
   if(!this.platform)return y-1.3*(Math.sqrt(d)-padRadius)/stepWidth
  }
  const terrain=portSurface(this.port,globalX,z)-(x*x+z*z)/(2*r)
  return Math.max(terrain,this.roof(x,z))
 }
 readonly blocked=(x:number,z:number)=>{
  if(this.underground)return x*x+z*z>verniiRim**2
  if(this.platform)return x*x+z*z>(padRadius-1.2)**2
  if(this.port.id==='poritrin'&&this.bank*(z-riverZ(this.offset+x))<93)return true
  if(this.shore(x,z))return true
  // The atlas uses -Infinity for open ground. By sharing its vertical
  // projection with flight we also avoid hidden overhangs on guided walks.
  return Number.isFinite(this.roof(x,z))
 }
 private shore(x:number,z:number){
  const {world,id}=this.port,a=x+this.offset
  if(id==='arrakis')return !fieldSurfaceDry(world,a,z,0)
  if(!seaWorld(world)&&id!=='enfeil'||!this.offPad)return false
  return !fieldSurfaceDry(world,a,z,portSurface(this.port,a,z))
 }
 resolve(p:V,radius:number){
  if(this.port.id==='poritrin'){
   const river=riverZ(this.offset+p.x)
   p.z=river+this.bank*Math.max(this.bank*(p.z-river),93+radius)
  }
  if(!this.platform)return
  const d=Math.hypot(p.x,p.z),limit=(this.underground?verniiRim:padRadius-.75)-radius
  if(d>limit){p.x*=limit/d;p.z*=limit/d}
 }
 driveable(x:number,z:number,margin:number){
  if(this.underground)return x*x+z*z<=(verniiRim-margin)**2
  if(this.blocked(x,z))return false
  for(let i=0;i<8;i++){
   const a=i*TAU/8
   if(this.blocked(x+Math.sin(a)*margin,z+Math.cos(a)*margin))return false
  }
  return true
 }
}
