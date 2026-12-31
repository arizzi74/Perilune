import {clamp,v,type V} from '../../sim/math'
import type {Height} from './field'

export interface Footprint{x:number,z:number,r:number}
type Blocked=(x:number,z:number)=>boolean
function distanceSq(a:V,b:V){return (a.x-b.x)**2+(a.z-b.z)**2}
// One low-frame-rate stride can carry a running suit past the entire
// waypoint. Check the travelled segment as well as the current position
// so the next step does not steer back and oscillate across the mark.
function reached(last:V,from:V,mark:V){
 if(distanceSq(from,mark)<.47**2)return true
 const dx=from.x-last.x,dz=from.z-last.z,len=dx*dx+dz*dz
 if(!len||len>16)return false
 const x=mark.x-last.x,z=mark.z-last.z,t=(dx*x+dz*z)/len
 return t>=0&&t<1&&(x-t*dx)**2+(z-t*dz)**2<.47**2
}

// Test a capsule, including the radius of a suited walker and some room
// to decelerate at a bend. A point already alongside a rock may leave it.
function segment(a:V,b:V,circles:Footprint[],padding:number,blocked?:Blocked){
 const dx=b.x-a.x,dz=b.z-a.z,q=1/Math.max(.00001,dx*dx+dz*dz)
 for(const c of circles){
  const px=c.x-a.x,pz=c.z-a.z
  const t=clamp((px*dx+pz*dz)*q)
  if(t>0&&(px-t*dx)**2+(pz-t*dz)**2<(c.r+padding)**2)return false
 }
 if(blocked){
  const steps=Math.ceil(Math.hypot(dx,dz)*2)
  for(let i=1;i<=steps;i++)if(blocked(a.x+dx*i/steps,a.z+dz*i/steps))return false
 }
 return true
}

class Heap{
 private items:{key:number,f:number}[]=[]
 get length(){return this.items.length}
 add(key:number,f:number){
  const a=this.items
  let i=a.length
  while(i>0){
   const p=(i-1)>>1
   if(a[p].f<=f)break
   a[i]=a[p];i=p
  }
  a[i]={key,f}
 }
 take(){
  const a=this.items,key=a[0].key,last=a.pop()!
  if(a.length){
   let i=0
   while(2*i+1<a.length){
    let n=2*i+1
    if(n+1<a.length&&a[n+1].f<a[n].f)n++
    if(a[n].f>=last.f)break
    a[i]=a[n];i=n
   }
   a[i]=last
  }
  return key
 }
}

// A moving metre lattice gives each leg room to detour around local
// obstacles. A long trek must not allocate a lattice the size of a planet.
// The real ship stays at center even when it is off this section of map.
function route(from:V,to:V,reach:number,center:V,range:number,circles:Footprint[],height:Height,blocked?:Blocked){
 const edge=Math.ceil(Math.sqrt(distanceSq(from,to))*.5)+80,w=2*edge+1
 const bx=Math.round((from.x+to.x)*.5)-edge,bz=Math.round((from.z+to.z)*.5)-edge
 const flags=new Uint8Array(w*w)
 const best=new Float32Array(w*w).fill(Infinity)
 const parent=new Int32Array(w*w).fill(-1)
 for(const c of circles){
  const r=c.r+.88,x=c.x-bx,z=c.z-bz
  const minX=Math.max(0,Math.ceil(x-r)),maxX=Math.min(w-1,Math.floor(x+r))
  const maxZ=Math.min(w-1,Math.floor(z+r))
  for(let j=Math.max(0,Math.ceil(z-r));j<=maxZ;j++)for(let i=minX;i<=maxX;i++)
   if((x-i)**2+(z-j)**2<r*r)flags[j*w+i]=1
 }
 const start=Math.round(from.z-bz)*w+Math.round(from.x-bx)
 const open=new Heap()
 open.add(start,0)
 flags[start]=0;best[start]=0
 let nearest=start,minimum=Infinity
 const offsets=[-1,1,-w,w,-w-1,-w+1,w-1,w+1]
 while(open.length){
  const k=open.take()
  if(flags[k])continue
  flags[k]=2
  const x=k%w+bx,z=Math.floor(k/w)+bz
  const dist=(x-to.x)**2+(z-to.z)**2
  const depth=dist<=(reach+3)**2?(height(x,z)+1.55-to.y)**2:0
  if(dist+depth<minimum){nearest=k;minimum=dist+depth}
  if(minimum<Math.max(.36,reach-.21)**2)break
  for(let j=0;j<8;j++){
   const n=k+offsets[j],cost=best[k]+(j<4?1:Math.SQRT2)
   // An impassable ridge can exhaust the local search. Keep an unused
   // border so a neighbour can never wrap from one row to another.
   if(n<w||n>=w*(w-1)||n%w===0||n%w===w-1||flags[n]||cost>=best[n]-.0001)continue
   const nx=n%w+bx,nz=Math.floor(n/w)+bz
   if((nx-center.x)**2+(nz-center.z)**2>(range-.15)**2)continue
   if(blocked?.(nx,nz)){flags[n]=1;continue}
   if(j>=4&&blocked&&(blocked(nx,z)||blocked(x,nz)))continue
   if(j>=4&&(flags[k+(j%2?1:-1)]===1||flags[k+(j<6?-w:w)]===1))continue
   best[n]=cost;parent[n]=k
   open.add(n,cost+Math.hypot(nx-to.x,nz-to.z))
  }
 }
 const reversed:V[]=[]
 for(let k=nearest;k!==start&&k>=0;k=parent[k]){
  const x=bx+k%w,z=bz+Math.floor(k/w)
  reversed.push(v(x,height(x,z)+1.6,z))
 }
 const path:V[]=[]
 let p=from
 // Collapse the grid route into straight runs. This also removes the
 // left/right camera oscillation that tiny heading corrections produce.
 for(let k=reversed.length-1;k>=0;){
  let j=0
  while(j<k&&!segment(p,reversed[j],circles,.68,blocked))j++
  p=reversed[j];path.push(p)
  k=j-1
 }
 return path
}

export class SurfacePath{
 private goal=v(Infinity,0,0)
 private last=v()
 private path:V[]=[]
 private reach=-1
 private radius=-1
 private more=false
 constructor(private obstacles:Footprint[]|((p:V,d:number)=>Footprint[])){}
 invalidate(){this.reach=-1}
 waypoint(from:V,to:V,reach:number,center:V,shipRadius:number,range:number,height:Height,blocked?:Blocked):V{
  while(this.path.length&&reached(this.last,from,this.path[0]))this.path.shift()
  if(distanceSq(to,this.goal)>.001||this.reach!==reach||this.radius!==shipRadius||distanceSq(from,this.last)>16||
   this.more&&!this.path.length){
   const distance=Math.sqrt(distanceSq(from,to))
   const leg=distance>230?162:distance
   const aim=leg<distance?from.clone().lerp(to,leg/distance):to
   if(aim!==to)aim.y=height(aim.x,aim.z)+1.55
   const nearby=typeof this.obstacles==='function'?this.obstacles(from,leg+105):this.obstacles
   const circles=[...nearby,{x:center.x,z:center.z,r:shipRadius-.22}]
   // Straight runs are common on open plains and require no lattice.
   this.path=segment(from,aim,circles,.74,blocked)?[aim.clone()]:
    route(from,aim,aim===to?reach:1.75,center,range,circles,height,blocked)
   this.more=aim!==to&&!!this.path.length
   this.goal.copy(to);this.reach=reach;this.radius=shipRadius
  }
  this.last.copy(from)
  while(this.path.length&&distanceSq(from,this.path[0])<.47**2)this.path.shift()
  return (this.path[0]??to).clone()
 }
}
