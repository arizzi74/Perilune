import type * as T from 'three'
import {clamp,cross,forward,mix,orient,RAD,right,smooth,tangent,up,v} from '../../sim/math'
import type {Flight} from '../../sim/flight'
import {findGalaxy,isContact,type DeepState} from '../deep/model'
import {contactApertureRadius,contactCantorRadius,contactLocalPoint,contactObstruction,contactWorldPoint} from '../deep/contact-geometry'

export const lenses=['Free orbit','Flyby','Dolly','Panorama','Pilot','Tracking','Crane'] as const
export const deepVista='Deep vista'
export type Lens=typeof lenses[number]|typeof deepVista
// The camera locations are relative to the vessel in metres. Only the shot
// changes, never the attitude or the orbit, including during replay.
export class Angles{
 lens:Lens='Free orbit'
 yaw=.5
 pitch=.16
 zoom=1
 time=0
 tilt=0
 private readonly reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
 choose(lens:Lens,f:Flight){
  this.lens=lens;this.time=0;this.yaw=.5;this.pitch=f.s.onGround?.15:.19;this.zoom=1;this.tilt=0
 }
 reset(){this.yaw=.5;this.pitch=.17;this.zoom=1;this.tilt=0;this.time=0}
 drag(x:number,y:number){
  this.yaw+=x*.005
  this.pitch=clamp(this.pitch+y*.004,-1.47,1.47)
 }
 changeZoom(scale:number){this.zoom=clamp(this.zoom*scale,.34,4)}
 private vista(cam:T.PerspectiveCamera,d:DeepState,hull:number){
  const aspect=cam.aspect,portrait=aspect<1
  const contact=isContact(d.id),origin=v(...d.local)
  const galaxy=findGalaxy(d.look)
  const subject=galaxy?galaxy.center.clone().sub(v(...d.eye)):origin.clone().negate()
  const distance=subject.length()
  const gaze=distance>1?subject.normalize():v(...d.focus)
  const extent=galaxy?Math.tan(Math.asin(clamp(galaxy.radius/Math.max(1,distance),0,.87))):.42
  // Give the disk room in a tall frame and keep the ship below its center.
  const half=clamp(extent*(portrait?Math.max(1.4,1.19/aspect):1.34),portrait?.57:.42,1.37)
  cam.fov=2*Math.atan(half)/RAD
  const drift=this.reduced?.matches?0:Math.sin(this.time*.28)
  const roll=d.look==='andromeda'?.36:d.look==='sombrero'?-.23:0
  cam.quaternion.copy(orient(gaze,v(0,1)))
  cam.rotateZ(roll+this.tilt*RAD)
  cam.rotateY(Math.atan(half*Math.min(1.8,aspect)*(portrait?.12:.17))+.045*drift-(this.yaw-.5))
  cam.rotateX(-Math.atan(half*.135)+clamp(this.pitch-.19,-1.37,1.37))
  const range=Math.max(hull*.83,hull*this.zoom/(.75*half*Math.min(1,aspect)))
  cam.position.copy(forward(cam.quaternion)).multiplyScalar(-range)
   .addScaledVector(right(cam.quaternion),range*half*aspect*((portrait?.20:.34)+.09*drift))
   .addScaledVector(up(cam.quaternion),range*half*(portrait?.28:.34))
  if(contact){
   const point=contactLocalPoint(origin.clone().add(cam.position).toArray())
   // The camera is free to drift relative to the ship. Keep it clear of
   // the Choir's inner core and the thick rim when passing close to either.
   if(contactObstruction(point,16)){
    const [x,y,z]=point,r=Math.hypot(x,y)
    const safe=clamp(r,contactCantorRadius+24,contactApertureRadius-24)
    cam.position.fromArray(contactWorldPoint(r<1?[safe,0,z]:[x*safe/r,y*safe/r,z])).sub(origin)
   }
  }
  cam.near=contact?2.4:clamp(range*.0012,.12,3.8)
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
 }
 frame(cam:T.PerspectiveCamera,f:Flight){
  const {s,d}=f
  const portrait=cam.aspect<1
  if(this.lens==='Pilot'||this.lens==='Tracking'||f.falling||f.jump||f.tesseract)return
  const unit=Math.max(s.spec.length,s.spec.beam)
  if(this.lens===deepVista&&s.deep)return this.vista(cam,s.deep,unit)
  const grounded=s.onGround||d.height<unit*1.5
  const axis=grounded?d.n:up(s.q)
  const along=grounded?d.east:tangent(s.forward,axis),side=cross(along,axis).normalize()
  const t=this.time
  const range=Math.max(.64,Math.sqrt(Math.min(1,cam.aspect)))
  let vangle=this.pitch,hangle=this.yaw,arm=unit*(s.onGround?1.84:1.55)/range,pan=0,vertical=0
  let fov=46
  const path=(Math.sin(t*.16-Math.PI/2)+1)*.5
  switch(this.lens){
   case 'Flyby':{
    const x=(t%17)/17,l=12*(smooth(x,0,1)-.5)
    vangle+=.11*Math.cos(5*x)
    hangle+=Math.atan2(l,.81)+Math.PI*.5
    arm*=Math.sqrt(l*l+1.12);pan=-.08*Math.sin((x-.5)*Math.PI*2)
    fov=mix(38,60,smooth(Math.abs(l),4,0));break
   }
   case 'Dolly':
    hangle+=.7*path-.2;vangle+=.23*path
    arm*=mix(3.55,.91,path)
    fov=mix(18,54,path)
    pan=.16-.24*path;break
   case 'Panorama':
    hangle+=t*.125
    vangle+=.22*Math.sin(t*.19)
    arm*=1.33+.27*Math.cos(t*.17)
    fov=53;pan=.115*Math.sin(t*.22);break
   case 'Crane':
    vangle+=-.31+1.4*path
    hangle+=.63*path
    arm*=1.8-.4*Math.sin(t*.15)
    vertical=-.09+.18*path;break
  }
  vangle=clamp(vangle,-1.5,1.5)
  const clearance=s.chuteStage?1.82:1
  arm=Math.max(arm*this.zoom*clearance,unit*.68)
  const horizontal=along.clone().multiplyScalar(-Math.cos(hangle)).addScaledVector(side,Math.sin(hangle))
  cam.position.copy(horizontal).multiplyScalar(Math.cos(vangle)*arm).addScaledVector(axis,Math.sin(vangle)*arm)
  const minimum=1.6-d.height-d.contact
  if(cam.position.dot(d.n)<minimum&&d.height<unit*5)cam.position.addScaledVector(d.n,minimum-cam.position.dot(d.n))
  const at=v()
  if(s.chuteStage)at.addScaledVector(d.flow.clone().normalize(),-unit*.85)
  if(grounded)at.addScaledVector(d.n,unit*.035)
  cam.quaternion.copy(orient(at.sub(cam.position),axis))
  cam.fov=fov+(portrait?12:0)
  cam.rotateY(pan*cam.aspect*cam.fov*RAD)
  cam.rotateX(vertical*cam.fov*RAD)
  cam.rotateZ(this.tilt*RAD)
  cam.near=clamp(arm*.00045,.05,1)
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
 }
}
