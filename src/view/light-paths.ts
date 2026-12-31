import * as T from 'three'

// Light travels in a plane through the center of the Schwarzschild metric.
// In units of the Schwarzschild radius let u = 1/r and b = impact parameter.
// (du/dφ)^2 = 1/b² - u² + u³. The second-order form below crosses the
// radial turning point continuously, including winding rays near b_crit.
export const criticalImpact=Math.sqrt(27)/2
// Angular radius of the shadow in an E=1 freely falling observer's frame.
// Solve b = r sin(theta)/(1 - cos(theta)/sqrt(r)) for the critical ray;
// the continuously signed square root switches branches at r = 3/2.
// This has no pole at r = 1. See https://arxiv.org/abs/1911.02190 .
export function fallShadow(r:number){
 const k=criticalImpact**2
 return Math.acos((k/Math.sqrt(r)+r*(r-1.5)*Math.sqrt(1+3/r))/(r*r+k/r))
}
export const columns=2048,rows=513,angularStep=4*Math.PI/(rows-1)
export function lightPath(inverseDistance:number,b:number,out?:Float32Array){
 const uv=1/b
 let u=inverseDistance,du=Math.sqrt(Math.max(0,uv*uv-u*u*(1-u)))
 let end=0,escape=-1,maximum=u
 if(out)out[0]=u
 const h=angularStep
 for(let j=1;j<rows;j++){
  const a=u*(1.5*u-1),y=u+.5*h*du,k=du+.5*h*a
  const p=y*(1.5*y-1),z=u+.5*h*k,l=du+.5*h*p
  const q=z*(1.5*z-1),w=u+h*l,m=du+h*q
  const next=u+h*(du+2*(k+l)+m)/6
  du+=h*(a+2*(p+q)+w*(1.5*w-1))/6
  if(out)out[j]=Math.min(1,next)
  maximum=Math.max(maximum,next)
  end=j
  if(next<0||next>=1){
   if(next<0)escape=h*(j-1+u/(u-next))
   break
  }
  u=next
 }
 if(out)out.fill(escape>=0?-.02:1,end+1)
 return {escape,maximum}
}
// The last row carries the escape angle. The disk shader only needs paths
// through 3π. Use the spare 4π row for the angle's half-float residual so
// the star field stays smooth under high magnification.
export class LightPaths{
 private data=new Uint16Array(columns*(rows+1))
 private last=NaN
 texture=new T.DataTexture(this.data,columns,rows+1,T.RedFormat,T.HalfFloatType)
 constructor(){
  this.texture.minFilter=this.texture.magFilter=T.LinearFilter
  this.texture.unpackAlignment=1
 }
 matches(inv:number){
  inv=Math.min(.99,inv)
  return Math.abs(this.last-inv)<.003*Math.max(.003,inv)
 }
 update(inv:number){
  inv=Math.min(.99,inv)
  if(this.matches(inv))return
  this.last=inv
  const arr=new Float32Array(rows)
  for(let i=0;i<columns;i++){
   const x=(i+.5)/columns,b=4*x/(1-x)
   const {escape}=lightPath(inv,b,arr)
   for(let j=0;j<rows;j++)this.data[j*columns+i]=T.DataUtils.toHalfFloat(arr[j])
   const hi=this.data[rows*columns+i]=T.DataUtils.toHalfFloat(escape)
   this.data[(rows-1)*columns+i]=T.DataUtils.toHalfFloat(escape-T.DataUtils.fromHalfFloat(hi))
  }
  this.texture.needsUpdate=true
 }
}
