import {V,v,cross,delta,clamp,TAU} from './math'
import {B,Ephemeris,grav,pairGravity} from './world'
import {Craft,Thrust} from './ship'
import {Instruments} from './telemetry'
import {elements,lambert} from './orbit'
import {finiteInjection} from '../expedition/fleet/tli'
const km=1000,day=86400,captureReserve=1280,alignmentCost=4650
export const lunarDepartureCeiling=56000*km
const earth=B.earth,moon=B.moon
const coast=(dir:V,up:V)=>({dir,up,acc:0})
// Numerically target an inbound gate 36,000 km out from the Moon. At the gate
// switch to osculating lunar elements. Includes solar/lunar tides and Earth J2.
function propagate(e:Ephemeris,x:V,speed:V,t:number,end:number){
 const a=v(),q=v(),tmp=v()
 function gravity(){
  grav(earth,x,a)
  for(const id of ['moon','sun'] as const){
   const b=B[id],dp=e.relative(id,'earth',t).p.negate()
   pairGravity(b,earth,dp,q,tmp,t)
   a.add(grav(b,dp.add(x),tmp)).sub(q)
  }
 }
 gravity()
 while(end-t>.001){
  const h=Math.min(end-t,240,Math.sqrt(x.length()**3/earth.mu)*.011)
  speed.addScaledVector(a,h*.5)
  x.addScaledVector(speed,h);t+=h
  gravity()
  speed.addScaledVector(a,h*.5)
 }
 return x
}
function shot(e:Ephemeris,p:V,u:V,end:number){
 return propagate(e,p.clone(),u.clone(),e.time,end)
}
function solve(e:Ephemeris,p:V,speed:V,gate:V,end:number){
 const u=speed.clone()
 for(let n=0;n<6;n++){
  const result=shot(e,p,u,end),error=delta(gate,result)
  if(error.length()<2000)break
  const cols=[v(.05),v(0,.05),v(0,0,.05)].map(d=>shot(e,p,d.add(u),end).sub(result).multiplyScalar(20))
  const [x,y,z]=cols
  const det=x.dot(cross(y,z))
  if(Math.abs(det)<1)break
  const dv=v(error.dot(cross(y,z)),x.dot(cross(error,z)),x.dot(cross(y,error))).divideScalar(det)
  u.add(dv.clampLength(0,320))
 }
 return u.sub(speed)
}
type Phase='window'|'parking'|'tli'|'outbound'|'adjust'|'inbound'|'periapsis'|'loi'
export class LunarTransfer{
 phase:Phase='parking'
 label='Translunar injection'
 error=''
 rate=1
 captured=false
 start=0
 gate=v()
 end=0
 correction=0
 next=0
 burn=v()
 private count=0
 private arriveSpeed=0
 private beginCapture=false
 constructor(s:Craft,e:Ephemeris,public altitude:number){this.plan(s,e,true)}
 private plan(s:Craft,e:Ephemeris,allowWait:boolean){
  const altitude=this.altitude
  const el=elements(earth,s.p,s.u)
  if(s.primary!=='earth'||el.pe<145e3||el.ap>lunarDepartureCeiling||el.e>.07||s.onGround){
   this.error='Start the lunar transfer in a nearly circular Earth orbit below 56,000 km.'
   return
  }
  const high=el.ap>4000*km
  // At high altitude a fixed low-orbit fuel floor can reject a feasible
  // departure. Bound the injection by an ideal burn at perigee to reach
  // the near edge of lunar influence, then keep the capture reserve.
  const rp=el.param/(1+el.e)
  const injection=Math.sqrt(earth.mu*(2/rp-2/(rp+300000*km)))-Math.sqrt(earth.mu*(2/rp-1/el.a))
  const minimum=high?injection+captureReserve:4400
  if(s.deltaV<minimum){
   this.error='Lunar transfer needs at least '+(Math.ceil(minimum/100)/10).toFixed(1)+' km/s of propulsive Δv.'
   return
  }
  const n=el.normal,tof=3.12*day,budget=s.deltaV-captureReserve
  let best=Infinity,score=Infinity,unfunded=Infinity
  const consider=(p:V,u:V,wait:number,flight:number)=>{
   const end=e.time+wait+flight
   const m=e.relative('moon','earth',end)
   const line=lambert(p,m.p,flight,earth.mu,n)
   if(!line)return
   const relative=delta(line.arrival,m.v)
   const offset=relative.clone().normalize().multiplyScalar(-36000*km)
   const impact=Math.sqrt((moon.r+altitude)**2+2*moon.mu*(moon.r+altitude)/relative.lengthSq())
   const gate=m.p.clone().add(offset).addScaledVector(cross(n,relative).normalize(),-impact)
   const arc=lambert(p,gate,flight,earth.mu,n)
   if(!arc)return
   const burn=delta(arc.departure,u)
   const cost=burn.length()+Math.abs(burn.dot(p.clone().normalize()))*.28
   // Prefer an earlier slot unless the next revolution saves roughly
   // 100 m/s per day of waiting. Keep the reserve independent of time.
   const value=cost+(high?95*wait/day:0)
   if(!Number.isFinite(value)||value>=score||elements(earth,p,arc.departure).pe<165e3)return
   if(high&&cost>budget){unfunded=Math.min(unfunded,cost);return}
   best=cost;score=value;this.burn=burn;this.end=end;this.gate=gate
   // Centroid of the finite constant-thrust acceleration profile.
   const seconds=s.exhaust*(1-Math.exp(-burn.length()/s.exhaust))/s.available
   this.start=e.time+wait-seconds*.557
  }
  // One high parking revolution can span almost two days. Follow the
  // actual ellipse between candidates and vary the encounter time as the
  // Moon moves through the departure plane, avoiding costly plane changes.
  const p=s.p.clone(),u=s.u.clone(),flights=[2.7*day,tof,3.65*day,4.14*day]
  const samples=160,turns=high?3:1
  let t=e.time
  for(let i=0;i<turns*samples;i++){
   const wait=145+i*el.period/samples
   if(high){
    propagate(e,p,u,t,e.time+wait)
    t=e.time+wait
    for(const flight of flights)consider(p,u,wait,flight)
   }else{
    const turn=wait*TAU/el.period
    consider(p.copy(s.p).applyAxisAngle(n,turn),u.copy(s.u).applyAxisAngle(n,turn),wait,tof)
   }
  }
  // An expensive plane change can exhaust even a full tank. Keep the
  // longer nodal alignment search available for those departures.
  if(unfunded<=alignmentCost&&best===Infinity){
   this.error='Insufficient Δv for lunar departure and capture in the next three Earth orbits.'
   return
  }
  if(allowWait&&(best>budget||best>alignmentCost)){
   // Estimate the nodal regression of this Earth parking orbit. Search for
   // the Moon to cross the moving orbital plane at the intended encounter.
   // This only selects a window. The actual coast uses the N-body solver and
   // the Lambert solution is recomputed from the resulting position.
   const rate=-1.5*earth.j2*(earth.r/el.param)**2*Math.sqrt(earth.mu/el.a**3)*Math.cos(el.inc)
   let closest=Infinity,window=0
   for(let h=1;h<=16*48;h++){
    const wait=h*1800
    const normal=el.normal.clone().applyAxisAngle(earth.pole,rate*wait)
    const moonPos=e.relative('moon','earth',e.time+wait+tof+el.period*.5).p
    const miss=Math.abs(normal.dot(moonPos.normalize()))
    if(miss<closest){closest=miss;window=wait}
    if(closest<.0035)break
   }
   if(closest<.027){
    this.start=e.time+window
    this.phase='window';this.label='Waiting for lunar alignment'
    return
   }
  }
  if(best>budget||best>4800){this.error='No economical lunar departure in the next 16 days. Change orbit or use the jump drive.';return}
  const duration=-s.exhaust*Math.expm1(-this.burn.length()/s.exhaust)/s.available
  if(s.vehicle==='nuclear'||duration>el.period*.25){
   const arc=finiteInjection(s,e.time,this.start,this.burn,this.end,this.gate,el.period)
   if(!arc){this.error='No safe long burn with enough propellant for lunar capture.';return}
   this.burn=arc.burn;this.start=arc.start
  }
 }
 direct(s:Craft,d:Instruments,e:Ephemeris,dt:number):Thrust{
  const time=e.time,up=d.n
  const order=(amount:number,dir:V)=>({dir:dir.clone().normalize(),up,acc:Math.min(amount,s.available)})
  if(this.phase==='window'){
   const seconds=this.start-time
   this.rate=clamp(.47*seconds,12,24000)
   this.label='Lunar window · '+(seconds>86400?(seconds/86400).toFixed(1)+' d':seconds>3600?(seconds/3600).toFixed(1)+' h':Math.max(0,Math.ceil(seconds/60))+' min')
   if(seconds<=0){this.phase='parking';this.rate=1;this.plan(s,e,false)}
   return coast(s.u,up)
  }
  if(this.phase==='parking'){
   const seconds=this.start-time
   this.label='Departure in '+(seconds>7200?(seconds/3600).toFixed(1)+' h':Math.ceil(seconds)+' s')
   this.rate=seconds>70?350:9
   if(d.alt>4000*km&&seconds>1500)this.rate=clamp(.24*seconds,350,12000)
   if(time>=this.start)this.phase='tli'
   else return coast(this.burn.clone().normalize(),up)
  }
  if(this.phase==='tli'||this.phase==='adjust'){
   this.label=this.phase==='tli'?'Translunar injection':'Trajectory correction'
   this.rate=this.phase==='tli'?14:8
   const dir=this.burn.clone().normalize()
   const left=this.burn.length()
   if(left>.012){
    const command=order(left/dt,dir)
    if(s.forward.dot(dir)>.9997){
     const used=-Math.log(1-Math.min(.99,command.acc*dt/s.exhaust))*s.exhaust
     this.burn.addScaledVector(dir,-Math.min(left,used))
    }else command.acc=0
    return command
   }
   this.phase='outbound'
   this.next=[time+560,time+(this.end-time)*.34,this.end-27500,Infinity][Math.min(this.count,3)]
  }
  if(this.phase==='outbound'){
   this.rate=d.alt<1900e3?240:12000;this.label='Translunar coast'
   if(s.primary==='moon'){this.phase='inbound'}
   else if(time>=this.next&&this.count<3&&time<this.end-500){
    this.burn=solve(e,s.p,s.u,this.gate,this.end)
    if(this.burn.length()>s.deltaV-1150)this.error='Insufficient propellant for correction.'
    this.count++;this.phase='adjust';this.rate=1
   }else if(time>this.end+5e3)this.error='Lunar encounter missed.'
   return coast(s.u.clone().normalize(),up)
  }
  if(s.primary!=='moon'){
   this.error='No lunar encounter.'
   return coast(s.forward,up)
  }
  const el=elements(moon,s.p,s.u),targetR=moon.r+this.altitude
  const pe=targetR+17000
  const encounter=Math.sqrt(Math.max(0,d.speed**2+2*moon.mu*(1/pe-1/d.r)))
  if(this.phase==='inbound'){
   this.label='Targeting perilune'
   const deltaT=encounter*pe/d.r-d.tangential
   const side=d.pro.clone().multiplyScalar(Math.sign(deltaT)||1)
   if(Math.abs(deltaT)>.24){
    this.rate=10
    return order(s.forward.dot(side)>.999?Math.abs(deltaT)/dt:0,side)
   }
   if(d.r<Math.max(moon.r+7500e3,pe+5700e3)||d.vr>=0)this.phase='periapsis'
   this.rate=2400
   return coast(side,up)
  }
  if(this.phase==='periapsis'){
   this.rate=clamp((d.r-pe)*.0004,25,500)
   this.label='Lunar approach'
   if(d.vr>-40||d.r<pe+1000)this.phase='loi'
   return coast(s.u.clone().normalize().negate(),up)
  }
  this.label='Lunar orbit insertion';this.rate=7
  const drop=d.tangential-d.ve
  if(drop<=1.2){this.captured=true;return coast(d.pro,up)}
  return order(drop/dt,d.pro.clone().negate())
 }
}
