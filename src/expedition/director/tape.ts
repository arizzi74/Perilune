import {Flight,type Snapshot} from '../../sim/flight'
import {instruments} from '../../sim/telemetry'
import {clamp,forward,mix,v,Q} from '../../sim/math'
import type {Craft} from '../../sim/ship'
import type {Jump} from '../../sim/warp'
import type {Plunge} from '../../sim/plunge'
import type {Tesseract} from '../../sim/tesseract'
import type {Guidance} from '../../sim/guidance'
import {copyDeep,deepName,deepPosition,type DeepState} from '../deep/model'
type Frame={
 time:number,state:Snapshot,clock:number,jump?:Jump,plunge?:Plunge,tesseract?:Tesseract,guide?:Guidance,jet:number[],
 surfaceStart:boolean,splash?:Flight['splash'],phase:string,cut:boolean,fieldDistance:number
}
// These extra objects are only read by the renderer. Preserve their computed
// properties without making the replay the owner of the actual autopilot.
function copy<T extends object>(x?:T):T|undefined{return x&&Object.assign(Object.create(Object.getPrototypeOf(x)),x)}
function copyJump(j?:Jump){
 const result=copy(j)
 return result?.deep?Object.assign(result,{deep:copyDeep(result.deep)}):result
}
const scalar=['prop','burn','throttle','driveHeat','fieldSpeed','heat','skin','load','gear','shield','chute','ablation','pilotTime','windPhase'] as const
type FlightFrame=Pick<Craft,'primary'|'vehicle'|'descent'|'rescued'|'deep'>
function sameOrigin(a?:DeepState,b?:DeepState){
 if(!a||!b)return a===b
 return a.id===b.id&&a.eye.every((coordinate,i)=>coordinate===b.eye[i])
}
function sameFrame(a:FlightFrame,b:FlightFrame){
 // Staging and a transfer from Dragon to Dragon change the origin of
 // the vehicle frame even though its catalog ID has not changed.
 return a.primary===b.primary&&a.vehicle===b.vehicle&&a.descent?.epoch===b.descent?.epoch&&
  a.rescued?.epoch===b.rescued?.epoch&&sameOrigin(a.deep,b.deep)
}
function samePassage(a?:Jump,b?:Jump){
 return a?.startTime===b?.startTime&&a?.crossed===b?.crossed
}
function blend(ship:Craft,a:Snapshot,b:Snapshot,t:number,dt:number){
 if(!sameFrame(a.body,b.body))return
 const local=ship.deep
 const p0=v().fromArray(a.body.deep?.local??a.p),p1=v().fromArray(b.body.deep?.local??b.p)
 const u0=v().fromArray(a.u),u1=v().fromArray(b.u)
 // Cubic Hermite with the true time between samples. Never interpolate a
 // teleport, a jump across frames or a high-rate orbit longer than a quadrant.
 // The derivative of position includes the local field translation.
 // Use it for the spline tangents only. The recorded momentum stays inertial.
 const drift=(u:ReturnType<typeof v>,s:Snapshot)=>s.body.fieldSpeed?
  u.clone().addScaledVector(forward(new Q().fromArray(s.q)),s.body.fieldSpeed):u
 const d0=drift(u0,a),d1=drift(u1,b)
 const speed0=d0.length(),speed1=d1.length()
 if((!local&&dt*Math.max(speed0,speed1)/Math.max(1,p0.length())>1.3)||
    p0.distanceTo(p1)>Math.max(1,dt*1.1*(speed0+speed1)))return
 const t2=t*t,t3=t2*t
 const position=p0.clone().lerp(p1,3*t2-2*t3)
  .addScaledVector(d0,dt*(t3-2*t2+t)).addScaledVector(d1,dt*(t3-t2))
 if(local){
  local.local=position.toArray()
  ship.p.copy(deepPosition(local))
 }else ship.p.copy(position)
 // Nearby craft use the pilot's interpolated position. Even 10 ms of
 // disagreement between absolute samples is 76 m in low Earth orbit.
 // Hold the final relative pose until tracking ends at the next sample.
 type Neighbor={p:number[],u:number[],q:number[]}
 function nearby(object:Neighbor,next?:Neighbor){
  const relative=v().fromArray(object.p).sub(local?v().fromArray(a.p):p0)
  if(next){
   relative.lerp(v().fromArray(next.p).sub(local?v().fromArray(b.p):p1),t)
   object.u=v().fromArray(object.u).lerp(v().fromArray(next.u),t).toArray()
   object.q=new Q().fromArray(object.q).slerp(new Q().fromArray(next.q),t).toArray()
  }
  object.p=relative.add(ship.p).toArray()
 }
 const port=ship.station,next=b.body.station
 if(port)nearby(port,port.id===next?.id?next:undefined)
 const old=ship.rescued?.abandoned
 if(old)nearby(old,b.body.rescued?.abandoned)
 // The incoming capsule's position and velocity are already hull-local.
 const lead=ship.rescue,arriving=b.body.rescue
 if(lead&&arriving&&lead.crew===arriving.crew){
  lead.p=v().fromArray(lead.p).lerp(v().fromArray(arriving.p),t).toArray()
  lead.u=v().fromArray(lead.u).lerp(v().fromArray(arriving.u),t).toArray()
 }
 ship.u.lerp(u1,t)
 ship.q.slerp(new Q().fromArray(b.q),t)
 ship.omega.lerp(v().fromArray(b.omega),t)
 for(const field of scalar)ship[field]=mix(a.body[field],b.body[field],t)
}
// In-memory flight recorder. It never saves voices, pixels or raw input.
export class Tape{
 private frames:Frame[]=[]
 private time=0
 private serial=0
 private passage?:Jump
 private head=-1
 private gap=false
 constructor(readonly limit=90,readonly hz=15){}
 get duration(){return this.frames.length<2?0:this.frames.at(-1)!.time-this.frames[0].time}
 get count(){return this.frames.length}
 get marks(){
  const marks:{time:number,phase:string}[]=[]
  for(const s of this.frames){
   const deep=s.state.body.deep
   const phase=deep&&!s.jump?deepName(deep.id):s.phase
   if(phase!==marks.at(-1)?.phase)marks.push({time:s.time-this.frames[0].time,phase})
  }
  return marks
 }
 clear(){
  this.frames.length=0;this.time=0;this.head=-1
  this.passage=undefined;this.gap=false
 }
 // Outside the flight deck the simulation can keep moving while the
 // recorder is idle. Never compress this missing time into a single frame.
 cut(){this.gap=true}
 record(f:Flight,dt:number,force=false){
  if(this.serial!==f.startCount){this.serial=f.startCount;this.clear()}
  const last=this.frames.at(-1)
  const same=last&&!this.gap&&last.phase===f.phase&&sameFrame(last.state.body,f.s)&&samePassage(last.jump,f.jump)
  if(same&&(f.paused||f.s.destroyed&&!f.tesseract)&&f.clock===last.clock&&!force)return
  this.time+=clamp(dt,0,.5)
  if(same&&this.time-last.time<1/this.hz-1e-6&&!force)return
  this.frames.push({time:this.time,clock:f.clock,state:f.snapshot(),jump:copyJump(f.jump),plunge:copy(f.plunge),guide:copy(f.guidance),
   tesseract:copy(f.tesseract),jet:f.jetDemand.toArray(),surfaceStart:f.surfaceStart,splash:f.splash,phase:f.phase,cut:this.gap,fieldDistance:f.fieldDistance})
  this.gap=false
  while(this.frames.length>this.limit*this.hz+12||this.time-this.frames[0].time>this.limit+.001)this.frames.shift()
  this.head=-1
 }
 sample(position:number){
  const frames=this.frames
  if(!frames.length)return
  const p=clamp(Number.isFinite(position)?position:0,0,this.duration)+frames[0].time
  let lo=0,hi=frames.length
  while(lo+1<hi){
   const mid=(lo+hi)>>1
   if(frames[mid].time<=p+1e-9)lo=mid
   else hi=mid
  }
  const a=frames[lo],b=frames[lo+1],f=Flight.branch(a.state)
  f.startCount=this.serial
  f.fieldDistance=a.fieldDistance
  f.surfaceStart=a.surfaceStart;f.splash=a.splash;f.clock=a.clock;f.jetDemand.fromArray(a.jet)
  f.guidance=copy(a.guide);f.plunge=copy(a.plunge);f.tesseract=copy(a.tesseract)
  if(a.jump){
   // Fold caches the opposite sky by Jump instance during a passage.
   if(!this.passage||this.passage.startTime!==a.jump.startTime||this.head<0||lo<this.head)this.passage=copyJump(a.jump)
   else Object.assign(this.passage,copyJump(a.jump))
   f.jump=this.passage
  }else this.passage=undefined
  this.head=lo
  if(b&&!b.cut&&sameFrame(a.state.body,b.state.body)&&samePassage(a.jump,b.jump)){
   const t=clamp((p-a.time)/Math.max(1e-9,b.time-a.time))
   const dt=b.state.ephemeris.time-a.state.ephemeris.time
   f.clock=mix(a.clock,b.clock,t)
   if(b.fieldDistance>=a.fieldDistance)f.fieldDistance=mix(a.fieldDistance,b.fieldDistance,t)
   if(f.jump&&b.jump)f.jump.age=mix(f.jump.age,b.jump.age,t)
   if(f.tesseract&&b.tesseract){
    const from=f.tesseract
    from.age=mix(from.age,b.tesseract.age,t)
    from.angle=(from.angle+t*((b.tesseract.angle-from.angle+540)%360-180)+360)%360
    from.travel=mix(from.travel,b.tesseract.travel,t)
   }
   if(f.falling&&b.plunge&&!a.jump){
    // Use the physical free-fall path, not a spline, across the horizon.
    f.falling.tick(f.s,f.e,t*(b.plunge.age-f.falling.age))
   }else if(Number.isFinite(dt)&&dt>=0&&dt<=12000){
    blend(f.s,a.state,b.state,t,dt)
    if(f.carrier&&a.state.carrier&&b.state.carrier)blend(f.carrier,a.state.carrier as Snapshot,b.state.carrier as Snapshot,t,dt)
    f.e.at(a.state.ephemeris.time+dt*t)
   }
   f.d=instruments(f.s,f.e)
  }
  return f
 }
}
