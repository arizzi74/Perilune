import {findGalaxy,isContact,deepView} from '../expedition/deep/model'
import {contactArrivals,contactLocalPoint,contactTransit,contactWorldPoint} from '../expedition/deep/contact-geometry'
import {hostParkingFrame,hostSightline,orbitalLimb} from '../expedition/deep/orbit-view'
import {breakUp} from '../expedition/gravity/tide'
import {nearbyRock,passRock} from '../expedition/environment/belt'
import {radialFrame,withinIceField} from '../expedition/environment/ice'
import {stormCenter} from '../expedition/galaxy/giant-weather'
import {PolarCamera,polarTarget} from '../expedition/optics/polar'
import {candidate,Candidate} from '../sim/survey'
import * as T from 'three'
import {Flight} from '../sim/flight'
import {handoverCamera,tenderCamera} from './formation-camera'
import {hullAttitude} from '../sim/ship'
import {isDuneVehicle} from '../sim/vehicles'
import {europaCamera} from '../odyssey/europa'
import {jovianCamera} from '../odyssey/camera'
import {seleneCamera} from './selene-camera'
import {lunarCamera} from '../odyssey/lunar-camera'
import {lunarAge} from '../odyssey/state'
import {huntCamera} from '../imperium/hunt-camera'
import {imperialCamera,acquisitionCamera} from '../imperium/camera'
import {isPort,linerFrame,shellRadius,toBore,passageTurn,type PortId} from '../sim/heighliner'
import {clearChaseBoom,exteriorComposition,exteriorRotation} from './heighliner-camera'
import {rescueGap,rescuePort,seats} from '../expedition/fleet/rescue'
import {portPose} from '../expedition/fleet/port-camera'
import {stations} from '../expedition/fleet/orbit'
import {Plunge} from '../sim/plunge'
import {incomingCrestDirection} from '../sim/terrain'
import {fallShadow} from './light-paths'
import {trackCompact} from './compact-motion'
import {splashAge} from './splashdown'
import {v,V,Q,tangent,forward,up,right,orient,clamp,RAD,TAU,mix,smooth} from '../sim/math'
import {GiantId,isAdded,parentOf,systems,isGiant,B,exotic,isCompact,isJovian,luminous,rocky,regionOf,solid,frontierIds,FrontierId,isFrontier} from '../sim/world'
export type CameraMode='chase'|'cockpit'|'orbit'|'target'|'weather'
export type LinerAngle='forward'|'aft'|'exterior'
export type WeatherId='earth'|'venus'|'titan'|'mars'|GiantId|FrontierId|Candidate
export const windRates=[1,60,600,3600,14400,43200]
// The touch flight instruments occupy a fixed number of CSS pixels.
// Reserve space for both the hull and the heading box on shorter phones.
// Camera height is expressed as a fraction of the vertical half-frame.
const touchFraming=()=>smooth(globalThis.innerHeight??844,575,870)
const hullLift=()=>mix(-.046,.188,touchFraming())
const giantYaw=1.09
// A probe released into the wind has no horizontal air bearing. Frame
// one of the five first-discharge sectors in jovian.frag instead. Bearings
// are measured from local east toward north. The offset leaves the leader
// to the left of the suspended ship even in a narrow portrait view.
function soundingHeading(id:GiantId){
 if(id!=='jupiter'&&id!=='saturn'&&id!=='uranus'&&id!=='neptune')return 0
 const sector=id==='jupiter'?3:id==='uranus'?1:-1
 const phase=id==='saturn'||id==='uranus'?.59:.467
 const offset=(id==='uranus'||id==='neptune'?4:7)*RAD
 return sector*TAU/5-phase-offset-giantYaw
}
export function weatherBodies(f:Flight):WeatherId[]{
 const region=regionOf(f.d.id)
 if(region==='kepler')return ['kepler16b']
 if(region==='gargantua')return isFrontier(f.d.id)?[f.d.id,...frontierIds.filter(id=>id!==f.d.id)]:[...frontierIds]
 const list:WeatherId[]=region==='sol'?['earth','jupiter','saturn','uranus','neptune','venus','titan','mars']:systems[region].members.filter((id):id is GiantId|Candidate=>isGiant(id)||candidate(id))
 const local=list.find(id=>id===f.d.id)??list.find(id=>id===parentOf(f.d.id))
 return local?[local,...list.filter(id=>id!==local)]:list
}
function hasNearbyHardware({s,carrier}:Flight){
 return !!(carrier||s.station||s.rescue||s.rescued?.abandoned||s.sortie||s.descent)
}
function nearDebris({s,time}:Flight,camera:V){
 // Ring particles are sampled around the eye. The belt renderer selects
 // its local rock relative to the ship, even on a long camera boom.
 if(s.primary==='sun')return !!nearbyRock(s.p,time)
 if(s.primary!=='saturn')return false
 const {radius,altitude}=radialFrame(s.p.clone().add(camera))
 return withinIceField(radius,altitude)
}
function exteriorDepth(camera:T.PerspectiveCamera,range:number){
 // At wide chase distances the fixed near planes quantize thin hull panels.
 camera.near=Math.max(camera.near,Math.min(camera.far*.1,range*.025))
}
export class Rig{
 camera=new T.PerspectiveCamera(51,1,.12,230000)
 mode:CameraMode='chase'
 linerAngle:LinerAngle='forward'
 linerExterior?:PortId
 linerActive=false
 private linerShot?:ReturnType<typeof exteriorComposition>
 yaw=0
 pitch=0
 zoom=1
 fov=56
 private lastId=0
 private hunt?:NonNullable<Flight['port']>['hunt']
 private base=new Q()
 private followPose=new Q()
 private bias=0
 private oldMode=''
 private lastTime=0
 private pitchBlend=0
 private cameraBank=0
 private freeLook=false
 private startLook=new Q()
 private orbitFrame?:{fov:number,x:number,y:number,scale:number}
 private hostOrbit?:{direction:V,weight:number}
 private through=false
 private approachingCarrier=false
 private beltJump?:Flight['jump']
 trackBelt(jump:NonNullable<Flight['jump']>){
  this.change('chase')
  this.beltJump=jump
 }
 weatherId:WeatherId='earth'
 weatherSpeed=3600
 weatherTime=0
 polar?:PolarCamera
 get weather(){return this.mode==='weather'}
 observe(f:Flight,body?:string,aurora=false){
  const choices=weatherBodies(f)
  if(f.jump||f.s.destroyed||f.ap||f.s.throttle||!choices.length||body&&!choices.includes(body as WeatherId))return false
  const id=(body as WeatherId)||choices[0]
  if(aurora&&!polarTarget(id))return false
  // A URL or a command from a paused panel can select a camera before
  // this vehicle's first draw. Bind it to this flight immediately.
  this.lastId=f.startCount;this.lastVehicle=f.s.vehicle
  this.weatherId=id
  this.polar=aurora&&polarTarget(id)?new PolarCamera(id):undefined
  this.change('weather')
  return true
 }
 private weatherCamera(f:Flight){
  const cam=this.camera,id=this.weatherId,b=B[id],axes=f.e.axes(id)
  this.polar?.update(f,this.weatherTime)
  const frame=this.polar?.pointing
  const oval=stormCenter(id,this.weatherTime)
  const lon=(frame?.lon??((oval?oval.u:id==='earth'?.65:id==='jupiter'?.365:id==='miller'?.43:id==='mann'?.58:id==='edmunds'?.39:.073)*Math.PI*2-Math.PI))+this.yaw
  const lat=clamp((frame?.lat??(oval?(oval.v-.5)*Math.PI:id==='earth'?.118:id==='jupiter'?-.197:id==='neptune'?-.18:id==='saturn'?-.43:id==='uranus'?.54:.14))-this.pitch,-1.47,1.47)
  const eye=axes.x.clone().multiplyScalar(Math.cos(lon)*Math.cos(lat))
    .addScaledVector(axes.y,Math.sin(lat)).addScaledVector(axes.z,Math.sin(lon)*Math.cos(lat))
  const distance=frame?(id==='saturn'?3.69:3.32):id==='saturn'?6.62:id==='uranus'?5.72:id==='neptune'?4.33:3.35
  cam.position.copy(f.s.relative(f.e,id)).addScaledVector(eye,b.r*distance)
  cam.quaternion.copy(orient(eye.negate(),b.pole))
  cam.fov=2*Math.atan(.404*this.zoom/Math.min(cam.aspect,1))/RAD
  cam.near=.1;cam.far=230000
  cam.updateMatrixWorld();cam.updateProjectionMatrix()
  this.oldMode='weather';this.longLens=1
 }
 private lastPrimary=''
 private lastVehicle=''
 trackingCarrier=false
 portScope=false
 private longLens=1
 get magnification(){return 1/this.longLens}
 private canopy=0
 private offset=0
 private descentHeading?:number
 private deepTurn=0
 private cutawayAngle?:number
 private readonly reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
 private readonly flightStrip=globalThis.matchMedia?.('(pointer:fine) and (min-width:761px) and (min-height:521px)')
 get width(){return this.camera.aspect}
 get first(){return this.mode==='cockpit'}
 // A telescope pointing must not replace the active navigation destination.
 trackingDisk=false
 trackingApproach=false
 iceSky=false
 odysseyDetail=false
 change(mode:CameraMode,trackDisk=false){
  this.linerAngle='forward'
  this.linerExterior=undefined
  this.orbitFrame=undefined
  if(mode!=='weather')this.polar=undefined
  this.iceSky=false
  this.odysseyDetail=false
  this.portScope=false
  this.trackingCarrier=false
  this.trackingApproach=false
  this.trackingDisk=trackDisk&&mode==='target'
  this.mode=mode;this.yaw=this.pitch=0;this.zoom=1;this.freeLook=false
 }
 setLinerAngle(f:Flight,angle:LinerAngle,anchor=f.s.primary){
  this.change('chase')
  this.lastId=f.startCount;this.lastVehicle=f.s.vehicle
  this.linerAngle=angle
  if(angle==='exterior'&&isPort(anchor))this.linerExterior=anchor
 }
 // The ship and the virtual eye pass the junction at different instants.
 // Derive the entire rig in ship space so the chase boom follows the same
 // rigid transform as the ship, with no interpolation between two planets.
 private linerCamera(f:Flight){
  const {s}=f,cam=this.camera,portrait=cam.aspect<1
  this.linerActive=true
  this.deepId='';this.lastPrimary=s.primary;this.through=false
  this.approachingCarrier=false;this.trackingCarrier=false;this.hostOrbit=undefined
  this.longLens=1
  cam.far=230000
  cam.quaternion.copy(s.q)
  if(this.first){
   this.flightDeck(f)
   cam.near=.12
   cam.fov=Math.min(112,(portrait?88:69)*this.zoom)
   cam.rotateY(-this.yaw);cam.rotateX(-this.pitch)
  }else if(this.linerAngle==='exterior'&&isPort(s.primary)){
   // The survey camera stays at its chosen end when the ship crosses
   // the junction. Express its position in the ship's current frame.
   const a=linerFrame(s.primary,f.time),other=f.liners.links[s.primary]
   const anchor=this.linerExterior===other?linerFrame(other,f.time):a
   this.linerExterior=anchor.id
   if(this.linerShot?.id!==anchor.id||this.linerShot.aspect!==cam.aspect)this.linerShot=exteriorComposition(anchor,cam.aspect)
   const pose=exteriorRotation(anchor,this.yaw,this.pitch)
   if(anchor!==a)pose.premultiply(passageTurn(anchor,a))
   cam.quaternion.copy(pose).multiply(this.linerShot.turn)
   cam.position.copy(a.p).sub(s.p).addScaledVector(forward(pose),-31000)
   cam.near=8
   cam.fov=Math.min(126,2*Math.atan(this.linerShot.half*this.zoom)/RAD)
  }else{
   const aft=this.linerAngle==='aft'
   if(aft)cam.rotateY(Math.PI)
   cam.rotateY(-this.yaw);cam.rotateX(-this.pitch)
   // A gentle push toward the arriving planet. Use the actual sightline
   // so that backing out or looking around never flips the lens.
   let close=0,opening=.712
   if(isPort(s.primary)&&!this.reducedMotion?.matches){
    const frame=linerFrame(s.primary,f.time)
    const sight=forward(cam.quaternion).dot(forward(frame.q))
    const distance=-sight*toBore(frame,s.p).z
    close=smooth(distance,5500,21700)
    // Let the traffic lanes fill the forward view from outer approach
    // through station keeping. At the handover the normal lens is exact.
    if(f.guidance?.rendezvous?.leg==='close'){
     // With a sublinear zoom the aperture always grows as we close.
     // A cubic zoom can make the gate appear to recede halfway in.
     opening=Math.max(.194,.712*(22000/Math.max(22000,-distance))**.75)
    }
   }
   cam.fov=Math.min(118,2*Math.atan(mix(opening,.365,close)/Math.min(1,cam.aspect))/RAD)
   const half=Math.tan(cam.fov*.5*RAD),span=Math.max(s.spec.length,s.spec.beam*1.1)
   const range=span*Math.max(1.05,1.54*this.zoom/(half*Math.min(1,cam.aspect)))
   // Leave the bottom instruments clear on short desktop screens.
   // The compact layout already puts these readings above the ship.
   const classes=globalThis.document?.body.classList
   const inset=this.flightStrip?.matches&&classes?.contains('hx-inflight')&&!classes.contains('clean')
    ?clamp(335/innerHeight-.302,0,.305):0
   const lift=Math.min(1250,range*half*(portrait?.222:.399-inset))
   const lateral=Math.min(1290,Math.min(1.7,cam.aspect)*(portrait?.19:.25+.42*inset)*range*half)
   cam.position.copy(forward(cam.quaternion)).multiplyScalar(-range)
    .addScaledVector(right(cam.quaternion),lateral)
    .addScaledVector(up(cam.quaternion),lift)
   cam.near=Math.max(.12,.03*range)
   if(isPort(s.primary))clearChaseBoom(cam,linerFrame(s.primary,f.time),s.p)
  }
  this.oldMode=this.mode
  this.followPose.copy(cam.quaternion)
  this.base.copy(cam.quaternion)
  cam.updateMatrixWorld();cam.updateProjectionMatrix()
 }
 // Start a free, inertial orbit view with a composed shot. The zoom
 // and pan controls remain live. A normal camera change clears the
 // framing without altering the pilot's field-of-view preference.
 frameOrbit(f:Flight,q:Q,frame:{fov:number,x:number,y:number,scale:number}){
  this.change('orbit')
  this.lastId=f.startCount;this.lastVehicle=f.s.vehicle
  this.oldMode='';this.approachingCarrier=false
  this.canopy=this.offset=0
  this.camera.quaternion.copy(q)
  this.orbitFrame=frame
  this.update(f,0)
 }
 // Temporary views borrow this rig. Restore the pilot's pointing and
 // tracking choices, including the inertial basis for a free orbit.
 // A different ship or restart gets its own normal camera setup.
 savePose(f:Flight){
  const ship=f.s,serial=f.startCount,epoch=f.time
  const pose={
   mode:this.mode,yaw:this.yaw,pitch:this.pitch,zoom:this.zoom,freeLook:this.freeLook,orbitFrame:this.orbitFrame,
   scopeFov:this.scopeFov,longLens:this.longLens,
   portScope:this.portScope,trackingCarrier:this.trackingCarrier,trackingDisk:this.trackingDisk,
   weatherId:this.weatherId,polar:this.polar,iceSky:this.iceSky,beltJump:this.beltJump,
   deepId:this.deepId,oldMode:this.oldMode,lastPrimary:this.lastPrimary,through:this.through,approachingCarrier:this.approachingCarrier,
   followPose:this.followPose.clone(),startLook:this.startLook.clone(),pitchBlend:this.pitchBlend,
   hostOrbit:this.hostOrbit&&{...this.hostOrbit},
   canopy:this.canopy,offset:this.offset,descentHeading:this.descentHeading,deepTurn:this.deepTurn,cutawayAngle:this.cutawayAngle
  }
  const rotation=this.camera.quaternion.clone()
  return ()=>{
   if(ship!==f.s||serial!==f.startCount){this.change('chase');return}
   Object.assign(this,pose)
   this.camera.quaternion.copy(rotation)
   this.lastId=serial;this.lastVehicle=ship.vehicle
   if(this.mode==='chase'&&epoch!==f.time)this.oldMode=''
   if(this.portScope&&(!ship.station||ship.station.docked||f.jump||ship.destroyed))this.change('chase')
  }
 }
 // A replay can switch hulls on every seek. Bind the studio's chosen
 // lens before update() would default a newly boarded ship to chase.
 bindStudioLens(f:Flight,mode:'cockpit'|'orbit'){
  this.lastId=f.startCount;this.lastVehicle=f.s.vehicle
  this.approachingCarrier=false
  if(!f.falling&&!f.jump&&this.mode!==mode)this.change(mode)
 }
 drag(dx:number,dy:number){
  if(this.portScope)return
  const distant=this.mode==='target'&&!!this.deepId
  if(this.mode==='target'&&!distant)this.change('orbit')
  // An arcsecond-scale field needs a matching pan increment. The telescope
  // is independent of the vessel, including when pointing back from a void.
  const gain=distant?this.camera.fov/56:this.mode==='chase'?this.longLens:this.weather?Math.min(1,this.zoom):1
  this.yaw+=dx*.0055*gain
  if(this.first){
   // The Kite has full side glazing. A portrait lens needs the full
   // shoulder turn to put the outboard foils in view.
   const side=this.lastVehicle==='ornithopter'?1.56:1.18
   this.yaw=clamp(this.yaw,-side,side)
  }
  this.pitch=clamp(this.pitch+dy*.0045*gain,this.first?-.8:-1.34,this.first?.81:1.34)
  this.freeLook=true
 }
 zoomBy(factor:number){
  if(this.weather){this.zoom=clamp(this.zoom*factor,.084,1.65);return}
  const scope=this.mode==='target'
  this.zoom=clamp(this.zoom*factor,scope?.08:this.first?.35:.49,scope?Math.min(96,80/this.scopeFov):this.first?1.34:3.35)
 }
 private scopeFov=38
 private flightDeck(f:Flight){
  if(isDuneVehicle(f.s.vehicle)){
   const id=f.s.vehicle
   this.camera.position.set(0,id==='ornithopter'?.65:id==='lighter'?11.8:2.4,
    id==='ornithopter'?-6.65:id==='lighter'?-35:-14.8).applyQuaternion(hullAttitude(f.s))
   return
  }
  const upper=f.s.vehicle==='starship',carrier=f.s.vehicle==='galactica'
  const length=f.s.spec.length
  const aurora=f.s.vehicle==='aurora'
  const lyra=f.s.vehicle==='lyra',d=f.s.vehicle==='enterprise',alcubierre=f.s.vehicle==='asterion'
  this.camera.position.copy(f.s.forward).multiplyScalar(d?143:alcubierre?56:aurora?156:lyra?73:upper?16:carrier?175:f.s.vehicle==='pl01'?5.5:f.s.vehicle==='viper'?1.1:length*.29)
   .addScaledVector(up(f.s.q),d?67:alcubierre?3.8:aurora?30.2:lyra?12.8:upper?3.5:carrier?78:f.s.vehicle==='pl01'?1.41:f.s.vehicle==='viper'?.65:Math.min(2.1,length*.112))
 }
 // Track the midpoint of the two stellar directions with a long lens. Keep
 // the physical disk sizes. A wider vertical field fits the pair on phones.
 private binaryHorizon(f:Flight){
  const cam=this.camera,aspect=cam.aspect,portrait=aspect<1
  const p=f.s.absolute(f.e),n=f.d.n
  const a=f.e.get('mw51705241857a').p.clone().sub(p).normalize()
  const b=f.e.get('mw51705241857b').p.clone().sub(p).normalize()
  const c=a.add(b).normalize(),H=tangent(c,n)
  const half=Math.tan(1.535*RAD)*Math.max(1,1.50/aspect)
  const x=portrait?.66:.644,y=portrait?.55:.562,sky=portrait?.406:.301
  const L=H.clone().cross(n).normalize(),horizontal=half*Math.min(2.4,aspect)
  const h=clamp(Math.asin(clamp(n.dot(c),-1,1))-Math.atan(half*(1-2*sky))+this.pitch,-1.34,.165)
  const center=H.addScaledVector(L,horizontal*(1-2*.389)).normalize().applyAxisAngle(n,this.yaw)
  const F=center.multiplyScalar(Math.cos(h)).addScaledVector(n,Math.sin(h))
  const q=orient(F,n)
  const size=portrait?Math.min(.235,aspect*.49):.49
  const d=f.s.spec.length/(2*size*half)
  cam.quaternion.copy(q)
  cam.position.copy(F).addScaledVector(right(q),horizontal*(2*x-1)).addScaledVector(up(q),half*(1-2*y)).multiplyScalar(-d)
  cam.near=d*.43;cam.far=230000;cam.fov=2*Math.atan(half*this.zoom)/RAD
  cam.updateMatrixWorld();cam.updateProjectionMatrix()
  this.longLens=Math.min(1,half*this.zoom/.56)
  this.followPose.copy(q);this.oldMode='chase'
 }
 private stackView(f:Flight){
  const {s}=f,cam=this.camera,portrait=cam.aspect<1
  const distance=(portrait?18/Math.min(1,cam.aspect*1.17):18)*this.zoom
  const eye=v(0,0,distance).applyAxisAngle(v(1),clamp(-.36-this.pitch,-1.47,1.47))
   .applyAxisAngle(v(0,1),this.yaw+1.18).applyQuaternion(s.q)
  cam.position.copy(eye)
  cam.quaternion.copy(orient(s.forward.multiplyScalar(3.49).sub(eye),up(s.q)))
  cam.near=.1;cam.far=230000;cam.fov=portrait?66:51
  cam.updateMatrixWorld();cam.updateProjectionMatrix()
  this.longLens=1;this.followPose.copy(cam.quaternion);this.oldMode='stack'
 }
 private rescueView(f:Flight){
  const {s}=f,cam=this.camera,portrait=cam.aspect<1
  const gap=rescueGap(s),pair=s.rescue!.crew>seats
  const distance=(pair?24+1.23*gap:23+1.56*gap)*this.zoom/Math.min(1,cam.aspect*(pair?1.38:1.75))
  const eye=v(0,0,distance).applyAxisAngle(v(1),clamp(-.32-this.pitch,-1.47,.05))
   .applyAxisAngle(v(0,1),this.yaw+(pair?.39:1.11)).applyQuaternion(s.q)
  const aim=rescuePort(s).add(v(pair?-5:0,gap*.46+(pair?3.9:2.86),pair?1.2:0)).applyQuaternion(s.q)
  cam.position.copy(aim).add(eye)
  cam.quaternion.copy(orient(eye.negate(),up(s.q)))
  if(!pair)cam.rotateZ(portrait?.22:-.392)
  cam.near=.1;cam.far=230000;cam.fov=portrait?66:51
  cam.updateMatrixWorld();cam.updateProjectionMatrix()
  this.longLens=1;this.followPose.copy(cam.quaternion);this.oldMode='rescue'
 }
 private stationView(f:Flight){
  const {s}=f,t=s.station!,cam=this.camera,portrait=cam.aspect<1
  if(this.portScope){
   const {eye,q,fov}=portPose(f,cam.aspect,this.zoom)
   cam.position.copy(eye);cam.quaternion.copy(q)
   cam.near=.04;cam.far=230000;cam.fov=fov
   cam.updateMatrixWorld();cam.updateProjectionMatrix()
   this.longLens=1;this.followPose.copy(q);this.oldMode='port'
   return
  }
  const q=new Q().fromArray(t.q),toward=v().fromArray(t.p).sub(s.p)
  if(s.vehicle==='shuttle'){
   // The port is dorsal. A view along the station axis shows only the
   // heat tiles at contact, so swing out toward the open payload bay.
   const gap=toward.length()-stations[t.id].port-4.1
   const near=1-smooth(gap,2,63)
   const scale=Math.min(1,cam.aspect*1.41)
   const distance=((portrait?82:92)+near*(t.id==='gateway'?-28:-12)+21*Math.sin(Math.PI*near))*this.zoom/scale
   const eye=v(0,0,distance)
    .applyAxisAngle(v(1),clamp(-.32-this.pitch-.19*near,-1.47,1.47))
    .applyAxisAngle(v(0,1),this.yaw+(portrait?.223:.604)+near*(portrait?1.787:1.482))
    .applyQuaternion(q)
   const aim=toward.multiplyScalar(.32+.111*near)
   cam.position.copy(eye).addScaledVector(aim,near)
   const normal=v(0,1-near*.81,-near).applyQuaternion(q)
   cam.quaternion.copy(orient(aim.sub(cam.position),normal))
   cam.near=.1;cam.far=230000;cam.fov=portrait?67:54
   cam.updateMatrixWorld();cam.updateProjectionMatrix()
   this.longLens=1;this.followPose.copy(cam.quaternion);this.oldMode='station'
   return
  }
  const separation=toward.length(),close=1-smooth(separation-s.spec.length*.5,20,105)
  const extent=Math.max(s.spec.length,s.spec.beam*1.14,10)
  const distance=(t.id==='csm'?28-9*close:extent*1.74+12+close*(t.id==='gateway'?9:20))*this.zoom/Math.min(1,cam.aspect*1.24)
  const eye=v(0,0,distance)
   .applyAxisAngle(v(1),clamp(.24+this.pitch+.09*close,-1.47,1.47)*-1)
   .applyAxisAngle(v(0,1),this.yaw+(portrait?.163:.51)+close*(portrait?.45:t.id==='gateway'?.37:.76))
   .applyQuaternion(q)
  // Fit both vehicles on approach, moving the centre toward the target
  // port as distance closes. The pilot can still orbit or zoom freely.
  const aim=toward.multiplyScalar(close*.22+.28)
  cam.position.copy(eye)
  cam.quaternion.copy(orient(aim.sub(eye),up(q)))
  cam.near=.1;cam.far=230000;cam.fov=portrait?67:54
  cam.updateMatrixWorld();cam.updateProjectionMatrix()
  this.longLens=1;this.followPose.copy(cam.quaternion);this.oldMode='station'
 }
 private plungeCamera(f:Flight,p:Plunge){
  const cam=this.camera,portrait=cam.aspect<1
  const cockpit=this.first&&!p.hullLost,shadow=fallShadow(p.radiusRs)
  // Follow the same radial geodesic as the renderer. Use a longer lens
  // at insertion and widen it smoothly as the apparent shadow grows.
  const half=clamp(shadow*(2.5-1.28*smooth(shadow,.01,.77)),.024,.94)
  const span=Math.tan(half)/Math.min(1,cam.aspect)
  const debris=breakUp(p.tideMS2)
  const track=this.mode==='chase'?debris.track:0
  const lens=clamp(((cockpit?Math.max(.69,span):span)+track*.62)*this.zoom,.006,2.52)
  cam.fov=2*Math.atan(lens)/RAD
  this.longLens=Math.min(1,lens/.57)
  const pan=smooth(shadow,.61,1.55)
  const yaw=this.yaw+(cockpit?0:mix(.105*this.longLens,1.22,pan))+.43*track
  const pitch=this.pitch+(cockpit?-.1:-.09*this.longLens-.11*pan)
  cam.quaternion.copy(f.s.q)
  cam.rotateY(yaw);cam.rotateX(clamp(pitch,-1.535,1.535))
  if(!cockpit)cam.rotateZ(.12*this.longLens+.38*pan)
  cam.near=.12;cam.far=230000
  if(cockpit)this.flightDeck(f)
  else if(this.mode==='chase'&&debris.visibility>0){
   const scale=f.s.spec.length/20
   const size=(portrait?37/Math.min(1,cam.aspect*1.35):33)*scale
   cam.far=Math.max(230000,size/lens*3)
   cam.position.copy(forward(cam.quaternion)).multiplyScalar(-Math.max(19*scale,size/lens))
    .addScaledVector(right(cam.quaternion),size*(portrait?.31:.45)*cam.aspect)
    .addScaledVector(up(cam.quaternion),size*(portrait?.29:.27))
  }else cam.position.setScalar(0)
  this.followPose.copy(cam.quaternion)
  this.oldMode='plunge'
  cam.updateMatrixWorld();cam.updateProjectionMatrix()
 }
 private deepId=''
 private deepCamera(f:Flight){
  const cam=this.camera,s=f.s,d=s.deep!,portrait=cam.aspect<1
  const contact=isContact(d.id),scope=this.mode==='target'
  const focus=v(...d.focus),origin=v(...d.local)
  const base=orient(focus,v(0,1))
  const chase=!scope&&!this.first
  const framed=this.orbitFrame&&this.mode==='orbit'
  this.longLens=1
  cam.near=chase?Math.max(contact?2.4:.12,s.spec.length*.008):contact&&scope?2.4:.12
  cam.far=230000
  cam.quaternion.copy(this.first?s.q:base)
  if(this.first){
   this.flightDeck(f)
   cam.fov=(portrait?88:68)*this.zoom
  }else if(scope){
   // Use an unobstructed view along the selected sight line. A distant
   // galaxy can be a tiny fraction of a degree across from the void.
   const subject=findGalaxy(d.look)
   const gaze=subject?.center.clone().sub(deepView(f)!.eye)
   const distance=gaze?.length()||1
   if(gaze&&gaze.length()>1)cam.quaternion.copy(orient(gaze,v(0,1)))
   const half=subject?Math.min(.65,subject.radius/distance):Math.min(.67,10700/Math.max(1,origin.length()))
   this.scopeFov=clamp(2*Math.atan(half*1.41/Math.min(cam.aspect,1))/RAD,.002,87)
   cam.fov=clamp(this.scopeFov*this.zoom,.0005,95)
   if(d.look==='choir'&&origin.length()>1)cam.quaternion.copy(orient(origin.negate(),v(0,1)))
   cam.position.setScalar(0)
  }else{
   const ship=Math.max(s.spec.length,s.spec.beam)
   const height=portrait?Math.min(106,2*Math.atan((contact?.552:.51)/cam.aspect)/RAD):this.fov+(contact?2:4)
   cam.fov=framed?this.orbitFrame!.fov:height
   const half=Math.tan(.5*cam.fov*RAD)
   const tilt=contact&&d.id!=='choir'?.07:.093
   if(framed)cam.quaternion.copy(this.base)
   else if(this.mode==='chase'){
    if(d.approach&&!this.reducedMotion?.matches){
     // Travel around the empty side of the channel as the autopilot
     // crosses it. Both endpoints line up with the normal chase view.
     const [x,,z]=contactLocalPoint(d.local)
     const entry=contactArrivals.gate.position[2],exit=contactTransit[2]
     const progress=clamp((entry-z)/(entry-exit))
     const t=smooth(progress**1.58,0,1)
     const angle=(TAU-Math.atan2(x,exit))*t
     const aim=contactWorldPoint([Math.sin(angle),.16*Math.sin(TAU*t),-Math.cos(angle)])
     cam.quaternion.copy(orient(v(...aim),v(0,1)))
     cam.rotateZ(.105*Math.sin(Math.PI*t))
    }
    const sail=s.vehicle==='lyra'&&!contact
    if(!portrait&&(d.id==='andromeda'||d.id==='midpoint'||sail))cam.rotateZ(sail?.78:.64)
    cam.rotateY(portrait?.009:contact?.106:.233)
    cam.rotateX(portrait?mix(-.23,-.145,touchFraming()):sail?-.155:-tilt)
   }
   cam.rotateY(-this.yaw);cam.rotateX(-this.pitch)
   const range=ship*Math.max(.78,(portrait?mix(2.16,1.95,touchFraming()):1.78)*this.zoom*.55/(half*Math.min(1,cam.aspect)))
   const scale=range*half
   const lateral=framed?this.orbitFrame!.x:this.mode==='orbit'?0:portrait?.067:contact?.32:.346
   const lift=framed?this.orbitFrame!.y:this.mode==='orbit'?0:portrait?hullLift():.151
   cam.position.copy(forward(cam.quaternion)).multiplyScalar(-range)
    .addScaledVector(right(cam.quaternion),Math.min(cam.aspect,1.9)*lateral*scale)
    .addScaledVector(up(cam.quaternion),lift*scale)
   if(!contact&&!f.jump&&!hasNearbyHardware(f))exteriorDepth(cam,range)
  }
  if(!chase){cam.rotateY(-this.yaw);cam.rotateX(-this.pitch)}
  this.oldMode=this.mode
  this.followPose.copy(cam.quaternion)
  cam.updateMatrixWorld();cam.updateProjectionMatrix()
 }
 update(f:Flight,dt:number,beta?:V){
  const cam=this.camera,s=f.s,d=f.d
  this.linerActive=false
  // A matched-velocity transfer keeps the selected camera, including
  // a pilot looking through a side window, on the same flight.
  if(f.handover?.aboard&&this.lastVehicle===f.handover.from){
   this.lastVehicle=s.vehicle
   if(this.first&&s.vehicle!=='ornithopter')this.yaw=clamp(this.yaw,-1.18,1.18)
  }
  const board=this.lastVehicle!==s.vehicle
  const reset=this.lastId!==f.startCount||board
  if(this.orbitFrame&&(f.ap||f.jump||s.destroyed||s.onGround||this.lastPrimary!==d.id&&this.oldMode==='orbit'))this.change('chase')
  if(reset){
   this.lastId=f.startCount;this.lastVehicle=s.vehicle
   this.change('chase')
   this.trackingCarrier=!!f.carrier&&s.vehicle!=='viper'
   if(s.vehicle==='viper'&&f.viperLaunchProgress!==undefined)this.change('cockpit')
  }
  if(this.hunt!==f.port?.hunt){
   this.hunt=f.port?.hunt
   this.change('chase')
  }
  if(f.port?.hunt){
   if(this.mode!=='chase')this.change('chase')
   huntCamera(this.camera,f.port,!!this.reducedMotion?.matches,this.yaw,this.pitch,this.zoom)
   return
  }
  if(this.mode==='chase'&&(
   europaCamera(cam,f,!!this.reducedMotion?.matches,this.yaw,this.pitch,this.zoom)||
   jovianCamera(cam,f,!!this.reducedMotion?.matches,this.yaw,this.pitch,this.zoom)||
   f.odyssey?.guided!==false&&lunarCamera(cam,f,lunarAge(f),!!this.reducedMotion?.matches,this.yaw,this.pitch,this.zoom)
  ))return
  if(imperialCamera(this,f,dt))return
  const rendezvous=f.guidance?.rendezvous
  const linedUp=rendezvous?.leg==='close'&&rendezvous.attitude&&s.q.angleTo(rendezvous.attitude)<.14
  const lining=!f.handover&&!f.tender&&!s.deep&&!s.destroyed&&!f.jump&&(rendezvous?linedUp&&rendezvous.range<210000:f.liners.focus===s.primary?f.liners.distance(s,f.time)<65000:f.inLiner)
  if(lining&&(this.mode==='chase'||this.first))return this.linerCamera(f)
  if(!lining){this.linerAngle='forward';this.linerExterior=undefined}
  if(s.deep){
   if(this.weather||this.deepId&&this.deepId!==s.deep.id||!!f.jump?.crossed&&!this.through)this.change(this.first?'cockpit':'chase')
   this.through=!!f.jump?.crossed;this.deepId=s.deep.id;this.lastPrimary=d.id
   return this.deepCamera(f)
  }
  if(this.deepId){this.deepId='';this.oldMode='';this.change(this.first?'cockpit':'chase')}
  if(this.trackingCarrier&&(!f.carrier||this.mode!=='chase'||f.ap||s.burn||f.jump||s.destroyed||f.carrierDistance>150000))this.change('chase')
  if(this.portScope&&(!s.station||s.station.docked||f.jump||s.destroyed))this.change('chase')
  if(f.surfacePoint?.epoch&&d.id==='mw51705241857w3'&&s.onGround&&!f.jump&&!s.destroyed&&this.mode==='chase')return this.binaryHorizon(f)
  if(s.rescue&&this.mode==='chase')return this.rescueView(f)
  if(s.station&&!f.jump&&this.mode==='chase')return this.stationView(f)
  if(s.sortie?.phase==='stack'&&this.mode==='chase')return this.stackView(f)
  if(f.falling){
   if(this.oldMode!=='plunge')this.change(this.first?'cockpit':'chase')
   if(this.first&&f.falling.hullLost)this.change('chase')
   return this.plungeCamera(f,f.falling)
  }
  const aspect=cam.aspect,portrait=aspect<1
  const innerHeight=globalThis.innerHeight??720,innerWidth=globalThis.innerWidth??innerHeight*aspect
  if(this.iceSky&&(d.id!=='mann'||!s.onGround||f.jump||this.mode!=='chase'))this.iceSky=false
  if(this.weather){
   if(f.ap||f.jump||s.destroyed||s.throttle||f.axes.lengthSq()||f.translation.lengthSq()||!weatherBodies(f).includes(this.weatherId))this.change('chase')
   else return this.weatherCamera(f)
  }
  const crossed=this.lastPrimary!==d.id||!!f.jump?.crossed&&!this.through
  this.through=!!f.jump?.crossed
  if(crossed&&this.lastPrimary&&f.jump){this.change(this.first?'cockpit':'chase')}
  if(this.approachingCarrier&&!f.jump&&f.canRecoverLander){
   this.change('chase')
   this.trackingCarrier=true
  }
  this.approachingCarrier=!!f.jump?.rendezvous
  this.lastPrimary=d.id
  const level=orient(d.pro,d.n)
  const moving=!!f.jump
  let base=s.q.clone()
  const local=!moving&&d.height<26000&&solid(d.id)
  const entry=(!moving||isFrontier(d.id))&&d.b.atmos>0&&d.alt<d.b.atmos*1.13
  const landing=local&&s.gearDown||s.onGround||f.guidance?.mode==='land'&&d.id!=='earth'&&!moving
  const suspended=entry&&s.chuteStage>0
  const chutes=suspended&&this.mode==='chase'
  const id=d.id,single=isGiant(id)
  const sounding=single&&entry
  const cutView=reset||crossed||this.oldMode!==this.mode
  if(reset||crossed){
   this.hostOrbit=undefined
   const sight=hostSightline(id)
   if(sight){
    const limb=orbitalLimb(d.base,d.r,d.b.atmos,single)
    const parking=hostParkingFrame(sight,limb)
    // A named atlas insertion carries its framing intent. A fresh orbit
    // or an aperture preview can recognize the original state vectors.
    const selected=f.jump?f.jump.crossed&&f.jump.arrival.scenic:
     parking.radial.dot(d.n)>.9997&&parking.velocity.dot(d.pro)>.9997
    if(selected)this.hostOrbit={direction:sight.direction,weight:0}
   }
  }
  const recovering=!!f.splash&&s.onGround&&d.water&&id!=='miller'&&this.mode==='chase'
  const frozen=(sounding||recovering)&&f.paused&&!cutView
  const gentle=sounding&&this.reducedMotion?.matches
  // Keep the bearing through both commanded and automatic cutaway. Use
  // air-relative components for both the threshold and the angle.
  const eastSpeed=d.flow.dot(d.east),northSpeed=d.flow.dot(d.north)
  const vertical=(single?Math.hypot(eastSpeed,northSpeed):d.horizontal)<80
  const holdBearing=suspended||sounding&&s.chutesSpent
  if(reset||crossed||!holdBearing)this.descentHeading=undefined
  if(holdBearing&&this.descentHeading===undefined){
   if(sounding&&f.scenario===id+'-storm')this.descentHeading=soundingHeading(id)
   else this.descentHeading=vertical?0:Math.atan2(northSpeed,eastSpeed)
  }
  // High-gravity descents can cross this entire pressure range in a
  // fraction of a second. Limit the automatic pan in real camera time.
  const turn=sounding&&!s.chuteStage?smooth(d.air.pressure,1.8e6,2.4e6):0
  if(reset||crossed||!sounding||s.chuteStage)this.cutawayAngle=undefined
  if(turn>0&&this.cutawayAngle===undefined){
   // At release, measure the bearing to the dorsal side of the hull.
   // Keep this bearing even if the ship rolls later. The drogue view
   // remains wind-referenced and independent of the pilot's rotation.
   const dorsal=up(s.q)
   const change=Math.atan2(-dorsal.dot(d.north),-dorsal.dot(d.east))-(this.descentHeading??0)-giantYaw
   const aim=Math.atan2(Math.sin(change),Math.cos(change))
   this.cutawayAngle=Math.hypot(dorsal.dot(d.north),dorsal.dot(d.east))<.2?-.73:
    (aim>0?1:-1)*Math.max(.73,Math.abs(aim)-.66)
  }
  const elapsed=dt/Math.max(1.6,Math.abs(this.cutawayAngle??0)/.48)
  if(reset||crossed||!sounding)this.deepTurn=gentle?0:turn
  else if(!f.paused&&!gentle)this.deepTurn+=clamp(turn-this.deepTurn,-elapsed,elapsed)
  const full=!single&&s.chuteStage===2
  const spread=chutes?(full?1:single?.51:.46):0
  const settle=reset||sounding&&cutView||dt>.85
  const weight=frozen?0:settle?1:1-Math.exp(-dt*(gentle?.95:2.35))
  this.canopy=mix(this.canopy,spread,weight)
  this.offset=mix(this.offset,chutes?(full?(portrait?24:27.5):12.5):0,weight)
  const real=frozen?0:dt
  const follow=1-Math.exp(-real*6.5)
  let yaw=0,pitch=0,roll=0,overview=false
  const padView=d.id==='mann'&&this.mode==='chase'&&!this.iceSky&&entry?1-smooth(d.height,12,440):0
  const phoneRoom=smooth(innerHeight,575,830)
  const wideRoom=smooth(innerHeight,530,880)
  let distance=portrait?40/Math.min(1,aspect*1.5):35
  const steering=!moving&&(!!f.axes.lengthSq()||s.control==='hold'||s.control==='free'||s.control==='target')
  const state=steering?1:0
  this.pitchBlend=mix(this.pitchBlend,state,1-Math.exp(-real*3.0))
  const remote=exotic(d.id)
  const lens=remote&&isCompact(d.id)&&this.mode==='chase'
  // Both ends of the passage must use their normal horizon framing. A
  // jump or a queued descent should never switch lenses over the same orbit.
  const seascape=isFrontier(d.id)&&this.mode==='chase'?smooth(d.alt,d.b.atmos,d.b.atmos*1.13):0
  let optical=0,shift=0
  this.longLens=1
  if(this.beltJump&&(f.jump&&f.jump!==this.beltJump||!f.jump&&d.id!=='sun'||this.mode!=='chase'||f.ap||s.burn||s.destroyed))this.beltJump=undefined
  const belt=this.beltJump&&d.id==='sun'?passRock(f.time):undefined
  if(belt&&belt.p.distanceToSquared(s.p)>160000**2&&(!f.jump||f.jump.crossed))this.beltJump=undefined
  if(belt&&this.beltJump&&(!f.jump||f.jump.crossed)){
   base=orient(belt.p.sub(s.p),belt.n)
   yaw=portrait?.137:.284
   pitch=portrait?.133:-.074
   distance=portrait?57:47
  }else if(this.trackingCarrier&&f.carrier){
   // The pilot is just outboard of the starboard pod. Frame the lander
   // against the deck and keep the carrier fixed in local orbital space.
   const c=f.carrier
   const dir=c.primary===s.primary?c.p.clone().sub(s.p):c.absolute(f.e).sub(s.absolute(f.e))
   base=orient(dir,up(c.q))
   yaw=portrait?.23:.45;pitch=portrait?-.15:-.23
   distance=portrait?Math.max(54,36/aspect):48
  }else if(this.mode==='target'){
   if(!isFrontier(d.id))this.trackingDisk=false
   const target=this.trackingDisk?'gargantua':f.target
   const gate=!this.trackingDisk&&f.gateTarget
   const direction=gate?f.targetVector():s.relative(f.e,target)
   base=target===d.id&&isCompact(target)?trackCompact(direction,B[target].pole,beta):
    orient(direction,target===d.id?B[target].pole:d.n)
   // Optical tracking keeps a distant disk in view without changing world scale.
   const halfAngle=Math.asin(clamp((gate?shellRadius:B[target].r)/direction.length()))
   this.scopeFov=clamp(2*Math.atan(Math.tan(halfAngle)*2.65/Math.min(aspect,1))/RAD,gate?.002:.06,73)
   if(isCompact(target))this.scopeFov=clamp(2*Math.atan(Math.tan(halfAngle)*(target==='lich'?19.:9.4)/Math.min(aspect,1))/RAD,.008,78)
   pitch=0;yaw=0
  }else if(this.mode==='orbit'){
   if(this.oldMode!=='orbit')this.startLook.copy(cam.quaternion)
   base=this.startLook.clone()
  }else if(this.first){
   base=hullAttitude(s);pitch=-.185
  }else if(lens){
   // A tracking telephoto camera resolves a stellar-mass hole or a
   // neutron star from a survivable tidal distance without enlarging it.
   base=trackCompact(d.n.clone().negate(),d.b.pole,beta)
   const span=d.id==='lich'?23:d.id==='quasar'?15:d.id==='gargantua'?7.6:11.4
   const tangent=clamp(span*d.b.r/d.r/Math.min(1,aspect*1.21),.00032,1.08)
   optical=2*Math.atan(tangent*this.zoom)/RAD
   this.longLens=Math.min(1,tangent/.56)
   yaw=(portrait?.01:.13*aspect)*tangent
   pitch=-(portrait?.19:.082)*tangent
   roll=d.id==='cygnus'?-.173:d.id==='quasar'?.28:d.id==='gargantua'?-.085:-.24
   distance=(portrait?34/aspect:31)/tangent/this.zoom
   shift=tangent*aspect*(portrait?.10:.38)
  }else if(seascape===1){
   base=level
  }else if(remote&&!local&&!entry&&!landing&&!steering){
   if(luminous(d.id)){
    base=orient(d.n.clone().negate(),d.b.pole)
    yaw=portrait?-.10:-.38;pitch=-.096;roll=d.id==='betapic'?.19:d.id==='hr8799'?-.21:-.145
    if(portrait)optical=Math.min(104,2*Math.atan(.48/aspect*this.zoom)/RAD)
    if(d.id==='hde'){pitch=-.87;yaw=-.48}
    distance=portrait?50:43
   }else{
    base=level
    yaw=d.id==='kepler16b'?(portrait?.015:.1):(portrait?.05:.14)
    pitch=d.id==='kepler16b'?-.207:-.17
    roll=portrait?.068:.15
    distance=portrait?Math.max(47,24/aspect):39
   }
  }else if(entry){
   const heading=this.descentHeading
   const course=heading!==undefined?d.east.clone().multiplyScalar(Math.cos(heading)).addScaledVector(d.north,Math.sin(heading)):
    vertical?d.east:tangent(d.flow,d.n)
   base=orient(course,d.n)
   pitch=-(d.alt>8000?.22:.17)
   yaw=single?giantYaw+(this.cutawayAngle??-.73)*this.deepTurn:1.04
   pitch-=.20*this.deepTurn
   if(d.id==='earth'&&d.height<1800)pitch=-mix(.03,.45,clamp(d.height/550))
   if(d.water&&s.onGround){
    // Let the collar open before rising to reveal the surrounding water.
    const settle=recovering?smooth(splashAge(f),.08,this.reducedMotion?.matches?2.4:1.3):1
    pitch=mix(pitch,-.166,settle);yaw=mix(yaw,.78,settle)
   }
   if(d.id==='miller'&&s.onGround){
    base=orient(incomingCrestDirection(d.n,f.e.axes('miller')),d.n)
    pitch=-.106;yaw=-.14
   }
   if(this.canopy>.001)pitch=mix(pitch,-.081,clamp(this.canopy*1.6))
   // As the ship drops under the banks on Mann, lift the sight line to
   // reveal the broken undersides. Keep the lander clear of the mobile HUD.
   if(d.id==='mann'){
    const under=1-smooth(d.height,3100,10900)
    const near=1-smooth(d.height,12,580)
    pitch=mix(pitch,mix(.036,portrait?mix(.026,.151,phoneRoom):mix(.108,.177,wideRoom),near),under)
   }
   roll=d.id==='mann'?.022*smooth(d.height,25,2200):d.id==='miller'&&s.onGround?0:.042
   distance=mix(distance*1.24,portrait?Math.max(186,102/aspect):194,this.canopy)
   if(padView>0){
    // Fit the landing gear between the guidance strip and attitude ball.
    const clearance=portrait?mix(99,80,phoneRoom):mix(59,51,wideRoom)
    distance=mix(distance,Math.max(distance,clearance),padView)
   }
   if(this.iceSky){
    // Ground-level wide lens. Aim at the actual direction of the disk
    // and leave a band of terrain below it, even below the horizon at night.
    const toHole=s.relative(f.e,'gargantua').normalize()
    const elevation=Math.asin(clamp(toHole.dot(d.n),-1,1))
    base=orient(tangent(toHole,d.n),d.n)
    pitch=clamp(elevation*(portrait?.62:.576),.15,portrait?.69:.58)
    yaw=0;roll=0
    optical=portrait?94:77
    distance=portrait?42:40
   }
  }else if(landing||f.guidance?.stage==='launch'){
   const other=s.relative(f.e,parentOf(s.primary))
   base=orient(tangent(other,d.n),d.n)
   yaw=portrait?.13:.34
   if(d.id==='moon'&&!f.surfaceStart){
    // PL-01 approaches tail-first. The original overhead angle saw
    // only its black tiles until the last kilometre. Keep a flank in
    // view through braking and ease toward the existing pad bearing.
    const side=s.vehicle==='pl01'?1.73:0
    yaw+=mix(1.91,side,smooth(d.height,0,s.vehicle==='pl01'?4200:1800))
   }
   pitch=-mix(portrait?.116:.183,.335,smooth(d.height,0,1200))
   distance*=1.19
  }else if(f.ap&&!moving){
   base=level
   pitch=-(.185+.15*smooth(d.alt,1e4,5e5))
   yaw=portrait?.22:.62
   roll=.12
  }else if(d.id==='jupiter'&&d.alt>74e6&&!steering&&s.control==='prograde'){
   // Look down on the cloud deck from high orbit. The ship still follows
   // the velocity vector. Manual steering hands the camera back to the pilot.
   overview=true
   base=orient(d.n.clone().negate(),d.b.pole)
   yaw=portrait?.034:-.225
   pitch=portrait?-.222:-.084
   roll=portrait?-.115:-.21
   distance=portrait?40:46
  }else{
   const t=this.pitchBlend
   yaw=(portrait?(d.id==='io'?.04:.154):(d.id==='io'?.329:.44))*(1.-.83*t)
   // Small bodies and high parking orbits subtend only a few degrees.
   // Keep the limb in shot instead of pointing out past empty space.
   const limb=isAdded(d.id)?Math.acos(clamp(d.b.r/d.r)):0
   pitch=-(d.id==='jupiter'?.365:d.id==='io'?(portrait?.143:.178):Math.max(.403,limb-.06))*(1.-.8*t)
   roll=(portrait?.15:.208)*(1.-t)
  }
  // Ease between the local horizon and the air-relative entry view above
  // the atmosphere. Use altitude so going back up follows the same path.
  if(seascape>0){
   base.slerp(steering&&!f.ap?s.q:level,seascape)
   pitch=mix(pitch,d.id==='miller'?(portrait?-.19:-.166):(portrait?-.267:-.225),seascape)
   yaw=mix(yaw,d.id==='miller'?(portrait?-.01:.18):(portrait?.086:.27),seascape)
   roll=mix(roll,.083,seascape)
   distance=mix(distance,portrait?44:32,seascape)
   const half=Math.tan((d.id==='miller'?39:35)*RAD)
   optical=mix(this.fov+(portrait?6:0),2*Math.atan(half*this.zoom/(portrait?Math.max(.66,aspect):1))/RAD,seascape)
   shift=Math.tan(optical*RAD*.5)*aspect*(portrait?.15:.31)*seascape
  }
  // Keep the side-on hull and open heat shield beside the entry panel on
  // narrow screens. Hand off smoothly to the suspension-line framing.
  const entryRoom=portrait&&entry&&this.mode==='chase'&&isFrontier(d.id)
   ? clamp((560-innerWidth)/225)*(1-seascape)*smooth(d.height,0,180)*(1-smooth(this.canopy,0,.46)):0
  distance*=1+.36*entryRoom
  // On short phone screens the usable strip between flight guidance and
  // the navball shrinks much faster than the viewport. Fit the full rig
  // to that strip as each canopy fills, leaving zoom under pilot control.
  const shortScreen=portrait&&this.mode==='chase'&&this.canopy>.001?clamp((845-innerHeight)/277):0
  if(shortScreen>0){
   const fullDistance=216+146*shortScreen**2
   const canopySize=mix(.66,1,smooth(this.canopy,.46,1))
   distance=Math.max(distance,fullDistance*canopySize*smooth(this.canopy,0,.46))
  }
  if(!belt&&s.vehicle!=='pl01'&&this.mode==='chase'&&!entry&&!landing&&!moving&&!remote&&!overview&&!f.ap){
   const io=d.id==='io'
   yaw=mix(io?(portrait?.105:.376):portrait?.66:.68,yaw,this.pitchBlend)
   if(io)pitch-=(portrait?.035:.078)*(1-this.pitchBlend)
   else if(!portrait){
    pitch-=.095*(1-this.pitchBlend)
    roll-=.105*(1-this.pitchBlend)
   }
  }
  if(s.vehicle==='aurora'&&this.mode==='chase'&&!lens&&!entry){
   const fold=f.jump?.intensity??0
   yaw=mix((portrait?.91:1.04)-.39*fold,yaw,.63*this.pitchBlend)
   pitch=mix(portrait?-.53:-.46,pitch,.5*this.pitchBlend)
   roll=portrait?.052:.12
   distance*=portrait?1.26:1.12
  }
  if((s.vehicle==='asterion'||s.vehicle==='enterprise')&&this.mode==='chase'&&!lens&&!entry){
   const ring=s.vehicle==='asterion',drive=f.jump?.intensity??0
   yaw=mix((ring?.94:.85)-drive*(ring?.39:.43),yaw,.31*this.pitchBlend)
   pitch=mix((ring?-.42:-.52)+drive*.13,pitch,.26*this.pitchBlend)
   roll=portrait?.034:ring?.108:.087
   distance*=(portrait?(ring?1.39:1.28):(ring?1.2:1.08))*(1+.11*drive)
  }
  if(s.vehicle==='lyra'&&this.mode==='chase'&&!lens&&!entry){
   yaw=mix(.78,yaw,.5*this.pitchBlend)
   pitch=mix(-.69,pitch,.48*this.pitchBlend)
   roll=portrait?.034:.127
   distance*=portrait?1.48:1.27
  }
  if(isDuneVehicle(s.vehicle)&&this.mode==='chase'&&!lens&&!entry&&!landing&&!remote&&!belt){
   const kite=s.vehicle==='ornithopter'
   yaw=mix(kite?.5:.84,yaw,.69*this.pitchBlend)
   pitch=mix(kite?-.53:-.41,pitch,.57*this.pitchBlend)
   roll=portrait?.039:.092
   distance*=portrait?(kite?1.39:1.28):1.04
  }
  yaw+=this.yaw;pitch=clamp(pitch+this.pitch,-1.5,1.5)
  base.multiply(new Q().setFromAxisAngle(v(0,1),yaw))
  base.multiply(new Q().setFromAxisAngle(v(1),pitch))
  base.multiply(new Q().setFromAxisAngle(v(0,0,1),roll))
  const hostOrbit=this.hostOrbit
  let hostFraming=0
  if(hostOrbit&&this.mode==='chase'){
   const {direction}=hostOrbit
   const orbitWarp=!!f.jump&&(f.guidance?.mode==='warp'||f.guidance?.mode==='orbit')&&
    (!f.jump.crossed||!!f.jump.arrival.scenic)
   const clear=Math.max(26000,1.14*d.b.atmos)
   const coasting=!this.trackingCarrier&&!s.destroyed&&!s.onGround&&!s.gearDown&&!s.throttle&&!s.burn&&
    s.control==='prograde'&&(!f.ap&&!moving||orbitWarp)&&
    !f.axes.lengthSq()&&!f.translation.lengthSq()&&d.r<d.b.soi*.55
   const circularity=Math.max(Math.abs(d.vr),Math.abs(d.tangential-d.ve))/Math.max(1,d.ve)
   const desired=coasting?smooth(d.alt,clear,clear+23000)*(1-smooth(circularity,.035,.086)):0
   hostOrbit.weight=mix(hostOrbit.weight,desired,cutView?1:1-Math.exp(-real*1.63))
   hostFraming=hostOrbit.weight
   if(hostFraming>0){
    const limb=orbitalLimb(d.base,d.r,d.b.atmos,single)
    const clearance=Math.asin(clamp(direction.dot(d.n),-1,1))+limb
    const visible=smooth(clearance,-.09,.127)*(1-smooth(clearance,.50,.84))
    // When the planet covers the host, follow the same orbital horizon.
    // Fade back toward the host as it rises so the bearing never snaps.
    const bearing=tangent(d.normal.clone().lerp(tangent(direction,d.n),visible),d.n)
     .applyAxisAngle(d.n,portrait?.119:.296)
    const elevation=(portrait?.108:.114)-limb
    const framed=orient(bearing.multiplyScalar(Math.cos(elevation)).addScaledVector(d.n,Math.sin(elevation)),d.n)
    framed.multiply(new Q().setFromAxisAngle(v(0,1),this.yaw))
     .multiply(new Q().setFromAxisAngle(v(1,0,0),this.pitch))
    base.slerp(framed,hostFraming)
   }
  }else if(hostOrbit)hostOrbit.weight=0
  // A paused descent keeps its exact follow lag, including halfway through
  // a pan. Pilot changes still rotate the frozen view immediately.
  if(frozen&&!base.equals(this.base))this.followPose.multiply(this.base.invert().multiply(base)).normalize()
  else this.followPose.slerp(base,cutView||lens||this.mode==='target'||this.first?1:follow)
  this.base.copy(base)
  cam.quaternion.copy(this.followPose)
  this.oldMode=this.mode
  const chase=!(this.first||this.mode==='target')
  if(chase&&s.vehicle!=='pl01'){
   const scale=Math.max(s.spec.length,s.spec.beam*1.06)/20
   const upright=landing||s.onGround||entry&&d.alt<2800
   const fit=portrait?upright?1.19:1.02:upright?1.1:!entry&&!remote?(d.id==='io'?.739:.80):.88
   distance*=scale*fit
   if(isDuneVehicle(s.vehicle)&&this.mode==='chase'&&upright){
    distance*=mix(s.vehicle==='ornithopter'?.65:.84,1,smooth(d.height,0,180))
   }
  }
  cam.near=lens?Math.max(.14,distance*.15):chase?Math.max(.12,.005*s.spec.length):.12
  cam.far=lens?Math.max(distance*4*this.zoom,230000):230000
  cam.fov=optical||(this.first?(portrait?90:67)*this.zoom:this.mode==='target'?clamp(this.scopeFov*this.zoom,f.gateTarget?.002:.012,80):overview&&portrait?clamp(2*Math.atan(.445/aspect)/RAD,68,106):this.fov+(portrait?6:0))
  const fwd=forward(cam.quaternion),sky=up(cam.quaternion)
  if(chase){
   const separation=s.vehicle==='eagle'&&s.descent&&s.primary===s.descent.world?1-smooth(f.time-s.descent.epoch,4,10):0
   if(separation)distance+=separation*(7.5+Math.max(0,d.height-3.5))
   const half=Math.tan(cam.fov*.5*RAD)
   if(hostFraming>0){
    const span=Math.max(s.spec.length,1.08*s.spec.beam)
    const orbitRange=span/(2*half*Math.min(2.2,aspect)*(portrait?mix(.466,.56,touchFraming()):.29))
    distance=mix(distance,orbitRange,hostFraming)
   }
   distance=Math.max(s.spec.length*.64,distance*this.zoom)
   cam.position.copy(fwd).multiplyScalar(-distance)
   if(hostFraming>0)cam.position.addScaledVector(right(cam.quaternion),distance*half*aspect*(portrait?.15:.31)*hostFraming)
   if(separation){
    cam.position.addScaledVector(d.n,-.41*separation*Math.max(0,d.height-3.5))
    // Let the departing stage pass beside the navball. This is a soft
    // follow move during the first few metres, without changing attitude.
    const blend=smooth(f.time-s.descent!.epoch,.16,2.1)*separation
    const radius=distance*Math.tan(cam.fov*.5*RAD)*blend
    const offset=portrait?.328:innerHeight<480?.39:.301
    cam.position.addScaledVector(right(cam.quaternion),-offset*Math.min(aspect,1.9)*radius)
    cam.position.addScaledVector(sky,-(portrait?.066:.032)*radius)
   }
   const rise=(portrait?.26:.17)*Math.tan(cam.fov*.5*RAD)
   const overlook=padView*(portrait?mix(-.009,.032,phoneRoom):mix(.052,.079,wideRoom))
   const lift=distance*(lens||seascape===1?rise:mix(portrait?-.02:innerHeight<600?-.047:-.029,rise,seascape)+overlook)
   if(lens||seascape>0)cam.position.addScaledVector(right(cam.quaternion),shift*distance)
   // Leave the rotating fuselage clear of the descent instruments on phones.
   if(portrait&&this.mode==='chase'&&(this.canopy>.001||entryRoom>0)){
    const clearance=7.5*clamp((450-innerWidth)/90)*clamp(this.canopy*2.2)
    const side=(entryRoom*.415+.29*shortScreen*smooth(this.canopy,0,.46))*distance*Math.tan(cam.fov*.5*RAD)*aspect
    cam.position.addScaledVector(right(cam.quaternion),-clearance*this.zoom-side)
   }
   if(portrait&&s.vehicle==='starship'&&entry&&this.mode==='chase'&&!s.onGround){
    // Leave room for the air-data panel at lower left during belly entry.
    const hot=smooth(d.height,800,8600)
    const margin=clamp((565-innerWidth)/210)
    cam.position.addScaledVector(right(cam.quaternion),-distance*Math.tan(cam.fov*.5*RAD)*aspect*(.13+.23*hot)*margin)
   }
   cam.position.addScaledVector(sky,mix(lift,distance*half*(portrait?hullLift():.22),hostFraming)+this.offset*this.zoom)
   if(this.orbitFrame&&this.mode==='orbit'){
    const shot=this.orbitFrame
    const narrow=clamp((1.1-aspect)/.65)
    const half=Math.tan(shot.fov*RAD*.5)*(1+.29*narrow)
    cam.fov=2*Math.atan(half)/RAD
    const scale=shot.scale*clamp(aspect,.37,1)
    const d=s.spec.length*this.zoom/(2*half*scale)
    const x=(2*shot.x-1)*(1-.4*narrow),y=(1-2*shot.y)+.07*narrow
    cam.position.copy(fwd).multiplyScalar(-d)
     .addScaledVector(right(cam.quaternion),-x*d*half*aspect)
     .addScaledVector(sky,-y*d*half)
   }
   if(local){
    const min=3-d.height-d.contact,p=cam.position.dot(d.n)
    if(p<min)cam.position.addScaledVector(d.n,min-p)
   }
   const range=cam.position.length()
   if(!lens&&!entry&&!moving&&!s.onGround&&d.height>Math.max(26000,range*2)&&!hasNearbyHardware(f)&&!nearDebris(f,cam.position)){
    exteriorDepth(cam,-cam.position.dot(fwd))
   }
  }else this.flightDeck(f)
  if(s.vehicle==='viper'&&f.viperLaunchProgress!==undefined&&!this.first){
   // A chase lens cannot sit outside the tube wall during launch.
   cam.near=.085;cam.position.set(.95,1.28,6.05).applyQuaternion(s.q)
   cam.quaternion.copy(s.q);cam.rotateY(.11);cam.rotateX(-.14);cam.fov=portrait?93:72
  }
  if(this.mode==='chase'&&!this.freeLook&&this.zoom===1)seleneCamera(cam,f)
  acquisitionCamera(this,f,dt)
  if(f.handover)handoverCamera(this,s,f.handover)
  else if(f.tender)tenderCamera(this,s,f.tender)
  if(entry&&s.load>1&&!s.destroyed&&!gentle&&(!f.paused||single)){
   const amp=Math.min(.021,Math.sqrt(s.load-1)*.0019)
   cam.rotateX(amp*(Math.sin(f.clock*53)+.6*Math.sin(f.clock*84)))
   cam.rotateZ(.6*amp*Math.cos(f.clock*43))
  }
  cam.updateMatrixWorld();cam.updateProjectionMatrix()
 }
}
