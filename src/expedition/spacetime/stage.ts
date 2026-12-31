import * as T from 'three'
import {Flight} from '../../sim/flight'
import type {VehicleId} from '../../sim/vehicles'
import type {View} from '../../view/view'
import {PassagePlate} from './plate'
import type {Chapter} from './catalog'
import type {Helm} from './helm'

export interface Sightline {
 entry:Chapter
 u:number
 yaw:number
 pitch:number
 zoom:number
 withShip:boolean
 pilot?:Helm
}

// A separate pilot and light rig share the current ship's existing
// geometry. Nothing this stage animates is part of the pilot's orbit.
export class SpacetimeStage{
 private pilot=new Flight()
 private camera=new T.PerspectiveCamera(54,1,.05,2100)
 private rig=new T.Group()
 private scene=new T.Scene()
 private sun=new T.DirectionalLight(0xffe6ce,3.8)
 private edge=new T.DirectionalLight(0xadccff,4.1)
 private fill=new T.HemisphereLight(0xb9d2fa,0x806a7c,1.17)
 private plate:PassagePlate
 constructor(private view:View){
  this.plate=new PassagePlate(view.maps.noise)
  this.scene.add(this.sun,this.edge,this.fill,this.rig)
  this.sun.position.set(13,17,6)
  this.edge.position.set(-7,1,-11)
  this.scene.environmentIntensity=.61
 }
 attach(id:VehicleId){
  this.pilot.reset('earth',id)
  this.pilot.s.q.identity()
  this.rig.add(this.view.fleet.group)
  this.scene.environment=this.view.scene.environment
 }
 detach(){
  this.view.scene.add(this.view.fleet.group)
  this.view.fleet.group.visible=true
 }
 render({entry,u,yaw,pitch,zoom,withShip,pilot}:Sightline,dt:number){
  const view=this.view,canvas=view.canvas,cam=this.camera,f=this.pilot
  const w=Math.max(2,canvas.width),h=Math.max(2,canvas.height),aspect=w/h
  const small=aspect<1
  // Adaptive resolution changes drawing buffer pixels without moving
  // the HUD. Compose against its fixed CSS viewport to avoid a jump.
  const short=!small&&(canvas.clientHeight||h)<560
  const plate=this.plate.prepare(entry,u,aspect,Math.min(w,h),view.optics.photograph?'photo':view.quality,yaw,pitch,zoom,undefined,undefined,pilot)
  cam.aspect=aspect
  cam.fov=2*Math.atan(.51/Math.min(1,aspect))*180/Math.PI
  cam.position.set(0,0,31)
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
  if(withShip){
   // Compose the traveller off the main optical axis. Slight bank and
   // shifting bounce light are keyed to the timeline, including seeks.
   f.clock=u*20
   f.s.burn=pilot?Math.abs(pilot.thrust)*.64:.18+.085*Math.sin(Math.PI*u)
   const size=Math.max(f.s.spec.length,f.s.spec.beam)
   const time=u*2*Math.PI
   const scale=(pilot?(small?9.8:short?6.65:8.55):small?9.4:short?8.3:9.55)/size
   this.rig.scale.setScalar(scale)
   this.rig.position.set(small?-2.8:-6.55,(small?-7.25:short?-1.9:-3.35)+.42*Math.cos(time),0)
   this.rig.rotation.set(.38-.19*Math.sin(pitch)+.055*Math.cos(time),-.63+.12*Math.sin(time)+.4*Math.sin(yaw),.08*Math.sin(2*time)-.21*Math.sin(yaw),'YXZ')
   if(pilot){
    this.rig.position.set(-pilot.omega.x*.41,small?-6.45:short?-2.98:-3.86,0)
    this.rig.rotation.set(.29+.085*pilot.omega.y,-.13*pilot.omega.x,-.23*pilot.omega.x-.068*pilot.omega.z,'YXZ')
   }
   this.edge.position.set(-7+3.*Math.sin(time),4+2.*Math.cos(time),-11)
   this.edge.color.setHex(entry.color)
   this.edge.intensity=3.45+1.25*Math.sin(Math.PI*u)
   this.fill.color.setHex(0xb7d4ff).lerp(this.edge.color,.58)
   view.fleet.show(f,false,false,view.quality==='low'?1:4,.94)
  }
  const foreground=withShip?this.scene:undefined
  if(view.optics.render(f,view.sky,cam,foreground,dt,view.quality,false,{studio:true,panorama:plate}))return !view.optics.waitingForFrame
  const gl=view.renderer
  gl.clear();gl.render(plate,cam)
  if(foreground){gl.clearDepth();gl.render(foreground,cam)}
  view.optics.display()
  // WebGPU can still be compiling while the fallback has successfully
  // presented a frame. A visible crossing must accept pilot input.
  return true
 }
}
