import {clamp,mix} from '../../sim/math'
import {noise} from '../../sim/terrain'
import type {Key} from '../../sim/world'
import type {RiftSurvey} from './rift'

// A short, local survey immediately beneath the sea surface or ice roof.
// Hydrostatic readings are increments from the launch datum. The overburden
// pressure of an unknown ice shell is deliberately not included.
export class WaterColumn{
 readonly frozen:boolean
 readonly methane:boolean
 readonly density:number
 readonly limit:number
 private shore?:(x:number,z:number)=>number
 boundary?:(x:number,z:number)=>number
 channel?:RiftSurvey
 constructor(readonly id:Key,readonly gravity:number,private wet:(x:number,z:number)=>boolean,x=0,z=0){
  this.frozen=id==='europa'||id==='enceladus'
  this.methane=id==='titan'
  this.density=this.methane?498:this.frozen?1030:1025
  this.limit=this.frozen?230:this.methane?175:320
  this.center(x,z)
 }
 center(x:number,z:number){
  if(this.methane)this.shore=shoreDistance(this.wet,Math.round(x/5)*5,Math.round(z/5)*5)
 }
 pressure(depth:number){return this.density*this.gravity*Math.max(0,depth)*1e-5}
 roof(x:number,z:number){
  if(!this.frozen)return 0
  if(this.boundary)return this.boundary(x,z)
  if(this.channel)return this.channel.roof(x,z)
  // Fractured, uneven underside with downward keels. Only artificial
  // light penetrates this far below the surface of an icy moon.
  const a=x*.36+z*.93,b=.93*x-.36*z
  const ridge=Math.abs(Math.sin(.094*b+.82*Math.sin(.11*a)+noise(x*.11,31,z*.11)*.4))
  return -.16-4.1*noise(x*.079,47,z*.079)-1.12*noise(x*.22,41,z*.22)
   -Math.pow(1-ridge,2.7)*(1.6+7.5*noise(a*.085,b*.015,5))
 }
 bed(x:number,z:number){
  // The Earth preset is in the open Arabian Sea. Likewise, the oceans
  // below the ice are far deeper than the operating range of this scout.
  if(!this.shore)return -Infinity
  if(this.boundary)return this.boundary(x,z)
  const relief=42*noise(x*.012,31,z*.012)+26*noise(x*.04,7,z*.04)
  const ripples=Math.sin(x*.49+z*.13+Math.sin(z*.47))*1.13
  const away=this.shore(x,z)
  return -Math.min(3.2+away*.41,59+relief+ripples)
 }
}

// Approximate local bathymetry from the actual mesh shoreline. A chamfer
// transform gives all samples their distance to dry land in two sweeps.
function shoreDistance(wet:(x:number,z:number)=>boolean,cx:number,cz:number){
 const n=145,h=(n-1)/2,step=5
 const a=new Float32Array(n*n)
 for(let j=0;j<n;j++)for(let i=0;i<n;i++)a[j*n+i]=wet(cx+(i-h)*step,cz+(j-h)*step)?n:0
 for(const sign of [1,-1]){
  const index=(i:number)=>sign===1?i:n-1-i
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const k=index(j)*n+index(i)
   const prev=k-sign*n
   if(i)a[k]=Math.min(a[k],a[k-sign]+1)
   if(j){
    a[k]=Math.min(a[k],a[prev]+1)
    if(i)a[k]=Math.min(a[k],a[prev-sign]+Math.SQRT2)
    if(i<n-1)a[k]=Math.min(a[k],a[prev+sign]+Math.SQRT2)
   }
  }
 }
 return (x:number,z:number)=>{
  const u=clamp((x-cx)/step+h,0,n-1.001),w=clamp((z-cz)/step+h,0,n-1.001)
  const i=Math.floor(u),j=Math.floor(w),k=j*n+i
  return step*mix(mix(a[k],a[k+1],u-i),mix(a[k+n],a[k+n+1],u-i),w-j)
 }
}
