import {type View} from '../../view/view'
import {Flight} from '../../sim/flight'
import {clamp,RAD} from '../../sim/math'
import {type DeepState,isContact} from './model'
import {startDeep} from './flight'
import {Globe} from './globe'
import type {World} from '../galaxy/model'

// The atlas borrows the active renderer, including WebGPU's real sky and
// city passes. The preview has independent flight state and never burns fuel,
// advances the live ephemeris, or changes the pilot's camera when dismissed.
export function skyRoll(look:string,phone:boolean){
 return look==='andromeda'?phone?.14:.74:look==='sombrero'?-.18:0
}

export class Preview{
 private sample=new Flight('earth','aurora')
 private restore:()=>void
 private initial:View['cameraEffect']
 private age=0
 private paint=true
 private globe?:Globe
 private previous=0
 private dimensions=''
 private motion=matchMedia('(prefers-reduced-motion: reduce)')
 zoom=1
 map=false
 constructor(private view:View,private flight:Flight,private stage:HTMLElement){
  this.restore=view.rig.savePose(flight)
  this.initial=view.cameraEffect
  view.cameraEffect=(cam,f)=>{
   if(f!==this.sample)return
   const frame=stage.getBoundingClientRect()
   const w=innerWidth,h=innerHeight
   const map=this.map,d=f.s.deep,lens=cam.fov
   const phone=frame.width<frame.height
   const cx=map?w*.32:frame.x+frame.width*.5
   const cy=map?h*.5:frame.y+frame.height*.5
   if(d){
    const roll=skyRoll(d.look,phone)
    const tick=map||this.motion.matches||!isContact(d.id)?0:this.age
    cam.rotateZ(roll+.022*Math.sin(tick*.145))
   }
   const fit=clamp(Math.min(frame.width,frame.height)/h,.12,1)
   const span=this.globe?.halfSpan??Math.tan(lens*RAD*.5)*Math.min(1,cam.aspect)
   const fov=2*Math.atan(span/fit/(this.zoom*(map?.52:1.04)))/RAD
   cam.fov=map?82:Math.min(fov,148)
   cam.updateMatrixWorld();cam.updateProjectionMatrix()
   // Modern WebGPU and WebGL shaders use the full asymmetric projection
   // including its principal point. No CSS stretch of a low-resolution plate.
   cam.projectionMatrix.elements[8]=1-2*cx/w
   cam.projectionMatrix.elements[9]=2*cy/h-1
   cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  }
 }
 set(d:DeepState,map:boolean,spin=false){
  this.map=map;this.paint=true;this.globe=undefined
  if(!spin)this.zoom=1
  const f=this.sample
  startDeep(f,d)
  if(isContact(d.id))f.s.deep!.answer=f.time-16
  this.view.rig.update(f,1)
  this.view.rig.change('target')
 }
 world(planet:World){
  this.globe=new Globe(planet,this.sample,this.flight.e.snapshot())
  this.map=false;this.paint=true;this.zoom=1
  this.view.rig.update(this.sample,1)
  this.view.rig.change('target')
 }
 orbit(x:number,y:number){
  this.globe?.orbit(x,y)
  this.paint=true
 }
 adjust(n:number){this.zoom=clamp(n,.6,3);this.paint=true}
 frame(dt:number){
  const now=performance.now(),size=[innerWidth,innerHeight,this.map,this.view.optics.native].join('/')
  const staticPlate=this.motion.matches||this.map||!!this.globe||!isContact(this.sample.s.deep!.id)
  const optics=this.view.optics
  const pending=optics.waitingForFrame||staticPlate&&!this.map&&optics.resolvingSky
  if(!this.paint&&size===this.dimensions&&!pending&&(staticPlate||now-this.previous<42))return
  this.dimensions=size;this.previous=now;this.paint=false
  const f=this.sample
  this.age+=dt
  if(!this.motion.matches&&!this.globe){
   f.clock+=dt
   f.e.at(f.time+dt)
  }
  this.view.draw(f,dt)
 }
 close(){
  this.view.cameraEffect=this.initial
  this.restore()
  this.view.rig.camera.updateProjectionMatrix()
 }
}
