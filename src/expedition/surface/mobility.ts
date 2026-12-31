import {clamp,smooth,v,type V,TAU} from '../../sim/math'
import type {Key} from '../../sim/world'
import type {Surface} from '../../view/surface'
import {WaterColumn} from './hydrography'

export type DriveInput={right:number,forward:number,vertical:number,boost:boolean,brake:boolean}
export type RideKind='rover'|'boat'|'balloon'|'sub'|'probe'
export type RideEnvironment=Pick<Surface,'surfaceHeight'|'liquidAt'|'resolveWalker'|'storm'|'body'>
export type DriveSite={
 terrain:RideEnvironment
 center:V
 gravity:number
 density:number
 shipRadius:number
 shipPresent?:()=>boolean
 homeDistance?:(p:V)=>number
 range:number
 canDrive?:(x:number,z:number,margin:number)=>boolean
}

export const wheelRadius=.39
export const axles=[-1.26,.04,1.32]
export const track=1.04

// Assumed payload (including envelope and instrument gondola) on each
// world. A prolate helium cell displaces V*rho_air of atmosphere, reduced
// by the lifting gas mass. Near Venus the envelope is a metal laminate.
export function cellRadius(id:Key,density:number){
 const payload=id==='venus'?1760:id==='titan'?385:id==='mars'?43:270
 const lift=1-4/(id==='venus'||id==='mars'?44:28.6)
 const volume=payload/(Math.max(.001,density)*lift)
 return Math.cbrt(volume/(4*Math.PI/3*1.25))
}

// Spiral clearance test. Allows deployment on a nearby inlet even from
// the dry bank. The suit is never stranded outside its return radius.
export function berth(site:DriveSite,from:V,kind:RideKind){
 const {terrain:g,center,range,shipRadius}=site
 const marine=kind==='sub'||kind==='boat'
 const fly=kind==='balloon'
 const margin=kind==='boat'?3.2:kind==='sub'?7.6:fly?Math.max(cellRadius(g.body,site.density),1.2):1.41
 const p=from.clone(),test=v()
 const max=marine?Math.min(2*range,212):Math.min(range,45)
 for(let r=0;r<max;r+=marine?3:1.75){
  const count=r?Math.ceil(TAU*r/(marine?5:3)):1
  for(let i=0;i<count;i++){
   const a=TAU*i/count
   const x=from.x+r*Math.sin(a),z=from.z-r*Math.cos(a)
   const d=Math.hypot(x-center.x,z-center.z)
   if(site.shipPresent?.()!==false&&d<shipRadius+margin||d>range-3||!fly&&g.liquidAt(x,z)!==marine)continue
   if(kind==='rover'&&site.canDrive&&!site.canDrive(x,z,2))continue
   p.set(x,g.surfaceHeight(x,z),z)
   test.copy(p)
   g.resolveWalker(test,kind==='sub'?1.32:margin)
   if(test.distanceToSquared(p)>.0001)continue
   if(marine||kind==='rover'){
    let blocked=false
    for(let j=0;j<8&&!blocked;j++){
     const px=x+Math.sin(j*TAU/8)*margin,pz=z-Math.cos(j*TAU/8)*margin
     blocked=g.liquidAt(px,pz)!==marine||!marine&&Math.abs(g.surfaceHeight(px,pz)-p.y)>1.24
    }
    if(blocked)continue
   }
   return p
  }
 }
}

// This class owns physical state only. The same substeps, local frame,
// height samples and collision constraints are used at any frame rate.
export class RideMotion{
 readonly p:V
 readonly wheels=new Float32Array(6)
 readonly water?:WaterColumn
 readonly radius:number
 private readonly before=v()
 private started=false
 private lifting=true
 private verticalSpeed=0
 private steerRate=0
 private wind=0
 private ground=0
 elapsed=0
 speed=0
 turn=0
 heading=0
 pitch=0
 roll=0
 travel=0
 barrier=''
 constructor(readonly kind:RideKind,readonly site:DriveSite,at:V){
  this.p=at.clone()
  const t=site.terrain
  this.radius=kind==='balloon'?cellRadius(t.body,site.density):0
  if(kind==='sub'||kind==='probe'){
   const water=this.water=new WaterColumn(t.body,site.gravity,(x,z)=>t.liquidAt(x,z),at.x,at.z)
   const roof=water.roof(at.x,at.z),bed=water.bed(at.x,at.z)
   this.p.y=Math.max(bed+2,roof-(water.frozen?6.75:7))
  }else if(kind==='balloon'){
   this.ground=t.surfaceHeight(at.x,at.z)
   this.p.y=this.ground+1.5
  }else this.contact(0)
 }
 realign(heading:number){
  this.heading=heading
  this.started=false
  if(this.kind==='rover'||this.kind==='boat')this.contact(0)
 }
 get distance(){return this.site.homeDistance?.(this.p)??Math.hypot(this.p.x-this.site.center.x,this.p.z-this.site.center.z)}
 get height(){return this.p.y-this.ground}
 get depth(){return Math.max(0,-this.p.y)}
 get velocity(){return Math.hypot(this.speed,this.verticalSpeed)}
 get speedLimit(){
  const g=this.site.gravity
  switch(this.kind){
   case 'rover':return clamp(Math.sqrt(g*23),1.35,15)
   case 'boat':return clamp(Math.sqrt(g*27),5.5,17)
   case 'balloon':return 8.5
   case 'probe':return 4.65
   case 'sub':return this.water?.methane?5.7:6.4
  }
 }
 tick(dt:number,input:DriveInput){
  this.barrier=''
  for(let left=dt;left>1e-8;){
   const h=Math.min(left,1/60)
   this.step(h,input)
   left-=h
  }
 }
 private step(h:number,input:DriveInput){
  const {kind,site,p,water}=this,{gravity:g,terrain:t}=site
  this.elapsed+=h
  const rover=kind==='rover',boat=kind==='boat',fly=kind==='balloon'
  const turn=clamp(input.right,-1,1)
  this.turn+=(turn-this.turn)*(1-Math.exp(-h*(rover?6.5:3.3)))
  const steering=rover?1.46:boat?.96:fly?.7:1.11
  const limit=this.speedLimit
  const speedRatio=Math.min(1,Math.abs(this.speed)/limit)
  const omega=-this.turn*steering*(1-speedRatio*.45)
  this.steerRate+=(omega-this.steerRate)*(1-Math.exp(-h*(rover?12:5)))
  this.heading+=this.steerRate*h
  const wish=input.brake?0:limit*clamp(input.forward,-.62,1)*(input.boost?1:.58)
  // Traction bounds rover acceleration. A simple force balance for the
  // other craft includes quadratic drag and their unequal stopping times.
  if(rover){
   const grip=Math.max(.31,Math.min(5.1,.69*g))
   const grade=Math.sin(this.pitch)*g
   const roll=input.brake||input.forward?0:this.speed*.81
   const a=clamp((wish-this.speed)*2.65-roll,-grip,grip)
   const slope=input.forward?grade*.83:0
   this.speed+=clamp(a-slope,-grip,grip)*h
  }else{
   const drag=boat?.037:fly?.046:.13
   const response=input.brake?4.1:fly?.66:water?1.3:.88
   const a=(wish-this.speed)*response+drag*(wish*Math.abs(wish)-this.speed*Math.abs(this.speed))
   this.speed+=clamp(a,boat?-6:-4,boat?4.15:fly?2.16:2.55)*h
  }
  if(Math.abs(this.speed)<.002&&!wish)this.speed=0
  const dx=-Math.sin(this.heading),dz=-Math.cos(this.heading)
  this.before.copy(p)
  p.x+=dx*this.speed*h;p.z+=dz*this.speed*h
  if(fly){
   const gust=.8+3.45*t.storm
   const draft=gust*(.74+.28*Math.sin(this.elapsed*.41)+.11*Math.sin(this.elapsed*.87))
   this.wind+=((input.brake?0:draft)-this.wind)*(1-Math.exp(-h*.91))
   p.x+=this.wind*h;p.z-=this.wind*h*.38
  }
  const boundary=site.range-2
  const margin=rover?1.44:boat?2.02:fly?this.radius:.95
  if(!water){
   if(!fly||this.height<26)t.resolveWalker(p,margin)
   const near=Math.hypot(p.x-site.center.x,p.z-site.center.z)
   if(site.shipPresent?.()!==false&&near<site.shipRadius+margin&&(!fly||this.height<57)){
    this.project(site.shipRadius+margin,near)
    this.barrier='Lander'
   }
  }
  const radius=Math.hypot(p.x-site.center.x,p.z-site.center.z)
  if(radius>boundary){
   this.project(boundary,radius)
   this.barrier='Range limit'
  }
  if(rover&&site.canDrive&&!site.canDrive(p.x,p.z,2)){
   p.copy(this.before)
   this.barrier='Obstacle'
  }
  if(!fly&&kind!=='probe'){
   const r=boat?2.1:rover?1.02:1.2
   const u=dx*r,w=dz*r
   const bad=(x:number,z:number)=>t.liquidAt(x,z)===rover
   if(bad(p.x,p.z)||bad(p.x+u,p.z+w)||bad(p.x-u,p.z-w)||bad(p.x-w,p.z+u)||bad(p.x+w,p.z-u)){
    p.copy(this.before)
    this.barrier='Shoreline'
   }
  }
  if(fly||water)this.trim(h,input)
  else this.contact(h)
  const progress=(p.x-this.before.x)*dx+(p.z-this.before.z)*dz
  this.travel+=progress
  if(this.barrier||Math.abs(progress)<Math.abs(this.speed*h*.35)){
   this.speed*=Math.exp(-h*7)
   if(!this.barrier&&!fly&&Math.abs(this.speed)>.3)this.barrier='Obstacle'
  }
 }
 private project(radius:number,d:number){
  const {p,site:{center:c}}=this
  const scale=radius/Math.max(.00001,d)
  p.x=c.x+(p.x-c.x)*scale;p.z=c.z+(p.z-c.z)*scale
 }
 private trim(h:number,input:DriveInput){
  const {p,water,site}=this
  const sub=!!water
  this.ground=sub?0:site.terrain.surfaceHeight(p.x,p.z)
  const minimum=sub?Math.max(water!.bed(p.x,p.z)+1.55,-water!.limit):this.ground+.9
  const maximum=sub?water!.roof(p.x,p.z)-(water!.frozen?1.75:1.28):this.ground+620
  if(input.vertical||input.brake||this.height>16)this.lifting=false
  const axis=input.brake?0:!sub&&this.lifting?.8:clamp(input.vertical,-1,1)
  const speed=sub?3.5:6.25
  const up=axis*speed*(input.boost?1.58:1)
  const response=input.brake?4:sub?1.4:.82
  const acceleration=input.brake?3.7:sub?2.7:clamp(site.gravity*.38,.75,2.6)
  this.verticalSpeed+=clamp((up-this.verticalSpeed)*response,-acceleration,acceleration)*h
  p.y+=this.verticalSpeed*h
  if(p.y<minimum||p.y>maximum){
   this.barrier=p.y>maximum?(sub?water!.frozen?'Ice roof':'Surface':'Altitude limit'):
    sub?minimum>-water!.limit?'Seabed':'Dive limit':'Ground'
   p.y=clamp(p.y,minimum,maximum)
   this.verticalSpeed=0
  }
  const pitch=sub?clamp(this.verticalSpeed*.062,-.32,.32):-this.speed*.005
  this.pitch+=(pitch-this.pitch)*(1-Math.exp(-h*2.7))
  this.roll+=(-this.turn*this.speed*.014-this.roll)*(1-Math.exp(-h*2.1))
 }
 private contact(h:number){
  const {p,site,heading,wheels}=this
  const c=Math.cos(heading),s=Math.sin(heading)
  const boat=this.kind==='boat'
  const width=boat?1.29:track,length=boat?1.72:1
  let sum=0,left=0,right=0,front=0,rear=0
  for(let i=0;i<6;i++){
   const u=(i<3?-1:1)*width,w=axles[i%3]*length
   const x=p.x+u*c+w*s,z=p.z-u*s+w*c
   const y=site.terrain.surfaceHeight(x,z)
   // Offsets keep suspension precision at high landing elevations.
   wheels[i]=y-p.y
   sum+=y
   if(i<3)left+=y;else right+=y
   if(i%3===0)front+=y
   if(i%3===2)rear+=y
  }
  const mean=sum/6
  const pitch=Math.atan2(front-rear,2*length*(axles[2]-axles[0]))
  const roll=Math.atan2(right-left,6*width)
  const inertia=this.started?1-Math.exp(-h*(boat?5.3:12.4)):1
  this.pitch+=((boat?pitch+.032*smooth(this.speed,0,8):pitch)-this.pitch)*inertia
  this.roll+=(roll-(boat?.018*this.turn*this.speed:0)-this.roll)*inertia
  const old=p.y
  p.y+=boat?(mean-p.y)*inertia:mean-p.y
  this.ground=mean
  if(!boat){
   const sr=Math.sin(this.roll)*Math.cos(this.pitch),sp=Math.sin(this.pitch)
   const dy=old-p.y
   for(let i=0;i<6;i++)wheels[i]=clamp(wheels[i]+dy-sr*(i<3?-width:width)+sp*axles[i%3],-.35,.35)
  }
  this.started=true
 }
}
