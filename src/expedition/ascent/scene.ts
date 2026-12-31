import * as T from 'three'
import {Flight} from '../../sim/flight'
import {instruments} from '../../sim/telemetry'
import {smooth,v} from '../../sim/math'
import {smallDevice} from '../../view/assets'
import type {View} from '../../view/view'
import {LaunchCamera} from './camera'
import {LaunchPad} from './pad'
import {LaunchStack} from './stack'
import {LaunchPhysics} from './physics'
import {ExhaustTrail} from './trail'
import type {LaunchRecorder} from './recorder'

// Render with an origin fixed to the stage being filmed. The Earth and
// stars use the same inertial ephemeris and camera as normal free flight.
export class LaunchScene{
 readonly rig=new LaunchCamera()
 readonly flight=new Flight('earth','starship')
 readonly scene=new T.Scene()
 readonly mobile=smallDevice()
 private pad=new LaunchPad(this.mobile)
 private stack:LaunchStack
 private payload?:T.Group
 private trail=new ExhaustTrail()
 private sun=new T.DirectionalLight(0xfff3e5,4)
 private rim=new T.DirectionalLight(0xacc5ed,.45)
 private fill=new T.HemisphereLight(0xb7d2f3,0x9a8f81,1.18)
 private reduced=matchMedia('(prefers-reduced-motion: reduce)')
 private basis=new T.Matrix4()
 private environment:T.Texture|null
 constructor(private view:View,cargo=false){
  this.stack=new LaunchStack(this.mobile,cargo)
  const {scene,pad,stack,sun}=this
  if(cargo){
   // Share the flight model's static mesh and materials. The carrier
   // owns no lander resources, so its disposal cannot free the PL-01.
   this.payload=view.ship.main.clone()
   scene.add(this.payload)
  }
  scene.add(pad.root,stack.ship,stack.booster,sun,sun.target,this.fill,this.rim,this.trail.mesh)
  scene.environment=this.environment=view.scene.environment
  view.optics.hide()
  scene.environmentIntensity=.65
  sun.castShadow=true
  sun.shadow.mapSize.setScalar(this.mobile?1024:2048)
  sun.shadow.bias=-.00015;sun.shadow.normalBias=.035
  sun.shadow.radius=1.25
  view.maps.focus('earth',view.quality,undefined,false,'ascent')
  void view.maps.prepareClouds()
 }
 bind(state:LaunchPhysics){this.trail.bind(state)}
 reviewTrail(log:LaunchRecorder,index:number){this.trail.restore(log,index)}
 draw(state:LaunchPhysics,dt=0,ambientTime=state.time){
  const {flight:f,view,scene,pad,stack,rig,sun,fill,rim}=this
  const {sky,optics,quality}=view
  const aspect=view.canvas.width/view.canvas.height
  const following=rig.update(state,aspect,!this.reduced.matches)
  const {origin,camera:cam,padEye}=rig,body=following?state.booster:state
  f.clock+=dt;f.e=state.e
  f.s.place('earth',origin,body.u,body.q)
  f.s.prop=state.prop;f.s.skin=state.skin
  f.d=instruments(f.s,f.e)
  const light=state.e.sunDir('earth')
  const vertical=origin.clone().normalize()
  const day=smooth(light.dot(vertical),-.08,.21)
  const space=smooth(body.alt,12000,85000)
  const sunset=1-smooth(light.dot(vertical),-.05,.5)
  const localSun=v(light.dot(state.east),light.dot(state.up),light.dot(state.south))
  stack.ship.position.subVectors(state.p,origin)
  stack.ship.quaternion.copy(state.q)
  stack.booster.position.subVectors(state.booster.p,origin)
  stack.booster.quaternion.copy(state.booster.q)
  stack.booster.visible=state.booster.alt>0&&stack.booster.position.distanceTo(cam.position)<cam.far
  stack.ship.visible=stack.ship.position.distanceTo(cam.position)<cam.far
  if(this.payload){
   this.payload.visible=state.stage==='orbit'
   this.payload.position.set(0,0,-13.2).applyQuaternion(state.q).add(stack.ship.position)
   this.payload.quaternion.copy(state.q)
  }
  const padRotation=this.basis.makeBasis(state.east,state.up,state.south)
  pad.root.position.subVectors(state.pad,origin)
  pad.root.quaternion.setFromRotationMatrix(padRotation)
  this.trail.update(state,pad.root,day,sunset)
  pad.root.visible=padEye.length()<41000
  if(pad.root.visible)pad.update({time:state.time,dt,ambientTime,lift:state.booster.alt-60.5,throttle:state.booster.throttle,sun:localSun,camera:padEye})
  stack.update({time:state.time,dt,ambientTime,openBay:this.payload?.visible,alt:state.alt,boosterAlt:state.booster.alt,throttle:state.throttle,
   boosterThrottle:state.booster.throttle,separated:state.separated,separationTime:state.separatedAt,
   hotAt:state.hotAt,camera:cam,sun:light,mach:state.mach,dynamicPressure:state.dynamicPressure})
  const nearPad=padEye.length()<1500
  const span=nearPad?155:state.separated?80:90,shadow=sun.shadow.camera
  if(shadow.right!==span){
   Object.assign(shadow,{near:1,far:span*5,left:-span,right:span,top:span,bottom:-span})
   shadow.updateProjectionMatrix()
  }
  sun.target.position.copy(vertical).multiplyScalar(state.separated?0:-34)
  sun.position.copy(sun.target.position).addScaledVector(light,2*span)
  sun.color.set(0xfff5e9).lerp(new T.Color(0xff9961),sunset*(1-space)*.78)
  sun.intensity=4.2*(day+space*(1-day))*smooth(light.dot(vertical),-.08-Math.sqrt(Math.max(0,body.alt)*2/6378137),.025-Math.sqrt(Math.max(0,body.alt)*2/6378137))
  fill.position.copy(vertical)
  fill.intensity=(1.19-.52*space)*(.135+.865*day)
  fill.color.set(0xb7d2f3).lerp(new T.Color(0x5577a6),space)
  fill.groundColor.set(0x9a8f81).lerp(new T.Color(0x6593bd),space)
  rim.position.copy(light).negate().addScaledVector(vertical,.35)
  rim.intensity=.11+day*.34
  scene.environmentIntensity=(.65-.22*space)*(.12+.88*day)
  if(state.recovery&&state.stage==='orbit'){
   // Reflected work lights make the release visible during eclipse.
   const dark=1-sun.intensity/4.2
   fill.intensity+=dark*.48
   rim.intensity+=dark*.82
   scene.environmentIntensity+=dark*.25
  }
  sky.stellar.prepareMotion(f,dt)
  sky.update(f,cam,view.ratio,quality==='low',view.stars,false)
  for(const planet of sky.planets.values())planet.material.uniforms.exposure.value=1
  const {launchWeather:weather,launchSite}=sky.planets.get('earth')!.material.uniforms
  launchSite.value.set(padEye.x*.001,padEye.z*.001,ambientTime)
  weather.value=1
  scene.environment=this.environment
  if(optics.render(f,sky,cam,scene,dt,quality,body.alt<20000)){
   weather.value=0
   return
  }
  const renderer=view.renderer,target=renderer.getRenderTarget(),alpha=renderer.getClearAlpha()
  try{
   optics.begin(f,quality,!this.mobile&&view.ratio>=.77)
   view.drawSky(cam,body.alt<20000)
   weather.value=0
   if(optics.active)optics.foreground()
   else renderer.clearDepth()
   scene.environment=optics.active?optics.reflect(f,sky,sun.color,.82*(1-sun.intensity/4.2)):this.environment
   renderer.render(scene,cam)
   optics.finish(f,dt)
   optics.display()
  }finally{
   // The live flight shares the WebGL renderer. If a render pass fails,
   // never leave it drawing into a launch target behind a frozen canvas.
   weather.value=0
   if(renderer.getRenderTarget()!==target)renderer.setRenderTarget(target)
   if(renderer.getClearAlpha()!==alpha)renderer.setClearAlpha(alpha)
  }
 }
 dispose(){
  this.pad.dispose()
  this.stack.dispose()
  this.trail.dispose()
  this.sun.shadow.dispose()
  this.view.optics.hide()
  this.scene.environment=null;this.scene.clear()
 }
}
