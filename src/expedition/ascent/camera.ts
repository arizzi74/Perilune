import {PerspectiveCamera} from 'three'
import {v,delta,forward,mix,smooth,clamp,tangent} from '../../sim/math'
import type {LaunchPhysics} from './physics'
import {stackViews} from './stack'

export const cameras={
 director:'Director',chase:'Chase',tower:'Pad camera',down:'Ship camera',
 interstage:'Stage camera',up:'Booster camera',booster:'Track booster'
}
export type Angle=keyof typeof cameras
type Lens=Exclude<Angle,'director'>|'range'|'wide'|'cross'
const fixed=(id:Lens)=>id==='down'||id==='up'||id==='interstage'
export function isBoostView(id:Angle){
 return id==='interstage'||id==='up'||id==='booster'
}
export function boosterVisible(s:LaunchPhysics){
 return !s.separated||s.booster.alt>0&&s.booster.p.distanceTo(s.p)<1e6
}

export class LaunchCamera{
 mode:Angle='director'
 lens:Lens='tower'
 near=false
 readonly camera=new PerspectiveCamera(43,1,.6,45000)
 readonly origin=v()
 readonly padEye=v()
 yaw=0
 tilt=0
 zoom=1
 select(id:Angle){
  this.mode=id;this.yaw=this.tilt=0;this.zoom=1
 }
 drag(dx:number,dy:number){
  if(this.mode!=='chase'&&this.mode!=='booster')this.select('chase')
  this.yaw-=dx*.006
  this.tilt=clamp(this.tilt+dy*.004,-1.25,1.3)
 }
 zoomBy(factor:number){
  this.zoom=clamp(this.zoom*factor,.48,4)
 }
 private directed(s:LaunchPhysics):Lens{
  const time=s.time
  if(time<10)return 'tower'
  if(time<29)return 'range'
  if(time<47)return 'down'
  if(time<79)return 'chase'
  if(time<94&&s.stage==='booster')return 'up'
  if(!s.separated)return 'cross'
  const dt=time-s.separatedAt
  if(dt<2.8)return 'cross'
  if(dt<9.5&&boosterVisible(s))return 'interstage'
  if(dt<25)return 'wide'
  if(dt<140)return 'chase'
  if(dt<200)return 'down'
  if(s.stage==='coast')return 'wide'
  return 'chase'
 }
 update(s:LaunchPhysics,aspect:number,smoothMotion:boolean){
  // A replay can wind back into the period when the interstage is closed.
  if(this.mode==='interstage'&&!s.separated)this.select('director')
  if(isBoostView(this.mode)&&!boosterVisible(s))this.select('chase')
  // An optical tracking camera cannot follow the ship below its own horizon.
  if(this.mode==='tower'&&s.alt>20e3)this.select('chase')
  const angle=this.lens=this.mode==='director'?this.directed(s):this.mode
  const following=angle==='booster'||angle==='up'||angle==='interstage'
  const subject=following?s.booster:s,origin=this.origin.copy(subject.p)
  const {east,south,up}=s
  const cam=this.camera,eye=cam.position
  const now=s.time,alt=subject.alt,t=Math.max(0,now)
  const fwd=forward(subject.q),vertical=subject.p.clone().normalize()
  const track=tangent(subject.u,vertical)
  const side=v().crossVectors(track,vertical).normalize()
  const portrait=clamp((1.05-aspect)/.6)
  cam.aspect=aspect
  const linked=s.separated?0:1
  const target=fwd.clone().multiplyScalar(following?23*linked:-34*linked)
  this.near=fixed(angle)
  cam.up.copy(vertical)
  if(angle==='down'||angle==='interstage'||angle==='up'){
   const mount=stackViews[angle]
   eye.copy(mount.eye).applyQuaternion(subject.q)
   target.copy(mount.target).applyQuaternion(subject.q)
   cam.up.copy(mount.up).applyQuaternion(subject.q)
   cam.fov=mount.fov+portrait*7
  }else if(angle==='tower'||angle==='range'){
   // The tracking lens stays at a physical location on the rotating coast.
   const pad=delta(s.pad,origin)
   const range=angle==='range'
   const rail=smooth(now,-7,8)
   const x=range?780:-59+rail*44,z=range?1250:204-rail*12
   const y=range?21:78-rail*46
   eye.copy(pad).addScaledVector(east,x).addScaledVector(south,z).addScaledVector(up,y)
   target.copy(fwd).multiplyScalar(range?-43:-56+13*rail)
   const width=range?245+smooth(t,10,26)*90:228+smooth(t,2,10)*62
   cam.fov=Math.atan(.5*width*(1+.28*portrait)/eye.distanceTo(target))*360/Math.PI
   cam.up.copy(up)
  }else{
   const sep=s.separated?s.time-s.separatedAt:0
   const staging=angle==='cross'
   const wide=angle==='wide'
   const rocket=s.separated?following?71:52:123
   if(staging){
    target.copy(fwd).multiplyScalar(-35)
    if(s.separated)target.lerp(delta(s.booster.p,s.p),.36)
   }else if(wide&&sep<40){
    target.copy(delta(s.booster.p,s.p)).multiplyScalar(.39)
   }else if(angle==='chase'||wide){
    target.addScaledVector(fwd,-.11*rocket*(following?s.booster.throttle:s.throttle))
   }
   const sweep=staging?.22:wide?-.36:mix(-.65,-1.09,smooth(t,100,430))
   const angleAround=sweep+this.yaw
   const zoom=clamp(this.zoom,.56,4.2)
   const above=staging?.48:wide?.26:mix(.31,.14,smooth(alt,2e4,3.8e5))
   const tilt=clamp(above+this.tilt,-1.43,1.45)
   const direction=side.clone().multiplyScalar(Math.cos(angleAround)).addScaledVector(track,Math.sin(angleAround))
   direction.multiplyScalar(Math.cos(tilt)).addScaledVector(vertical,Math.sin(tilt))
   const span=staging?215:wide&&sep<40?Math.max(229,s.booster.p.distanceTo(s.p)*1.66):rocket*(wide?3.9:2.08)
   // Keep the entire horizontal stage inside a portrait frame.
   const horizontal=Math.sqrt(1-clamp(fwd.dot(vertical)**2))
   const shape=1+portrait*(.22+.92*horizontal)
   cam.fov=staging?38:wide?48:41
   const dist=span*shape*.5/Math.tan(cam.fov*Math.PI/360)
   eye.copy(target).addScaledVector(direction,dist*zoom)
   if(this.mode==='director'&&s.recovery&&s.stage==='orbit'){
    const bay=!!s.payload
    // At insertion, look past the cargo bay toward Earth's limb.
    target.copy(fwd).multiplyScalar(bay?7:0)
    eye.copy(side).addScaledVector(track,bay?.48:.78).addScaledVector(vertical,.56)
    eye.setLength((bay?102:90)*(1+portrait*.98)*zoom).add(target)
   }
   // Protect the terrain and pad while an orbit camera circles below.
   const height=eye.dot(vertical)+alt
   if(height<6)eye.addScaledVector(vertical,6-height)
  }
  if(fixed(angle)||angle==='tower'||angle==='range')cam.fov=clamp(cam.fov*this.zoom,.4,108)
  const range=eye.distanceTo(target)
  const power=following?s.booster.throttle:Math.max(s.throttle,linked*s.booster.throttle)
  if(smoothMotion&&power>0){
   // Deterministic engine shake on stage mounts. Respect reduced motion.
   const amp=(this.near?.0011:.00028)*power*range
   target.addScaledVector(south,amp*(Math.sin(now*59)+.38*Math.sin(now*83)))
   target.addScaledVector(east,amp*(Math.sin(now*93)+.45*Math.sin(now*45)))
  }
  cam.near=this.near?.033:clamp(range*.002,.44,3.5)
  cam.far=Math.max(45000,range*3)
  cam.lookAt(target)
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
  const rel=eye.clone().add(origin).sub(s.pad)
  this.padEye.set(rel.dot(east),rel.dot(up),rel.dot(south))
  return following
 }
}
