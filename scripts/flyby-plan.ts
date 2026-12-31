// Rebuild the optional Earth-to-Jupiter trajectory using the game's own
// ephemeris and forces. Run scripts/flyby-orbits.ts first to create the cache.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {B,type State,type Key,Ephemeris,grav} from '../src/sim/world'
import {localSolarState} from '../src/sim/solar-orbits'
import {lambert} from '../src/sim/orbit'
import {vehicles} from '../src/sim/vehicles'
import {LIGHT,G0,V,v,tangent,cross,delta} from '../src/sim/math'
import {incoming,orbit,RJ,day,sign,date} from '../src/expedition/assist/dynamics'
import {Matrix3} from 'three'
import {strict as assert} from 'node:assert'
const data=readFileSync('checks/assist/ephemeris.f64')
const reference=new Float64Array(data.buffer,data.byteOffset,data.byteLength/8)
const step=7200
const ids:Key[]=['sun','earth','moon','jupiter','io','europa','ganymede','callisto','mercury','venus','mars','saturn','uranus','neptune']
const frames=reference.length/48,n=ids.length
const secondary=['mercury','venus','mars','saturn','uranus','neptune'] as const
const positions=new Float64Array(frames*(n-1)*6)
for(let i=0;i<frames;i++){
 const ix=i*(n-1)*6
 for(let k=1;k<8;k++)for(let j=0;j<6;j++)positions[ix+6*(k-1)+j]=reference[48*i+6*k+j]-reference[48*i+j]
 for(let k=0;k<secondary.length;k++){
  const t=localSolarState(secondary[k],i*step)
  t.p.toArray(positions,ix+42+k*6);t.v.toArray(positions,ix+45+k*6)
 }
}
function sample(t:number,k:number,p=v(),u?:V){
 const i=Math.floor(t/step),j=(i*(n-1)+k-1)*6,j2=j+(n-1)*6,a=positions,x=t/step-i,y=1-x
 for(let d=0;d<3;d++){
  const m=a[j+d],delta=a[j2+d]-m,vm=a[j+d+3],vn=a[j2+d+3]
  p.setComponent(d,m+x*x*(3-2*x)*delta+x*y*step*(vm*y-vn*x))
  if(u)u.setComponent(d,6*x*y*delta/step+vm*y*(1-3*x)+vn*x*(3*x-2))
 }
 return p
}
function body(t:number,k:number){const u=v();return {p:sample(t,k,v(),u),v:u}}
const V0=v(),V1=v(),V2=v()
function gravity(p:V,t:number){
 const total=grav(B.sun,p,v(),t)
 for(let k=1;k<n;k++){
  const m=B[ids[k]]
  const r=sample(t,k,V0)
  const d=V1.subVectors(p,r)
  // Differential acceleration in a nonrotating heliocentric frame.
  total.add(grav(m,d,V2,t)).add(grav(m,r,V2,t))
 }
 return total
}
const launchDay=336,travelDays=696
const start=launchDay*day,finish=start+travelDays*day
const earth=body(start,1),jupiter=body(finish,3)
const aimTime=finish-12*day
const aimPlanet=body(aimTime,3)
const arc=lambert(earth.p,jupiter.p,finish-start,B.sun.mu,cross(earth.p,earth.v))!
const guess=delta(arc.departure,earth.v),arrival=delta(arc.arrival,jupiter.v)
const radial=B.earth.r+420000,mu=B.earth.mu,circ=Math.sqrt(mu/radial)
const spec=vehicles.pl01,F=spec.thrust,ve=spec.isp*G0,m0=spec.dry+spec.propellant,ac=spec.accelLimit
// Continuous finite burn with the same full-thrust and acceleration limits
// as Flight. Stop at a solved velocity integral, with no midcourse impulse.
const m1=F/ac,t1=ve*(m0-m1)/F,dv1=ve*Math.log(m0/m1)
const mass=(s:number)=>s<t1?m0-s*F/ve:m1*Math.exp((t1-s)*ac/ve)
const thrust=(s:number)=>Math.min(ac,F/mass(s))
function departure(u:V){
 const dv=Math.sqrt(2*mu/radial+u.lengthSq())-circ,burn=t1+(dv-dv1)/ac
 const normal=tangent(cross(earth.p,earth.v),u.clone().normalize())
 const P=u.clone().normalize().applyAxisAngle(normal,-Math.acos(-1/(1+radial*u.lengthSq()/mu)))
 const dir=cross(normal,P)
 const pos=P.clone().applyAxisAngle(normal,-.565*burn*circ/radial)
 const s={p:pos.clone().multiplyScalar(radial).add(earth.p),v:cross(normal,pos).multiplyScalar(circ).add(earth.v)}
 return {dv,burn,dir,s}
}
function advance(s:State,h:number,t:number,dir:V|null){
 const {p,v:u}=s
 const accel=(pos:V,time:number)=>{
  const a=gravity(pos,time)
  return dir?a.addScaledVector(dir,thrust(time-start)):a
 }
 const a=accel(p,t)
 const v2=u.clone().addScaledVector(a,h/2)
 const b=accel(p.clone().addScaledVector(u,h/2),t+h/2)
 const v3=u.clone().addScaledVector(b,h/2)
 const c=accel(p.clone().addScaledVector(v2,h/2),t+h/2)
 const v4=u.clone().addScaledVector(c,h)
 const d=accel(p.clone().addScaledVector(v3,h),t+h)
 p.addScaledVector(u,h/6).addScaledVector(v2,h/3).addScaledVector(v3,h/3).addScaledVector(v4,h/6)
 u.addScaledVector(a,h/6).addScaledVector(b,h/3).addScaledVector(c,h/3).addScaledVector(d,h/6)
}
const rp=2.3*RJ,tilt=.42
function target(vin:V){return incoming(vin,rp,jupiter.v.clone().negate(),tilt).state(aimTime-finish).p.add(aimPlanet.p)}
function asymptote(r:V,u:V){
 const gm=B.jupiter.mu,excess=Math.sqrt(u.lengthSq()-2*gm/r.length()),h=cross(r,u),vec=cross(u,h).divideScalar(gm).sub(r.clone().normalize())
 const e=vec.length(),P=vec.normalize(),Q=cross(h.normalize(),P)
 return Q.multiplyScalar(excess*Math.sqrt(1-1/(e*e))).addScaledVector(P,excess/e)
}
const bodies=(t:number)=>({e:body(t,1),j:body(t,3)})
const fmt=(x:number)=>+x.toFixed(5)
type Collector=(t:number,s:State,lag:number)=>void
function predict(u:V,stop=aimTime,save?:Collector,refine=1){
 const plan=departure(u),{burn,s,dir}=plan
 let t=start,lag=0,peri=Infinity,when=0,closest=Infinity,speed=0
 const cut=start+burn
 while(t+1e-8<stop){
  save?.(t,s,lag)
  const de=s.p.distanceTo(sample(t,1)),dj=s.p.distanceTo(sample(t,3))
  const burn=t<cut-1e-8
  if(dj<peri){peri=dj;when=t;speed=delta(s.v,body(t,3).v).length()}
  const planStep=burn?.8:Math.min(14400,.006*de/18000,.006*dj/24000)
  let h=Math.min(planStep/refine,stop-t)
  if(burn)h=Math.min(h,cut-t,t<start+t1-1e-8?start+t1-t:Infinity)
  if(dj<2.1e9)for(let k=4;k<=7;k++)closest=Math.min(closest,s.p.distanceTo(sample(t,k))/B[ids[k]].r)
  if(save){
   const b=de<B.earth.soi?1:dj<B.jupiter.soi?3:0
   const ref=b?body(t,b):{p:v(),v:v()}
   lag+=h*(1-Math.sqrt(1-(2*B[ids[b]].mu/s.p.distanceTo(ref.p)+s.v.distanceToSquared(ref.v))/LIGHT**2))
  }
  advance(s,h,t,burn?dir:null)
  t+=h
 }
 save?.(t,s,lag)
 const r=delta(s.p,aimPlanet.p),velocity=delta(s.v,aimPlanet.v)
 const vin=asymptote(r,velocity)
 return {s,plan,vin,peri,when,speed,closest}
}
function shoot(u:V,aim:V,steps:number,refine=1){
 for(let trial=0;trial<steps;trial++){
  const result=predict(u,aimTime,undefined,refine),err=delta(aim,result.s.p)
  console.log(trial,'aim error km',fmt(err.length()/1e3),'fuel kg',fmt(mass(result.plan.burn)-spec.dry))
  if(err.length()<10)return result
  const k=err.length()>1e9?.05:.004
  const [a,b,c]=[v(k),v(0,k),v(0,0,k)].map(q=>predict(u.clone().add(q),aimTime,undefined,refine).s.p.sub(result.s.p).divideScalar(k))
  const inv=new Matrix3().set(a.x,b.x,c.x,a.y,b.y,c.y,a.z,b.z,c.z).invert()
  const step=err.applyMatrix3(inv).clampLength(0,450)
  u.add(step)
 }
 return predict(u,aimTime,undefined,refine)
}
const candidate=guess.clone(),fix=v()
console.log('Window',date(start),date(finish),'initial',guess.toArray().map(fmt),arrival.toArray().map(fmt))
let aim=target(arrival)
for(let i=0;i<7;i++){
 const hit=shoot(candidate,aim,i?5:12)
 const next=target(hit.vin),residual=next.distanceTo(aim)
 console.log('Iteration',i,'incoming',hit.vin.toArray().map(fmt),fmt(residual/1e3))
 aim=next
 if(residual<50)break
}
const end=finish+7*day
const dataOut:number[]=[]
const ready=departure(candidate)
let last=-Infinity
const mission=predict(candidate,end,(t,s,lag)=>{
 const elapsed=t-start
 const active=elapsed<ready.burn-1e-8
 const dt=active?2:elapsed<4200?12:elapsed<day?90:elapsed<2*day?600:t<finish-5*day?10800:120
 if(t-last<dt&&Math.abs(elapsed-ready.burn)>1e-7&&t<end-1e-6)return
 last=t
 dataOut.push(elapsed,...s.p.toArray(),...s.v.toArray(),mass(Math.min(elapsed,ready.burn))-spec.dry,lag)
})
const actual=predict(candidate,end,undefined,2)
const {peri,when,closest,speed,plan:{dv,burn,dir}}=mission
console.log('Departure',candidate.toArray().map(fmt),'dV',fmt(dv),'in',fmt(burn),'s')
console.log('Jupiter',fmt(peri/RJ),'RJ at T+',fmt((when-start)/day),'days',fmt(speed/1e3),'km/s, moon clearance',fmt(closest))
console.log('With half step',fmt(actual.peri/RJ),fmt(actual.closest),'residual km',fmt((actual.peri-peri)/1000))
assert.ok(peri>1.8*RJ&&peri<2.6*RJ&&closest>4&&mass(burn)>spec.dry&&Math.abs(peri-actual.peri)<RJ*.008)
const stride=2,chunk=step*stride,from=start/step,to=end/step
const samples:number[]=[]
for(let i=from;i<=to;i+=stride)samples.push(...reference.subarray(i*48,(i+1)*48))
const header=[20261228,start,end-start,burn,dv,...dir.toArray(),when-start,peri,speed,chunk,samples.length/48,dataOut.length/9]
const payload=new Float64Array([...header,...dataOut,...samples])
mkdirSync('public/trajectories',{recursive:true})
writeFileSync('public/trajectories/jupiter.bin',new Uint8Array(payload.buffer))
console.log('Saved',payload.byteLength,'bytes',header)
