import samples from './solar-vectors.json'
import {v,pole,cross,TAU} from './math'
import {addedIds,AddedId,solar,isSolarAir,solarAirTop} from './solar'
import type {State} from './catalog'
import type {Body} from './world'

const span=36*86400
const solarGM=132712440041.3e9
const plutoSystem=975.43086643e9
const parentGM=(id:AddedId)=>{
 const host=solar[id].parent
 return host==='sun'?solarGM:host==='jupiter'?126686531.9e9:host==='pluto'?plutoSystem:solar[host].gm
}
// Kepler's equation in eccentric anomaly difference. This continues the
// last osculating state smoothly beyond the span of the Horizons samples.
function extend(data:number[],t:number,mu:number,out:State){
 const k=t<0?0:data.length-6
 out.p.fromArray(data,k);out.v.fromArray(data,k+3)
 return advanceEllipse(out,t<0?t:t-span,mu)
}
export function advanceEllipse(out:State,seconds:number,mu:number){
 const {p,v:u}=out
 const r=p.length(),a=1/(2/r-u.lengthSq()/mu),n=Math.sqrt(mu/a**3)
 const m=(seconds*n)%TAU
 const ec=1-r/a,es=p.dot(u)/Math.sqrt(mu*a)
 let x=m
 for(let j=0;j<12;j++){
  const c=Math.cos(x),s=Math.sin(x),dx=(x-ec*s+es*(1-c)-m)/(1-ec*c+es*s)
  x-=dx
  if(Math.abs(dx)<1e-13)break
 }
 const s=Math.sin(x),c=Math.cos(x),f=1-a/r*(1-c),g=(m-x+s)/n
 const radius=a*(1-ec*c+es*s),df=-Math.sqrt(mu*a)*s/(r*radius),dg=1-a/radius*(1-c)
 const px=p.x,py=p.y,pz=p.z
 p.multiplyScalar(f).addScaledVector(u,g)
 u.set(px*df+u.x*dg,py*df+u.y*dg,pz*df+u.z*dg)
 return out
}

// Six position/velocity pairs define one degree-11 Hermite polynomial.
// Evaluate its derivative for velocity. Subtract a nearby origin to keep
// precision when interpolating kilometre-scale orbits at billions of km.
const divisor=[-120,24,-12,12,-24,120]
const slope=[-137/60,-13/12,-1/3,1/3,13/12,137/60]
function interpolate(data:number[],t:number,mu:number,out:State){
 if(t<0||t>span)return extend(data,t,mu,out)
 const n=data.length/6,h=span/(n-1),q=t/h,index=Math.floor(q)
 if(q===index){
  out.p.fromArray(data,index*6)
  out.v.fromArray(data,index*6+3)
  return out
 }
 const first=Math.max(0,Math.min(index-2,n-6)),x=q-first
 const base=index*6,ox=data[base],oy=data[base+1],oz=data[base+2]
 let px=0,py=0,pz=0,vx=0,vy=0,vz=0
 for(let i=0;i<6;i++){
  const k=(i+first)*6,d=x-i
  let l=1/divisor[i],dl=0
  for(let j=0;j<6;j++)if(j!==i){dl=dl*(x-j)+l;l*=x-j}
  const a=1-2*slope[i]*d,b=l*l,c=2*l*dl
  const p=a*b,u=d*b*h,dp=(a*c-2*slope[i]*b)/h,du=b+d*c
  const rx=data[k]-ox,ry=data[k+1]-oy,rz=data[k+2]-oz
  px+=rx*p+data[k+3]*u;py+=ry*p+data[k+4]*u;pz+=rz*p+data[k+5]*u
  vx+=rx*dp+data[k+3]*du;vy+=ry*dp+data[k+4]*du;vz+=rz*dp+data[k+5]*du
 }
 out.p.set(ox+px,oy+py,oz+pz);out.v.set(vx,vy,vz)
 return out
}

// Pluto and all five satellites use their common barycenter. Translate
// back to parent-relative states so Pluto keeps its reflex motion and
// the small circumbinary moons do not inherit that motion a second time.
const offset={p:v(),v:v()}
export function localSolarState(id:AddedId,t:number,out:State={p:v(),v:v()}){
 const b=solar[id]
 // For a barycentric orbit, both separation and acceleration shrink by
 // the companion's mass fraction, hence the cube in the effective GM.
 const mu=id==='charon'?plutoSystem*(solar.pluto.gm/plutoSystem)**3:
  b.parent==='pluto'?plutoSystem:parentGM(id)+b.gm
 interpolate(samples[id],t,mu,out)
 if(id==='pluto'||b.parent==='pluto'){
  interpolate(samples.plutooffset,t,plutoSystem*(solar.charon.gm/plutoSystem)**3,offset)
  const k=id==='pluto'?1:-1
  out.p.addScaledVector(offset.p,k);out.v.addScaledVector(offset.v,k)
 }
 return out
}

export const solarBodies=Object.fromEntries(addedIds.map(id=>{
 const b=solar[id],{gm:mu,radius:r,polar:polarRadius,name,color,j2,orientation}=b
 const ref=localSolarState(id,0)
 const orbit=id==='eris'?localSolarState('dysnomia',0):ref
 const axis=orientation?pole(orientation[0],orientation[1]):cross(orbit.p,orbit.v).normalize().multiplyScalar(Math.sign(b.period))
 // The Laplace sphere severely underestimates the usable region of a
 // small moon. Use its Hill radius for local coordinates, and keep the
 // narrower Laplace region for the planets as for Earth and Jupiter.
 const ratio=mu/parentGM(id)
 const soi=ref.p.length()*(b.kind==='planet'?ratio**.4:Math.cbrt(ratio/3))
 const atmos=isSolarAir(id)?solarAirTop[id]:0
 return [id,{id,name,mu,r,b:polarRadius,pole:axis,spin:TAU/b.period,j2,orbit:b.alt*1000,soi,atmos,color}]
})) as Record<AddedId,Body>
