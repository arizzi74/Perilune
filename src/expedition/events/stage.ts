import * as T from 'three'
import {clamp,v,seeded,cross,tangent} from '../../sim/math'
import {B,luminous} from '../../sim/world'
import {noiseMap} from '../../view/assets'
import {Panel} from '../../webgpu/panel'
import {eventVertex,eventSources} from './programs.js'
import {Orrery,Lens} from './orrery'
import {AstroEvent,progress} from './model'
import {type AlignmentEvent,geometryAt,apparentLimb} from './geometry'
import {solarActivity} from './solar'
import {Encounters} from '../environment/encounters'
import {cloudKnots} from '../environment/knots'
import {isCloud,flightCamera,cloudAxes} from '../environment/routes'
import celestial from '../environment/celestial.frag?raw'
import clouds from '../environment/nebula.frag?raw'
import screen from './backdrop.frag?raw'
import plasma from './solar.frag?raw'
import impact from './impact.frag?raw'
import shower from './meteors.frag?raw'
import tide from './disruption.frag?raw'
import remnant from './remnant.frag?raw'
import plasmaStage from './plasma-stage.frag?raw'
import observer from './observer.frag?raw'

const u=<Value>(value:Value)=>({value})
const sky=eventSources({celestial,clouds,screen,plasma,impact,shower,tide,remnant,plasmaStage,observer})

export class EventStage{
 private renderer:Panel
 private scene=new T.Scene()
 private camera=new T.PerspectiveCamera()
 private shape=new T.PlaneGeometry(2,2)
 private plate:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
 private noise=noiseMap()
 private system:Orrery
 private library=new Map<keyof typeof sky,T.ShaderMaterial>()
 private encounters?:Encounters
 private tracers=new Map<string,ReturnType<typeof cloudKnots>>()
 private skyMap?:T.Texture
 private vapor?:T.Data3DTexture
 private density=1
 private movingDensity=1
 private contact?:AlignmentEvent
 private uniforms={
  viewer:u(v()),lensFrame:u(new T.Matrix3()),toICRF:u(new T.Matrix3()),angleScale:u(.45),viewShift:u(new T.Vector2()),
  milkyway:u<T.Texture>(this.noise),vapor:u<T.Texture|null>(null),
  limb:u(new T.Vector4()),disks:u(new T.Vector4()),ink:u(new T.Color()),frontInk:u(new T.Color()),
  frontLight:u(v()),moonLight:u(v()),toBody:u(new T.Matrix3()),face:u<T.Texture>(this.noise),mapped:u(0),
  track:u(Array.from({length:21},()=>new T.Vector2())),smallSource:u(1),
  aspect:u(1),scale:u(1),t:u(0),phase:u(0),orbit:u(new T.Vector2()),other:u(0),quiet:u(0),quality:u(1),
  beacon:u(new T.Vector4()),solNoise:u(this.noise),solPhase:u(0),solActivity:u(v())
 }
 private kind:keyof typeof sky='scenery'
 constructor(canvas:HTMLCanvasElement,private update:()=>void,private notice?:(message:string)=>void){
  this.renderer=new Panel(canvas,true,this.update)
  this.plate=new T.Mesh(this.shape,this.material('scenery'))
  this.plate.frustumCulled=false;this.plate.renderOrder=-10
  this.scene.add(this.plate)
  this.system=new Orrery(this.scene,this.noise,update)
 }
 retryComet(){this.encounters?.retryComet()}
 private material(key:keyof typeof sky){
  let material=this.library.get(key)
  if(material)return material
  material=new T.ShaderMaterial({vertexShader:eventVertex,fragmentShader:sky[key],uniforms:this.uniforms,
   depthTest:false,depthWrite:false})
  this.library.set(key,material)
  return material
 }
 resize(width:number,height:number){
  this.density=clamp(Math.sqrt(1140000/(width*height)),.56,Math.min(devicePixelRatio,1.65))
  this.movingDensity=Math.min(this.density,Math.sqrt(450000/(width*height)))
  this.renderer.setPixelRatio(this.density)
  this.renderer.setSize(width,height)
  this.camera.aspect=this.uniforms.aspect.value=width/height
  this.camera.updateProjectionMatrix()
 }
 private initScenery(clouds=true){
  if(!this.skyMap){
   this.uniforms.milkyway.value=this.skyMap=new T.TextureLoader().load(import.meta.env.BASE_URL+'maps/milkyway.webp',this.update)
   this.skyMap.wrapS=T.RepeatWrapping
  }
  if(clouds&&!this.vapor){
   const random=seeded(4361914)
   const data=Uint8Array.from({length:64**3*4},()=>Math.floor(256*random()))
   const noise=this.vapor=new T.Data3DTexture(data,64,64,64)
   noise.format=T.RGBAFormat
   noise.wrapS=noise.wrapT=noise.wrapR=T.RepeatWrapping
   noise.minFilter=noise.magFilter=T.LinearFilter
   noise.needsUpdate=true
   this.uniforms.vapor.value=noise
  }
 }
 private local(a:AlignmentEvent,time:number,lens:Lens){
  this.initScenery(false)
  const u=this.uniforms
  const front=B[a.screen],lamp=B[a.source]
  if(this.contact!==a){
   this.contact=a
   u.ink.value.set(lamp.color).convertLinearToSRGB()
   u.frontInk.value.set(front.color).convertLinearToSRGB()
   const face=this.system.surface(a.screen)
   u.face.value=face??this.noise
   u.mapped.value=face?a.screen==='earth'?2:1:0
   const g=geometryAt(a,a.peak)
   const small=u.smallSource.value=Number(apparentLimb(a,g.source,g.screen).ratio<1)
   for(const [i,p] of u.track.value.entries()){
    const at=a.start+(a.end-a.start)*i/(u.track.value.length-1)
    const sample=geometryAt(a,at)
    const d=apparentLimb(a,sample.source,sample.screen)
    const span=(1+d.ratio*d.edge)/(1+d.ratio)**2
    p.set(d.x,d.y).multiplyScalar((small?-1:d.ratio)*span)
   }
  }
  const g=geometryAt(a,time)
  const {x,y,edge,ratio}=apparentLimb(a,g.source,g.screen)
  u.limb.value.set(x,y,edge,ratio)
  u.disks.value.set(+luminous(a.source),+luminous(a.screen),Number(front.atmos>0&&!luminous(a.screen)),g.angles.obscured)
  u.viewShift.value.set(-lens.yaw,lens.pitch).clampLength(0,2.4).multiplyScalar(.62*u.scale.value)
  // Both views have the same inertial reference. The eyepiece centers
  // the source. The wider chart frames both projected disks together.
  const source=g.source.clone().normalize(),screen=g.screen.clone().normalize()
  const ray=lens.other?source:screen.clone().lerp(source,ratio/(1+ratio)).normalize()
  const basis=(axis:T.Vector3)=>{
   const up=tangent(v(0,1),axis)
   return new T.Matrix3().setFromMatrix4(new T.Matrix4().makeBasis(cross(axis,up),up,axis.clone().negate()))
  }
  u.lensFrame.value.copy(basis(ray))
  u.toICRF.value.identity()
  u.angleScale.value=(Math.sin(g.angles.source)+(lens.other?0:Math.sin(g.angles.screen)))/(.62*u.scale.value)
  const axes=basis(screen)
  const xBody=(a.meridian?v().fromArray(a.meridian):tangent(v(1),front.pole)).applyAxisAngle(front.pole,front.spin*(time-a.peak))
  const map=new T.Matrix4().makeBasis(xBody,front.pole,cross(front.pole,xBody))
  u.toBody.value.setFromMatrix4(map).transpose().multiply(axes)
  u.frontLight.value.copy(g.lamp).sub(g.screen).normalize().applyMatrix3(axes.transpose())
  u.moonLight.value.copy(g.lamp).sub(g.source).normalize().applyMatrix3(basis(source).transpose())
 }
 draw(event:AstroEvent,time:number,lens:Lens,quiet:boolean,moving=false){
  const id=event.id,camera=this.camera,un=this.uniforms
  const key=event.alignment?.local?'observer':isCloud(id)?id:id==='flare'||id==='cme'?'plasma':id==='supernova'||id==='kilonova'||id==='disruption'||id==='collision'||id==='meteors'?id:'scenery'
  // Keep the expensive volume responsive while flying, and resolve it
  // with more pixels and ray samples as soon as the observer stops.
  const quick=moving&&isCloud(id)
  const density=quick?this.movingDensity:this.density
  if(this.renderer.getPixelRatio()!==density)this.renderer.setPixelRatio(density)
  un.quality.value=quick?0:1
  if(this.kind!==key){
   this.kind=key
   this.plate.material=this.material(key)
  }
  un.beacon.value.set(0,0,0,0)
  un.viewShift.value.set(0,0)
  un.scale.value=lens.zoom*Math.min(1,camera.aspect*1.04)
  un.orbit.value.set(lens.yaw,lens.pitch)
  un.other.value=+lens.other
  un.quiet.value=+quiet
  un.t.value=progress(event,time)
  un.phase.value=un.t.value-progress(event,event.peak)
  for(const [field,tracers] of this.tracers)tracers.visible=id===field
  if(id==='belt'||id==='67p'){
   this.encounters??=new Encounters(this.scene,this.noise,this.update,this.notice)
   this.encounters.draw(id,un.t.value,camera,lens,un.beacon.value)
   this.encounters.shadowPass(this.renderer)
  }else this.encounters?.hide()
  if(isCloud(id)){
   if(!this.tracers.has(id)){
    const tracers=cloudKnots(id,un)
    this.scene.add(tracers)
    this.tracers.set(id,tracers)
   }
   this.initScenery()
   const {forward,eye,right,up}=flightCamera(id,un.t.value,lens)
   const {x,y,z}=cloudAxes(id)
   un.viewer.value.copy(eye)
   un.lensFrame.value.setFromMatrix4(new T.Matrix4().makeBasis(right,up,forward.negate()))
   un.toICRF.value.setFromMatrix4(new T.Matrix4().makeBasis(x,y,z))
   un.angleScale.value=.443/un.scale.value
  }
  if(key==='plasma'){
   const activity=solarActivity(time)
   un.solActivity.value.set(quiet?.31*activity.flare:activity.flare,activity.mass,activity.reach)
   un.solPhase.value=(time%864000)/3600
   un.phase.value=id==='flare'?1:2
  }
  this.system.draw(event,time,camera,lens,un.beacon.value)
  if(event.alignment?.local)this.local(event.alignment,time,lens)
  if(key==='scenery'){
   this.initScenery(false)
   // Follow the true camera axes, including any off-axis framing used
   // to keep a separated pair of bodies in view on portrait screens.
   const matrix=camera.projectionMatrix.elements
   un.angleScale.value=1/matrix[5]
   un.viewShift.value.set(matrix[8]*camera.aspect,matrix[9])
   un.lensFrame.value.setFromMatrix4(camera.matrixWorld)
   un.toICRF.value.identity()
  }
  this.renderer.render(this.scene,camera)
 }
 dispose(){
  this.system.dispose()
  this.encounters?.dispose()
  for(const material of this.library.values())material.dispose()
  for(const t of this.tracers.values()){t.geometry.dispose();t.material.dispose()}
  this.tracers.clear()
  this.vapor?.dispose();this.skyMap?.dispose()
  this.shape.dispose();this.noise.dispose();this.renderer.dispose()
 }
}
