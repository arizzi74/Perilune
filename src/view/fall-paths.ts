import * as T from 'three'
import {criticalImpact,fallShadow} from './light-paths'

// In a rain frame (radial free fall from rest at infinity) the radial
// component of a future ray is cos(theta) - 1/sqrt(r), for sight angle
// theta measured from the inward direction. Normalize the observed
// frequency to one. The conserved quantities are E=1-cos(theta)/sqrt(r)
// and |L|=r sin(theta). This tetrad also applies *inside* the horizon.
// r is in Schwarzschild radii. See https://arxiv.org/abs/0903.4717 .
//
// As in light-paths.ts, (du/dphi)^2 = E²/L² - u² + u³. Solving radial
// angles once per viewing cone allows the shader to resolve successive
// disk crossings without integrating one geodesic per pixel.
const nodes=[-.9602898564975363,-.7966664774136267,-.525532409916329,-.1834346424956498,
 .1834346424956498,.525532409916329,.7966664774136267,.9602898564975363]
const weights=[.1012285362903763,.2223810344533745,.3137066458778873,.362683783378362,
 .362683783378362,.3137066458778873,.2223810344533745,.1012285362903763]

// For b > b_crit with the observer on the outer branch, integrate from
// periapsis p (in inverse radius) to u. u=p-(q-p)sinh²x removes the
// square root at periapsis and resolves near-photon-sphere winding.
function fromPeriapsis(p:number,q:number,negative:number,u:number){
 const extent=Math.asinh(Math.sqrt(Math.max(0,p-u)/(q-p)))
 const count=1+Math.floor(extent),step=extent/count
 let sum=0
 for(let i=0;i<count;i++)for(let j=0;j<8;j++){
  const h=Math.sinh((i+.5+.5*nodes[j])*step)
  sum+=weights[j]/Math.sqrt(p-negative-(q-p)*h*h)
 }
 return step*sum
}

// For b < b_crit factor (du/dphi)^2 as
// (u-2/3)^2*(u+1/3) + delta². Integrate with u=2/3+delta*sinh(x).
function fromInfinity(u:number,b:number){
 // Deep inside, nearly radial rays can have b << 1 and span thousands
 // in u. Compactify the integration interval using b^(2/3)u=t/(1-t)^2.
 if(b<1){
  const scale=Math.cbrt(b),k=scale*scale,x=u*k
  const end=2*x/(1+2*x+Math.sqrt(1+4*x)),count=1+Math.floor(3*end)
  const step=end/count
  let sum=0
  for(let i=0;i<count;i++)for(let j=0;j<8;j++){
   const t=(i+.5+.5*nodes[j])*step,s=(1-t)*(1-t)
   sum+=weights[j]*(1+t)/Math.sqrt(s*s*s+t*t*(t-k*s))
  }
  return scale*step*.5*sum
 }
 const delta=Math.sqrt(Math.max(1e-18,1/(b*b)-4/27))
 const lo=-Math.asinh((2/3)/delta),hi=Math.asinh((u-2/3)/delta)
 const count=1+Math.floor((hi-lo)/2),step=(hi-lo)/count
 let sum=0
 for(let i=0;i<count;i++)for(let j=0;j<8;j++){
  const h=Math.sinh(lo+(i+.5+.5*nodes[j])*step)
  sum+=weights[j]/Math.sqrt(1+delta*h*h*h/(1+h*h))
 }
 return step*.5*sum
}

// Two angular distances give the radius at *all* crossings of the disk.
// At swept angle phi, the angle to use in the single exterior disk lookup
// is min(near+phi, escape-phi). The minimum handles the turning point.
export function fallPath(r:number,theta:number,shadow=fallShadow(r)){
 if(theta>=Math.PI)return {near:0,escape:0}
 if(theta<=0)return {near:r>3?0:Infinity,escape:Infinity}
 const c=Math.cos(theta),drift=1/Math.sqrt(r),energy=1-drift*c
 const inward=c>drift
 if(theta<=shadow&&(r<=3||energy<=0))return {near:Infinity,escape:Infinity}
 const b=r*Math.sin(theta)/energy
 if(b<=criticalImpact||theta<=shadow){
  const a=fromInfinity(1/r,Math.min(criticalImpact,b))
  return {near:a,escape:inward?Infinity:a}
 }
 // Avoid subtracting nearly equal cosines for weakly deflected rays.
 const t=(2/3)*Math.asin(criticalImpact/b)
 const p=(2*Math.sin(.5*t)**2+Math.sqrt(3)*Math.sin(t))/3
 const q=(1-p+Math.sqrt((1-p)*(1+3*p)))/2
 const negative=1-p-q
 const turn=fromPeriapsis(p,q,negative,0)
 const eye=fromPeriapsis(p,q,negative,1/r)
 return {near:turn-eye,escape:inward?turn+eye:turn-eye}
}

const columns=1536
// Use a logarithmic outer angular coordinate and concentrate sampling
// on either side of the critical curve. See fallCone in black-hole.frag.
export function fallAngle(x:number,shadow:number){
 if(x<.25)return shadow*(1-(1-4*x)**2)
 return shadow*(Math.PI/shadow)**(((x-.25)/.75)**2)
}
function texture(data:Uint16Array,w:number,h:number,format:T.PixelFormat){
 const tex=new T.DataTexture(data,w,h,format,T.HalfFloatType)
 tex.minFilter=tex.magFilter=T.LinearFilter
 tex.unpackAlignment=1
 return tex
}
const {fromHalfFloat,toHalfFloat}=T.DataUtils
function store(data:Uint16Array,at:number,x:number){
 const hi=data[at]=toHalfFloat(Math.min(48,x))
 data[at+1]=toHalfFloat(x===Infinity?0:x-fromHalfFloat(hi))
}

// The global disk inverse is reused at every observer radius. Integrate
// from infinity into the disk with scaled angle s=phi*sqrt(1+1/b²) to
// resolve near-radial rays. The emitting disk stops at the ISCO, r=3.
// We never need to integrate the singular central region here.
export function diskInverse(width=513,height=257){
 const data=new Uint16Array(width*height)
 const h=2.5/(height-1)
 for(let i=0;i<width;i++){
  const x=i/(width-1),b=3*x,den=Math.hypot(b,1-x)
  const k=(b/den)**2
  let u=0,v=(1-x)/den
  for(let j=0;j<height;j++){
   data[j*width+i]=toHalfFloat(u)
   if(u>.34)continue
   const a=k*u*(1.5*u-1),y=u+h*v*.5,d=v+h*a*.5
   const z=u+h*d*.5,e=v+h*k*y*(1.5*y-1)*.5
   const w=u+h*e,g=v+h*k*z*(1.5*z-1)
   u+=h*(v+2*(d+e)+g)/6
   v+=h*(a+2*k*(y*(1.5*y-1)+z*(1.5*z-1))+k*w*(1.5*w-1))/6
  }
 }
 const tex=texture(data,width,height,T.RedFormat)
 tex.needsUpdate=true
 return tex
}
export class FallPaths{
 private data=new Uint16Array(columns*4)
 readonly curves=texture(this.data,columns,1,T.RGBAFormat)
 readonly disk=diskInverse()
 private last=0
 shadow=0
 update(r:number){
  if(this.last===r)return
  this.last=r
  const shadow=this.shadow=fallShadow(r)
  for(let i=0;i<columns;i++){
   const theta=fallAngle((i+.5)/columns,shadow)
   const {near,escape}=fallPath(r,theta,shadow)
   // Half-float linear sampling works on mobile. Splitting each angle
   // avoids stair steps in the star field through a narrow lens.
   store(this.data,4*i,near)
   store(this.data,4*i+2,escape)
  }
  this.curves.needsUpdate=true
 }
}
