import {TAU} from '../../sim/math'
import type {P} from './batch'

// Mountains are made of concentric, not necessarily monotonic rings.
// The angular sectors share the same end points as Batch.join. Search
// just one pair of triangles per ring to put the boots on the mesh,
// including where a folded ridge doubles back over an earlier slope.
function triangle(x:number,z:number,a:P,b:P,c:P){
 const dx=x-a[0],dz=z-a[2]
 const ex=b[0]-a[0],ez=b[2]-a[2],fx=c[0]-a[0],fz=c[2]-a[2]
 const det=ex*fz-ez*fx
 if(Math.abs(det)<1e-8)return -Infinity
 const u=(dx*fz-dz*fx)/det,w=(dz*ex-dx*ez)/det
 if(u< -1e-8||w< -1e-8||u+w>1.00000001)return -Infinity
 return a[1]+u*(b[1]-a[1])+w*(c[1]-a[1])
}

export function ridgeHeight(rings:P[][],originX:number,originZ:number){
 const n=rings[0].length
 let lo=Infinity,hi=0
 for(const ring of rings)for(const p of ring){
  const r=(p[0]-originX)**2+(p[2]-originZ)**2
  lo=Math.min(lo,r);hi=Math.max(hi,r)
 }
 lo*=Math.cos(Math.PI/n)**2
 return (x:number,z:number)=>{
  const dx=x-originX,dz=z-originZ,r=dx*dx+dz*dz
  if(r<lo||r>hi)return -Infinity
  const i=(n+Math.floor(Math.atan2(-dz,dx)*n/TAU))%n,j=(i+1)%n
  let y=-Infinity
  for(let k=1;k<rings.length;k++){
   const a=rings[k-1],b=rings[k]
   y=Math.max(y,triangle(x,z,a[i],b[i],b[j]),triangle(x,z,a[i],b[j],a[j]))
  }
  return y
 }
}
