import * as T from 'three'
import {flashAt} from '../imperial-light'
import {type P,randomSequence,tau} from './forms'
import type {Site} from './site'

type Fall='rain'|'snow'|'spice'
type Layer=Fall|'haze'|'light'|'vapour'
type Field=T.InstancedMesh<T.PlaneGeometry,T.MeshBasicMaterial>
const ramp=(x:number)=>{const a=Math.min(1,Math.max(0,x));return a*a*(3-2*a)}
const wrap=(x:number,n:number)=>x-n*Math.floor(x/n+.5)
const masks=new Map<Layer,T.DataTexture>()

// Linear light scattering masks for the short exposure of a droplet and
// for larger changing banks of mist. Local coordinates are always in metres.
function mask(kind:Layer){
 const existing=masks.get(kind)
 if(existing)return existing
 const soft=kind==='haze'||kind==='light'||kind==='vapour'
 const n=soft?144:32
 const rgba=new Uint8Array(n*n*4),random=randomSequence(810327)
 const cells=Float32Array.from({length:64*64},random)
 const cell=(x:number,y:number)=>cells[(x&63)+(y&63)*64]
 function noise(x:number,y:number){
  const u=Math.floor(x),v=Math.floor(y),a=ramp(x-u),b=ramp(y-v)
  return (1-b)*(cell(u,v)*(1-a)+cell(u+1,v)*a)+b*(cell(u,v+1)*(1-a)+cell(u+1,v+1)*a)
 }
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){
  const x=(j+.5)/n*2-1,y=(i+.5)/n*2-1
  const square=x*x+y*y
  let a=ramp(1-square),gain=1
  if(soft){
   const u=3.8*x+noise(4*x,3*y),v=2.7*y+noise(4*y,3*x)
   const f=.46*noise(u,v)+.29*noise(u*2.7,v*2.6)+.16*noise(u*6.7,v*6.1)+.09*noise(u*16,v*15)
   if(kind==='light')a*=ramp(1-square)*(.21+f*1.35)
   else if(kind==='haze')a*=ramp((f-.25)*2.21)
   else{
    const billow=.91-square+(f-.53)*.92
    a=ramp(billow*1.37)*ramp((f-.29)*2.35)
   }
   gain=.49+.47*ramp(f)
  }else if(kind==='rain'){
   a=Math.exp(-10*x*x)*ramp(1-y*y)*(.73+.24*y)
  }else{
   a*=kind==='snow'?.64+.36*noise(x*5,y*5):a
  }
  const k=(i*n+j)*4
  rgba[k]=rgba[k+1]=rgba[k+2]=255*gain
  rgba[k+3]=255*Math.min(1,a)
 }
 const map=new T.DataTexture(rgba,n,n)
 map.magFilter=T.LinearFilter
 map.minFilter=T.LinearMipmapLinearFilter
 map.generateMipmaps=true
 map.needsUpdate=true
 masks.set(kind,map)
 return map
}
function field(s:Pick<Site,'group'>,kind:Layer,count:number,name:string,color:number,opacity:number):Field{
 // The shared source retains just the generated pixels after departure.
 const map=mask(kind).clone()
 const material=new T.MeshBasicMaterial({
  map,color,opacity,transparent:true,side:T.DoubleSide,forceSinglePass:true,
  depthWrite:false,fog:kind==='haze'||kind==='vapour',blending:kind==='light'?T.AdditiveBlending:T.NormalBlending
 })
 material.addEventListener('dispose',()=>map.dispose())
 const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),material,count)
 mesh.name=name
 mesh.count=0
 mesh.renderOrder=kind==='light'?-2:kind==='haze'?2:3
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
 mesh.frustumCulled=false
 mesh.visible=false
 s.group.add(mesh)
 return mesh
}

// Resolve the drop axis and its perpendicular into the observer's tangent
// plane. A banking or orbiting camera sees the same field from another angle.
const right=new T.Vector3(),up=new T.Vector3(),normal=new T.Vector3()
function plane(mesh:Field,index:number,eye:T.Vector3,x:number,y:number,z:number,
 width:number,height:number,dx=0,dy=1,dz=0){
 normal.set(eye.x-x,eye.y-y,eye.z-z).normalize()
 up.set(dx,dy,dz)
 right.crossVectors(up,normal)
 if(right.lengthSq()<1e-8)right.set(1,0,0)
 right.normalize()
 up.crossVectors(normal,right)
 const data=mesh.instanceMatrix.array
 const k=index*16
 data[k]=right.x*width;data[k+1]=right.y*width;data[k+2]=right.z*width;data[k+3]=0
 data[k+4]=up.x*height;data[k+5]=up.y*height;data[k+6]=up.z*height;data[k+7]=0
 data[k+8]=normal.x;data[k+9]=normal.y;data[k+10]=normal.z;data[k+11]=0
 data[k+12]=x;data[k+13]=y;data[k+14]=z;data[k+15]=1
}
function finish(mesh:Field,count:number){
 mesh.count=count
 mesh.visible=count>0
 if(!count)return
 mesh.instanceMatrix.clearUpdateRanges()
 mesh.instanceMatrix.addUpdateRange(0,count*16)
 mesh.instanceMatrix.needsUpdate=true
}

// Read simulation time rather than frame deltas, so pausing also stops
// buffer uploads and a new view can still orbit the paused weather.
function animate(s:Site,tick:(t:number,eye:T.Vector3,low:boolean,reduced:boolean)=>void){
 const last=new T.Vector3()
 let clock=NaN,lastLow=false,lastReduced=false,day=NaN
 s.animate.push((time,eye,low)=>{
  const reduced=!!s.reduced?.matches,t=reduced?0:time
  if(clock===t&&last.equals(eye)&&low===lastLow&&reduced===lastReduced&&day===s.day)return
  clock=t
  last.copy(eye)
  lastLow=low
  lastReduced=reduced
  day=s.day
  tick(t,eye,low,reduced)
 })
}

// Hot gas rolls over as it leaves the stack. Expansion slows the column
// and the prevailing wind takes over from the vertical jet at the nozzle.
export function plumes(s:Site,sources:P[],color:number,width:number,rise:number,wind:number,opacity=.3){
 const vent=rise>width*.94
 const capacity=vent?27:16
 const cloud=field(s,'vapour',sources.length*capacity,vent?'Stack emissions':'Drifting vapour',color,opacity)
 const random=randomSequence(s.grain+Math.round(width*31))
 const flow=sources.map(()=>({
  x:wind*(.53+.74*random()),y:rise*(.42+.86*random()),z:wind*(random()*.42-.24),
  speed:.044+.049*random(),radius:width*(.69+.51*random()),phase:random()*tau
 }))
 const swirls=Float32Array.from({length:capacity*sources.length},()=>random()*tau)
 animate(s,(time,eye,low)=>{
  const n=low?Math.ceil(capacity*.59):capacity
  cloud.material.color.setHex(color).multiplyScalar(.17+.83*s.day)
  cloud.material.opacity=opacity*(vent?1:.53)*(low?1.26:1)
  let written=0
  for(let i=0;i<sources.length;i++){
   const [x,y,z]=sources[i]
   if(y< -300)continue
   const f=flow[i]
   for(let j=0;j<n;j++){
    const age=(time*f.speed+f.phase+j/n)%1
    const seed=swirls[i*capacity+j]
    const q=f.phase+time*.49-age*7
    const eddy=q+seed
    const draft=age*age*(1.3-.3*age)
    const spread=f.radius*age
    const u=x+f.x*draft+spread*(.43*Math.sin(q)+.29*Math.sin(eddy))
    const v=y+f.y*age*(1.34-.34*age)+spread*(.29*Math.sin(eddy*1.17)+.17*Math.sin(q*2.7))
    const w=z+f.z*draft+spread*(.31*Math.cos(q)+.58*Math.cos(eddy*1.34))
    const expansion=(vent?.67:1.04)+age*(vent?2.36:1.27)
    const tail=ramp((1-age)*2.6)
    const radius=expansion*f.radius*(.97+.19*Math.sin(eddy*.87))*tail
    const roll=eddy*.79
    plane(cloud,written++,eye,u,v,w,radius,radius*(1.05+.31*Math.cos(eddy)),
     .72*Math.sin(roll),Math.cos(roll),Math.sin(eddy*.37))
   }
  }
  finish(cloud,written)
 })
}

function precipitation(s:Site,kind:Fall){
 const rain=kind==='rain',snow=kind==='snow'
 const span=rain?98:snow?79:53
 const count=rain?5940:snow?2992:1152
 const color=rain?0xc1dbf7:snow?0xf6fbff:0xffce88
 const drops=field(s,kind,count,rain?'Driving rain':snow?'Snow flurries':'Airborne spice',color,rain?.41:snow?.76:.79)
 const random=randomSequence(s.grain+71)
 const seeds=Float32Array.from({length:count*5},random)
 animate(s,(time,eye,low,reduced)=>{
  if(reduced||eye.y>4480||kind==='spice'&&s.world.id==='arrakis'&&
     ((s.district==='shield'?Math.abs(eye.x)>3265:s.district==='palace'?eye.x>=3265:eye.x<= -3265))){finish(drops,0);return}
  const level=rain||snow?1-ramp((eye.y-2750)/1710):1-ramp((eye.y-s.ground(eye.x,eye.z)-8)/65)
  if(level<=0){finish(drops,0);return}
  const n=low?Math.floor(count*.38):count
  const flash=rain?flashAt(s.world,time):0
  drops.material.color.setHex(color).multiplyScalar(.16+.84*s.day+flash*.57)
  drops.material.opacity=level*(rain?.41:snow?.76:.79)*(low?1.19:1)
  let written=0
  const gust=rain?Math.sin(time*.67)*2.1:Math.sin(time*.84)*.92
  for(let i=0;i<n;i++){
   const j=i*5,k=seeds[j+3],speed=.76+.54*seeds[j+4]
   const phase=seeds[j+1]*tau
   const drift=rain?12.4:snow?3.5:7.8
   const fall=rain?24.7:snow?2.36:.52
   const wave=rain?0:Math.sin(phase*7+time*speed)
   const dx=wrap(seeds[j]*span+time*speed*drift+gust+wave*.64-eye.x,span)
   const dy=wrap(seeds[j+1]*span-time*speed*fall+wave*.29-eye.y,span)
   const dz=wrap(seeds[j+2]*span-time*speed*drift*.27+wave*1.13-eye.z,span)
   const r2=dx*dx+dy*dy+dz*dz
   if(r2>span*span*.25||r2<2.8)continue
   const r=Math.sqrt(r2)
   const fade=ramp((r-1.6)/3.1)*ramp((.5-r/span)*7.4)
   const radius=rain?.019+r*.00244:(snow?.042:.019)+r*(snow?.0038:.0036)
   const width=radius*(.54+.86*k)*fade
   const length=rain?(.47+.74*k)*speed*fade:width*(snow?1.29:1.75)
   plane(drops,written++,eye,eye.x+dx,eye.y+dy,eye.z+dz,width,length,
    rain?drift+gust:snow?wave:.78,-fall*(rain?1:.31),-drift*.25)
  }
  finish(drops,written)
 })
}

// Multiple moving ellipsoids, including a fast layer only a few metres high.
// Their projected vertical extent changes as the camera passes overhead.
// Centroids track the terrain, with a fade before they wrap across the valley.
function banks(s:Site,dust:boolean,heavy:boolean){
 const count=dust?89:heavy?78:54
 const currents=dust?26:0
 const color=dust?0xf1bc7f:heavy?0xa4b9ce:0xb8ced4
 const fog=field(s,'haze',count+currents,dust?'Blowing sand':'Valley mist',color,dust?.34:heavy?.19:.18)
 const random=randomSequence(s.grain+193)
 const fields=Array.from({length:count},(_,i)=>{
  const low=i%3===0,near=i%4===0
  const radius=near?145+random()*84:219+random()*352
  return {
   origin:(random()-.5)*(near?940:3260),z:near?-71-random()*424:random()*1950-1320,
   speed:(.5+random())*(dust?19.1:heavy?11.2:3.71),
   lift:(low?2:6)+random()*(low?4:heavy?66:34),
   h:low?8+random()*22:39+random()*(heavy?139:63),radius,
   phase:random()*tau,span:near?1090:3380
  }
 })
 animate(s,(t,eye,low,reduced)=>{
  const n=low?Math.ceil(count*.56):count
  fog.material.color.setHex(color).multiplyScalar(.14+s.day*.86)
  let written=0
  for(let i=0;i<n;i++){
   const q=fields[i],a=t*.27+q.phase
   const x=wrap(q.origin+q.speed*t,q.span)
   const z=q.z+Math.sin(q.phase+t*.11)*28
   const y=s.ground(x,z)+q.lift*(.87+.28*Math.sin(a))
   const distance=Math.hypot(x-eye.x,y-eye.y,z-eye.z)
   const fade=ramp((distance/q.radius-.44)*1.6)*ramp((.5-Math.abs(x/q.span))*9)
   if(fade<.02)continue
   const size=q.radius*fade*(1.9+.37*Math.sin(a*.51))
   const tilt=Math.abs(eye.y-y)/distance
   const height=(q.h*(1+.34*Math.cos(a))+tilt*.39*size)*fade
   plane(fog,written++,eye,x,y,z,size,height,.065*Math.sin(a),1,.018)
  }
  // Shallow thermals entrain dust over sunlit sand. Their rippling edges
  // catch the light at grazing angles, then disappear from above or at dusk.
  if(dust&&!reduced&&s.day>.1&&eye.y<111){
   const strength=ramp((s.day-.1)*1.3)*(1-ramp((eye.y-21)/90))
   const budget=low?9:currents
   for(let i=0;i<budget;i++){
    const q=fields[i],phase=t*2.7+q.phase*7.2
    const x=wrap(q.origin+t*q.speed*.27,872)
    const z=-148-284*Math.abs(Math.sin(q.phase))
    const y=s.ground(x,z)+3.6+1.11*Math.sin(phase*.47)+.32*Math.cos(phase*1.65)
    const fade=strength*ramp((436-Math.abs(x))*.012)*ramp(Math.hypot(x-eye.x,z-eye.z)*.011)
    const width=fade*(139+31*Math.sin(phase*.62))
    const height=fade*(2.45+.56*Math.sin(phase)+.35*Math.cos(phase*2.12))
    plane(fog,written++,eye,x,y,z,width,height,.006*Math.sin(phase*.8),1)
   }
  }
  finish(fog,written)
 })
}

// Two groups of illuminated cloud cells respond to the same lightning pulse
// as the sky, terrain and ship. They are behind the skyline and depth tested.
function sheetLightning(s:Site){
 const glow=field(s,'light',11,'Cloud discharge',0xadcfff,.17)
 animate(s,(time,eye,low,reduced)=>{
  const flash=reduced?0:flashAt(s.world,time)
  if(flash<.01){finish(glow,0);return}
  const n=low?6:11
  glow.material.opacity=flash*.17
  for(let i=0;i<n;i++){
   const sign=i%2===0?1:-1,k=i>>1
   const x=sign*(591+99*k),y=500+183*Math.sin(i*7)+47*k,z=-1460-k*152
   plane(glow,i,eye,x,y,z,2210-k*247,1136-k*106,.09*sign,1)
  }
  finish(glow,n)
 })
}

export function portWeather(s:Site){
 const {biome,id,pressure}=s.world
 if(!pressure)return
 if(id==='enfeil'){
  precipitation(s,'rain')
  banks(s,false,true)
 }else if(biome==='storm'){
  precipitation(s,'rain')
  banks(s,false,true)
  sheetLightning(s)
 }else if(biome==='desert'){
  precipitation(s,'spice')
  banks(s,true,false)
 }else if(biome==='ice'||id==='wallach'){
  precipitation(s,'snow')
  banks(s,false,false)
 }else if(id==='ix'||id==='caladan')banks(s,false,false)
}

// Short amber trails follow the gust vector. Their anchors live in the
// chart, so looking around while paused reveals the same cloud of grit.
export function windblownSand(s:Site){
 const capacity=1584,span=68
 const mesh=field(s,'spice',capacity,'Windblown sand',0xfed299,.6)
 const cloud=field(s,'vapour',44,'Gusts over the deck',0xd17c39,.3)
 mesh.renderOrder=8;cloud.renderOrder=7
 const random=randomSequence(s.grain+356)
 const seeds=Float32Array.from({length:capacity*5},random)
 const last=new T.Vector3()
 let clock=NaN,lastLow=false,lastDensity=-1
 return (time:number,eye:T.Vector3,low:boolean,density:number)=>{
  if(clock===time&&lastLow===low&&lastDensity===density&&last.equals(eye))return
  clock=time;lastLow=low;lastDensity=density;last.copy(eye)
  if(density<.019){finish(mesh,0);finish(cloud,0);return}
  const n=low?594:capacity
  mesh.material.opacity=(low?.73:.58)*density
  cloud.material.opacity=.43*density
  let count=0,sheets=0
  for(let i=0;i<n;i++){
   const j=i*5
   const speed=42+36*seeds[j+3],phase=seeds[j+4]
   const swirl=Math.sin(time*1.41+seeds[j+1]*tau)
   const x=wrap(seeds[j]*span-time*speed*.187+swirl*1.31-eye.x,span)
   const y=wrap(seeds[j+1]*span-time*(1.4+phase*1.16)+swirl*.86-eye.y,span)
   const z=wrap(seeds[j+2]*span+time*speed-eye.z,span)
   const r2=x*x+y*y+z*z
   if(eye.y+y<.23||r2>span*span*.25||r2<10)continue
   const fade=1-ramp((r2/(span*span)-.1)/.15)
   const width=(.017+.073*phase)*fade
   const streak=(.22+speed*.009)*fade*(1-.63*Math.abs(z)/Math.sqrt(r2))
   plane(mesh,count++,eye,x+eye.x,y+eye.y,z+eye.z,width,streak,-.187+.05*swirl,swirl*.086-.024,1)
  }
  for(let i=0;i<(low?16:44);i++){
   const j=i*5,phase=seeds[j+3],size=seeds[j+4]
   const tick=time*(9+14*phase)
   const x=wrap(seeds[j]*246-tick*.193-eye.x,246)
   const y=wrap(seeds[j+1]*77-1.6*time-eye.y,77)
   const z=wrap(seeds[j+2]*246+tick-eye.z,246)
   if(eye.y+y<1||x*x+z*z<144)continue
   const fade=ramp((123-Math.max(Math.abs(x),Math.abs(z)))/44)
   plane(cloud,sheets++,eye,x+eye.x,y+eye.y,z+eye.z,(31+63*size)*fade,(9+13*size)*fade,.12,1,.02)
  }
  finish(mesh,count);finish(cloud,sheets)
 }
}

// Share the same instanced masks and camera-facing basis across weather effects.
export const particles={field,plane,finish,animate}
