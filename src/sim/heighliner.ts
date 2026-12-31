import {imperialIds,isImperial} from '../imperium/orbits'
import type {ImperiumId} from '../imperium/worlds'
import {B,circular,Ephemeris} from './world'
import {v,V,Q,clamp,smooth,cross,delta,tangent,orient,TAU} from './math'
import type {Craft} from './ship'

// A Heighliner is a hollow ship between two circular orbital reference
// frames. Distances are metres. Its two mouths share a single, rigid bore.
export const solarPorts=['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune'] as const
type SolarPort=typeof solarPorts[number]
export type PortId=SolarPort|ImperiumId|'moon'
// With an odd number of routes the lunar station pairs with the last
// Imperial port so there is never a dead end or a self-link.
export const ports:readonly PortId[]=[...solarPorts,...imperialIds,...(imperialIds.length%2?['moon' as const]:[])]
const portSet=new Set<string>(ports)
export const isPort=(id:unknown):id is PortId=>typeof id==='string'&&portSet.has(id)
export const halfBore=12000,clearRadius=4250,shellRadius=6400,approachZ=halfBore+10000
export const defaultPorts={
 mercury:'venus',venus:'mercury',earth:'saturn',saturn:'earth',mars:'jupiter',jupiter:'mars',uranus:'neptune',neptune:'uranus'
} as Record<PortId,PortId>
for(let i=solarPorts.length;i<ports.length;i+=2){
 const a=ports[i],b=ports[i+1]
 defaultPorts[a]=b;defaultPorts[b]=a
}

// A paired connection is reciprocal. When A–B and C–D become A–C,
// the two displaced mouths are connected to one another as B–D.
export type Links=Record<PortId,PortId>
export function validLinks(value:unknown):value is Links{
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==ports.length)return false
 const links=value as Links
 return ports.every(id=>Object.hasOwn(links,id)&&isPort(links[id])&&links[id]!==id&&links[links[id]]===id)
}
// Checkpoints from before the expansion contain the eight Solar links.
// Extend only a complete reciprocal legacy network.
export function readLinks(value:unknown):Links|undefined{
 if(validLinks(value))return {...value}
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==solarPorts.length)return
 const legacy=value as Record<SolarPort,SolarPort>
 if(solarPorts.every(id=>Object.hasOwn(legacy,id)&&solarPorts.includes(legacy[id])&&legacy[id]!==id&&legacy[legacy[id]]===id))
  return {...defaultPorts,...legacy}
}
export function pair(links:Links,from:PortId,to:PortId){
 if(!isPort(from)||!isPort(to)||from===to||links[from]===to)return links
 const a=links[from],b=links[to]
 return {...links,[from]:to,[to]:from,[a]:b,[b]:a}
}

// The ships maintain prescribed circular orbits. The choices of radius,
// inclination and phase are fictional. Stay outside atmospheres and the
// main rings, away from e.g. the Io, Phobos and Deimos orbit radii.
const radii:Record<SolarPort,number>={
 mercury:7.45,venus:7.6,earth:7.55,mars:5.5,jupiter:5.08,saturn:10.45,uranus:6.48,neptune:7.45
}
export const linerRadius=(id:PortId)=>B[id].r*(isImperial(id)?6.38:id==='moon'?6.92:radii[id])
const flip=new Q().setFromAxisAngle(v(0,1),Math.PI)
const bases=new Map<PortId,ReturnType<typeof basis>>()
let epoch:Ephemeris|undefined
function basis(id:PortId){
 const b=B[id],r=linerRadius(id)
 const sun=(epoch??=new Ephemeris()).sunDir(id)
 const tangentSun=tangent(sun,b.pole)
 const start=tangentSun.applyAxisAngle(b.pole,id==='jupiter'?-.62:id==='earth'?-.79:.68)
 const tilt=id==='saturn'?.48:id==='uranus'?-.51:id==='mars'?.19:.12
 start.multiplyScalar(Math.cos(tilt)).addScaledVector(b.pole,Math.sin(tilt)).normalize()
 const axis=tangent(b.pole,start),rate=circular(b,r)/r
 return {r,axis,start,rate}
}
export type LinerFrame={id:PortId,p:V,u:V,q:Q,w:V}
export function linerFrame(id:PortId,time:number):LinerFrame{
 let base=bases.get(id)
 if(!base){base=basis(id);bases.set(id,base)}
 const {axis,start,r,rate}=base
 const n=start.clone().applyAxisAngle(axis,(time*rate)%TAU)
 const p=n.clone().multiplyScalar(r),w=axis.clone().multiplyScalar(rate)
 // +Z is the planet-facing mouth. Tilt the bore a few degrees to frame
 // the destination above the vessel and give the inner rim a silhouette.
 const q=orient(n,axis)
  .multiply(new Q().setFromAxisAngle(v(0,1),.027))
  .multiply(new Q().setFromAxisAngle(v(1),.034))
  .multiply(new Q().setFromAxisAngle(v(0,0,1),id==='saturn'?.39:-.17))
 return {id,p,u:cross(w,p),q,w}
}
export function toBore(frame:LinerFrame,p:V){
 return delta(p,frame.p).applyQuaternion(frame.q.clone().invert())
}
export function fromBore(frame:LinerFrame,local:V){
 return local.clone().applyQuaternion(frame.q).add(frame.p)
}
export function frameVelocity(frame:LinerFrame,p:V){
 return frame.u.clone().add(cross(frame.w,delta(p,frame.p)))
}
// Looking through the gate and actually crossing use exactly the same
// isometry. Rotate 180 degrees in yaw so both faces see out of the tube.
// No reflection, mirrored texture or change of chirality.
export const passageTurn=(a:LinerFrame,b:LinerFrame)=>b.q.clone().multiply(flip).multiply(a.q.clone().invert()).normalize()
export function throughPoint(a:LinerFrame,b:LinerFrame,p:V,turn=passageTurn(a,b)){
 return delta(p,a.p).applyQuaternion(turn).add(b.p)
}
export function transport(s:Craft,a:LinerFrame,b:LinerFrame){
 const turn=passageTurn(a,b)
 s.u.sub(frameVelocity(a,s.p)).applyQuaternion(turn)
 s.p.copy(throughPoint(a,b,s.p,turn))
 s.u.add(frameVelocity(b,s.p))
 s.q.premultiply(turn).normalize()
 s.primary=b.id
}
export function linerClearance(s:Craft){return Math.max(s.spec.length,s.spec.beam)*.57+3}

export type Sweep='clear'|'wall'|'pass'
// A rotational envelope around the hull and its protruding fittings. Each
// span encloses the render mesh but follows the taper at the two mouths.
export const linerOuterProfile:readonly (readonly [z:number,radius:number])[]=[
 [0,6250],[1590,6245],[2100,6385],[6200,shellRadius],[6740,6295],[7870,6295],
 [8260,6398],[9170,6398],[10080,6135],[10800,5930],[11210,5930],[11440,5695],
 [11750,5695],[11925,5538],[halfBore,5425],
]
const hullBands=linerOuterProfile.slice(1).flatMap(([end,lastRadius],i)=>{
 const [start,radius]=linerOuterProfile[i]
 const slope=(lastRadius-radius)/(end-start),padding=Math.hypot(1,slope)
 return [{low:start,high:end,radius,slope,padding},
  {low:-end,high:-start,radius:lastRadius,slope:-slope,padding}]
})

// Clip against the full axial slab and the widest radius first. For possible
// shell hits, intersect the swept chord with each tapered section. A ship's
// clearance expands both the axial bounds and the cone's sloped surface.
export function linerSweep(a:V,b:V,pad:number):Sweep{
 const l=halfBore+pad,inner=Math.max(0,clearRadius-pad),outer=shellRadius+pad
 if(Math.min(a.z,b.z)>l||Math.max(a.z,b.z)<-l)return 'clear'
 const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
 let enter=0,exit=1
 if(Math.abs(dz)>1e-10){
  const first=(-l-a.z)/dz,last=(l-a.z)/dz
  enter=Math.max(0,Math.min(first,last))
  exit=Math.min(1,Math.max(first,last))
 }
 const r2=(t:number)=>(a.x+t*dx)**2+(a.y+t*dy)**2
 const planar=dx*dx+dy*dy,along=a.x*dx+a.y*dy
 const closest=planar>1e-18?-along/planar:0
 const nearest=clamp(closest,enter,exit)
 if(r2(nearest)>outer*outer)return 'clear'
 const inner2=inner*inner
 if(Math.max(r2(enter),r2(exit))>=inner2){
  if(planar>1e-18){
   const span=Math.sqrt(Math.max(0,(outer*outer-r2(closest))/planar))
   enter=Math.max(enter,closest-span);exit=Math.min(exit,closest+span)
  }
  for(const band of hullBands){
   const low=band.low-pad,high=band.high+pad
   let first=enter,last=exit
   if(Math.abs(dz)>1e-10){
    const u=(low-a.z)/dz,w=(high-a.z)/dz
    first=Math.max(first,Math.min(u,w));last=Math.min(last,Math.max(u,w))
   }else if(a.z<low||a.z>high)continue
   if(first>last||Math.max(r2(first),r2(last))<inner2)continue
   const radius=band.radius+(a.z-band.low)*band.slope+pad*band.padding
   const gradient=band.slope*dz
   const outside=(t:number)=>r2(t)-(radius+gradient*t)**2
   if(outside(first)<=0||outside(last)<=0)return 'wall'
   const curve=planar-gradient*gradient
   if(curve>0){
    const closest=clamp((radius*gradient-along)/curve,first,last)
    if(outside(closest)<=0)return 'wall'
   }
  }
  return 'clear'
 }
 // Attribute the crossing to the first step *past* the plane. This
 // avoids triggering twice on a step ending at z=0. Allow a micrometre
 // for the round-trip subtraction of a giant planet's orbital radius.
 const z0=Math.abs(a.z)<1e-6?0:a.z
 const z1=Math.abs(b.z)<1e-6?0:b.z
 return (z0>=0&&z1<0)||(z0<=0&&z1>0)?'pass':'clear'
}

// The guidance field acts on the local frame. Both ends are represented
// by just one position, velocity and attitude. Positive Z is departure,
// negative Z is arrival. Pilots can hover or reverse across the junction.
export class PassagePilot{
 readonly p=v(0,0,approachZ)
 readonly velocity=v()
 readonly attitude=new Q()
 readonly spin=v()
 private rotation=new Q()
 private turnAxis=v()
 private request=v()
 private steering=v()
 private readonly centered=new Q()
 crossed=false
 edge=false
 peakSpeed=0
 constructor(public from:PortId,public to:PortId,public auto:boolean,readonly negative=false){}
 get here(){return this.crossed?this.to:this.from}
 get far(){return this.crossed?this.from:this.to}
 get progress(){return clamp(.5-.5*this.p.z/approachZ)}
 // Powered rendezvous hands off the actual pose within a metre of the fix.
 // A sub-metre residual is still a departure hold, even on the bore side.
 get atDeparture(){return this.p.z>=approachZ-1}
 get speed(){return -this.velocity.z}
 // A craft in free flight can also approach from the space-facing end.
 // Use a proper half-turn to keep the controls right-handed on both sides.
 get inverted(){return this.crossed!==this.negative}
 private basis(frame:LinerFrame){
  return this.inverted?frame.q.clone().multiply(flip):frame.q
 }
 acquire(frame:LinerFrame,s:Craft){
  const inv=this.basis(frame).clone().invert()
  this.p.copy(s.p).sub(frame.p).applyQuaternion(inv)
  this.attitude.copy(inv).multiply(s.q).normalize()
 }
 get stage(){return this.p.z>halfBore?'Approach':this.p.z<-halfBore?'Clearing the exit':this.crossed?'Outbound':'Inside the bore'}
 // Relabel coordinates without moving the ship or rotating the view.
 reverse(){
  const previous=this.from
  this.from=this.to;this.to=previous
  this.p.applyQuaternion(flip);this.velocity.applyQuaternion(flip)
  this.attitude.premultiply(flip).normalize()
  this.crossed=!this.crossed
 }
 write(s:Craft,time:number){
  const frame=linerFrame(this.here,time)
  const turn=this.basis(frame)
  s.primary=this.here
  s.p.copy(this.p).applyQuaternion(turn).add(frame.p)
  s.u.copy(this.velocity).applyQuaternion(turn).add(frameVelocity(frame,s.p))
  s.q.copy(turn).multiply(this.attitude).normalize()
  s.omega.setScalar(0)
 }
 stop(){
  this.auto=false;this.spin.setScalar(0);this.velocity.setScalar(0)
 }
 advance(dt:number,s:Craft,axes:V,translation:V){
  if(axes.lengthSq()||translation.lengthSq())this.auto=false
  const gap=clearRadius-linerClearance(s)-80
  // Short, bounded substeps give a consistent approach at 30 and 120 Hz.
  const steps=Math.max(1,Math.ceil(dt*120)),h=dt/steps
  const turnBlend=1-Math.exp(-h*7),velocityBlend=1-Math.exp(-h*3.1)
  this.edge=false
  for(let i=0;i<steps;i++){
   let power=s.throttle
   const destGap=Math.max(0,approachZ+this.p.z)
   const rangeSpeed=clamp(1150+1770*(1-smooth(Math.abs(this.p.z),2500,approachZ)),1150,2920)
   if(this.auto){
    this.spin.setScalar(0)
    this.attitude.rotateTowards(this.centered,1.35*h)
    const alignment=1-smooth(this.attitude.angleTo(this.centered),.12,.62)
    const drift=Math.hypot(this.p.x,this.p.y)
    power=alignment*(1-smooth(drift,450,2750))
    this.request.set(-1.5*this.p.x,-1.5*this.p.y,0).clampLength(0,710)
    this.request.z=-power*rangeSpeed
   }else{
    this.spin.lerp(this.steering.copy(axes).clampLength(0,1).multiplyScalar(.82),turnBlend)
    const magnitude=this.spin.length()
    if(magnitude>1e-9){
     this.turnAxis.copy(this.spin).divideScalar(magnitude)
     this.rotation.setFromAxisAngle(this.turnAxis,h*magnitude)
     this.attitude.multiply(this.rotation).normalize()
    }
    this.request.set(translation.x*.30,translation.y*.30,translation.z*.52-power)
     .clampLength(0,1).applyQuaternion(this.attitude).multiplyScalar(rangeSpeed)
   }
   // The liner matches the exit's orbit before releasing traffic.
   this.request.z=clamp(this.request.z,-Math.sqrt(2*370*destGap),Math.sqrt(2*370*Math.max(0,approachZ-this.p.z)))
   this.velocity.lerp(this.request,velocityBlend)
   if(this.velocity.lengthSq()<1e-8)this.velocity.setScalar(0)
   this.p.addScaledVector(this.velocity,h)
   const lateral=Math.hypot(this.p.x,this.p.y)
   if(lateral>gap){
    const x=this.p.x/lateral,y=this.p.y/lateral
    this.p.x=x*gap;this.p.y=y*gap
    const excess=Math.max(0,x*this.velocity.x+y*this.velocity.y)
    this.velocity.x-=x*excess;this.velocity.y-=y*excess
    this.edge=true
   }
   this.peakSpeed=Math.max(this.peakSpeed,Math.abs(this.velocity.z))
   if(this.p.z!==0)this.crossed=this.p.z<0
   if(this.p.z<=-approachZ||this.p.z>=approachZ&&this.velocity.z>0){
    this.p.z=clamp(this.p.z,-approachZ,approachZ)
    this.velocity.setScalar(0)
    return true
   }
  }
  return false
 }
}

// One network lives with a flight, shared by simulation, sky and map.
export class Liners{
 links:Links=defaultPorts
 pilot?:PassagePilot
 target?:PortId
 beacon?:PortId
 arrived?:PortId
 get focus(){return this.pilot?.here??this.beacon}
 connect(from:PortId,to:PortId){
  this.links=pair(this.links,from,to)
  this.beacon=from
  this.arrived=undefined
 }
 distance(s:Craft,time:number){
  return isPort(s.primary)&&!s.deep?s.p.distanceTo(linerFrame(s.primary,time).p):Infinity
 }
}
