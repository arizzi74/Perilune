import {ablationRate,atmosphere,heatFlux,thermal} from '../../sim/atmosphere'
import {elements} from '../../sim/orbit'
import {B,circular,Ephemeris,radius} from '../../sim/world'
import {clamp,cross,forward,G0,LIGHT,mix,orient,Q,RAD,smooth,v,V} from '../../sim/math'
import {vehicles} from '../../sim/vehicles'
import type {BoosterState,LaunchState} from './contract'
import type {Relaunch} from './relaunch'

// Educational game model. Published stage capacities and nominal thrust
// (https://www.spacex.com/vehicles/starship?lv=true) with a 71 m booster
// envelope (FAA baseline https://www.faa.gov/media/94346, Table 2).
// The inert mass, efficiency, drag and guidance are simulation estimates.
const earth=B.earth,ship=vehicles.starship
export const superHeavy={length:71,dry:250000,propellant:3650000,thrust:8240*1000*G0}
// Fictional enlarged nose fairing, payload cradle and release hardware.
// The PL-01 carries its own full propellant load throughout ascent.
export const adapter=5800
export const cargoMass=vehicles.pl01.dry+vehicles.pl01.propellant+adapter
export const fairingRadius=6.4
const stack=superHeavy.length+ship.length,spacing=stack/2
const launchLat=26*RAD,launchLon=-97.15*RAD
const mount=25,vertical=Math.PI/2,hotDuration=2.4,hotReserve=255000
const target=300000
const shipJet=ship.isp*G0

function flightData(p:V,u:V){
 const r=p.length(),n=p.clone().divideScalar(r),vr=u.dot(n)
 const pro=u.clone().addScaledVector(n,-vr),vt=pro.length()
 if(vt<.001)pro.crossVectors(earth.pole,n)
 pro.normalize()
 const alt=r-radius(earth,n),air=atmosphere('earth',alt)
 const flow=u.clone().addScaledVector(cross(earth.pole,p),-earth.spin)
 const airspeed=flow.length(),mach=air.sound>0?airspeed/air.sound:0
 return {n,r,vr,vt,pro,alt,air,flow,airspeed,mach,pressure:.5*air.density*airspeed**2}
}
type Data=ReturnType<typeof flightData>

// Projected nose and broadside drag in air rotating with the Earth.
// The coefficients blend through Mach 1. No wind or aeroelasticity.
function drag(d:Data,dir:V,length:number,mass:number,cargo=false){
 if(d.pressure<=0)return v()
 const nose=clamp(dir.dot(d.flow)/d.airspeed,-1,1)
 const rise=smooth(d.mach,.65,1.3),fall=smooth(d.mach,1.3,4)
 const end=(nose<0?.85:.28)+.22*rise-.12*fall
 const side=1.1+.3*rise-.14*fall
 const front=cargo?fairingRadius:ship.beam/2
 const broadside=ship.beam*length+(cargo?(2*fairingRadius-ship.beam)*25:0)
 const area=end*Math.PI*front**2*Math.abs(nose)+side*broadside*(1-nose*nose)
 return d.flow.clone().multiplyScalar(-d.pressure*area/(mass*d.airspeed))
}

export class LaunchPhysics implements LaunchState{
 readonly e=new Ephemeris()
 time=-10
 stage:LaunchState['stage']='countdown'
 readonly p=v()
 readonly u=v()
 readonly q=new Q()
 prop:number=ship.propellant
 throttle=0
 readonly pad=v()
 readonly up=v()
 readonly east=v()
 readonly south=v()
 readonly booster:BoosterState={p:v(),u:v(),q:new Q(),alt:0,prop:superHeavy.propellant,throttle:0}
 separated=false
 alt=0
 pitch=vertical
 airspeed=0
 mach=0
 dynamicPressure=0
 load=1
 requestedPitch=vertical
 requestedThrottle=1
 auto=true
 error=''
 hotAt=NaN
 separatedAt=NaN
 peakQ=0
 peakLoad=1
 peakHeat=0
 ablation=0
 skin=290
 impulse=0
 clockLag=0
 // This callback sees the live substep. Clone any vectors the renderer retains.
 onTrail?:(state:LaunchPhysics)=>void
 // Unlike onTrail, this includes countdown, engine cuts and terminal steps.
 onSubstep?:(state:LaunchPhysics)=>void
 private coastAt=NaN
 private manual=false
 private tumble=v()
 private data:Data
 constructor(readonly epoch=0,readonly recovery?:Relaunch){
  if(!Number.isFinite(epoch)||epoch<0)throw new RangeError('Invalid launch epoch.')
  if(recovery){
   if(recovery.seed.time!==epoch)throw new RangeError('Invalid recovery epoch.')
   this.e.restore(recovery.seed)
  }else{
   for(let t=86400;t<epoch;t+=86400)this.e.at(t)
   this.e.at(epoch)
  }
  this.site()
  this.onMount()
  this.data=flightData(this.p,this.u)
  this.readings()
 }
 private site(){
  const {x,y,z}=this.e.axes('earth')
  this.up.copy(x).multiplyScalar(Math.cos(launchLat)*Math.cos(launchLon))
   .addScaledVector(y,Math.sin(launchLat)).addScaledVector(z,Math.cos(launchLat)*Math.sin(launchLon)).normalize()
  this.east.crossVectors(earth.pole,this.up).normalize()
  this.south.crossVectors(this.east,this.up)
  this.pad.copy(this.up).multiplyScalar(radius(earth,this.up))
 }
 private onMount(){
  const b=this.booster
  this.p.copy(this.pad).addScaledVector(this.up,mount+superHeavy.length+ship.length/2)
  this.u.crossVectors(earth.pole,this.p).multiplyScalar(earth.spin)
  this.q.copy(orient(this.up,this.east.clone().negate()))
  b.p.copy(this.p).addScaledVector(this.up,-spacing)
  b.u.crossVectors(earth.pole,b.p).multiplyScalar(earth.spin)
  b.q.copy(this.q)
 }
 private readings(){
  const d=this.data,b=this.booster
  this.alt=d.alt;this.airspeed=d.airspeed;this.mach=d.alt<earth.atmos?d.mach:0;this.dynamicPressure=d.pressure
  this.peakQ=Math.max(this.peakQ,d.pressure)
  this.peakLoad=Math.max(this.peakLoad,this.load)
  b.alt=Math.max(0,b.p.length()-radius(earth,b.p.clone().normalize()))
 }
 // Keep the integrator's private history together. Rebuild the site and
 // aerodynamic cache from the restored clock, position and velocity.
 static readonly historySize=6
 writeHistory(a:Float64Array,i:number){
  a[i]=this.e.time;a[i+1]=this.coastAt;a[i+2]=+this.manual
  this.tumble.toArray(a,i+3)
 }
 restoreHistory(a:Float64Array,i:number){
  this.e.at(a[i]);this.coastAt=a[i+1];this.manual=!!a[i+2]
  this.tumble.fromArray(a,i+3)
  this.site()
  this.data=flightData(this.p,this.u)
 }
 private fail(reason:string){
  this.error=reason;this.stage='failed'
  this.throttle=this.booster.throttle=0
 }
 get payload(){return this.recovery?.vehicle==='pl01'?cargoMass:0}
 get mass(){
  return ship.dry+this.payload+this.prop+(this.separated?0:superHeavy.dry+this.booster.prop)
 }
 private guide(d:Data){
  if(this.stage==='countdown'){
   this.requestedPitch=vertical;this.requestedThrottle=1
  }else if(!this.separated){
   // A gentle altitude-dependent turn for the simulator. Reduce power
   // through the dense-air load peak, then restore full thrust.
   this.requestedPitch=(40+50*Math.exp(-Math.max(0,d.alt-500)/26000))*RAD
   this.requestedThrottle=1-.28*smooth(d.pressure,25000,43000)
  }else if(this.stage==='upper'){
   const speed=circular(earth,d.r)-d.vt
   const power=Math.min(ship.thrust/this.mass,ship.accelLimit)
   // Follow a smooth rise toward the orbital shelf, progressively
   // spending more of the available acceleration horizontally.
   const rise=Math.sqrt(9*Math.max(0,target-d.alt))
   const support=earth.mu/(d.r*d.r)-d.vt*d.vt/d.r
   this.requestedPitch=Math.asin(clamp((support-4.5+(rise-d.vr)/95)/power,-.6,.89))
   this.requestedThrottle=1
   if(speed<175&&d.alt>170000){
    this.stage='coast';this.coastAt=this.time
    this.requestedPitch=this.requestedThrottle=0
   }
  }else if(this.stage==='coast'){
   this.requestedPitch=this.requestedThrottle=0
   if(d.vr<1||this.time-this.coastAt>360)this.stage='insertion'
  }else if(this.stage==='insertion'){
   const speed=circular(earth,d.r)-d.vt
   const support=earth.mu/(d.r*d.r)-d.vt*d.vt/d.r
   const along=clamp(speed*.8,0,14),radial=clamp(support-.48*d.vr,-12,12)
   this.requestedPitch=Math.atan2(radial,along)
   this.requestedThrottle=Math.min(1,this.mass*Math.hypot(along,radial)/ship.thrust)
  }
 }
 advance(seconds:number){
  if(!Number.isFinite(seconds)||seconds<=0)return
  const end=this.time+seconds
  while(end-this.time>1e-10&&this.stage!=='orbit'&&this.stage!=='failed'){
   const dt=Math.min(.05,end-this.time,this.time<0?-this.time:Infinity,
    this.stage==='hot'?Math.max(1e-8,hotDuration-this.time+this.hotAt):Infinity)
   this.step(dt)
   this.onSubstep?.(this)
  }
 }
 private step(dt:number){
  const b=this.booster,d=this.data,now=this.time,mid=now+dt*.5
  if(this.stage==='booster'&&b.prop<=hotReserve+.001){this.stage='hot';this.hotAt=now}
  // A manual engine cut need not be the planned coast. When the pilot
  // gives the flight back early, resume the climb from the current state.
  if(this.separated&&(!this.auto||this.manual)){
   const climbing=circular(earth,d.r)-d.vt>250
   if(!this.auto&&this.requestedThrottle<=0&&this.stage!=='coast'){
    this.stage='coast';this.coastAt=now
   }else if(!this.auto&&this.requestedThrottle>0)this.stage=climbing?'upper':'insertion'
   else if(this.auto&&climbing)this.stage='upper'
  }
  this.manual=!this.auto
  if(this.auto)this.guide(d)
  if(!Number.isFinite(this.requestedPitch+this.requestedThrottle))return this.fail('Invalid control input.')
  const command=clamp(this.requestedThrottle),hot=this.stage==='hot'
  const ramp=mid-this.hotAt
  b.throttle=this.separated?0:hot?
   mix(command,Math.min(command,3/33),smooth(ramp,0,.8))*(1-smooth(ramp,1.8,hotDuration)):
   command*smooth(mid,-2,-.15)
  this.throttle=this.separated?command:hot?command*smooth(ramp,.85,2.15):0
  this.throttle=Math.min(this.throttle,ship.accelLimit*this.mass/ship.thrust)
  const m0=this.mass,boostJet=G0*mix(327,345,1-clamp(d.air.pressure/101325))
  // Split a frame at the fuel threshold so high time scales cannot
  // change how much the booster retains when staging starts.
  if(this.stage==='booster'&&b.throttle>0)dt=Math.min(dt,(b.prop-hotReserve)*boostJet/(b.throttle*superHeavy.thrust))
  const boostUse=Math.min(b.prop,b.throttle*dt*superHeavy.thrust/boostJet)
  const use=Math.min(this.prop,this.throttle*dt*ship.thrust/shipJet)
  b.prop-=boostUse;this.prop-=use
  const impulse=boostUse*boostJet+use*shipJet
  const thrust=impulse>0?-Math.log1p(-(boostUse+use)/m0)*impulse/((boostUse+use)*dt):0
  const next=now+dt
  if(this.stage==='countdown'){
   this.time=next>-1e-9?0:next;this.e.at(this.epoch+10+this.time)
   this.site();this.onMount()
   if(!this.time){
    if(thrust<earth.mu/this.p.lengthSq())return this.fail('Too little thrust to lift off.')
    this.stage='booster';this.load=thrust/G0
   }
  }else{
   const rate=(!this.separated?2:this.auto&&this.stage==='upper'?.75:9)*RAD
   const goal=!this.separated&&d.alt<mount+stack+80?vertical:clamp(this.requestedPitch,-vertical,vertical)
   this.pitch+=clamp(goal-this.pitch,-rate*dt,rate*dt)
   const sn=Math.sin(this.pitch),cs=Math.cos(this.pitch)
   const dir=d.pro.clone().multiplyScalar(cs).addScaledVector(d.n,sn)
   const up=d.n.clone().multiplyScalar(cs).addScaledVector(d.pro,-sn)
   const before=forward(this.q)
   this.q.copy(orient(dir,up))
   const acc=drag(d,dir,this.separated?ship.length:stack,m0,!!this.payload).addScaledVector(dir,thrust)
   this.load=acc.length()/G0
   const heat=heatFlux('earth',d.air.density,d.airspeed,4.5)
   this.skin=thermal(dt,this.skin,heat,d.air.temperature,d.air.density,d.airspeed)
   this.peakHeat=Math.max(this.peakHeat,heat)
   this.ablation+=dt*ablationRate(false,heat)
   this.impulse+=thrust*dt
   // Same local Earth clock as ordinary Flight. Start both clocks at release.
   const clockRate=Math.sqrt(clamp(1-(2*earth.mu/d.r+this.u.lengthSq())/LIGHT**2))
   this.clockLag+=dt*(1-clockRate)
   const falling=this.separated&&b.alt>0
   let extra:V|undefined
   if(falling){
    const air=flightData(b.p,b.u)
    extra=drag(air,forward(b.q),superHeavy.length,superHeavy.dry+b.prop)
    b.u.addScaledVector(this.e.gravity('earth',b.p,b.u).add(extra),dt/2)
    b.p.addScaledVector(b.u,dt)
    b.q.premultiply(new Q().setFromAxisAngle(this.tumble,1.4*RAD*dt))
   }
   this.u.addScaledVector(this.e.gravity('earth',this.p,this.u).add(acc),dt/2)
   this.p.addScaledVector(this.u,dt)
   this.time=next;this.e.at(this.epoch+10+next);this.site()
   this.u.addScaledVector(this.e.gravity('earth',this.p,this.u).add(acc),dt/2)
   if(falling&&extra)b.u.addScaledVector(this.e.gravity('earth',b.p,b.u).add(extra),dt/2)
   else if(!this.separated){
    b.p.copy(this.p).addScaledVector(dir,-spacing)
    b.u.copy(this.u).addScaledVector(dir.clone().sub(before),-spacing/dt)
    b.q.copy(this.q)
    if(hot&&next-this.hotAt>=hotDuration-1e-8){
     if(!this.throttle){
      this.data=flightData(this.p,this.u);this.readings()
      return this.fail('Upper-stage engines were off at separation.')
     }
     this.separated=true;this.separatedAt=next;this.stage='upper';b.throttle=0
     this.tumble.crossVectors(dir,up).normalize()
    }
   }
  }
  this.data=flightData(this.p,this.u)
  this.readings()
  if(this.stage==='countdown')return
  const a=this.data
  const depth=ship.length/2*Math.abs(Math.sin(this.pitch))+ship.beam/2*Math.cos(this.pitch)
   +(this.separated?0:superHeavy.length*Math.max(0,Math.sin(this.pitch)))
  if(a.alt<=depth)return this.fail('Surface impact.')
  if(this.skin>1510)return this.fail('Ascent heating limit exceeded.')
  if(this.ablation>=1)return this.fail('Heat shield exhausted.')
  if(a.alt<40000)this.onTrail?.(this)
  // A pilot can reach a safe ellipse before handing control back to
  // Auto. Keep that real trajectory, including any excess speed.
  if(this.separated&&a.alt>=180000){
   const remaining=circular(earth,a.r)-a.vt
   const circularized=Math.abs(a.vr)<.8&&Math.abs(remaining)<.8
   if(circularized||remaining<0||!this.auto&&remaining<600){
    const orbit=elements(earth,this.p,this.u)
    if(orbit.pe>=180000&&orbit.ap+earth.r<earth.soi){
     this.stage='orbit';this.throttle=0;this.load=0
     return
    }
   }
  }
  if(this.prop<=0)return this.fail('Upper-stage propellant exhausted.')
  if(this.time>1800)return this.fail('Orbit not reached within the launch window.')
 }
}
