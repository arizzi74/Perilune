import {imperialBodies,isImperialRegion,imperialMeridian} from '../imperium/orbits'
import {isSurvey,surveyAir,isSurveyStar} from './survey'
import {archiveAcceleration} from './survey-paths'
import states from './states.json'
import {integratedIds} from './catalog'
import {addedIds,AddedId,solar,isAdded} from './solar'
import {solarBodies,localSolarState} from './solar-orbits'
export * from './solar'
import {V,v,delta,cross,tangent,TAU,pole,clamp,RAD} from './math'
import {catalog,keplerAirTop,frontierAirTop,isFrontier,ids,outerIds,Id,Key,OuterId,SolarKey,exotic,regionOf,systems,parentOf,isCompact,isHole,outerState,State} from './catalog'
import {LIGHT} from './math'
export * from './catalog'
export const all:SolarKey[]=['sun',...ids]
const integrated=['sun',...integratedIds] as const
type Integrated=typeof integrated[number]
export const epoch=Date.UTC(2026,11,22,9) // TDB, JPL Horizons, axes ICRF x, z, -y
const jPole=pole(268.057,64.495)
// Moore et al., The Interior of Io, Table 5.1. The 1,821.6 km
// reference radius differs slightly from the mean radius of the map.
const ioScale=(1821.6/1821.49)**2,ioC22=558.8e-6*ioScale
export type Body={
 id:Key,name:string,mu:number,r:number,b:number,pole:V,spin:number,j2:number,
 orbit:number,soi:number,atmos:number,color:string,
}
function body(id:Key,gm:number,r:number,day:number,n:V,alt:number,soi:number,color:string,polar=r,j2=0,atm=0):Body{
 return {id,name:id.charAt(0).toUpperCase()+id.slice(1),mu:gm*1e9,r:r*1e3,b:polar*1e3,
   pole:n,spin:TAU/day,j2,orbit:alt*1e3,soi:soi*1e3,atmos:atm*1e3,color}
}
const beyond=Object.fromEntries([...outerIds,...imperialBodies].map(id=>{
 const {name,gm:mu,radius:r,period,alt,zone:soi,color}=catalog[id]
 const atmos=isSurvey(id)?surveyAir[id]??0:id==='kepler16b'?keplerAirTop:isFrontier(id)?frontierAirTop[id]:0
 return [id,{id,name,mu,r,b:r,pole:v(0,1),spin:TAU/period,j2:0,orbit:alt*1000,soi,atmos,color}]
})) as Record<OuterId,Body>
export const B:Record<Key,Body>={
 ...beyond,...solarBodies,
 sun:body('sun',132712440041.3,695700,2.2e6,pole(286.13,63.87),0,Infinity,'#ffecb8'),
 earth:body('earth',398600.435436,6378.137,86164.09,v(0,1),420,925000,'#6ebafa',6356.752,.00108262545,125),
 moon:body('moon',4902.800066,1737.4,27.32166*86400,pole(269.995,66.539),100,66100,'#cbcbd3'),
 jupiter:body('jupiter',126686531.9,71492,35729.711,jPole,4800,48200000,'#e5af7e',66854,.0146965735,1000),
 io:body('io',5959.91547,1821.49,1.769138*86400,jPole,130,7830,'#e9bd67',1821.49,1859.5e-6*ioScale),
 europa:body('europa',3202.7121,1560.8,3.551181*86400,jPole,140,9710,'#96cdeb'),
 ganymede:body('ganymede',9887.8328,2631.2,7.154553*86400,jPole,180,24600,'#c4b8a5'),
 callisto:body('callisto',7179.2834,2410.3,16.689018*86400,jPole,180,37600,'#a09f92')
}
export const bodies=ids.map(k=>B[k])
const ioStart=tangent(v().fromArray(states.jupiter).sub(v().fromArray(states.io)),jPole)
const ioQuarter=cross(jPole,ioStart)
const ioX=v()
function longAxis(time:number){
 const theta=time*B.io.spin
 return ioX.copy(ioStart).multiplyScalar(Math.cos(theta)).addScaledVector(ioQuarter,Math.sin(theta))
}
export function radius(b:Body,n:V){
 const s=b.pole.dot(n)
 return b.r/Math.sqrt(1+s*s*((b.r/b.b)**2-1))
}
// Unnormalized axisymmetric gravity field from Durante et al. (2020),
// table 2, reference radius 71,492 km. Keep terms through degree ten.
const coefficients=[0,0,14696.5735,-.0450,-586.6085,-.0723,34.2007,.120,-2.422,-.113,.181].map(a=>a*1e-6)
const field={radial:1,axial:0,well:1}
function jovianField(ratio:number,x:number){
 // With x = sin(planetocentric latitude), U = GM/r (1 - sum(Jn (R/r)^n Pn)).
 // The derivative recurrence stays finite at either rotation pole.
 let p0=1,p1=x,dp=1,t=ratio*ratio
 let radial=1,axial=0,well=1
 for(let n=2;n<coefficients.length;n++){
  const p=((2*n-1)*x*p1-(n-1)*p0)/n
  dp=n*p1+x*dp
  const factor=coefficients[n]*t
  radial-=factor*((n+1)*p+x*dp)
  axial+=factor*dp
  well-=factor*p
  p0=p1;p1=p;t*=ratio
 }
 field.radial=radial;field.axial=axial;field.well=well
 return field
}
export function potential(b:Body,r:number,n:V,time=0){
 const x=n.dot(b.pole)
 if(b.id==='io'){
  const limit=2*longAxis(time).dot(n)**2+x*x-1
  return b.mu/r*(1+(b.r/r)**2*(.5*b.j2*(1-3*x*x)+3*ioC22*limit))
 }
 return b.mu/r*(b.id==='jupiter'?jovianField(b.r/r,x).well:1+.5*b.j2*(b.r/r)**2*(1-3*x*x))
}
export function circular(b:Body,r:number){
 if(b.id==='jupiter')return Math.sqrt(b.mu/r*jovianField(b.r/r,0).radial)
 return Math.sqrt(b.mu/r*(1+1.5*b.j2*(b.r/r)**2))
}
export function grav(b:Body,p:V,to=v(),time=0){
 const r2=p.lengthSq(),r=Math.sqrt(r2),k=-b.mu/(r2*r)
 if(!b.j2)return to.copy(p).multiplyScalar(k)
 if(b.id==='jupiter'&&r<100*b.r){
  const g=jovianField(b.r/r,b.pole.dot(p)/r)
  return to.copy(p).multiplyScalar(k*g.radial).addScaledVector(b.pole,k*r*g.axial)
 }
 const d=b.pole.dot(p), j=1.5*b.j2*b.r*b.r/r2
 if(b.id==='io'&&r<1e3*b.r){
  // The permanent tidal bulge turns with the body. Projecting on the
  // long axis and pole avoids longitude divisions near the poles.
  const axis=longAxis(time),x=p.dot(axis),m=3*ioC22*b.r*b.r/r2
  const factor=1+j*(1-5*d*d/r2)+m*(5*(2*x*x+d*d)/r2-3)
  return to.copy(p).multiplyScalar(k*factor).addScaledVector(b.pole,2*k*(j-m)*d).addScaledVector(axis,-4*k*m*x)
 }
 return to.copy(p).multiplyScalar(k*(1+j*(1-5*d*d/r2))).addScaledVector(b.pole,2*k*j*d)
}
type Slice=Record<Integrated,State>
const slice=()=>Object.fromEntries(integrated.map(id=>[id,{p:v(),v:v()}])) as Slice
const dt=60
function initial(){
 const s=slice()
 for(const id of integratedIds){
  const data=states[id]
  s[id].p.fromArray(data)
  s[id].v.fromArray(data,3)
 }
 return s
}
// Acceleration of the centre of b due to a, for p = b.p - a.p. Include
// the reaction to b's nonspherical field on a, subtracting its monopole
// exactly once. Products of the two bodies' higher moments are omitted.
export function pairGravity(a:Body,b:Body,p:V,to:V,back:V,time:number){
 grav(a,p,to,time)
 if(b.j2){
  const r2=p.lengthSq()
  if(r2<1e6*b.r*b.r){
   back.copy(p).negate()
   grav(b,back,back,time).addScaledVector(p,-b.mu/(r2*Math.sqrt(r2)))
   to.addScaledVector(back,-a.mu/b.mu)
  }
 }
 return to
}
// Coupled Sun, planets and satellites with equal and opposite pair forces.
function kick(s:Slice,h:number,time:number){
 const diff=v(),a=v(),extra=v()
 for(let i=0;i<integrated.length;i++)for(let j=i+1;j<integrated.length;j++){
  const m=integrated[i],n=integrated[j],one=s[m],two=s[n],b=B[m],c=B[n]
  diff.subVectors(two.p,one.p)
  pairGravity(b,c,diff,a,extra,time)
  two.v.addScaledVector(a,h)
  one.v.addScaledVector(a,-h*c.mu/b.mu)
 }
}
// Fourth-order symmetric composition for the massive bodies. Adjacent
// half kicks are combined, so each 60-second step has four force evaluations.
const outer=dt/(2-Math.cbrt(2)),inner=dt-2*outer
function drift(s:Slice,h:number){for(const id of integrated)s[id].p.addScaledVector(s[id].v,h)}
function next(s:Slice,time:number){
 const t=slice()
 for(const id of integrated){t[id].p.copy(s[id].p); t[id].v.copy(s[id].v)}
 kick(t,outer*.5,time)
 drift(t,outer)
 kick(t,(outer+inner)*.5,time+outer)
 drift(t,inner)
 kick(t,(outer+inner)*.5,time+outer+inner)
 drift(t,outer)
 kick(t,outer*.5,time+dt)
 return t
}
function hermite(a:State,b:State,u:number,out:State){
 const k=u*u*(3-2*u), d=6*u*(1-u)/dt
 out.p.copy(a.p).lerp(b.p,k).addScaledVector(a.v,dt*u*(1-u)**2).addScaledVector(b.v,-dt*u*u*(1-u))
 out.v.subVectors(b.p,a.p).multiplyScalar(d).addScaledVector(a.v,(1-u)*(1-3*u)).addScaledVector(b.v,u*(3*u-2))
 return out
}
// In a local frame only the host, satellites in that system, Sun and
// massive planets have appreciable tides. In solar orbit keep every
// destination available for close approaches.
const primary=(id:SolarKey)=>parentOf(id)==='sun'?id:parentOf(id)
export const perturbers=Object.fromEntries(all.map(id=>[id,all.filter(other=>other!==id&&(
 id==='sun'||other==='sun'||other==='earth'||other==='jupiter'||(isAdded(other)&&solar[other].kind==='planet')
 ||primary(other)===primary(id)))])) as Record<SolarKey,SolarKey[]>
const freshState=()=>({p:v(),v:v()})
export class Ephemeris{
 time=0
 states=slice() as Record<SolarKey,State>
 private paths=Object.fromEntries(addedIds.map(id=>[id,{t:NaN,boundary:NaN,start:freshState(),end:freshState(),value:freshState()}])) as
  Record<AddedId,{t:number,boundary:number,start:State,end:State,value:State}>
 private samples:Slice[]=[initial()]
 private first=0
 private base(t:number){
  const id=Math.floor(t/dt)-this.first
  if(id<0)throw Error('Ephemeris outside retained interval')
  while(this.samples.length<=id+1)this.samples.push(next(this.samples[this.samples.length-1],dt*(this.first+this.samples.length-1)))
  return id
 }
 private meridians=new Map<Key,V>()
 constructor(){
  // Preserve direct indexing of the public state table without sampling
  // every minor body on each integration substep of a close approach.
  for(const id of addedIds)Object.defineProperty(this.states,id,{enumerable:true,get:()=>this.sample(id)})
  this.at(0)
  for(const id of ids){
   const b=B[id]
   // A secular synchronous spin leaves the expected optical libration for
   // eccentric satellites and keeps a stationary surface point truly fixed.
   const x=id==='earth'?v(1).applyAxisAngle(b.pole,225.94*RAD):
     id==='jupiter'?tangent(v(1),b.pole).applyAxisAngle(b.pole,.8):
     tangent(delta(this.get(parentOf(id)).p,this.get(id).p),b.pole)
   const w0=isAdded(id)?solar[id].orientation?.[2]:undefined
   if(w0!==undefined)x.copy(cross(v(0,1),b.pole).normalize()).applyAxisAngle(b.pole,(w0*RAD+b.spin*9851.875*86400)%TAU)
   this.meridians.set(id,x)
  }
 }
 // A forecast starts at the same integration boundary, even after the
 // rolling history has discarded thousands of earlier samples.
 snapshot(){
  const data=this.samples[this.base(this.time)]
  return {time:this.time,states:integrated.map(key=>[...data[key].p.toArray(),...data[key].v.toArray()])}
 }
 restore(seed:ReturnType<Ephemeris['snapshot']>){
  const first=slice()
  integrated.forEach((key,i)=>{
   first[key].p.fromArray(seed.states[i]);first[key].v.fromArray(seed.states[i],3)
  })
  for(const id of addedIds)this.paths[id].t=NaN
  this.neighborhood.time=this.force.time=NaN
  this.samples=[first];this.first=Math.floor(seed.time/dt)
  this.at(seed.time)
 }
 private sample(id:AddedId){
  const path=this.paths[id],t=this.time
  if(path.t!==t){
   const boundary=Math.floor(t/dt)*dt
   if(path.boundary!==boundary){
    if(path.boundary+dt===boundary){
     const old=path.start;path.start=path.end;path.end=old
    }else localSolarState(id,boundary,path.start)
    localSolarState(id,boundary+dt,path.end)
    path.boundary=boundary
   }
   const out=hermite(path.start,path.end,(t-boundary)/dt,path.value)
   const host=this.states[solar[id].parent]
   out.p.add(host.p);out.v.add(host.v)
   path.t=t
  }
  return path.value
 }
 predict(id:Key,t:number):State{
  if(exotic(id))return outerState(id,t)
  if(isAdded(id)){
   const state=localSolarState(id,t),host=this.predict(solar[id].parent,t)
   state.p.add(host.p);state.v.add(host.v)
   return state
  }
  const i=this.base(t)
  return hermite(this.samples[i][id],this.samples[i+1][id],(t%dt)/dt,{p:v(),v:v()})
 }
 relative(id:Key,origin:Key,t:number){
  const a=this.predict(id,t),b=this.predict(origin,t)
  return {p:a.p.sub(b.p),v:a.v.sub(b.v)}
 }
 at(t:number){
  this.time=t
  const i=this.base(t),u=(t%dt)/dt
  for(const id of integrated)hermite(this.samples[i][id],this.samples[i+1][id],u,this.states[id])
  if(i>=720){this.samples.splice(0,i-1);this.first+=i-1}
  return this.states
 }
 private outer=new Map<OuterId,{t:number,state:State}>()
 get(id:Key):State{
  if(!exotic(id))return this.states[id]
  let data=this.outer.get(id)
  if(!data){data={t:NaN,state:{p:v(),v:v()}};this.outer.set(id,data)}
  if(data.t!==this.time){outerState(id,this.time,data.state);data.t=this.time}
  return data.state
 }
 lightSource(id:Key):Key{
  if(!exotic(id))return 'sun'
  if(isSurveyStar(id)){
   const code=regionOf(id)
   return systems[code].members.find(k=>k!==id&&isSurveyStar(k))??id
  }
  return id==='hde'?'cygnus':id==='cygnus'?'hde':id==='k16a'?'k16dwarf':id==='quasar'||id==='lich'?id:systems[regionOf(id)].focus
 }
 sunDir(id:Key){return delta(this.get(this.lightSource(id)).p,this.get(id).p).normalize()}
 // Body fixed longitude zero and 90 degrees east in the inertial coordinate system
 axes(id:Key){
  const b=B[id],y=b.pole
  const x=(this.meridians.get(id)?.clone()||tangent(v(1),y)).applyAxisAngle(y,(b.spin*this.time+imperialMeridian(id))%TAU)
  return {x,y,z:cross(y,x)}
 }
 private neighborhood={time:NaN,center:v(),ids:[] as SolarKey[]}
 nearest(pos:V,frame:Key='sun',t=this.time):Key{
  if(exotic(frame)){
   const sys=systems[regionOf(frame)]
   let best=sys.focus,strength=-Infinity
   // Some Imperial planets have moons entirely inside their own chart.
   // Prefer the smallest containing sphere independent of catalogue order.
   const nested=isImperialRegion(regionOf(frame))
   let local:Key|undefined,zone=Infinity
   for(const id of sys.members){
    const dist2=pos.distanceToSquared((t===this.time?this.get(id):this.predict(id,t)).p)
    const g=B[id].mu/dist2
    if(g>strength){best=id;strength=g}
    if(id!==sys.focus&&dist2<B[id].soi**2){
     if(!nested)return id
     if(B[id].soi<zone){local=id;zone=B[id].soi}
    }
   }
   return local??best
  }
  // A broad phase for the many short steps of an approach or descent.
  // A body outside this padded volume cannot reach the ship until the sum
  // of ship displacement and body travel exhausts the margin. 120 km/s
  // exceeds the speed of every body in the catalog in this frame.
  const cache=this.neighborhood,margin=1e9
  if(!(Math.abs(t-cache.time)*120000+pos.distanceTo(cache.center)<margin)){
   cache.time=t;cache.center.copy(pos);cache.ids.length=0
   for(const id of ids){
    const p=(t===this.time?this.states[id]:this.predict(id,t)).p
    if(p.distanceToSquared(pos)<(B[id].soi+margin)**2)cache.ids.push(id)
   }
  }
  let winner:Key='sun',ratio=Infinity
  for(const id of cache.ids){
   const soi=B[id].soi
   if(soi>=ratio)continue
   const p=(t===this.time?this.states[id]:this.predict(id,t)).p
   if(p.distanceToSquared(pos)<soi*soi){winner=id;ratio=soi}
  }
  return winner
 }
 private force={time:NaN,origin:'sun' as SolarKey,p:v(),a:v()}
 // Acceleration relative to a translating, non-rotating primary-centred origin.
 gravity(origin:Key,pos:V,velocity?:V){
  if(exotic(origin)){
   const b=B[origin],o=this.get(origin).p
   const sum=grav(b,pos),d=v(),g=v(),a=v()
   // The sea and landing model use a separate planet-centered chart.
   if(origin==='miller')return sum
   // The chart follows prescribed barycentric ephemerides. Subtract the
   // acceleration of the actual coordinate origin. Replacing it by a fresh
   // gravity estimate would change the inertial force on crossing a Hill sphere.
   if(archiveAcceleration(origin,this.time,a)){
    sum.sub(a)
    for(const id of systems[regionOf(origin)].members){
     if(id===origin)continue
     d.subVectors(o,this.get(id).p).add(pos)
     sum.add(grav(B[id],d,g))
    }
    return sum
   }
   if(isCompact(origin)&&velocity){
    // Schwarzschild coordinate time, areal distance. The Newtonian
    // monopole is already in sum. The two velocity terms supply the
    // remaining radial and transverse parts of the geodesic equation.
    const r=pos.length(),u=b.mu/(r*LIGHT**2),lapse=Math.max(.001,1-2*u)
    const vr=velocity.dot(pos)/r,vt2=velocity.lengthSq()-vr**2
    const correction=u*(2*b.mu/r+vr**2/lapse-2*vt2)
    sum.addScaledVector(pos,correction/(r*r)).addScaledVector(velocity,2*u*vr/(r*lapse))
   }
   for(const id of systems[regionOf(origin)].members){
    if(id===origin)continue
    d.subVectors(o,this.get(id).p)
    grav(B[id],d,a)
    sum.add(grav(B[id],d.add(pos),g).sub(a))
   }
   return sum
  }
  // Kick-drift-kick samples identical end and start points on adjacent
  // steps. Reuse that force when gravity is independent of velocity.
  const f=this.force
  if(f.time===this.time&&f.origin===origin&&pos.equals(f.p))return f.a.clone()
  const o=this.states[origin].p
  const sum=grav(B[origin],pos,v(),this.time)
  const d=v(),a=v(),g=v()
  for(const id of perturbers[origin]){
   const other=B[id]
   d.subVectors(o,this.states[id].p)
   pairGravity(other,B[origin],d,a,g,this.time)
   sum.add(grav(other,d.add(pos),g,this.time).sub(a))
  }
  f.time=this.time;f.origin=origin;f.p.copy(pos);f.a.copy(sum)
  return sum
 }
}
export const limits=(id:Id)=>exotic(id)?{min:catalog[id].min,max:catalog[id].max}:isAdded(id)?{
 min:solar[id].min,max:solar[id].max??Math.max(solar[id].alt*1.25,Math.floor((B[id].soi*.45-B[id].r)/1000))
}:({
 min:id==='earth'?180:id==='jupiter'?1500:30,
 max:id==='earth'?100000:id==='jupiter'?1800000:Math.floor(B[id].soi*.45/1000-B[id].r/1000)
})
export function orbitHeight(id:Id,km:number|undefined){
 const l=limits(id)
 return clamp(km||B[id].orbit/1000,l.min,l.max)*1000
}

// Departing a kilometre-scale moon or a rubble pile should not require
// travelling beyond its entire sphere of influence. Clearance is measured
// above actual terrain, separately from the atmospheric interface.
export function jumpClearance(id:Key){
 return id==='sun'?8000:Math.min(8000,B[id].orbit*.35,limits(id).min*400)
}
