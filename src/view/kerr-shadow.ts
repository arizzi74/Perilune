import * as T from 'three'
import {GARGANTUA_SPIN as a,GARGANTUA_SPIN_DEFICIT} from '../sim/catalog'

// Bardeen's distant-observer Kerr shadow. See Eqs. 57–58 of
// Perlick & Tsupko, https://arxiv.org/abs/2105.07101 . With G=M=c=1,
// let d=r_photon−1 and q=1−a². Working in d avoids cancellation in
// the near-horizon branch of the curve when a is very close to 1.
const q=GARGANTUA_SPIN_DEFICIT*(1+a)
// Parameterize around an interior point at x = center × sin(i) in Rₛ.
// This re-centers the lookup while preserving the shadow shape.
export const kerrCenter=1.19
export function kerrImpact(cosAzimuth:number,sinInclination:number,center=0){
 const s=sinInclination
 const shift=2*center
 let lo=Math.sqrt(q),hi=3,impact=0
 // α = −λ/s,  β² = η + a²(1−s²) − λ²(1/s²−1).
 // Solve α−shift×s = cosAzimuth × hypot(α−shift×s,β) without dividing by s.
 for(let i=0;i<32;i++){
  const d=Math.sqrt(lo*hi)
  const lambda=(2+q-d*d+2*q/d)/a
  const K=4*(1+d)**2*(1-q/(d*d))
  impact=Math.sqrt(Math.max(0,K+2*(a+shift)*lambda+(shift*shift-a*a)*s*s))
  if(lambda+shift*s*s+cosAzimuth*s*impact>0)lo=d
  else hi=d
 }
 return impact/2 // in Schwarzschild radii
}

// A small static texture keeps the shadow continuous as the observer's
// latitude changes. Only the critical contour uses the spinning metric.
// The surrounding light paths and free fall use the spherical reference.
export function kerrContour(){
 const w=257,h=129,table=new Uint16Array(w*h)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  table[i+j*w]=T.DataUtils.toHalfFloat(kerrImpact(2*i/(w-1)-1,j/(h-1),kerrCenter))
 }
 const map=new T.DataTexture(table,w,h,T.RedFormat,T.HalfFloatType)
 map.minFilter=map.magFilter=T.LinearFilter
 map.unpackAlignment=1
 map.needsUpdate=true
 return map
}
