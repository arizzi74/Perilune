import {v,V,delta,clamp} from './math'
import {B,Ephemeris,Id,Key,ids,regionOf,systems} from './world'

// Fraction of one uniformly bright disk visible behind a circular occulter.
// Radii and centre separation must all use the same projected units.
export function diskLight(d:number,r:number,s:number){
 if(d>=r+s)return 1
 if(d<=Math.abs(r-s))return r>=s?0:1-r*r/(s*s)
 const x=(d*d+(r-s)*(r+s))/(2*d)
 const cap=(u:number)=>{
  const a=Math.acos(clamp(u,-1,1))
  return a-Math.sin(a)*Math.cos(a)
 }
 return clamp(1-(cap(x/r)*(r/s)**2+cap((d-x)/s))/Math.PI)
}

// Angular radii in the observer's sky. d is perpendicular to the source
// direction, z parallel. atan2 resolves tiny separations and also allows
// one edge of a star to rise while its center is still below the horizon.
// Below the reference ellipsoid the local horizon is the tangent plane.
export function diskAngles(d:number,z:number,radius:number,sourceSine:number){
 return {separation:Math.atan2(d,z),source:Math.asin(Math.min(1,sourceSine)),
  screen:Math.asin(Math.min(1,radius/Math.hypot(d,z)))}
}

// Project an oblate shadow by stretching the polar dimension to the
// equatorial radius. The penumbra width uses the finite angular Sun.
export function sunlight(e:Ephemeris,at:V,exclude?:Key){
 return emitterLight(e,at,'sun',exclude)
}

// A ship and a surface patch on the planet may see quite different
// fractions of the same star. Project only bodies in the source region.
export function emitterLight(e:Ephemeris,at:V,source:Key,exclude?:Key){
 const sun=delta(e.get(source).p,at),dist=sun.length(),size=B[source].r/dist
 if(dist<=B[source].r)return 1
 sun.divideScalar(dist)
 const cosine2=1-size*size
 let light=1
 for(const key of source==='sun'?ids:systems[regionOf(source)].members){
  if(key===exclude||key===source)continue
  const p=delta(e.get(key).p,at),b=B[key]
  const stretch=b.r/b.b-1
  const dir=stretch===0?sun:sun.clone().addScaledVector(b.pole,stretch*sun.dot(b.pole)).normalize()
  p.addScaledVector(b.pole,stretch*p.dot(b.pole))
  const z=p.dot(dir)
  // Reject bodies outside the cone before computing three angles. A
  // nearby limb can still intercept rays when z is slightly negative.
  if(z < -b.r*size||z>=dist)continue
  const d2=p.addScaledVector(dir,-z).lengthSq()
  if(d2*cosine2>(b.r+size*z)**2||d2===0&&z===0)continue
  const a=diskAngles(Math.sqrt(d2),z,b.r,size)
  light=Math.min(light,diskLight(a.separation,a.screen,a.source))
  if(light===0)return 0
 }
 return light
}

// A broad-phase test against the whole receiver. Project each candidate
// from the relevant star. The shader resolves the finite disk per fragment.
export function shadowCasters(e:Ephemeris,id:Id,light:V,source=e.lightSource(id)){
 const b=B[id],at=e.get(id).p,dist=e.get(source).p.distanceTo(at)
 const bodies:Id[]=[]
 if(dist<=B[source].r)return {bodies,width:0,inverse:0}
 const width=B[source].r/dist
 const p=v()
 for(const key of source==='sun'?ids:systems[regionOf(source)].members){
  if(key===id||key===source)continue
  p.copy(e.get(key).p).sub(at)
  const d=p.dot(light)
  if(d<=0||d>=dist)continue
  const span=B[key].r+b.r*1.04+width*(d+b.r)
  if(p.addScaledVector(light,-d).lengthSq()<=span*span)bodies.push(key)
 }
 // Keep the most prominent disks in the rare case of a rich conjunction.
 if(bodies.length>4){
  const scale=(id:Id)=>B[id].r/e.get(id).p.distanceTo(at)
  bodies.sort((a,b)=>scale(b)-scale(a));bodies.length=4
 }
 return {bodies,width,inverse:b.r/dist}
}
