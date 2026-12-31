import {Burn,coast,departure,departureTime} from './departure'
import {clamp,cross,tangent,v,type V} from './math'
import {elements,lambert} from './orbit'
import type {Craft,Thrust} from './ship'
import {advanceEllipse,localSolarState} from './solar-orbits'
import type {Instruments} from './telemetry'
import {B,circular,grav,type Body,type Ephemeris,type Key} from './world'

const ports=['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune','ceres','pluto'] as const
type Destination=typeof ports[number]
const destinations=new Set<Key>(ports)
const port=(id:Key):id is Destination=>destinations.has(id)
const outer=(id:Key)=>id==='jupiter'||id==='saturn'||id==='uranus'||id==='neptune'
// The less frequently visited destinations have Earth links only.
const earthLink=(id:Key)=>id==='uranus'||id==='neptune'||id==='ceres'||id==='pluto'
export const solarDestination=(from:Key,to:Key)=>from!==to&&port(from)&&port(to)&&
 (!(earthLink(from)||earthLink(to))||to==='earth'||from==='earth')?to:undefined
export const solarRoute=(from:Key,to:Key)=>!!solarDestination(from,to)
const day=86400
type Stage='parking'|'injection'|'escape'|'coast'|'trim'|'approach'|'capture'
type Arc={end:number,center:number,aim:V,cost:number,thrust:boolean,reverse:boolean}

function clearOfSun(start:V,finish:V,path:{departure:V,arrival:V},normal:V){
 if(elements(B.sun,start,path.departure).pe>=5.1e7)return true
 // On a direct outward leg the osculating perihelion can be in the
 // past. Likewise an inward journey can finish before reaching it.
 return cross(start,finish).dot(normal)>0&&
  (start.dot(path.departure)>=0||finish.dot(path.arrival)<=0)
}

// Duration and impulse centroid of a burn at maximum thrust. A lightening
// vehicle can reach its acceleration limit before the propellant runs out.
function pulse(s:Craft,dv:number){
 const a=s.available,limit=s.spec.accelLimit,ve=s.exhaust
 const first=Math.min(dv,Math.max(0,ve*Math.log(limit/a)))
 const full=-Math.expm1(-first/ve)*ve/a
 const capped=(dv-first)/limit
 const center=(ve/a*(first-full*a)+(full+capped*.5)*(dv-first))/Math.max(.001,dv)
 return {seconds:full+capped,center}
}

// Predict in a heliocentric frame without generating months of future
// ephemerides. For Earth, advance the Earth–Moon barycentre and lunar
// relative orbit separately. The live coast uses the full ephemeris and
// each correction revises the solution from the current measured states.
function destination(e:Ephemeris,target:Destination,time:number){
 if(target==='jupiter'){
  const giant=e.relative(target,'sun',e.time)
  let mu=B.jupiter.mu
  for(const id of ['io','europa','ganymede','callisto'] as const){
   const moon=e.relative(id,'sun',e.time)
   mu+=B[id].mu
   giant.p.lerp(moon.p,B[id].mu/mu);giant.v.lerp(moon.v,B[id].mu/mu)
  }
  advanceEllipse(giant,time-e.time,B.sun.mu+mu)
  return giant
 }
 if(target!=='earth')return localSolarState(target,time)
 const earth=e.relative('earth','sun',e.time),moon=e.relative('moon','earth',e.time)
 const mu=B.earth.mu+B.moon.mu,ratio=B.moon.mu/mu
 earth.p.addScaledVector(moon.p,ratio);earth.v.addScaledVector(moon.v,ratio)
 advanceEllipse(earth,time-e.time,B.sun.mu+mu)
 advanceEllipse(moon,time-e.time,mu)
 earth.p.addScaledVector(moon.p,-ratio);earth.v.addScaledVector(moon.v,-ratio)
 return earth
}

function plan(s:Craft,d:Instruments,e:Ephemeris,target:Destination,radius:number){
 const start=e.relative(d.id,'sun',e.time),sense=cross(start.p,start.v).normalize()
 const opposite=sense.clone().negate()
 const speed=circular(B[target],radius)
 const orbit=elements(d.b,s.p,s.u)
 const saturn=target==='saturn'||d.id==='saturn',far=outer(target)||outer(d.id)
 const ceres=target==='ceres'||d.id==='ceres'
 const distant=!ceres&&(earthLink(target)||earthLink(d.id))
 const maxBurn=Math.min(distant?1560:1400,orbit.period*(distant?.28:outer(target)?.24:.18))
 let best:Arc|undefined,score=Infinity
 const consider=(days:number,reverse=false)=>{
  const end=e.time+days*day,finish=destination(e,target,end)
  const normal=reverse?opposite:sense
  const path=lambert(start.p,finish.p,days*day,B.sun.mu,normal)
  if(!path||!clearOfSun(start.p,finish.p,path,normal))return
  const out=path.departure.sub(start.v),excess=path.arrival.distanceTo(finish.v)
  const brake=Math.sqrt(2*speed**2+excess**2)-speed
  const candidate=departureTime(s,d,e,()=>out)
  if(!Number.isFinite(candidate.best))return
  const burn=pulse(s,candidate.best),capture=pulse(s,brake)
  const thrust=burn.seconds<=maxBurn&&capture.seconds<=1600
  // Longer burns and outer-planet corrections need more trim reserve.
  const reserve=(outer(target)?720:185)+.46*Math.max(0,burn.seconds+capture.seconds-200)
  const cost=candidate.best+brake+reserve
  // Prefer a shorter viable crossing when a large tank can afford it.
  // If none are viable, keep the closest solution for an explanation.
  const value=candidate.best+brake+days*clamp((s.deltaV-7500)/1100,.35,18)+
   (thrust&&cost<=s.deltaV?0:1e6)
  if(value>=score)return
  const center=candidate.when+(candidate.when-burn.center-e.time<10+Math.PI/s.spec.slew?orbit.period:0)
  score=value
  best={end,center,aim:candidate.burn,cost,thrust,reverse}
 }
 const horizon=distant?2300:saturn?1540:far?1100:ceres?580:target==='mars'||d.id==='mars'?320:185
 const interval=distant?60:saturn?40:far?30:ceres?15:10
 for(let days=distant?750:far?220:60;days<=horizon;days+=interval){
  consider(days)
  if(distant)consider(days,true)
 }
 if(best){
  const days=(best.end-e.time)/day
  for(let n=-4;n<=4;n++)if(n)consider(days+Math.ceil(interval/8)*n,best.reverse)
 }
 return best
}

// Predict just the powered segment in the local gravity well and adjust
// its vector for the finite burn. These copies never drive the live ship.
function trial(s:Craft,b:Body,impulse:V){
 const p=s.p.clone(),u=s.u.clone(),axis=impulse.clone().normalize()
 let left=impulse.length(),mass=s.mass,minimum=p.length()
 const force=s.available*mass
 for(let i=0;i<1200&&left>1e-5;i++){
  const a=Math.min(s.spec.accelLimit,force/mass)
  const h=Math.min(1.5,-Math.expm1(-left/s.exhaust)*s.exhaust/a)
  const dv=-s.exhaust*Math.log1p(-a*h/s.exhaust)
  u.addScaledVector(grav(b,p),.5*h).addScaledVector(axis,.5*dv)
  p.addScaledVector(u,h)
  u.addScaledVector(grav(b,p),.5*h).addScaledVector(axis,.5*dv)
  minimum=Math.min(minimum,p.length())
  left-=dv;mass*=Math.exp(-dv/s.exhaust)
 }
 return {p,u,minimum}
}

function solve(s:Craft,b:Body,initial:V,excess?:V){
 const impulse=initial.clone()
 for(let n=0;n<8;n++){
  const {p,u,minimum}=trial(s,b,impulse)
  if(minimum<b.r+b.atmos+3000)return
  const desired=excess?departure(b.mu,p,excess):tangent(u,p.clone().normalize()).multiplyScalar(circular(b,p.length()))
  const error=desired.sub(u)
  if(error.length()<.05)return impulse
  impulse.add(error)
 }
 return impulse
}

export class SolarTransfer{
 phase:Stage='parking'
 error=''
 captured=false
 rate=1
 label='Planning interplanetary departure'
 cost=0
 duration=0
 private start=0
 private center=0
 private retime=0
 private end=0
 private normal=v()
 private peri=0
 private burn=new Burn(v())
 private out=v()
 private checks:number[]=[]
 private next=0
 private ignition=Infinity
 private origin:Key
 constructor(s:Craft,d:Instruments,e:Ephemeris,readonly target:Destination,altitude:number){
  this.origin=d.id
  const orbit=elements(d.b,s.p,s.u)
  // The lunar return ends in an Earth orbit about a sidereal day long.
  const maxPeriod=d.id==='earth'||d.id==='jupiter'?95000:45000
  if(!solarRoute(d.id,target)||orbit.e>.08||orbit.pe<d.b.atmos+5000||!Number.isFinite(orbit.period)||orbit.period>maxPeriod){
   this.error='Start the transfer in a nearly circular parking orbit around '+d.b.name+'.'
   return
  }
  if(!(s.available>0)){this.error='Restore engine power before departure.';return}
  const b=B[target]
  this.peri=b.r+altitude
  const arc=plan(s,d,e,target,this.peri)
  if(!arc){this.error='No safe departure window from this orbit around '+d.b.name+'.';return}
  const injection=pulse(s,arc.aim.length())
  this.start=arc.center-injection.center
  this.center=arc.center
  this.retime=Math.max(15,injection.center*.12)
  this.end=arc.end
  this.duration=arc.end-e.time
  this.cost=arc.cost
  if(this.cost>s.deltaV){
   this.error='Transfer to '+b.name+' needs about '+(this.cost/1000).toFixed(2)+' km/s of Δv from this orbit.'
   return
  }
  if(!arc.thrust){
   this.error='Thrust is too low for a direct escape and capture from this orbit.'
   return
  }
  const start=e.relative(d.id,'sun',arc.center)
  this.normal=cross(start.p,start.v).normalize()
  if(arc.reverse)this.normal.negate()
  const finish=destination(e,target,this.end)
  const exact=lambert(start.p,finish.p,this.end-arc.center,B.sun.mu,this.normal)
  if(!exact||!clearOfSun(start.p,finish.p,exact,this.normal)){
   this.error='No safe solar trajectory from this departure window.'
   return
  }
  this.out=exact.departure.sub(start.v)
  this.burn=new Burn(arc.aim)
  this.checks=[.073,.41,.76,.93,.982].map(x=>e.time+x*this.duration)
  this.next=this.checks.shift()!
  this.label='Awaiting '+d.b.name+' departure'
 }
 get coasting(){return this.phase==='coast'||this.phase==='escape'||this.phase==='parking'||this.phase==='approach'}
 maxStep(d:Instruments,t:number){
  const free=Math.sqrt(d.r**3/d.b.mu)
  if(this.phase==='parking')return Math.max(.02,Math.min(7,.006*free,this.start-t))
  if(this.phase==='escape')return Math.min(.003*free,500)
  if(this.phase==='coast')return d.id==='sun'?
   Math.max(.2,Math.min(7200,.02*free,.02*d.r/Math.max(1,d.speed),this.next-t,(this.end-t)*.045)):1
  if(this.phase==='approach')return Math.max(.1,Math.min(.005*free,.009*d.r/d.speed,280,(this.ignition-t)*.65))
  return this.phase==='trim'?.34:.32
 }
 private correction(s:Craft,e:Ephemeris){
  const time=this.end-e.time,planet=destination(e,this.target,this.end)
  const arc=lambert(s.p,planet.p,time,B.sun.mu,this.normal)
  if(!arc)return
  // Aim beside the planet. Gravity bends the incoming asymptote toward
  // the specified periapsis, where the capture engine can brake efficiently.
  const incoming=arc.arrival.sub(planet.v),b=B[this.target]
  const impact=this.peri*Math.sqrt(1+2*b.mu/(this.peri*incoming.lengthSq()))
  const aim=planet.p.addScaledVector(cross(incoming,b.pole).normalize(),impact)
  const corrected=lambert(s.p,aim,time,B.sun.mu,this.normal)
  if(corrected&&clearOfSun(s.p,aim,corrected,this.normal))return corrected.departure.sub(s.u)
 }
 direct(s:Craft,d:Instruments,e:Ephemeris,dt:number):Thrust{
  const time=e.time,id=d.id,b=B[this.target],idle=(dir=s.u)=>coast(dir,d.n)
  const fail=(why:string)=>{this.error=why;return idle()}
  if(!(s.available>0))return fail('Propellant exhausted')
  if(time>this.end+4*day)return fail('Encounter with '+b.name+' lost.')
  if(this.phase==='parking'){
   this.rate=clamp((this.start-time)*.75,22,6500)
   if(time<this.start-.0001)return idle(this.burn.planned)
   const impulse=solve(s,d.b,this.burn.planned,this.out)
   // A long burn centred on the ideal impulsive departure can initially
   // point below the horizon. Coast to a safer angle and solve again from
   // the actual state. Keep the engine off until the whole arc clears.
   if(!impulse&&time+this.retime<this.center){
    this.start=time+this.retime
    this.label='Adjusting departure angle'
    return idle(this.burn.planned)
   }
   if(!impulse||impulse.length()>s.deltaV)return fail('Unsafe departure from '+d.b.name+' orbit.')
   this.burn.begin(s,impulse)
   this.phase='injection'
  }
  if(this.phase==='injection'||this.phase==='trim'){
   const first=this.phase==='injection'
   this.rate=first?72:22
   this.label=first?d.b.name+' escape burn':'Correcting solar transfer'
   const thrust=this.burn.deliver(s,d,dt)
   if(thrust)return thrust
   this.phase=first?'escape':'coast'
  }
  if(this.phase==='escape'){
   if(id===this.origin){
    this.rate=clamp(d.r/1800,120,56000)
    this.label='Departing '+d.b.name
    if(time>this.start+(outer(id)?120:8)*day)return fail('Escape burn did not clear '+d.b.name+' orbit.')
    return idle()
   }
   this.phase='coast'
  }
  if(this.phase==='coast'){
   if(id===this.target)this.phase='approach'
   else if(id!=='sun')return fail('Unexpected encounter with '+d.b.name+'.')
   else{
    if(time>this.end)return fail('Missed the approach to '+b.name+'.')
    this.rate=clamp(Math.min(this.next-time,this.end-time)*1.8,3200,520000)
    this.label='Solar coast to '+b.name
    if(time>=this.next-.01){
     const dv=this.correction(s,e)
     this.next=this.checks.shift()??Infinity
     if(!dv||!Number.isFinite(dv.length()))return fail('Unable to retarget '+b.name+'.')
     if(dv.length()>s.deltaV)return fail('Insufficient propellant for correction.')
     if(dv.length()>.025){
      this.burn.begin(s,dv);this.phase='trim';this.rate=12
      return idle(dv)
     }
    }
    return idle()
   }
  }
  if(id!==this.target)return fail('Lost the approach to '+b.name+'.')
  if(this.phase==='approach'){
   this.label='Setting '+b.name+' periapsis'
   const peri=this.peri
   const vp=Math.sqrt(Math.max(0,d.speed**2+2*b.mu*(1/peri-1/d.r)))
   const diff=vp*peri/d.r-d.tangential
   const speed=circular(b,peri)
   const span=pulse(s,Math.max(0,vp-speed))
   // The radial speed stops growing well before periapsis. Use hyperbolic
   // time of flight, then centre the finite impulse on closest approach.
   const orbit=elements(b,s.p,s.u)
   if(!(orbit.e>1&&orbit.a<0&&Number.isFinite(orbit.a)))return fail('Unexpected capture trajectory at '+b.name+'.')
   const axis=-orbit.a
   const sinh=-d.r*d.vr/(orbit.e*Math.sqrt(b.mu*axis))
   const until=Math.sqrt(axis**3/b.mu)*(orbit.e*sinh-Math.asinh(sinh))-span.center
   this.ignition=time+until
   this.rate=clamp((d.r-peri)/Math.max(1,-d.vr)*.65,8,35000)
   const retro=cross(orbit.periDir,orbit.normal)
   if(until<=.5||d.r<peri){
    const command=solve(s,b,retro.multiplyScalar(vp-speed))
    if(!command||command.length()>s.deltaV)return fail('Unable to brake into '+b.name+' orbit.')
    this.burn.begin(s,command)
    this.phase='capture'
   }else if(Math.abs(diff)>.11&&d.r-peri>30000&&until>Math.max(45,Math.PI/s.spec.slew+10)){
    const aim=d.pro.clone().multiplyScalar(Math.sign(diff))
    this.rate=18
    return {dir:aim,up:d.n,acc:s.forward.dot(aim)>.99998?Math.min(s.available,Math.abs(diff)/dt):0}
   }else return idle(retro)
  }
  this.rate=52;this.label=b.name+' orbit insertion'
  const thrust=this.burn.deliver(s,d,dt)
  if(thrust)return thrust
  this.captured=true
  return idle(d.pro)
 }
}
