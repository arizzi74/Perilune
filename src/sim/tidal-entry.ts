import {v,V,tangent,TAU,smooth,clamp} from './math'
import {surveyState} from './survey'
import {B,grav} from './world'
import {apsisSpeed} from './orbit'
import {atmosphere,heatFlux,ablationRate} from './atmosphere'
import {surveyWind} from './giants'
import type {Craft} from './ship'

// WASP-12 b fills much of its Hill sphere. A two-body periapsis target
// alone can turn into an atmospheric miss or even a stellar escape.
// Screen potential ignition times against the same differential gravity
// as flight, with a spherical planet, a single star and a finite burn.
// The final screening integrates drag through the hypersonic portion
// of the encounter. Shallow entries can overheat before decelerating.
const body=B.wasp12b,star=B.wasp12
type State={p:V,u:V,t:number}
const copy=({p,u,t}:State)=>({p:p.clone(),u:u.clone(),t})
export function entryWindow(ship:Craft,epoch:number){
 const q={p:v(),v:v()},d=v(),g=v(),a=v()
 function gravity(s:State){
  const origin=surveyState('wasp12b',s.t,q).p
  grav(body,s.p,a)
  a.sub(grav(star,origin,g))
  return a.add(grav(star,d.addVectors(origin,s.p),g))
 }
 function coast(s:State,dt:number,thrust?:V){
  s.u.addScaledVector(gravity(s),dt/2)
  if(thrust)s.u.addScaledVector(thrust,dt/2)
  s.p.addScaledVector(s.u,dt)
  s.t+=dt
  s.u.addScaledVector(gravity(s),dt/2)
  if(thrust)s.u.addScaledVector(thrust,dt/2)
 }
 const accel=ship.available,thrust=accel*ship.mass,limit=ship.spec.accelLimit
 const period=TAU*Math.sqrt(ship.p.length()**3/body.mu)
 // Assume a fully deployed PL-01 shield pointing into the flow. Integrate
 // in small fractions of one scale height or 2% velocity loss. The actual
 // vehicle continues to fly with attitude, heating and structural limits.
 function capture(s:State,dv:number){
  const mass=ship.mass*Math.exp(-dv/ship.exhaust),east=v(),flow=v()
  let wear=ship.ablation
  for(let i=0;i<1400;i++){
   const r=s.p.length(),alt=r-body.r,vr=s.p.dot(s.u)/r
   if(vr>=0||alt>body.atmos)return
   const air=atmosphere('wasp12b',alt)
   const wind=surveyWind('wasp12b',Math.asin(clamp(s.p.dot(body.pole)/r,-1,1)))*smooth(air.pressure,.001,50)
   east.crossVectors(body.pole,s.p)
   flow.copy(s.u).addScaledVector(east,-body.spin).addScaledVector(east.normalize(),-wind)
   const speed=flow.length()
   if(speed<4500)return wear
   const drag=.5*air.density*speed**2*125*1.38/mass
   const dt=Math.min(15,45000/Math.max(1,-vr),.02*speed/Math.max(1,drag))
   wear+=dt*ablationRate(true,heatFlux('wasp12b',air.density,speed))
   if(wear>.965)return
   coast(s,dt,flow.multiplyScalar(-drag/speed))
  }
 }
 function trial(start:State,depth=1200000){
  const s=copy(start)
  let dv=0,steps=0
  for(;steps<120;steps++){
   const r=s.p.length(),n=s.p.clone().divideScalar(r),vr=s.u.dot(n)
   const pro=tangent(s.u,n)
   const need=s.u.dot(pro)-apsisSpeed(body,r,vr,n,body.r-depth,n)
   if(need<=.25)break
   if(need+dv>ship.deltaV||!thrust)return
   const mass=ship.mass*Math.exp(-dv/ship.exhaust)
   const acc=Math.min(limit,thrust/mass),dt=Math.min(3,need/acc)
   const impulse=-ship.exhaust*Math.log1p(-acc*dt/ship.exhaust)
   dv+=impulse
   coast(s,dt,pro.multiplyScalar(-impulse/dt))
  }
  if(steps>=120)return
  let falling=s.u.dot(s.p)<0
  const stop=s.t+period
  while(s.t<stop){
   const r=s.p.length(),alt=r-body.r
   if(r>body.soi)return
   if(falling&&s.u.dot(s.p)>=0)return
   if(alt<18e6&&s.u.dot(s.p)<0){
    const wear=capture(s,dv)
    if(wear!=null)return {delay:start.t-epoch,dv,depth,wear}
    return
   }
   falling||=s.u.dot(s.p)<0
   coast(s,40)
  }
 }
 const now={p:ship.p,u:ship.u,t:epoch},s=copy(now)
 while(s.t<epoch+period&&s.p.length()<body.soi){
  const pass=trial(s)
  if(pass)return pass
  for(let i=0;i<6;i++)coast(s,40)
  if(s.p.length()<=body.r+body.atmos)break
 }
 // Some pilot-selected planes escape before the next useful alignment.
 // Try a stronger retrograde burn here, subject to the same fuel budget.
 for(const depth of [8e6,16e6,24e6,32e6,40e6,48e6]){
  const pass=trial(now,depth)
  if(pass)return pass
 }
}
