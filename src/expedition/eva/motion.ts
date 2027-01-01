import {clamp,orient,Q,v,V} from '../../sim/math'
import {lyraRoof} from '../../sim/lyra-hull'
import {isExpeditionCraft,isDuneVehicle,vehicles,type VehicleId} from '../../sim/vehicles'
import {serviceDeck,shipExclusion} from '../../sim/imperial-hulls'
import {evaShipRadius,projectSelene,projectViper} from './variant-hulls'

export type EvaMode='flight'|'deck'|'airlock'|'space'|'surface'
export type Deck='bridge'|'corridor'|'hangar'|'airlock'
export const eyeHeight=1.67
export const berth=v(-3,0,31)
export const deckPoint:Record<Deck,V>={
 bridge:v(0,eyeHeight,0),corridor:v(0,eyeHeight,11),hangar:v(0,eyeHeight,20),airlock:v(0,eyeHeight,46.6)
}
export const deckAt=(z:number):Deck=>z<5.4?'bridge':z<17?'corridor':z<44?'hangar':'airlock'

// Walkable plan in metres. The avionics pedestals, seats, lift and flight
// cradle share their centres with the display models. Keep wall ends rounded
// so a pilot sliding along a doorway can enter it without sticking.
export const furniture=[
 [-1.85,-3.69,1.47,1.47],[1.477,-4.32,1.47,.64],
 [-4.25,-2.36,2.4,1.3],[4.25,-2.36,2.4,1.3],
 [-3.9,-1.05,1,1],[3.9,-1.05,1,1],
 [-3.89,3.54,2.25,1.2],[3.89,3.54,2.25,1.2],
 [-10.45,22.5,2.8,2],[-10.6,38,3,3.3],[10.5,35,3.2,3.9],[10.5,24.5,2.9,3.4],
 [5.65,33,1.28,1.4]
] as const
const walls=[
 [0,-5,13,.4],[-6.3,.3,.5,10.6],[6.3,.3,.5,10.6],
 [-1.6,11.2,.56,11.6],[1.6,11.2,.56,11.6],
 [-13,30.5,.9,27],[13,30.5,.9,27],[-1.88,46.55,.65,5.1],[1.88,46.55,.65,5.1],
 [0,49.12,4,.32]
] as number[][]
for(const sign of [-1,1])for(const [z,width] of [[5.4,6.35],[17,13],[44,13]]){
 walls.push([sign*(1.13+width)/2,z,width-1.13,.53])
}
function slide(p:V,x:number,z:number,w:number,d:number,r:number){
 const dx=p.x-clamp(p.x,x-w/2,x+w/2),dz=p.z-clamp(p.z,z-d/2,z+d/2)
 const len=Math.hypot(dx,dz)
 if(len>0&&len<r){p.x+=dx*(r/len-1);p.z+=dz*(r/len-1)}
 else if(len===0){
  if(w/2-Math.abs(p.x-x)<d/2-Math.abs(p.z-z))p.x=x+(p.x<x?-1:1)*(w/2+r)
  else p.z=z+(p.z<z?-1:1)*(d/2+r)
 }
}
export function walkBounds(p:V,sealed:boolean){
 for(const [x,z,w,d] of walls)slide(p,x,z,w,d,.33)
 for(const [x,z,w,d] of furniture)slide(p,x,z,w,d,.37)
 slide(p,-3,31,0,0,7.88)
 // Splayed observation windows.
 if(p.z<-.9)p.x=clamp(p.x,-5.64+.43*(-p.z-.9),5.64-.43*(-p.z-.9))
 if(sealed)p.z=Math.max(p.z,44.66)
}
export class Walk{
 p=deckPoint.bridge.clone()
 velocity=v()
 stride=0
 destination?:Deck
 reset(place:Deck){
  this.p.copy(deckPoint[place]);this.velocity.setScalar(0)
  this.stride=0;this.destination=undefined
 }
 // The route around the starboard side of the lander is deliberately
 // shared by both directions, so auto-walk never crosses the cradle.
 guide(){
  const target=this.destination&&deckPoint[this.destination]
  if(!target)return
  const p=this.p,back=target.z<p.z
  const path=target.z>=44&&p.z<44||target.z<23&&p.z>23
  if(path){
   const z=back?-p.z:p.z
   const near=back?-39.4:21.3,far=back?-21.3:39.4
   if(z<near-.2)return v(0,0,Math.abs(near))
   if(z<far-.3){
    const toward=Math.min(far,z+1.6)
    return v(6.88,0,Math.abs(toward))
   }
   if(z<(back?-18.35:42.5)&&Math.abs(p.x)>.32)return v(0,0,back?18.6:42.3)
  }
  if(Math.hypot(p.x-target.x,p.z-target.z)<.2){this.destination=undefined;return}
  if(Math.abs(p.x)>1&&Math.abs(target.z-p.z)>3){
   if(p.z<5.4&&target.z>5.4)return v(0,0,3)
   if(p.z>=17&&p.z<23&&target.z<17)return v(0,0,19.5)
   if(p.z>=41&&p.z<44&&target.z>=44)return v(0,0,42)
  }
  return target
 }
 step(dt:number,direction:V,sprint:boolean,sealed:boolean){
  const wish=direction.clone().multiplyScalar(sprint?4.25:2.55)
  for(let left=dt;left>1e-8;){
   const h=Math.min(left,1/60),x=this.p.x,z=this.p.z
   this.velocity.lerp(wish,1-Math.exp(-h*15))
   this.p.addScaledVector(this.velocity,h)
   walkBounds(this.p,sealed)
   this.stride+=Math.hypot(this.p.x-x,this.p.z-z)*4.45
   left-=h
  }
 }
}

// Dorsal hull radius and longitudinal position of the rescue tether.
const stations={
 apollo:[2.02,.37],dragon:[2.1,.37],soyuz:[1.36,-.35],eagle:[2.31,.86],
 shuttle:[3.35,-7.2],nuclear:[3.02,-23],modular:[3.36,-15]
}
// The hatch is on the dorsal shell. The carrier uses its starboard pod's
// outer maintenance gallery, not the ship's centre of mass.
export function hatch(vehicle:VehicleId,selene=false){
 if(vehicle==='viper')return v(.91,.55,-.48)
 if(vehicle==='pl01'&&selene)return v(3.13,0,-3.61)
 if(isDuneVehicle(vehicle)){
  const {roof,z}=serviceDeck[vehicle]
  return v(0,roof+.39,z)
 }
 if(isExpeditionCraft(vehicle)){
  const [radius,z]=stations[vehicle]
  return v(0,radius+.36,z)
 }
 if(vehicle==='lyra')return v(0,lyraRoof(0,-56)+.4,-56)
 return vehicle==='asterion'?v(0,9.12,-44.3):vehicle==='enterprise'?v(0,69.6,-142):vehicle==='galactica'?v(227,39,-259):vehicle==='aurora'?v(6,34.9,-124):
  vehicle==='starship'?v(0,4.76,-8):v(0,2.27,1.66)
}
export const hatchNormal=(vehicle:VehicleId,selene=false)=>vehicle==='viper'||vehicle==='pl01'&&selene?v(1):v(0,1)
// Single-patch landings stop before the tangent crosses the physical
// limb. Ordinary overland travel uses a sequence of patches instead.
export function surfaceRange(base:number,extent=Infinity){return Math.min(base*.46,extent)}
export function projectHull(p:V,id:VehicleId,r:number,selene=false){
 if(id==='viper'){projectViper(p,r);return}
 if(id==='pl01'&&selene){projectSelene(p,r);return}
 if(isDuneVehicle(id)){
  const {roof}=serviceDeck[id],spec=vehicles[id]
  if(Math.abs(p.x)<spec.beam*.5+r&&Math.abs(p.z)<spec.length*.5+r){
   const side=Math.abs(p.x)>(id==='ornithopter'?1.84:id==='ixian'?5.86:15.5)
   const height=side?(id==='ornithopter'?2.15:id==='ixian'?1.72:13.97):roof
   p.y=Math.max(p.y,height+r)
  }
  return
 }
 if(id==='asterion'||id==='enterprise'){
  const long=id==='enterprise'
  if(Math.abs(p.x)<(long?34:16)+r&&Math.abs(p.z+(long?142:44.3))<(long?35:22)+r)
   p.y=Math.max(p.y,(long?69:8.62)+r)
  return
 }
 if(id==='aurora'){
  if(Math.abs(p.x)<26+r&&p.z>=-152-r&&p.z<=-96+r){
   const deck=3+20*Math.sqrt(Math.max(0,1-(p.x/51)**2))
   const bridge=24+10.35*Math.sqrt(Math.max(0,1-(p.x/28)**2))-.065*Math.abs(p.z+133)
   const hatchPlate=Math.abs(p.x)<17+r&&Math.abs(p.z+127)<6+r?34.53:0
   p.y=Math.max(p.y,Math.max(deck,bridge,hatchPlate)+r)
  }
  return
 }
 if(id==='lyra'){
  if(p.z>=-84-r&&p.z<=-28+r&&Math.abs(p.x)<17+r){
   p.y=Math.max(p.y,lyraRoof(p.x,p.z)+r)
  }
  return
 }
 if(id==='galactica'){
  // Locally flat work area above the starboard hangar.
  p.y=Math.max(p.y,38.35+r)
  return
 }
 if(isExpeditionCraft(id)){
  const [radius]=stations[id],spec=vehicles[id]
  if(Math.abs(p.z)>spec.length*.5+r)return
  const girth=id==='nuclear'&&p.z> -13?4.51:id==='modular'&&p.z> -7?5.53:radius
  const d=Math.hypot(p.x,p.y)
  if(d<girth+r){
   if(d<1e-8)p.y=girth+r
   else{p.x*=(girth+r)/d;p.y*=(girth+r)/d}
  }
  if(id==='shuttle'&&p.z>9&&Math.abs(p.x)<1.07+r&&p.y>0)p.y=Math.max(p.y,13.4+r)
  const wing=id==='shuttle'?p.z> -5:id==='soyuz'?p.z>1:id==='modular'||id==='nuclear'
  if(wing&&Math.abs(p.x)<spec.beam*.5+r&&Math.abs(p.y)<.77+r)p.y=(p.y<0?-1:1)*(.77+r)
  return
 }
 const long=id==='starship'
 if(p.z<(long?-26:-10.3)-r||p.z>(long?26:9.55)+r)return
 if(long){
  const nose=clamp((p.z+26)/12)
  const radius=4.5*Math.sqrt(Math.max(0,1-(1-nose)**2))+r
  const d=Math.hypot(p.x,p.y)
  if(d<radius){
   if(d<1e-8)p.y=radius
   else{p.x*=radius/d;p.y*=radius/d}
  }
  if((p.z>10||p.z< -12&&p.z> -21)&&Math.abs(p.x)<(p.z>0?8.9:6.5)+r&&Math.abs(p.y)<.8+r)
   p.y=(p.y<0?-1:1)*(.8+r)
 }else{
  const mid=p.z< -1.6?.19:0
  const radius=2.15*Math.min(clamp((p.z+11.25)/6.7),1-.4*clamp((p.z-4)/4))+r
  const d=Math.hypot(p.x,p.y-mid)
  if(d<radius){
   if(d<1e-8)p.y=mid+radius
   else{p.x*=radius/d;p.y=(p.y-mid)*radius/d+mid}
  }
  if(p.z>-1.2-r&&Math.abs(p.x)<8+r&&Math.abs(p.y)<1.17+r)
   p.y=(p.y<0?-1:1)*(1.17+r)
  if(p.z>3&&p.z<7.8&&Math.abs(p.x)>4.4-r&&Math.abs(p.x)<7.3+r&&p.y>0)
   p.y=Math.max(p.y,3.28+r)
 }
}

// 85 ft is a conventional retractable EVA safety line. This expedition pack
// has a separate, finite manoeuvring budget, specified as total delta-v.
// NASA's SAFER is an emergency unit, not this fictional work pack.
export const tetherLimit=25.9,oxygenSeconds=6*3600,jetReserve=22
export type Thrust={direction:V,boost:boolean,brake:boolean,up:number}
type Footing={height:(x:number,z:number)=>number,collide:(p:V,r:number)=>void,blocked?:(x:number,z:number)=>boolean,
 gravity:number,water:boolean,centre:V,range:number,roofs?:boolean,ship?:boolean}
const segments=16
class Lanyard{
 readonly points=Array.from({length:segments+1},()=>v())
 private dir=v()
 
 length=0
 taut=false
 // A sliding polyline on the pressure shell, not a straight line through
 // the hull. The drum pays out along the actual path and catches radial
 // velocity only at the end of travel. Transverse momentum is preserved.
 solve(anchor:V,p:V,velocity:V,vehicle:VehicleId,selene=false){
  const nodes=this.points
  nodes[0].copy(anchor)
  let length=0
  for(let i=1;i<=segments;i++){
   const a=nodes[i],last=nodes[i-1]
   a.lerpVectors(anchor,p,i/segments)
   if(i<segments)projectHull(a,vehicle,.09,selene)
   length+=a.distanceTo(last)
  }
  this.taut=length>=tetherLimit-.02
  if(length>tetherLimit){
   let extra=length-tetherLimit
   for(let i=segments;i>0&&extra>0;i--){
    const next=nodes[i],prior=nodes[i-1],len=next.distanceTo(prior)
    this.dir.subVectors(next,prior).normalize()
    if(len>=extra){
     p.copy(next).addScaledVector(this.dir,-extra)
     velocity.addScaledVector(this.dir,-Math.max(0,this.dir.dot(velocity)))
     for(let j=i;j<=segments;j++)nodes[j].copy(p)
     break
    }
    extra-=len
   }
   length=tetherLimit
  }
  this.length=length
 }
}
export class Suit{
 p=v()
 velocity=v()
 anchor=v()
 line=new Lanyard()
 oxygen=oxygenSeconds
 propellant=jetReserve
 reel=false
 airborne=false
 firing=0
 stride=0
 private work=v()
 private displacement=v()
 private contact=v()
 private start=v()
 private selene=false
 reset(anchor:V,out:V,id:VehicleId,ground=false,selene=false){
  this.selene=selene
  this.anchor.copy(anchor);this.p.copy(out);this.velocity.setScalar(0)
  this.reel=false;this.airborne=false;this.firing=0;this.stride=0
  this.oxygen=oxygenSeconds;this.propellant=jetReserve
  if(!ground)this.line.solve(anchor,this.p,this.velocity,id,this.selene)
 }
 get speed(){return this.velocity.length()}
 get distance(){return this.anchor.distanceTo(this.p)}
 private thrust(dv:V){
  const request=dv.length()
  if(request<=0)return
  const granted=Math.min(this.propellant,request)
  this.propellant-=granted;this.velocity.addScaledVector(dv,granted/request)
  this.firing+=granted
 }
 private consume(dt:number,working:boolean){
  this.oxygen=Math.max(0,this.oxygen-dt*(1+(working?.6:0)+Math.min(.4,this.speed*.12))-this.firing*.25)
 }
 space(dt:number,input:Thrust,vehicle:VehicleId,n:V,tidal:number,working=false){
  this.firing=0
  for(let left=dt;left>1e-8;){
   const h=Math.min(left,1/80)
   left-=h
   const {p,velocity,work}=this
   // First-order gravity gradient in the inertially held craft frame.
   velocity.addScaledVector(work.copy(n).multiplyScalar(3*n.dot(p)).sub(p),tidal*h)
   if(this.reel){
    const first=this.line.points[segments-1]
    work.subVectors(first,p)
    if(work.lengthSq()<1e-9)work.subVectors(this.anchor,p)
    const length=this.distance
    // Winch and stabilising latches do not depend on jet propellant.
    const desired=work.normalize().multiplyScalar(Math.min(3.2,Math.max(0,(length-1.3)*1.8)))
    velocity.lerp(desired,1-Math.exp(-3.8*h))
    if(length<1.53&&this.speed<.56)this.reel=false
   }else if(input.brake||working){
    this.thrust(work.copy(velocity).negate().clampLength(0,h*1.95))
   }else{
    this.thrust(work.copy(input.direction).clampLength(0,1).multiplyScalar(h*(input.boost?1.8:.87)))
   }
   p.addScaledVector(velocity,h)
   this.contact.copy(p);projectHull(p,vehicle,.49,this.selene)
   this.contact.subVectors(p,this.contact)
   if(this.contact.lengthSq()>1e-10){
    this.contact.normalize()
    velocity.addScaledVector(this.contact,-Math.min(0,this.contact.dot(velocity)))
   }
   this.line.solve(this.anchor,p,velocity,vehicle,this.selene)
  }
  this.consume(dt,working)
 }
 surface(dt:number,input:Thrust,floor:Footing,vehicle:VehicleId,working=false){
  const {p,velocity,work}=this
  const height=floor.water?1.21:eyeHeight
  const walking=input.boost?4.3:2.1
  const variant=this.selene&&vehicle==='pl01'||vehicle==='viper'
  const limit=variant?evaShipRadius(vehicle,this.selene):
   isDuneVehicle(vehicle)?shipExclusion(vehicle)-.31:vehicle==='starship'?7.9:7.25
  this.firing=0
  for(let left=dt;left>1e-8;){
   const h=Math.min(left,1/80)
   left-=h
   this.start.copy(p)
   const wish=work.copy(input.direction).multiplyScalar(floor.water?1.35:walking)
   const step=1-Math.exp(-(this.airborne?.52:12)*h)
   velocity.x+=(wish.x-velocity.x)*step;velocity.z+=(wish.z-velocity.z)*step
   const gravity=Math.max(.08,floor.gravity)
   if(input.up>0&&this.propellant>0&&velocity.y<4&&p.y-floor.height(p.x,p.z)<20)
    this.thrust(work.set(0,h*Math.min(14,gravity+3.4),0))
   velocity.y-=(gravity+(input.up<0?2.45:0))*h
   p.addScaledVector(velocity,h)
   floor.collide(p,.35)
   this.displacement.subVectors(p,floor.centre);this.displacement.y=0
   const length=this.displacement.length()
   if(length>floor.range||floor.ship!==false&&length<limit){
    this.displacement.normalize()
    p.x=floor.centre.x+this.displacement.x*(length>floor.range?floor.range:limit)
    p.z=floor.centre.z+this.displacement.z*(length>floor.range?floor.range:limit)
    const radial=velocity.dot(this.displacement)
    if(length>floor.range?radial>0:radial<0)velocity.addScaledVector(this.displacement,-radial)
   }
   // Solid footprints, water edges and safety rails also apply after a
   // collision slides the pilot sideways along the hull.
   if(floor.blocked?.(p.x,p.z)){
    p.x=this.start.x;p.z=this.start.z;velocity.x=velocity.z=0
   }
   let y=floor.height(p.x,p.z)+height
   // A jump may clear a low wall but must never teleport the walker
   // to the top of a tower. Keep the vertical motion along a blocked wall.
   if(floor.roofs&&y>Math.max(this.start.y,p.y)+.44){
    if(floor.height(this.start.x,p.z)+height<=this.start.y+.44){
     p.x=this.start.x;velocity.x=0
    }else if(floor.height(p.x,this.start.z)+height<=this.start.y+.44){
     p.z=this.start.z;velocity.z=0
    }else{
     p.x=this.start.x;p.z=this.start.z;velocity.x=velocity.z=0
    }
    y=floor.height(p.x,p.z)+height
   }
   if(y-this.start.y>.44&&!this.airborne&&!floor.water){
    p.copy(this.start);velocity.x=velocity.z=0;continue
   }
   this.airborne=velocity.y>0||p.y>y+(this.airborne?.005:.26)
   if(!this.airborne){
    p.y=y;velocity.y=Math.max(0,velocity.y)
    this.stride+=Math.hypot(p.x-this.start.x,p.z-this.start.z)*4.1
   }
  }
  this.consume(dt,working)
 }
}

// A fixed local up vector keeps unassisted EVAs and walking comfortable on
// touch screens. The camera, movement vector and direction indicator agree.
export class Look{
 yaw=0
 pitch=0
 q=new Q()
 direction=v()
 private aim=v()
 private side=v()
 set(yaw:number,pitch=0){
  this.yaw=yaw;this.pitch=clamp(pitch,-1.49,1.49)
  this.direction.set(-Math.sin(yaw)*Math.cos(this.pitch),Math.sin(this.pitch),-Math.cos(yaw)*Math.cos(this.pitch))
  this.q.copy(orient(this.direction,v(0,1)))
 }
 toward(vector:V,amount=1){
  const yaw=Math.atan2(-vector.x,-vector.z)
  const diff=Math.atan2(Math.sin(yaw-this.yaw),Math.cos(yaw-this.yaw))
  this.set(this.yaw+diff*amount,this.pitch+(Math.atan2(vector.y,Math.hypot(vector.x,vector.z))-this.pitch)*amount)
 }
 move(right:number,forward:number,rise:number,space:boolean){
  const out=this.aim.copy(this.direction)
  if(!space)out.set(-Math.sin(this.yaw),0,-Math.cos(this.yaw))
  out.multiplyScalar(forward).addScaledVector(this.side.set(Math.cos(this.yaw),0,-Math.sin(this.yaw)),right)
  out.y+=rise
  return out.clampLength(0,1)
 }
}
