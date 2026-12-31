import type {Flight} from '../sim/flight'
import {hullAttitude,type Craft} from '../sim/ship'
import {B,type Ephemeris} from '../sim/world'
import {v,V,Q,Matrix4,G0,clamp,smooth,mix,TAU,cross} from '../sim/math'
import {hullDrag} from '../sim/imperial-hulls'
import {kiteDrive} from '../sim/kite-flight'
import {applyFoilLoad,foilForces} from '../sim/kite-lift'
import {instruments,type Instruments} from '../sim/telemetry'
import {isDuneVehicle,type DuneVehicle} from '../sim/vehicles'
import {districtFor,nearestDistrict,padX,type District,type DistrictId} from './districts'
import {stormWind,stormOpacity,stormShear} from './storm'
import {lightEpoch,type LocalLight} from './sun'
import {isImperial,worldOf} from './orbits'
import type {ImperiumId,ImperiumWorld} from './worlds'
import {VerniiLift,liftDuration,type LiftSave} from './lift'
import {terrainKey,padRadius,groundHeight} from './terrain'
import {FieldFrame,fieldSurfaceDry,chartBlendEnd,reliefEnd} from './field'
import {GroundNoise,huntLane,SandHunt,wormCountry} from './hunt'
import {portSurface} from '../expedition/surface/port-terrain'

const X=v(1),Y=v(0,1),Z=v(0,0,1)
const lift=new Q().setFromAxisAngle(X,Math.PI/2)
const wrap=(a:number)=>a-TAU*Math.round(a/TAU)
export function siteFrame(e:Ephemeris,id:ImperiumId){
 const {x,y,z}=e.axes(id),{s,c}=terrainKey(worldOf(id))
 const right=v().addScaledVector(y,s).addScaledVector(z,c)
 const back=v().addScaledVector(y,-c).addScaledVector(z,s)
 return new Q().setFromRotationMatrix(new Matrix4().makeBasis(right,x,back))
}
export function localPoint(p:V,frame:Q,r:number){
 const a=p.clone().applyQuaternion(frame.clone().invert())
 if(a.y<r*.6)return v(2*r,0,0)
 return v(a.x*r/a.y,a.length()-r,a.z*r/a.y)
}
export function siteEye(s:Craft,offset:V,frame:Q,r:number){
 const eye=offset.clone().add(s.p).applyQuaternion(frame.clone().invert())
 eye.y-=r
 return eye
}
export function defaultDuneShip(id:ImperiumId):DuneVehicle{
 return id==='ix'||id==='richese'||id==='tleilax'?'ixian':id==='caladan'||id==='giedi'||id==='salusa'?'lighter':'ornithopter'
}
// Local tangent flight. The suspensor controller requests acceleration in
// a rotating frame, then pays for gravity, inertia and braking with the
// craft's own thrust and mass budgets. It does not write a scripted path.
export class PortFlight {
 readonly world:ImperiumWorld
 readonly r:number
 p=v(0,1780,4640)
 u=v()
 q=new Q()
 frame=new Q()
 horizon=new Q()
 yaw=0
 pitch=0
 bank=0
 speed=0
 auto=false
 settling=false
 surfaceWarning=''
 moving=false
 elapsed=0
 stormClock=0
 readonly stormX:number
 readonly noise=new GroundNoise()
 hunt?:SandHunt
 private diameter=156
 get wormCountry(){return wormCountry(this.id)}
 get canHunt(){
  if(!this.wormCountry||!this.offPad||this.hunt||this.lift)return false
  if(this.remote)return true
  const {x,z}=this.p
  // Keep the landing deck, nearby masonry and the sheltered apron safe.
  return this.deckRange>210&&(this.heightAt?.(x,z)??-Infinity)<this.ground(x,z)+.3
 }
 makeNoise(strength=1){
  if(!this.canHunt||!this.noise.add(strength,this.elapsed))return false
  this.hold()
  this.hunt=new SandHunt(this.remote?0:this.p.x,this.remote?0:this.p.z,this.diameter,huntLane(this,this.diameter))
  return true
 }
 private thumped=-Infinity
 thumperSite?:DistrictId
 get thumperAge(){
  const age=this.elapsed-this.thumped
  return age>=0&&age<24?age:-1
 }
 startThumper(){
  if(!this.landed||this.offPad||this.id!=='arrakis'||this.thumperAge>=0)return false
  this.thumperSite=nearestDistrict(this.id,this.p.x).id
  this.thumped=this.elapsed
  return true
 }
 lift?:VerniiLift
 get depth(){return this.lift?.depth??0}
 useLift(){
  if(this.id!=='ix'||!this.landed||this.offPad)return false
  if(this.lift)return this.lift.ascend()
  this.hold()
  this.lift=new VerniiLift()
  return true
 }
 private liftTo=0
 landed=false
 touchdown=0
 engine=0
 wingShare=0
 caution=false
 heightAt?:(x:number,z:number)=>number
 panorama=false
 district:District
 readonly field:FieldFrame
 constructor(public readonly id:ImperiumId,public lighting:LocalLight='day',district:DistrictId='shield'){
  this.district=districtFor(id,district)
  this.stormX=this.p.x=this.district.x
  this.world=worldOf(id)
  if(lighting==='storm'&&this.world.biome!=='desert')this.lighting='day'
  this.r=this.world.radiusKm*1000
  this.field=new FieldFrame(this.r)
 }
 get remote(){return this.field.remote}
 get onChart(){return !this.remote&&Math.hypot(this.p.x,this.p.z)<=chartBlendEnd}
 get offPad(){return this.landed&&(this.remote||this.deckRange>padRadius)}
 private get deckRange(){return Math.hypot(padX(this.id,this.p.x),this.p.z)}
 get dust(){
  const {p}=this
  return !this.remote&&this.lighting==='storm'?stormOpacity(this.stormClock,this.stormX,p.x,p.y,p.z):0
 }
 get site(){return this.id==='arrakis'?this.district.name:this.world.site}
 get range(){return this.remote?this.field.home(this.p,this.district.x).range:Math.hypot(this.p.x-this.district.x,this.p.z)}
 get course(){
  const heading=this.remote?this.field.home(this.p,this.district.x).heading:Math.atan2(this.p.x-this.district.x,this.p.z)
  return wrap(heading-this.yaw)
 }
 transfer(key:DistrictId){
  const next=districtFor(this.id,key)
  if(this.hunt||this.id!=='arrakis'||next===this.district)return false
  this.district=next
  this.landed=false
  this.guide()
  return true
 }
 get status(){
  if(this.hunt)return this.hunt.phase
  if(this.lift)return this.lift.bottom?'Vernii':this.lift.ascending?'Ascending':'Descending'
  if(this.landed)return this.offPad?'Field landing':'Touchdown'
  if(this.surfaceWarning)return this.surfaceWarning
  if(this.settling)return Math.hypot(this.u.x,this.u.z)>2?'Braking':'Landing here'
  if(this.caution)return 'Terrain clearance'
  if(this.auto)return this.range>950?'Glide slope':this.range>100?'Braking':'Settling'
  if(!this.moving)return 'Approach fix'
  return this.speed<.001&&this.u.lengthSq()<1?'Hover':'Manual'
 }
 hold(){this.auto=this.settling=false;this.speed=0;this.liftTo=0;this.surfaceWarning=''}
 liftoff(){
  if(this.lift||this.hunt?.committed)return
  this.hold();this.moving=true
  this.liftTo=this.p.y+93
 }
 power(value:number){
  if(this.lift||this.hunt?.committed)return
  this.auto=this.settling=false;this.surfaceWarning='';this.speed=clamp(value)
  if(value>0)this.moving=true
 }
 guide(){
  if(this.landed)return
  this.hold();this.auto=this.moving=true
 }
 landHere(){
  if(this.landed||this.lift||this.world.gasGiant&&(this.remote||this.deckRange>padRadius))return false
  this.hold();this.auto=this.moving=this.settling=true
  return true
 }
 // The inertial velocity is the exact derivative of the gnomonic chart
 // and includes the surface's diurnal motion, including while parked.
 write(s:Craft,e:Ephemeris){
  this.diameter=s.vehicle==='lighter'?270:s.vehicle==='ixian'?191:156
  const {p,u,r}=this,b=B[this.id]
  const n=v(p.x,r,p.z),scale=(r+p.y-this.depth)/n.length()
  n.normalize()
  const t=v(u.x,0,u.z)
  const dv=t.addScaledVector(n,-t.dot(n)).multiplyScalar(scale).addScaledVector(n,u.y-(this.lift?.speed??0))
  this.frame.copy(siteFrame(e,this.id)).multiply(this.field.rotation)
  this.q.setFromAxisAngle(Y,this.yaw).multiply(new Q().setFromAxisAngle(X,this.pitch)).multiply(new Q().setFromAxisAngle(Z,this.bank))
  this.horizon.copy(this.frame).multiply(this.field.horizon(p))
  s.q.copy(this.horizon).multiply(this.q).multiply(lift).normalize()
  s.p.copy(n).multiplyScalar(r+p.y-this.depth).applyQuaternion(this.frame)
  s.u.copy(dv).applyQuaternion(this.frame).addScaledVector(cross(b.pole,s.p),b.spin)
  s.omega.setScalar(0)
  s.onGround=this.landed;s.gearDown=true;s.gear=1;s.control='hold'
  s.shield=0;s.shieldOpen=false
  s.throttle=this.speed;s.burn=this.engine
  s.heat=0
 }
 measure(f:Flight){
  f.d=instruments(f.s,f.e)
  if(this.landed){
   f.s.load=Math.max(0,(f.d.gravity-(this.lift?.acceleration??0))/G0)
   f.s.peakG=Math.max(f.s.peakG,f.s.load)
  }
  if(this.offPad){
   f.d.ground=this.p.y-f.d.contact
   f.d.height=0
  }else if(!this.remote&&this.deckRange>padRadius){
   f.d.ground=this.ground(this.p.x,this.p.z)
   f.d.height=f.d.alt-f.d.ground-f.d.contact
  }
  if(this.lift){
   f.d.ground=-this.depth
   f.d.surfaceRate=-this.lift.speed
   f.d.height=f.d.alt-f.d.ground-f.d.contact
  }
 }
 ground(x:number,z:number){
  if(this.remote)return this.field.height(this.world,x,z)
  if(padX(this.id,x)**2+z*z<=padRadius*padRadius)return 0
  const radius=Math.hypot(x,z)
  if(radius>=reliefEnd)return groundHeight(x,z,this.world)
  const y=portSurface(this,x,z)
  return radius<=chartBlendEnd?y:mix(y,groundHeight(x,z,this.world),smooth(radius,chartBlendEnd,reliefEnd))
 }
 private elevation(x:number,z:number){
  return Math.max(this.ground(x,z),this.heightAt?.(x,z)??-Infinity)
 }
 private probe(x:number,z:number,beam:number){
  const h0=this.elevation(x,z)
  if(!this.remote&&(!this.heightAt||Math.abs(padX(this.id,x))>2190||z>1690||z< -2680))return h0
  let h=h0
  for(let i=0;i<8;i++){
   const a=i*Math.PI*.25
   h=Math.max(h,this.elevation(x+Math.sin(a)*beam,z+Math.cos(a)*beam))
  }
  return h
 }
 // Check both the full wing envelope and the actual extended skid
 // positions. A clear centre is insufficient beside a wall or a river.
 private inspectGround(s:Craft,beam:number){
  const {p,world,yaw}=this
  const centre=this.ground(p.x,p.z)
  if(!this.remote&&this.deckRange<padRadius+beam+2)return {warning:'Pad edge',level:centre}
  const cargo=s.vehicle==='lighter',kite=s.vehicle==='ornithopter'
  const halfWidth=cargo?33.7:kite?2.48:10.8
  const halfLength=cargo?25.807:kite?3.1044:7.935
  const sin=Math.sin(yaw),cos=Math.cos(yaw)
  let warning='',high=centre,low=centre
  const sample=(x:number,z:number,foot:boolean)=>{
   const y=this.ground(x,z)
   if(!fieldSurfaceDry(world,x,z,y,this.remote))warning=world.gasGiant?'Platform only':'Over water'
   else if(!this.remote&&(this.heightAt?.(x,z)??-Infinity)>y+.16)warning='Obstructed'
   else if(!warning&&y>centre+s.spec.gearHeight*.46)warning='Uneven ground'
   if(foot){high=Math.max(high,y);low=Math.min(low,y)}
  }
  sample(p.x,p.z,true)
  for(let i=0;i<16;i++){
   const a=i*TAU/16
   sample(p.x+(beam+1)*Math.cos(a),p.z+(beam+1)*Math.sin(a),false)
  }
  for(const x of [-halfWidth,halfWidth])for(const z of [-halfLength,0,halfLength]){
   sample(p.x+x*cos+z*sin,p.z+z*cos-x*sin,true)
  }
  if(!warning&&high-low>s.spec.gearHeight*.18)warning='Uneven ground'
  return {warning,level:high}
 }
 private integrate(s:Craft,axes:V,rcs:V,dt:number,d:Instruments){
  if(this.lighting==='storm'&&this.moving)this.stormClock+=dt
  if(this.hunt?.committed)return
  const manual=Math.max(axes.lengthSq(),rcs.lengthSq())>.0004
  if(manual){this.liftTo=0;this.auto=this.settling=false;this.moving=true}
  this.surfaceWarning=''
  if(!this.moving)return
  if(this.landed){
   if(!this.liftTo&&this.speed<=0&&rcs.y<=0&&axes.x<=0){s.load=this.engine=0;return}
   this.landed=false
  }
  const {p,u,range}=this
  const spec=s.spec,base=spec.gearHeight
  const stick=clamp(axes.y+.41*axes.z,-1,1)
  const yawRate=s.vehicle==='lighter'?.46:s.vehicle==='ixian'?.63:.94
  const arrival=this.auto&&!this.settling
  const turn=arrival?clamp(this.course*1.67,-yawRate,yawRate):stick*yawRate
  if(!arrival||range>10)this.yaw=wrap(this.yaw+turn*dt)
  const slow=1-smooth(range,14,820)
  const approach=clamp(range*.66,0,Math.min(224,Math.sqrt(19*range)))
  const forward=this.speed*230-rcs.z*93,side=rcs.x*84
  const a=Math.sin(this.yaw),b=Math.cos(this.yaw)
  const near=arrival&&!this.remote,heading=arrival&&this.remote?this.field.home(p,this.district.x).heading:this.yaw
  let dx=near?-(p.x-this.district.x)/Math.max(range,.1)*approach:arrival?-Math.sin(heading)*approach:-a*forward+b*side
  let dz=near?-p.z/Math.max(range,.1)*approach:arrival?-Math.cos(heading)*approach:-b*forward-a*side
  // Probe the forward velocity vector, including the edges of the wings.
  // The glide corridor has a clear centre. Offset arrivals can return
  // over the roofs before crossing the inner apron.
  const scan=Math.max(spec.length*.54,spec.beam*.5)
  let h=this.probe(p.x,p.z,scan)
  const horiz=Math.hypot(u.x,u.z)
  const onPad=!this.remote&&(arrival?range:this.deckRange)<padRadius-scan-2
  const landing=this.auto||!this.speed&&axes.x+rcs.y<-.01
  const field=!arrival&&!onPad&&landing&&horiz<1.6&&p.y-base-h<78?this.inspectGround(s,scan):undefined
  if(field){
   this.surfaceWarning=field.warning
   if(!field.warning)h=field.level
  }
  const padSafe=onPad&&horiz<4||!!field&&!field.warning
  const desiredY=arrival?Math.min(1950,.371*range)+base:base
  let vy=arrival?clamp((desiredY-p.y)*1.48-.34*approach,-93,86):
   this.settling?(horiz<2?-68:0):clamp(axes.x+rcs.y,-1,1)*90
  if(this.liftTo){
   vy=clamp((this.liftTo-p.y)*.65,0,26)
   if(p.y>this.liftTo-.33)this.liftTo=0
  }
  // On final, the aircraft decelerates to rest at the pad. Seeing a
  // tower hundreds of metres *behind* the pad must not trigger a new
  // climb. Always include the physical stopping distance if arriving
  // too fast, and keep the full look-ahead for turns and manual flight.
  const inbound=horiz<4||(p.x-this.district.x)*u.x+p.z*u.z<-.96*range*horiz
  const stop=near&&inbound?Math.max(range,horiz*horiz/32+.28*horiz+2):Infinity
  const floor=base+h
  let clearance=padSafe&&landing?0:Math.min(32,3+Math.max(horiz*.18,scan*.25))
  if(!padSafe&&this.world.gasGiant)clearance=Math.max(clearance,1-h)
  if(!padSafe&&horiz>2){
   const lead=Math.min(11,1.3+horiz*.043,stop/horiz)
   for(let j=1;j<=6;j++){
    const t=j*lead/6
    const front=this.probe(p.x+u.x*t,p.z+u.z*t,scan*.7)
    const target=(front+base+Math.min(clearance+8,28)-p.y)/Math.max(t,.4)
    vy=Math.max(vy,Math.min(87,target))
   }
  }
  // Look through a complete braking arc before accelerating, even from
  // rest. A near-vertical façade cannot be climbed by a point probe once
  // the nose has reached it. Sample the full span on the way to the roof.
  let limiting=false
  const requested=Math.hypot(dx,dz)
  if(this.heightAt&&!padSafe&&(horiz>1||requested>1)&&p.y<2420){
   const vx=horiz>4?u.x/horiz:dx/Math.max(requested,.01)
   const vz=horiz>4?u.z/horiz:dz/Math.max(requested,.01)
   const path=Math.min(stop,3260,Math.max(horiz*horiz/25+240,Math.min(830,requested*4)+horiz*5))
   const debt=Math.min(0,u.y)**2/23
   let limit=requested
   const gap=scan+2
   for(let j=gap;j<path+gap;j+=j<320?10:21){
    const x=p.x+vx*j,z=p.z+vz*j
    let top=this.heightAt(x,z)
    for(const wing of [-.86,-.46,.46,.86]){
     top=Math.max(top,this.heightAt(x-vz*wing*scan,z+vx*wing*scan))
    }
    top=Math.max(top,this.ground(x,z))
    const climb=top+base+Math.max(clearance,scan*.39+5)-p.y
    if(climb+debt<=0)continue
    const dist=Math.max(0,j-gap)
    const eta=Math.max(.44,2*dist/Math.max(.1,Math.sqrt(horiz*horiz+40*dist)+horiz))
    vy=Math.max(vy,clamp((climb+debt)/eta*1.35,-93,87))
    // Preserve braking margin for a turn or an updraft. Small ripples
    // under the pad can be cleared with lift alone.
    if(climb+debt>5&&top>h+3){
     limit=Math.min(limit,Math.sqrt(26*Math.max(0,dist-4-.22*horiz)))
    }
   }
   if(limit<requested){
    dx*=limit/requested;dz*=limit/requested
    limiting=limit<Math.max(14,horiz+4)
   }
  }
  const room=p.y-floor-clearance
  const sink=room<0?Math.min(83,-room*1.5):-Math.min(Math.sqrt(room*15),room*(padSafe?.56:1.14)+.26)
  this.caution=limiting||!padSafe&&vy<sink-.5&&room<45
  vy=Math.max(vy,sink)
  const damp=mix(1.7,3.8,slow)
  const thrust=v((dx-u.x)*damp,(vy-u.y)*(padSafe?3.7:2.12),(dz-u.z)*damp)
  // Limit commanded lateral acceleration before gravity compensation.
  const lateral=Math.hypot(thrust.x,thrust.z),maxSide=this.auto?20:21
  if(lateral>maxSide){thrust.x*=maxSide/lateral;thrust.z*=maxSide/lateral}
  const g=this.world.gravity*G0*(this.r/(this.r+p.y))**2
  thrust.y=clamp(thrust.y,-15,17)+g
  const wind=d.east.clone().applyQuaternion(this.frame.clone().invert()).multiplyScalar(d.wind)
  if(!this.remote&&this.lighting==='storm'){
   const gust=stormWind(this.stormClock,this.stormX,p.x,p.y,p.z)
   wind.z+=gust
   wind.x+=gust*(-stormShear+.136*Math.sin(.82*this.stormClock))
   wind.y+=gust*.12*Math.cos(this.stormClock*.71)
  }
  const flow=u.clone().sub(wind)
  const drag=isDuneVehicle(s.vehicle)?hullDrag(s.vehicle,this.q,flow,d.air.density,d.air.sound,s.mass):v()
  thrust.sub(drag)
  if(s.vehicle==='ornithopter'){
   const motion=kiteDrive(s,d,this.bank)
   const forces=foilForces(s.mass,d.air.density,flow,this.q,motion,thrust.y)
   const turn=this.auto||this.caution?0:.46*smooth(horiz,9,47)*smooth(p.y-floor,30,90)
   this.wingShare=applyFoilLoad(s,thrust,forces,dt,turn)
  }else{
   const impulse=s.impulseFor(thrust.length(),dt)
   thrust.setLength(impulse/dt)
  }
  thrust.add(drag)
  this.engine=s.burn
  s.load=thrust.length()/G0;s.peakG=Math.max(s.peakG,s.load)
  thrust.y-=g
  const beforeX=p.x,beforeZ=p.z
  p.addScaledVector(u,dt).addScaledVector(thrust,dt*dt*.5)
  u.addScaledVector(thrust,dt)
  // A command reversal can uncover a narrow parapet between samples.
  // Stop at the last clear position. Never snap up to the top of a wall.
  if((this.heightAt||this.remote)&&s.prop&&p.y<2420&&!padSafe&&this.probe(p.x,p.z,scan)>Math.max(h+.4,p.y-base-.5)){
   p.x=beforeX;p.z=beforeZ
   u.x=0;u.z=0;this.caution=true
  }
  const rotate=1-Math.exp(-dt*3.1)
  this.bank=mix(this.bank,clamp(turn*.61+axes.z*.3,-.67,.67)*smooth(p.y-floor,1.9,42),rotate)
  this.pitch=mix(this.pitch,clamp(u.y*.0026-.003*(thrust.x*-a-thrust.z*b),-.29,.29)*smooth(p.y-floor,1,18),rotate)
  if(p.y<=floor+.012&&u.y<=0){
   if(padSafe&&Math.abs(u.y)<4){
    this.touchdown=-u.y
    p.y=onPad?base:floor
    if(!this.remote)this.district=nearestDistrict(this.id,p.x)
    u.setScalar(0);this.landed=true;this.hold()
    this.pitch=this.bank=this.wingShare=this.engine=s.load=0
   }else if(!s.prop){
    s.destroyed='Suspensor reserve exhausted';this.hold()
   }else{
    // Proximity interlock. Cancel motion into an obstacle, preserving
    // the up command so pilots can clear it rather than getting stuck.
    p.y=floor+.012;u.set(0,Math.max(1.3,u.y),0)
    this.caution=true
   }
  }
 }
 advance(f:Flight,dt:number){
  const {s,e}=f,was=this.landed,attack=this.hunt
  if(this.lift){
   const ride=this.lift,driving=ride.moving
   ride.step(dt)
   if(driving&&!ride.moving){
    this.lift=ride.top?undefined:ride
    f.note(ride.top?'Vernii · Surface locks engaged':'Vernii · Machine works · 960 m below the surface','good')
   }
  }else for(let remaining=dt;remaining>1e-8&&!s.destroyed;){
   const h=Math.min(1/45,remaining)
   this.integrate(s,f.axes,f.translation,h,f.d);remaining-=h
  }
  this.elapsed+=dt
  if(!this.landed){
   if(attack){
    this.hunt=undefined
    f.note('Clear of the sand · Contact lost','good')
   }
   this.noise.reset()
  }else if(attack)attack.age+=dt
  else this.noise.quiet(this.elapsed,dt)
  // Transport the local axes only. Velocity, time, fuel and manual
  // controls continue through the edge of the city and along the globe.
  const remote=this.remote
  this.yaw=this.field.recenter(this.p,this.u,this.yaw)
  if(remote!==this.remote)this.heightAt=undefined
  e.at(e.time+dt)
  this.write(s,e);this.measure(f)
  if(this.landed&&!was){
   if(this.id==='arrakis')f.arrakisSite=this.district.id
   if(this.canHunt&&this.touchdown>2.1&&this.makeNoise())f.note('Hard touchdown · Wormsign','warn')
   else f.note((this.offPad?this.world.name:this.site)+' · Touchdown','good')
  }
  if(this.p.y>12600){
   leavePort(f);f.note('Clear of port · Inertial flight')
  }
 }
}
// A free-flight pilot may re-engage suspensors without resetting the
// ship. Leave orbital speed, guided crossings and unsafe dives alone.
export function canEngageLocal(f:Flight){
 const {s,d}=f
 const descent=Math.max(0,-d.vr)
 return !f.port&&isImperial(s.primary)&&isDuneVehicle(s.vehicle)&&!s.deep&&!s.destroyed&&
  !f.jump&&!f.plunge&&!f.tesseract&&!f.liners.pilot&&!f.carrier&&!s.station&&!s.rescue&&!s.sortie&&
  d.alt<11500&&d.horizontal<315&&Math.abs(d.vr)<170&&s.prop>0&&
  (s.onGround||d.height>=Math.max(0,descent*descent/24-.1))
}
export function engageLocal(f:Flight){
 const id=f.s.primary
 if(!isImperial(id)||!canEngageLocal(f))return false
 f.cancel(true)
 return acquire(f,id,f.s.onGround?'parked':'manual')
}
type Squall={at:number,origin:DistrictId}
export function capturePort(f:Flight,id:ImperiumId,parked=false,squall?:Squall,ride?:LiftSave){
 return acquire(f,id,parked?'parked':'guided',squall,ride)
}
// Inverse of PortFlight.write. Inherit the position, momentum and fuel of
// the arriving craft, including the radial component of its chart velocity.
function acquire(f:Flight,id:ImperiumId,mode:'parked'|'manual'|'guided',squall?:Squall,ride?:LiftSave){
 const parked=mode==='parked'
 const {s,d}=f,port=new PortFlight(id,squall?'storm':'day',squall?.origin)
 if(squall&&port.lighting==='storm')port.stormClock=squall.at
 port.frame.copy(siteFrame(f.e,id))
 port.field.locate(s.p.clone().normalize().applyQuaternion(port.frame.clone().invert()))
 port.frame.multiply(port.field.rotation)
 const inv=port.frame.clone().invert()
 const P=s.p.clone().applyQuaternion(inv),V=d.rel.clone().applyQuaternion(inv)
 port.p.copy(localPoint(s.p,port.frame,port.r))
 if(ride&&id==='ix'&&parked){
  port.lift=VerniiLift.from(ride)
  port.p.y+=port.depth
  if(port.remote||Math.abs(port.p.y-s.spec.gearHeight)>.025||
   port.range>padRadius-Math.max(s.spec.length*.54,s.spec.beam*.5)-1)return false
 }
 port.district=port.remote?districtFor(id,f.arrakisSite):nearestDistrict(id,port.p.x)
 if(parked&&!ride&&(port.remote||port.range>padRadius)){
  if(Math.abs(d.height)>1600||!fieldSurfaceDry(port.world,port.p.x,port.p.z,port.p.y-s.spec.gearHeight,port.remote))return false
 }
 if(id==='arrakis')f.arrakisSite=port.district.id
 port.u.set((V.x-V.y*P.x/P.y)*port.r/P.y,d.vr,(V.z-V.y*P.z/P.y)*port.r/P.y)
 port.engine=s.burn;port.moving=true;port.landed=parked
 if(mode==='guided')port.guide()
 else{
  if(parked)port.u.setScalar(0)
  const nose=Z.clone().negate().applyQuaternion(hullAttitude(s)).applyQuaternion(inv).applyQuaternion(port.field.horizon(port.p).invert())
  port.yaw=Math.hypot(nose.x,nose.z)>.001?Math.atan2(-nose.x,-nose.z):Math.atan2(-V.x,-V.z)
 }
 f.port=port
 port.write(s,f.e);port.measure(f)
 return true
}
export function leavePort(f:Flight){
 if(!f.port||f.port.lift||f.port.hunt?.committed)return
 f.port=undefined;f.s.throttle=f.s.burn=0
 f.s.control='hold';f.axes.setScalar(0);f.translation.setScalar(0)
 f.s.gearDown=f.s.onGround||f.d.height<100
 f.setTimeAuto()
}
// A replay begins on open sand with the same noise, controls and escape
// window as an ordinary field landing. The scene is never pre-rendered.
export function stageWormsign(f:Flight,vehicle:DuneVehicle='ornithopter',light:LocalLight='day',call=true){
 if(!stagePort(f,'arrakis',vehicle,light))return false
 const p=f.port!
 p.p.set(-203,0,1499)
 p.p.y=p.ground(p.p.x,p.p.z)+f.s.spec.gearHeight
 p.yaw=-1.24
 p.landed=p.moving=true
 p.write(f.s,f.e)
 p.measure(f)
 return !call||p.makeNoise()
}
// A shared link can start in a parked freight cradle. It uses the same
// state and motion as pressing the lift button after a manual touchdown.
export function stageVernii(f:Flight,vehicle:DuneVehicle='ixian',city=false,light:LocalLight='day'){
 if(!stagePort(f,'ix',vehicle,light))return false
 const p=f.port!
 p.p.set(0,f.s.spec.gearHeight,0)
 p.landed=p.moving=true
 p.useLift()
 if(city)p.lift!.step(liftDuration)
 p.write(f.s,f.e)
 p.measure(f)
 return true
}
export function stagePort(f:Flight,id:ImperiumId,vehicle:DuneVehicle=defaultDuneShip(id),light:LocalLight='day',district:DistrictId='shield'){
 const links=f.liners.links
 if(!isDuneVehicle(vehicle))return false
 f.reset(id,vehicle,lightEpoch(id,light))
 f.liners.links=links
 const port=f.port=new PortFlight(id,light,district)
 f.arrakisSite=port.district.id
 port.write(f.s,f.e)
 f.target=id;f.d=instruments(f.s,f.e);f.actualRate=1
 return true
}
