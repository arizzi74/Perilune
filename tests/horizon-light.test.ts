import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {B,Ephemeris} from '../src/sim/world'
import {cross,tangent,v} from '../src/sim/math'
import {emitterLight} from '../src/sim/eclipse'
import {anglesAt,apparentLimb} from '../src/expedition/events/geometry'
import {starlight} from '../src/expedition/power'

// Fraction of a uniform disk above a plane. The angular disk model's
// circular foreground limb should approach this near a surface horizon.
function aboveHorizon(k:number){
 if(Math.abs(k)>=1)return +(k>0)
 return .5+(Math.asin(k)+k*Math.sqrt(1-k*k))/Math.PI
}

test('A star can be partly hidden with its center above the local horizontal',()=>{
 for(const screen of ['earth','moon','trappiste','teegardenb'] as const){
  const f=new Flight(screen),{e,s}=f,b=B[screen],source=e.lightSource(screen)
  const sight={source,screen,observer:screen,local:'site'} as const
  const ray=e.get(source).p.clone().sub(e.get(screen).p)
  const range=ray.length(),dir=ray.normalize(),ref=tangent(dir,b.pole)
  const radius=b.r+7,dip=Math.acos(b.r/radius),width=Math.asin(B[source].r/range)
  let prev=0
  for(const k of [-1.1,-.95,-.5,0,.5,.95,1.1]){
   // Solve for an equatorial site with this topocentric source altitude.
   const alt=width*k-dip
   const t=Math.sin(alt+Math.asin(radius*Math.cos(alt)/range))/ref.dot(dir)
   s.p.copy(cross(ref,b.pole)).multiplyScalar(Math.sqrt(1-t*t)).addScaledVector(ref,t).multiplyScalar(radius)
   const lamp=s.relative(e,source),front=s.relative(e,screen)
   const angles=anglesAt(sight,lamp,front),limb=apparentLimb(sight,lamp,front)
   const {fraction}=starlight(f)
   assert.ok(fraction>=prev&&Math.abs(fraction-aboveHorizon(k))<.003,screen+' at '+k+' radii')
   assert.ok(Math.abs((1-angles.obscured)-fraction)<1e-6)
   assert.ok(Math.abs(limb.edge-k)<.003)
   if(k===.5&&screen!=='moon'){
    assert.ok(lamp.dot(s.p)>0)
    assert.ok(fraction>.79&&fraction<.82)
   }
   prev=fraction
  }
 }
})

test('The flight broad phase and eyepiece retain both sides of a low-orbit penumbra',()=>{
 // Isolate two apparent disks in a single-planet system. A second,
 // much larger star angle exercises contact beyond 90° separation.
 const e=new Ephemeris(),source='kepler442',screen='kepler442b'
 const line={observer:screen,source,screen,local:'ship'} as const
 const eye=v(),lamp=e.get(source).p,front=e.get(screen).p
 for(const [s,r] of [[.0046,1.217],[.102,1.55],[.003,.008]]){
  lamp.set(B[source].r/Math.sin(s),0,0)
  const distance=B[screen].r/Math.sin(r)
  let last=0
  for(let i=-21;i<=21;i++){
   const edge=i/20,theta=r+edge*s
   front.set(Math.cos(theta),0,Math.sin(theta)).multiplyScalar(distance)
   const fraction=emitterLight(e,eye,source)
   const angles=anglesAt(line,lamp,front),limb=apparentLimb(line,lamp,front)
   assert.ok(Math.abs(limb.edge-edge)<1e-10)
   assert.ok(Math.abs(limb.ratio-s/r)<1e-11)
   assert.ok(Math.abs(angles.outer-(theta-r-s))<1e-12)
   assert.ok(Math.abs(angles.inner-(theta-r+s))<1e-12)
   assert.ok(Math.abs(fraction-(1-angles.obscured))<1e-8)
   assert.ok(fraction>=last-1e-9)
   if(Math.abs(edge)<1)assert.ok(fraction>0&&fraction<1)
   if(Math.abs(edge)>1)assert.equal(fraction,+(edge>0))
   last=fraction
  }
 }
})

test('Tiny distant disks retain annular, partial and behind-source geometry',()=>{
 const a={observer:'earth',screen:'moon',source:'sun',local:'ship'} as const
 const s=1e-9,source=v(B.sun.r/Math.sin(s))
 const front=v(B.moon.r/Math.sin(s/2))
 assert.ok(Math.abs(anglesAt(a,source,front).obscured-.25)<1e-12)
 front.set(Math.cos(s),0,Math.sin(s)).multiplyScalar(B.moon.r/Math.sin(s))
 const result=anglesAt(a,source,front)
 assert.ok(Math.abs(result.obscured-(2/3-Math.sqrt(3)/(2*Math.PI)))<1e-12)
 assert.ok(Math.abs(apparentLimb(a,source,front).edge)<1e-12)
 front.copy(source).multiplyScalar(1.05)
 assert.equal(anglesAt(a,source,front).obscured,0)
 assert.ok(apparentLimb(a,source,front).edge>1)
})
