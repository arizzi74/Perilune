import {V,v,tangent,delta,clamp,cross,TAU,wrap} from './math'
import {B,Ephemeris,Id,Key,circular,grav,pairGravity,parentOf,radius} from './world'
import {Craft,Thrust} from './ship'
import {Instruments} from './telemetry'
import {angularError,elements,lambert,apsisSpeed} from './orbit'
import {Burn,coast,departure,departureTime,duration,impulseAtCenter} from './departure'
import {solarRoute} from './solar-transfer'
import {advanceEllipse} from './solar-orbits'

const j=B.jupiter
const system:Key[]=['io','europa','ganymede','callisto','sun']
export const galilean=(id:Key)=>id==='io'||id==='europa'||id==='ganymede'||id==='callisto'
export const canTransfer=(from:Key,to:Id)=>
 solarRoute(from,to)||(from==='earth'&&to==='moon')||(from==='jupiter'&&galilean(to))||
 (galilean(from)&&(galilean(to)||to==='jupiter')&&from!==to)

const captureRise=(r:number,vp:number,vc:number)=>(vp-vc)*(vp+2*vc)/(3*r)
// The capture controller starts braking on the inward, slowing branch
// of the radial velocity curve. If even peak |vr| = μe/h is too small
// to reach that trigger it would start braking at the sphere boundary.
// Leave room for targeting corrections and for slewing onto retrograde.
function canBrake(s:Craft,r:number,vp:number,vc:number){
 const peak=vp-vc*vc/vp
 return captureRise(r,vp,vc)*(vp-vc)/s.available<.72*peak
}

// Search from the ship's orbit, including the inclined orbit of a ship
// just released from the liner. Use a cheap moving moon during the search,
// then the actual moon position and velocity for the powered departure.
function outbound(s:Craft,d:Instruments,e:Ephemeris,to:Id,altitude:number){
 const moon=e.relative(to,'jupiter',e.time),b=B[to],vc=circular(b,b.r+altitude)
 const rate=circular(j,d.r)/d.r,period=TAU/rate
 const half=Math.PI*Math.sqrt(((d.r+moon.p.length())*.5)**3/j.mu)
 const window=Math.min(7*period,7*86400,TAU/Math.abs(rate-b.spin)+period*.5)
 let best:{when:number,arrival:number,burn:V,cost:number,braking:boolean}|undefined,score=Infinity
 const consider=(wait:number,flight:number)=>{
  if(wait<30||flight<half*.46||flight>half*1.14)return
  const {p,v:u}=advanceEllipse({p:s.p.clone(),v:s.u.clone()},wait,d.r*d.ve*d.ve)
  const end=moon.p.clone().applyAxisAngle(j.pole,(wait+flight)*b.spin)
  const velocity=moon.v.clone().applyAxisAngle(j.pole,(wait+flight)*b.spin)
  const angle=angularError(p,end,j.pole)
  if(angle<.48||angle>Math.PI-.09)return
  const arc=lambert(p,end,flight,j.mu,j.pole)
  if(!arc||elements(j,p,arc.departure).pe<j.atmos+20000)return
  const incoming=arc.arrival.distanceTo(velocity)
  if(incoming<250||flight<1.6*b.soi/incoming+2400)return
  const burn=arc.departure.sub(u),dv=burn.length()
  if(wait<duration(s,dv)*.55+12+Math.PI/s.spec.slew)return
  const speed=Math.sqrt(2*vc*vc+incoming*incoming),cost=dv+speed-vc
  const braking=canBrake(s,b.r+altitude,speed,vc)
  const value=cost+(wait+flight)*.0004+(braking&&cost+280<=s.deltaV?0:1e6)
  if(value<score){
   score=value
   best={when:e.time+wait,arrival:e.time+wait+flight,burn,cost,braking}
  }
 }
 for(let wait=250;wait<window;wait+=period/24){
  for(let i=0;i<9;i++)consider(wait,half*(.54+i*.07))
 }
 if(best){
  const wait=best.when-e.time,flight=best.arrival-best.when
  for(let i=-4;i<=4;i++)for(let k=-4;k<=4;k++)consider(wait+i*period/96,flight+k*half*.018)
 }
 return best
}

// Time the departure so a slightly sub-180° Lambert arc reaches the next moon.
// An arc just short of opposition avoids the singularity of an exact half-turn.
function windowFor(from:Id,to:Id,e:Ephemeris){
 const origin=e.relative(from,'jupiter',e.time),target=e.relative(to,'jupiter',e.time)
 const start=origin.p.length(),end=target.p.length(),a=(start+end)*.5
 const offset=.236,v2=Math.sqrt(j.mu*(2/end-1/a))
 const travel=Math.PI*Math.sqrt(a**3/j.mu)-offset*end/v2
 const mean=B[to].spin-B[from].spin
 const diff=angularError(origin.p,target.p,j.pole)
 const wait=wrap(Math.sign(mean)*(Math.PI-offset-B[to].spin*travel-diff))/Math.abs(mean)
 return {travel,when:e.time+wait}
}

function forecast(e:Ephemeris,initial:V,velocity:V,end:number){
 const p=initial.clone(),u=velocity.clone()
 let t=e.time
 const a=v(),q=v(),l=v()
 function gravity(){
  grav(j,p,a)
  const center=e.predict('jupiter',t).p
  let step=Math.min(380,.006*Math.sqrt(p.length()**3/j.mu))
  for(const id of system){
   const b=B[id],dp=e.predict(id,t).p.negate().add(center)
   pairGravity(b,j,dp,q,l,t)
   dp.add(p)
   a.add(grav(b,dp,l,t)).sub(q)
   step=Math.min(step,.000021*dp.length())
  }
  return Math.max(.5,step)
 }
 let next=gravity()
 for(let n=0;t<end-1e-6&&n<18000;n++){
  const h=Math.min(end-t,next)
  u.addScaledVector(a,.5*h)
  p.addScaledVector(u,h);t+=h
  next=gravity()
  u.addScaledVector(a,h*.5)
 }
 return p
}
function refine(s:Craft,e:Ephemeris,gate:V,end:number){
 const guess=lambert(s.p,gate,end-e.time,j.mu,j.pole)
 const u=guess?.departure||s.u.clone()
 for(let i=0;i<6;i++){
  const predicted=forecast(e,s.p,u,end),error=delta(gate,predicted)
  if(error.length()<900)break
  const [x,y,z]=[v(.03),v(0,.03),v(0,0,.03)]
   .map(d=>forecast(e,s.p,d.add(u),end).sub(predicted).divideScalar(.03))
  const det=x.dot(cross(y,z))
  if(Math.abs(det)<1)break
  const inc=v(error.dot(cross(y,z)),x.dot(cross(error,z)),x.dot(cross(y,error))).divideScalar(det)
  u.add(inc.clampLength(0,450))
 }
 return u.sub(s.u)
}

type Phase='window'|'parking'|'depart'|'escape'|'trim'|'coast'|'approach'|'capture'|'jovian'
export class JovianTransfer{
 phase:Phase='window'
 origin:Id
 error=''
 label='Calculating launch window'
 rate=1
 captured=false
 private start=0
 private center=0
 private arrival=0
 private gate=v()
 private gateTime=0
 private next=0
 private pass=0
 private burn=new Burn(v())
 private peri=0
 private orbitOnly=false
 constructor(s:Craft,d:Instruments,e:Ephemeris,public target:Id,public altitude:number){
  this.origin=s.primary as Id
  this.orbitOnly=target==='jupiter'
  const el=elements(d.b,s.p,s.u)
  if(this.origin==='jupiter'){
   if(!(s.available>0)){this.error='Restore engine power before departure.';return}
   if(el.e>.13||el.pe<j.atmos+20000||!Number.isFinite(el.period)||el.period>800000||!galilean(target)){
    this.error='Start in a nearly circular parking orbit around Jupiter.'
    return
   }
   const choice=outbound(s,d,e,target,altitude)
   if(!choice){this.error='No safe moon transfer in this orbital plane. Use a lower Jupiter parking orbit.';return}
   if(choice.cost+280>s.deltaV){
    this.error='Transfer to '+B[target].name+' needs about '+((choice.cost+280)/1000).toFixed(2)+' km/s of Δv from Jupiter.'
    return
   }
   if(!choice.braking){this.error='Thrust is too low to brake safely into '+B[target].name+' orbit.';return}
   this.center=choice.when;this.arrival=choice.arrival
   this.start=this.center-.51*duration(s,choice.burn.length())
   this.burn=new Burn(choice.burn)
   this.phase='parking'
   return
  }
  if(el.e>.13||el.pe<15000||!Number.isFinite(el.period)){
   this.error='Start the transfer in a nearly circular moon orbit.'
   return
  }
  if(!this.orbitOnly){
   const plan=windowFor(this.origin,target,e)
   this.start=Math.max(e.time,plan.when-el.period*.5-100)
   this.arrival=plan.when+plan.travel
   const destination=B[target]
   const r1=e.relative(this.origin,'jupiter',e.time).p.length()
   const r2=e.relative(target,'jupiter',e.time).p.length()
   const ideal=(p:number,q:number)=>Math.sqrt(j.mu/p)*(Math.sqrt(2*q/(p+q))-1)
   const capture=circular(destination,destination.r+altitude)
   const budget=Math.sqrt(ideal(r1,r2)**2+2*d.ve*d.ve)-d.ve+Math.sqrt(ideal(r2,r1)**2+2*capture*capture)-capture
   if(budget>s.deltaV+140)this.error='This transfer needs at least about '+(budget/1000).toFixed(1)+' km/s of Δv. Choose a closer moon or jump.'
  }else{
   const distance=e.relative(this.origin,'jupiter',e.time).p.length()
   if(altitude>distance-j.r-12e6){this.error='Choose a perijove below the departure moon.';return}
   // A high-inclination parking orbit is cheapest to leave when the asymptote
   // lies in its plane. Search forward through one relative half-period.
   let best=Infinity,when=e.time
   for(let i=0;i<130;i++){
    const t=e.time+Math.PI*i/128/d.b.spin
    const excess=this.excess(t,e),k=Math.abs(excess.clone().normalize().dot(d.normal))
    if(k<best){best=k;when=t}
    if(k<.036)break
   }
   const excess=this.excess(when,e)
   const cost=Math.sqrt(excess.lengthSq()+2*d.ve*d.ve)-d.ve
   if(cost+100>s.deltaV)this.error='Select a higher Jupiter periapsis or use a jump. This departure needs about '+(cost/1000).toFixed(2)+' km/s of Δv.'
   this.start=Math.max(e.time,when-el.period*.5-100)
  }
  if(!this.error&&this.start<=e.time)this.prepare(s,d,e)
 }
 private arc(t:number,e:Ephemeris){
  const one=e.relative(this.origin,'jupiter',t)
  const two=e.relative(this.target,'jupiter',this.arrival)
  const arc=lambert(one.p,two.p,this.arrival-t,j.mu,j.pole)
  return arc?{out:arc.departure.sub(one.v),inbound:arc.arrival.sub(two.v)}:null
 }
 private excess(t:number,e:Ephemeris){
  if(this.orbitOnly){
   const m=e.relative(this.origin,'jupiter',t)
   const r=m.p.length(),n=m.p.normalize()
   const vt=apsisSpeed(j,r,0,n,radius(j,n)+this.altitude,n)
   return tangent(m.v,n).multiplyScalar(vt).sub(m.v)
  }
  return this.arc(t,e)?.out||v(1e6)
 }
 private aimPoint(incoming:V,e:Ephemeris){
  const b=B[this.target],rc=b.r+this.altitude,vi=incoming.length()
  const speed=Math.sqrt(vi*vi+2*b.mu/rc)
  const impact=rc*speed/vi,dir=incoming.clone().divideScalar(vi)
  const along=Math.max(.87*b.soi,Math.sqrt(Math.max(0,(b.soi*1.22)**2-impact**2)))
  const time=this.arrival-along/vi
  const p=e.relative(this.target,'jupiter',time).p.addScaledVector(dir,-along)
   .addScaledVector(cross(dir,b.pole).normalize(),impact)
  return {time,p,speed}
 }
 private outboundBurn(s:Craft,d:Instruments,e:Ephemeris){
  const body=B[this.target],rc=body.r+this.altitude,circ=circular(body,rc)
  const center=advanceEllipse({p:s.p.clone(),v:s.u.clone()},this.center-e.time,d.r*d.ve*d.ve)
  const moon=e.relative(this.target,'jupiter',this.arrival)
  const arc=lambert(center.p,moon.p,this.arrival-this.center,j.mu,j.pole)
  if(!arc||elements(j,center.p,arc.departure).pe<j.atmos+10000){
   this.error='No safe departure in this window.'
   return
  }
  const inbound=arc.arrival.sub(moon.v)
  if(!(inbound.length()>=250&&this.arrival-this.center>1.25*body.soi/inbound.length()+1800)){
   this.error='No safe moon encounter in this window.'
   return
  }
  const gate=this.aimPoint(inbound,e),command=arc.departure.sub(center.v)
  if(!canBrake(s,rc,gate.speed,circ)){this.error='Thrust is too low to brake safely into '+body.name+' orbit.';return}
  if(gate.time<this.center+1800||command.length()+gate.speed-circ+90>s.deltaV){
   this.error='Insufficient margin for a safe moon encounter.'
   return
  }
  this.gateTime=gate.time
  this.gate=gate.p
  const span=(gate.speed-circ)/42
  this.peri=rc+2900+.06*((gate.speed**2-circ**2)/rc)*span*span
  return command
 }
 private prepare(s:Craft,d:Instruments,e:Ephemeris){
  let best=departureTime(s,d,e,t=>this.excess(t,e))
  if(!this.orbitOnly){
   // Escape cost depends on the inclination of the parking orbit. Search the
   // time of flight too, scoring departure and capture together.
   const nominal=this.arrival,period=nominal-e.time,parking=elements(d.b,s.p,s.u)
   let finish=nominal,score=Infinity
   const dest=B[this.target],vc=circular(dest,dest.r+this.altitude)
   for(const shift of [0,.084,.173,.24,.31,.405,.49,-.083,-.155]){
    this.arrival=nominal+period*shift
    const option=shift===0?best:departureTime(s,d,e,t=>this.excess(t,e))
    if(!Number.isFinite(option.best))continue
    const arc=this.arc(option.when,e)
    if(!arc)continue
    // The correction begins after escaping the departure moon, and targets
    // the inbound gate, not the moon's centre. An otherwise economical arc
    // can put those two points almost exactly opposite one another. Near
    // that singularity tiny position errors rotate the Lambert plane wildly.
    const arrival=this.aimPoint(arc.inbound,e)
    const moon=e.relative(this.origin,'jupiter',option.when)
    const escape=B[this.origin].soi/Math.max(1,arc.out.length())
    const outgoing=moon.v.add(arc.out)
    const exit=moon.p.addScaledVector(outgoing,escape)
    const margin=Math.PI-exit.angleTo(arrival.p)
    if(margin<.052)continue
    // A real escape hyperbola leaves with a lateral offset from the
    // moon's centre. Estimate its asymptotic impact parameter v∞ × h / |v∞|².
    // The part normal to the transfer plane amplifies the first correction
    // by 1/sin(transfer angle) as the endpoints approach opposition.
    const phase=(option.when-e.time)*TAU/parking.period
    const location=s.p.clone().applyAxisAngle(parking.normal,phase)
    const velocity=departure(d.b.mu,location,arc.out)
    const impact=cross(arc.out,cross(location,velocity)).divideScalar(Math.max(1,arc.out.lengthSq()))
    const normal=cross(exit,arrival.p).normalize()
    const offset=Math.abs(impact.dot(normal))
    const trim=outgoing.length()*offset/(exit.length()*Math.max(.05,Math.sin(margin)))
    const cost=option.best+arrival.speed-vc+Math.abs(shift)*110+trim
    if(cost<score){score=cost;best=option;finish=this.arrival}
    if(shift===0&&cost<s.deltaV-650)break
   }
   if(!Number.isFinite(score)){this.error='No stable approach in this window. Try another departure time.';return}
   this.arrival=finish
  }
  if(!Number.isFinite(best.best)){this.error='No safe departure in this orbital plane.';return}
  if(best.best>s.deltaV-75){this.error='Insufficient Δv for this departure window.';return}
  this.burn=new Burn(best.burn)
  this.center=best.when
  this.start=best.when-.539*duration(s,best.best)
  if(!this.orbitOnly){
   const arc=this.arc(best.when,e)
   if(!arc){this.error='No transfer arc in the current window.';return}
   const b=B[this.target],rc=b.r+this.altitude,circ=circular(b,rc)
   const gate=this.aimPoint(arc.inbound,e)
   const encounter=gate.speed
   const estimate=best.best+encounter-circ+145
   if(estimate>s.deltaV){
    this.error='This window needs about '+(estimate/1000).toFixed(1)+' km/s of Δv. Choose a shorter route or jump.'
    return
   }
   // Aim for the incoming asymptote just outside the target sphere of influence.
   this.gateTime=gate.time
   this.gate=gate.p
   const t=(encounter-circ)/42
   this.peri=rc+2900+.06*((encounter*encounter-circ*circ)/rc)*t*t
  }
  this.phase='parking'
 }
 get coasting(){return this.phase==='window'||this.phase==='parking'||this.phase==='escape'||this.phase==='coast'}
 get burning(){return this.phase==='depart'||this.phase==='trim'}
 direct(s:Craft,d:Instruments,e:Ephemeris,dt:number):Thrust{
  const time=e.time,up=d.n
  const idle=(aim:V)=>coast(aim,up)
  if(this.phase==='window'){
   const seconds=this.start-time
   this.rate=clamp(seconds*.45,12,24000)
   this.label='Launch window · '+(seconds>3600?(seconds/3600).toFixed(1)+' h':Math.max(0,Math.ceil(seconds/60))+' min')
   if(seconds<=0)this.prepare(s,d,e)
   return idle(s.u)
  }
  if(this.phase==='parking'){
   if(this.origin==='jupiter'&&d.id!==this.origin){
    this.error='Departure interrupted by a moon encounter.'
    return idle(s.u)
   }
   const remaining=this.start-time
   this.rate=this.origin==='jupiter'?clamp(remaining*.74,8,18000):remaining>80?520:8
   this.label='Departure in '+(remaining>=3600?(remaining/3600).toFixed(1)+' h':Math.ceil(Math.max(0,remaining))+' s')
   if(remaining>0)return idle(this.burn.planned)
   const command=this.origin==='jupiter'?this.outboundBurn(s,d,e):impulseAtCenter(s,d,this.excess(this.center,e),this.center-e.time)
   if(!command)return idle(s.u)
   this.burn.begin(s,command);this.phase='depart'
  }
  if(this.burning){
   this.label=this.phase==='depart'?this.origin==='jupiter'?'Moon transfer burn':'Escape burn':'Trajectory correction'
   this.rate=this.origin==='jupiter'?28:this.phase==='depart'?10:6
   const thrust=this.burn.deliver(s,d,dt)
   if(thrust)return thrust
   this.phase=this.phase==='depart'&&this.origin!=='jupiter'?'escape':'coast'
  }
  if(this.phase==='escape'){
   if(d.id===this.origin){
    this.rate=clamp(d.alt/2000,55,1800)
    this.label='Leaving '+d.b.name+' orbit'
    if(time>this.center+62000)this.error='Failed to leave orbit.'
    return idle(s.u)
   }
   if(d.id!=='jupiter')this.error='Unexpected encounter with '+d.b.name+'.'
   this.phase=this.orbitOnly?'jovian':'coast';this.next=time
  }
  if(this.phase==='jovian'){
   this.rate=6;this.label='Setting Jupiter periapsis'
   const el=elements(j,s.p,s.u)
   const goal=radius(j,el.periDir)+this.altitude
   const dv=apsisSpeed(j,d.r,d.vr,up,goal,el.periDir)-d.tangential
   if(Math.abs(dv)<.36){this.captured=true;return idle(s.u)}
   const aim=d.pro.clone().multiplyScalar(Math.sign(dv))
   return {dir:aim,up,acc:s.forward.dot(aim)>.9998?Math.min(s.available,Math.abs(dv)/dt):0}
  }
  if(this.phase==='coast'){
   if(d.id===this.target)this.phase='approach'
   else if(d.id!=='jupiter'||time>this.arrival+12000){
    this.error='Missed the approach to '+B[this.target].name+'.'
    return idle(s.u)
   }else{
    this.rate=clamp((this.gateTime-time)*.46,260,12500)
    this.label='Coasting to '+B[this.target].name
    if(time>this.next&&this.pass<3&&time<this.gateTime-1200){
     const dv=refine(s,e,this.gate,this.gateTime)
     if(!Number.isFinite(dv.length())||dv.length()>s.deltaV-600)this.error='Insufficient propellant for correction.'
     this.burn.begin(s,dv);this.phase='trim';this.rate=4
     this.pass++
     this.next=this.pass===1?time+.43*(this.gateTime-time):this.gateTime-3000
     return idle(dv)
    }
    return idle(s.u)
   }
  }
  if(d.id!==this.target){
   this.error='Encounter lost.'
   return idle(s.u)
  }
  const retro=d.pro.clone().negate()
  if(this.phase==='approach'){
   this.label='Targeting closest approach'
   const vp=Math.sqrt(Math.max(0,d.speed**2+2*d.b.mu*(1/this.peri-1/d.r)))
   const vt=vp*this.peri/d.r
   const diff=vt-d.tangential
   const circularSpeed=circular(d.b,this.peri)
   const span=duration(s,Math.max(0,vp-circularSpeed))
   const rise=captureRise(this.peri,vp,circularSpeed)
   const start=-Math.max(4,rise*span)
   if(d.vr>start||d.r<this.peri)this.phase='capture'
   else if(Math.abs(diff)>.37&&d.r-this.peri>30000&&d.vr<start-130){
    const aim=d.pro.clone().multiplyScalar(Math.sign(diff))
    this.rate=6
    return {dir:aim,up,acc:s.forward.dot(aim)>.9999?Math.min(s.available,Math.abs(diff)/dt):0}
   }else{
    this.rate=clamp((d.r-this.peri)/Math.max(1,-d.vr)*.4,6,340)
    return idle(retro)
   }
  }
  this.rate=7;this.label=d.b.name+' orbit insertion'
  const dv=d.tangential-d.ve
  if(dv<=.8){this.captured=true;return idle(d.pro)}
  return {dir:retro,up,acc:s.forward.dot(retro)>.999?Math.min(s.available,dv/dt):0}
 }
}
