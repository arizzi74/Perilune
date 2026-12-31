import {v,V,delta,clamp,tangent,cross} from '../../sim/math'
import {B,Ephemeris,Key,State,luminous} from '../../sim/world'
import {diskLight,diskAngles} from '../../sim/eclipse'

export type EphemerisSeed=ReturnType<Ephemeris['snapshot']>
export type Alignment={
 observer:Key,source:Key,screen:Key,local?:'ship'|'site'
}
export type Segment={time:number,source:number[],screen:number[],lamp?:number[]}
export type AlignmentEvent=Alignment&{
 start:number,peak:number,end:number,second?:number,third?:number,
 obscured:number,frames:Segment[],step:number,meridian?:number[]
}
export type Angles={separation:number,source:number,screen:number,obscured:number,outer:number,inner:number}
const moons=['io','europa','ganymede','callisto'] as const
const pairs:Alignment[]=[
 ...moons.map(observer=>({observer,source:'sun',screen:'jupiter'} as const)),
 ...moons.map(source=>({observer:'earth',source,screen:'jupiter'} as const)),
 {observer:'moon',source:'sun',screen:'earth'},
 {observer:'earth',source:'sun',screen:'moon'},
 {observer:'titan',source:'sun',screen:'saturn'},
 {observer:'rhea',source:'sun',screen:'saturn'}
]

// Put both disks on the observer's celestial sphere. Stretch the pole
// direction for oblateness, matching the flight shadow approximation.
// The observer may be a body center, the ship or a rotating surface
// site. No light time, atmospheric refraction or horizon relief.
function projection(a:Alignment,source:V,screen:V){
 const lamp=B[a.source],front=B[a.screen]
 const ls=source.length()
 const stretch=front.r/front.b-1
 const radial=source.clone().addScaledVector(front.pole,stretch*source.dot(front.pole)).normalize()
 const obstacle=screen.clone().addScaledVector(front.pole,stretch*screen.dot(front.pole))
 const z=obstacle.dot(radial),d=obstacle.addScaledVector(radial,-z).length()
 return {angles:diskAngles(d,z,front.r,lamp.r/ls),behind:z>=ls,d,radial,obstacle}
}
export function anglesAt(a:Alignment,source:V,screen:V):Angles{
 const {angles,behind}=projection(a,source,screen)
 if(behind)return {...angles,obscured:0,outer:Math.PI,inner:Math.PI}
 const {separation,source:s,screen:r}=angles
 return {...angles,obscured:1-diskLight(separation,r,s),
  outer:separation-r-s,inner:separation-(a.local?Math.abs(r-s):r-s)}
}
export const isEclipse=(a:Alignment)=>luminous(a.source)&&!luminous(a.screen)
// For close foreground limbs, subtract radii in double precision before
// uploading the much smaller disk offset to the eyepiece shader.
export function apparentLimb(a:Alignment,source:V,screen:V){
 const {angles,behind,d,radial,obstacle}=projection(a,source,screen)
 const north=tangent(v(0,1),radial),right=cross(radial,north)
 return {x:d?obstacle.dot(right)/d:1,y:d?obstacle.dot(north)/d:0,
  edge:behind?1e6:(angles.separation-angles.screen)/angles.source,
  ratio:angles.source/angles.screen}
}
const packed=(a:State,o:State)=>[...delta(a.p,o.p).toArray(),...delta(a.v,o.v).toArray()]
export function measure(e:Ephemeris,a:Alignment,o=e.get(a.observer)):Segment{
 const frame:Segment={time:e.time,source:packed(e.get(a.source),o),screen:packed(e.get(a.screen),o)}
 if(a.local&&!luminous(a.source))frame.lamp=packed(e.get(e.lightSource(a.screen)),o)
 return frame
}

// Cubic Hermite interpolation retains velocity during scrubbing. Positions
// and velocities are relative, in SI for predictions or km for Horizons.
export function interpolate(a:number[],b:number[],p:number,span:number){
 const u=clamp(p),k=u*u*(3-2*u),w=span*u*(1-u)
 return v().fromArray(a).lerp(v().fromArray(b),k)
  .addScaledVector(v().fromArray(a,3),(1-u)*w).addScaledVector(v().fromArray(b,3),-u*w)
}
export function geometryAt(event:Pick<AlignmentEvent,'frames'|'step'|keyof Alignment>,t:number){
 const {frames,step}=event
 const i=clamp(Math.floor((t-frames[0].time)/step),0,frames.length-2)
 const a=frames[i],b=frames[i+1],u=(t-a.time)/step
 const source=interpolate(a.source,b.source,u,step),screen=interpolate(a.screen,b.screen,u,step)
 const lamp=a.lamp&&b.lamp?interpolate(a.lamp,b.lamp,u,step):source
 return {source,screen,lamp,angles:anglesAt(event,source,screen)}
}
export function minimum(lo:number,hi:number,f:(t:number)=>number){
 for(let j=0;j<39;j++){
  const a=lo+(hi-lo)/3,b=hi-(hi-lo)/3
  if(f(a)<=f(b))hi=b
  else lo=a
 }
 return (lo+hi)*.5
}
function refine(outside:number,inside:number,f:(t:number)=>number){
 for(let j=0;j<24;j++){
  const m=(outside+inside)*.5
  if(f(m)>0)outside=m
  else inside=m
 }
 return (outside+inside)*.5
}
export function contacts(a:Alignment,frames:Segment[],entry:number,exit:number,step:number){
 const event={...a,frames,step},angular=(t:number)=>geometryAt(event,t).angles
 const outer=(t:number)=>angular(t).outer,inner=(t:number)=>angular(t).inner
 const start=refine(frames[entry-1].time,frames[entry].time,outer)
 const end=refine(frames[exit].time,frames[exit-1].time,outer)
 const peak=minimum(start,end,t=>angular(t).separation)
 const total=inner(peak)<0
 return {
  ...event,start,peak,end,second:total?refine(start,peak,inner):undefined,
  third:total?refine(end,peak,inner):undefined,obscured:angular(peak).obscured
 }
}

export const forecastHorizon=7*86400
// One forward pass through the same orbit integrator used by Flight.
// The live ephemeris and its rolling history are never changed. Sampling
// at three minutes can miss very short grazing events.
export function predictAlignments(seed:EphemerisSeed,horizon=forecastHorizon){
 const e=new Ephemeris()
 e.restore(seed)
 const step=180,padding=14
 const result:AlignmentEvent[]=[]
 const tracks=pairs.map(a=>({a,frames:[] as Segment[],last:false,entry:-1,exit:-1}))
 for(let i=0,time=seed.time;time<=seed.time+horizon+padding*step;i++,time=seed.time+i*step){
  e.at(time)
  for(const track of tracks){
   const {a,frames}=track
   const frame=measure(e,a)
   const hit=anglesAt(a,v().fromArray(frame.source),v().fromArray(frame.screen)).outer<=0
   if(hit&&!track.last&&i>0)track.entry=frames.length
   if(!hit&&track.last&&track.entry>=0)track.exit=frames.length
   frames.push(frame)
   track.last=hit
   if(track.exit!==-1&&frames.length>=track.exit+padding){
    const event=contacts(a,frames.slice(),track.entry,track.exit,step)
    if(event.peak<=seed.time+horizon)result.push(event)
    track.exit=track.entry=-1
   }
   if(track.entry===-1&&frames.length>padding)frames.shift()
  }
 }
 return result.sort((a,b)=>a.peak-b.peak)
}
