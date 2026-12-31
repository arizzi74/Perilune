import * as T from 'three'
import {dist} from '../../ui/icons'
import type {Flight} from '../../sim/flight'
import {shipExclusion} from '../../sim/imperial-hulls'
import {clamp,orient,v,type V} from '../../sim/math'
import type {Surface} from '../../view/surface'
import type {Look} from '../eva/motion'
import {berth,RideMotion,type RideKind,type DriveInput,type DriveSite} from './mobility'
import {SurveyModel,releaseSurvey} from './vehicles'
import {Undersea} from './ocean'
import {Wake} from './tracks'
import {RiftSurvey} from './rift'

export type {DriveInput} from './mobility'
export type VehicleChoice={id:RideKind|'fissure',label:string,detail:string}
const rover:VehicleChoice={id:'rover',label:'Survey rover',detail:'Six wheels · Steer across the terrain'}
const boat:VehicleChoice={id:'boat',label:'Survey catamaran',detail:'Twin hulls · Ride the swell'}
const balloon:VehicleChoice={id:'balloon',label:'Scout balloon',detail:'Remote flight · Rise and descend'}
const sub:VehicleChoice={id:'sub',label:'Diving submersible',detail:'Remote dive · Explore the water column'}
const methane:VehicleChoice={id:'sub',label:'Methane submersible',detail:'Remote dive · Map the sea floor'}
const probe:VehicleChoice={id:'probe',label:'Under-ice probe',detail:'Remote swim · Simulated ocean beneath the ice'}
const fissure:VehicleChoice={id:'fissure',label:'Ice fissure survey',detail:'Guided dive · Scan three stations or steer to take over'}
const up=v(0,1)

type Ride={
 choice:VehicleChoice
 root:T.Group
 model:SurveyModel
 state:RideMotion
 dive?:Undersea
 trail?:Wake
 pilot:V
 origin:V
 yaw:number
 pitch:number
 start:number
}

export class SurfaceVehicle{
 private ride?:Ride
 private readonly focus=v()
 private readonly eye=v()
 private readonly direction=v()
 constructor(private ground:Surface,private f:Flight){}
 get choices():VehicleChoice[]{
  if(this.ride)return [this.ride.choice]
  const {s,d}=this.f,g=this.ground
  if(!s.onGround||!g.group.visible||d.b.r<65)return []
  if(g.travelling)return g.observer&&g.liquidAt(g.observer.x,g.observer.z)?[boat]:[rover]
  if(g.survey)return g.survey.platform&&!g.survey.underground?[]:[rover]
  const p=g.observer
  const wet=p?g.liquidAt(p.x,p.z):d.water
  const shore=d.id==='titan'&&g.sites.some(a=>a.id==='lake')
  const options:VehicleChoice[]=[]
  if(!wet)options.push(rover)
  if(d.id==='europa'||d.id==='enceladus')options.push(fissure,probe)
  if(wet||shore){
   options.push(boat)
   if(d.id==='earth'||d.id==='titan')options.push(d.id==='titan'?methane:sub)
  }
  if(d.air.density>=.003&&d.id!=='miller')options.push(balloon)
  return options
 }
 get active(){return !!this.ride}
 get crewed(){return this.ride?.state.kind==='rover'||this.ride?.state.kind==='boat'}
 get viewHeading(){return this.ride?this.ride.state.heading+this.ride.yaw:0}
 get riftSamples(){return this.ride?.state.water?.channel?.count}
 get label(){return this.ride?.choice.label??''}
 get heading(){
  const water=this.ride?.state.water
  if(!water)return this.ground.survey?.underground?'Vernii · Lift deck':this.ground.weatherLabel
  return water.frozen?'Under the ice':water.methane?'Liquid hydrocarbons':'Open water'
 }
 get speed(){return this.ride?.state.velocity??0}
 get roverTravel(){return this.ride?.state.kind==='rover'?this.ride.state.travel:0}
 get distance(){return this.ride?.state.distance??0}
 get info(){
  const state=this.ride?.state
  if(!state)return ''
  const {water,kind,depth,barrier}=state
  if(water){
   const below=depth.toFixed(1)+' m deep'
   if(water.channel){
    const c=water.channel
    const mode=c.complete?'Scan complete':(c.automatic?'Guided':'Manual')+' · '+c.count+'/3'
    return mode+' · '+(barrier||below)
   }
   return below+' · '+(barrier||'+'+water.pressure(depth).toFixed(2)+' bar')
  }
  const speed=this.speed.toFixed(1)+' m/s'
  if(barrier)return speed+' · '+barrier
  if(kind==='balloon')return Math.round(state.height)+' m up · '+speed
  return speed+' · '+dist(this.distance)+' out'
 }
 deploy(id:string,p:V,heading=0,ship?:V){
  if(this.ride)return false
  const choice=this.choices.find(a=>a.id===id)
  if(!choice)return false
  const {d,s}=this.f,g=this.ground
  const center=ship?.clone()??g.group.position.clone().negate().applyQuaternion(g.group.quaternion.clone().invert())
  const site:DriveSite={center,terrain:g,gravity:d.gravity,density:d.air.density,
   shipRadius:shipExclusion(s.vehicle),range:choice.id==='rover'||choice.id==='boat'?g.range:g.chartRange,
   shipPresent:()=>!g.travelling,
   homeDistance:p=>g.travelling?g.traverse!.fromLanding(center).setY(p.y).distanceTo(p):Math.hypot(p.x-center.x,p.z-center.z)}
  if(g.survey)site.canDrive=(x,z,r)=>g.travelling||g.survey!.driveable(x,z,r)
  const kind=choice.id==='fissure'?'probe':choice.id
  const point=berth(site,p,kind)
  if(!point)return false
  const state=new RideMotion(kind,site,point)
  if(kind==='rover'||kind==='boat')state.realign(heading)
  if(choice.id==='fissure')state.water!.channel=new RiftSurvey(state)
  const model=new SurveyModel(state)
  const root=new T.Group()
  root.add(model.group)
  const trail=state.kind==='boat'?new Wake(state):undefined
  if(trail)root.add(trail.mesh)
  const dive=state.water?new Undersea(state):undefined
  if(dive){
   dive.scene.add(root)
   g.submerged=camera=>dive.layout(camera,
    this.f.e.sunDir(this.f.d.id).applyQuaternion(g.group.quaternion.clone().invert()))
  }else g.group.add(root)
  g.driver=state
  this.ride={choice,state,model,root,dive,trail,pilot:p,origin:p.clone(),yaw:0,pitch:0,start:this.f.startCount}
  this.follow(this.ride)
  return true
 }
 exit(p:V){
  const ride=this.ride
  if(!ride)return
  const {state,origin,dive}=ride
  const g=this.ground
  if(dive||state.kind==='balloon'||ride.start!==this.f.startCount)p.copy(origin)
  else p.copy(state.p)
  if(ride.start===this.f.startCount){
   g.resolveWalker(p,.37)
   p.y=g.surfaceHeight(p.x,p.z)+(g.liquidAt(p.x,p.z)?1.21:1.67)
  }
  g.observer=p
  g.driver=undefined
  g.submerged=undefined
  releaseSurvey(dive?.scene??ride.root)
  this.ride=undefined
 }
 private follow({pilot,state,model,trail}:Ride){
  model.update(state)
  trail?.update(state)
  pilot.copy(state.p)
  if(state.water)pilot.y=this.ground.surfaceHeight(pilot.x,pilot.z)+1.2+state.p.y
  else pilot.y+=state.kind==='boat'?1.21:1.67
  this.ground.observer=pilot
 }
 drive(dt:number,input:DriveInput,look:Look){
  const ride=this.ride
  if(!ride)return
  if(!this.f.s.onGround||ride.start!==this.f.startCount){this.exit(ride.pilot);return}
  ride.yaw=look.yaw;ride.pitch=look.pitch
  if(!(dt>0)||this.f.paused)return
  const channel=ride.state.water?.channel
  if(channel)channel.advance(ride.state,Math.min(dt,.5),input)
  else ride.state.tick(Math.min(dt,.5),input)
  if(this.crewed&&this.ground.shift(ride.state.p)){
   ride.trail?.reset()
   if(!this.ground.travelling)this.ground.update(this.f)
   ride.state.realign(this.ground.traverse!.heading(ride.state.heading))
  }
  this.follow(ride)
 }
 camera(cam:T.PerspectiveCamera){
  const ride=this.ride
  if(!ride)return
  const {state}=ride,{p,kind,water}=state
  const balloon=kind==='balloon',boat=kind==='boat'
  const portrait=cam.aspect<1
  const size=balloon?1.69+state.radius*3.02:boat?3.5:kind==='probe'?1.09:water?1.66:2.74
  const boom=(balloon?size*1.52:boat?9.35:kind==='probe'?3.76:water?4.71:6.42)*(portrait?1.27:1)
  const yaw=state.heading+ride.yaw+(water?.channel?(portrait?.086:.18):water?.287:0)
  const elevation=clamp((water?.channel?-.149:water?.frozen?-.247:water?.methane?.19:water?.037:balloon?.28:.32)-ride.pitch,-1.1,1.35)
  const {focus,eye,direction}=this
  focus.copy(p)
  focus.y+=balloon?size*.54:water?.22:boat?1.63:1.58
  const d=boom*Math.cos(elevation)
  eye.set(Math.sin(yaw)*d,boom*Math.sin(elevation),Math.cos(yaw)*d).add(focus)
  // Trace the boom against the same surface the suspension sees. For a
  // dive, include both the waterline (or glacial ceiling) and the bed.
  for(let i=1;i<=9;i++){
   const k=i/9,x=focus.x+(eye.x-focus.x)*k,z=focus.z+(eye.z-focus.z)*k
   if(!this.ground.travelling&&this.ground.survey?.blocked(x,z)){eye.lerpVectors(focus,eye,(i-.76)/9);break}
   const bottom=water?water.bed(x,z)+.39:this.ground.surfaceHeight(x,z)+.48
   eye.y=Math.max(eye.y,focus.y+(bottom-focus.y)/k)
   if(water)eye.y=Math.min(eye.y,focus.y+(water.roof(x,z)-.35-focus.y)/k)
  }
  direction.subVectors(focus,eye)
  cam.quaternion.copy(orient(direction,up))
  cam.position.copy(eye)
  if(!water){
   const g=this.ground.group
   cam.position.applyQuaternion(g.quaternion).add(g.position)
   cam.quaternion.premultiply(g.quaternion)
   this.ground.observer=eye
  }
  cam.fov=portrait?Math.min(87,61+44*(1-cam.aspect)):61
  cam.near=.04;cam.far=water?560:230000
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
 }
}
