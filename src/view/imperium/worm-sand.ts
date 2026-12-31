import * as T from 'three'
import {clamp,mix,smooth,TAU,v} from '../../sim/math'
import {stalk,type Burrow} from '../../imperium/worm-path'
import {particles} from './weather'
import {randomSequence} from './forms'
import type {Ground,WormBody} from './worm-body'
const {field,finish,plane}=particles

// Interpolate the chart once per patch, in metres. Only fill the cells
// reached by this wake. This also covers a recentered surface far offshore.
export function sandBed(height:Ground,dx=16):Ground{
 const heights=new Map<number,number>()
 const sample=(x:number,z:number)=>{
  const key=x+z*1048576
  const h=heights.get(key)
  if(h!==undefined)return h
  const value=height(x*dx,z*dx)
  heights.set(key,value)
  return value
 }
 return (x,z)=>{
  x/=dx;z/=dx
  const i=Math.floor(x),j=Math.floor(z),a=x-i
  return mix(mix(sample(i,j),sample(i+1,j),a),mix(sample(i,j+1),sample(i+1,j+1),a),z-j)
 }
}

export class SandFountain{
 readonly group=new T.Group()
 readonly dust
 readonly spray
 readonly curtain
 private readonly rolls:Float32Array
 private readonly dark=new T.Color(0x9b5630)
 private readonly lit=new T.Color(0xffda99)
 private readonly tint=new T.Color()
 private readonly up=v()
 constructor(readonly large=false){
  const n=large?540:139,m=large?3780:565
  this.dust=field(this,'vapour',n,'Windblown dune',0xffffff,.57)
  this.spray=field(this,'spice',m,'Grit and shale',0xffffff,.92)
  this.curtain=field(this,'haze',large?169:45,'Falling sand',0xffffff,.67)
  this.dust.renderOrder=10;this.spray.renderOrder=12;this.curtain.renderOrder=11
  this.rolls=Float32Array.from({length:8*m},randomSequence(32857+n))
  for(const a of [this.dust,this.curtain,this.spray]){
   a.material.fog=true
   for(let i=0;i<a.instanceMatrix.count;i++){
    a.setColorAt(i,this.tint.copy(this.dark).lerp(this.lit,this.rolls[8*i+2]**1.45))
   }
   a.instanceColor!.setUsage(T.DynamicDrawUsage)
  }
 }
 draw(body:WormBody,b:Burrow,t:number,eye:T.Vector3,low:boolean,day:number,g:number,floor:Ground,reduced=false){
  const {foot,points}=body,{dust,spray,curtain,rolls:r,large}=this
  const sinking=b.height<0||b.pitch<0,d=b.diameter
  const force=b.force,sun=.078+.94*day
  const close=large&&t>17,impact=large?smooth(t,17.1,19.5)*(1-smooth(t,21.04,23.3)):0
  const fast=large&&t<18.25
  const buried=smooth(b.height,d*.01,-d*.67)
  const above=smooth(b.height,-d*.42,.23*d)
  const strength=force*(large?.78+.17*above:.64+.33*above)
  this.group.visible=!reduced&&force>.008
  if(!this.group.visible)return
  dust.material.color.setScalar(sun)
  curtain.material.color.setScalar(sun*1.1)
  spray.material.color.setScalar(sun*1.27)
  dust.material.opacity=large?.65-.19*impact:low?.67:.58
  const trail=fast||close&&t<22
  const stream=trail?Array.from({length:51},(_,i)=>stalk(Math.max(0,t-i*.1),d)):undefined
  // The head moves tens of metres while a bank of dust is aloft. Trace
  // the emission back along the track, not along its current tangent.
  let count=0,n=Math.ceil(dust.instanceMatrix.count*(low?.57:1))
  const fadeIn=large?smooth(t,0,.32):1
  for(let i=0;i<n;i++){
   const k=i*8,life=2.2+r[k+2]*2.78,age=(t+life*r[k])%life,a=age/life
   if(large&&age>t)continue
   const high=r[k+1],ang=TAU*r[k+4],wind=age*(3.74+1.24*high)
   const past=stream?.[Math.min(50,Math.round(age*10))]
   const back=past?smooth(t-age,19,16.3)*(buried+(1-buried)*smooth(i/n,.38,.66)):0
   const emergence=close?smooth(t-age,17,18.3):above
   const rim=d*(.271+.21*emergence+.071*r[k+3])+(7.6+22*r[k+5])*age
   const arc=ang+.14*Math.cos(age*2+9*high)
   const side=fast||back>.5?(i&1?1:-1)*Math.abs(Math.cos(arc)):Math.cos(arc)
   const burst=d*impact*.31
   const x=mix(foot.x,past?.x??0,back)+side*(rim+burst*a)+wind
   const z=mix(foot.z,past?.z??0,back)+Math.sin(arc)*(rim+burst*a)+r[k+6]*16
   const y=floor(x,z)+3+(.18+.82*high)*(.29*d+burst)*Math.sin(Math.PI*a)*(.67+.53*r[k+3])
   const clear=smooth((x-eye.x)**2+(y-eye.y)**2+(z-eye.z)**2,(d*.22)**2,(d*.93)**2)
   const energy=back>.35?Math.max(.43,strength):strength
   const curve=energy*fadeIn*smooth(a,0,.17)*smooth(a,1,.54)*clear
   const w=d*(.23+.6*r[k+7]+.23*a)*curve
   if(w<.18)continue
   const tint=.13+.63*high+.17*Math.sin(arc)+.1*r[k+7]
   dust.setColorAt(count,this.tint.copy(this.dark).lerp(this.lit,clamp(tint)))
   plane(dust,count++,eye,x,y,z,w,w*(.5+.72*r[k+5]),.6*Math.sin(ang+.71*age),1,.41*Math.cos(ang+age*.9))
  }
  finish(dust,count)
  if(count)dust.instanceColor!.needsUpdate=true

  // Thin avalanches break loose from the ridges of the exposed flank.
  // Their lower ends stretch under gravity as sand drains off each plate.
  n=Math.ceil(curtain.instanceMatrix.count*(low?.48:1));count=0
  if(above>.03)for(let i=0;i<n;i++){
   const k=i*8,life=2.2+1.4*r[k+2],a=(t/life+r[k])%1
   const j=1+Math.floor(r[k+3]*14),pt=points[j],q=points[j-1]
   if(pt.y<foot.y)continue
   const side=i&1?1:-1,ang=r[k+1]*TAU
   const radius=d*(.47+.053*r[k+4]+.072*a)
   const x=pt.x+radius*Math.cos(ang)+a*8
   const z=pt.z+radius*Math.sin(ang)
   const y=mix(pt.y,q.y,r[k+6])-a*(.09*d+.5*g*a*life*life)
   const trail=smooth(y-foot.y,0,.19*d)*smooth(a,0,.15)*smooth(a,1,.63)*strength
   const width=d*(.027+.135*r[k+5])*trail
   if(width<.28)continue
   plane(curtain,count++,eye,x,y,z,width,width*(2+3*r[k+7]),-.14+.08*side,1,.078*Math.cos(ang))
  }
  finish(curtain,count)

  // Ballistic grains from around the rim, separated into a fast veil
  // and a lower, denser fan. Gravity is local to the destination.
  n=Math.ceil(spray.instanceMatrix.count*(low?.34:1));count=0
  for(let i=0;i<n;i++){
   const k=i*8,life=1.16+3.4*r[k+2],age=(t+life*r[k])%life,a=age/life
   if(large&&age>t)continue
   const past=stream?.[Math.min(50,Math.round(age*10))]
   const angle=r[k+4]*TAU,dx=Math.sin(angle),dz=Math.cos(angle)
   const reach=2+16*r[k+6]+(close?10:4)*r[k+1]
   const base=d*(.28+.206*(close?1:above)+.087*r[k+3])
   const w=past?smooth(t-age,19.12,16.94)*(buried+.36*(1-buried)):0
   const speed=reach+(sinking?2:0)+10*impact
   const x=mix(foot.x,past?.x??0,w)+dx*(base+age*speed)+.68*age
   const z=mix(foot.z,past?.z??0,w)+dz*(base+age*speed)
   const v0=.5*g*life*(1+impact*.61)+r[k+7]**3*16
   const y=floor(x,z)+1+age*(v0-.5*g*age)
   const visible=smooth(a,0,.1)*smooth(a,1,.6)*strength*
    smooth((x-eye.x)**2+(y-eye.y)**2+(z-eye.z)**2,(d*.14)**2,(d*.6)**2)
   const width=(.175+.82*r[k+5]**2)*(close?.68:1.75)*visible
   if(width<.029)continue
   plane(spray,count++,eye,x,y,z,width,width*(1.9+.068*Math.abs(v0-g*age)),dx*speed,v0-g*age,dz*speed)
  }
  finish(spray,count)
 }
 dispose(){
  for(const field of [this.dust,this.spray,this.curtain]){
   field.dispose();field.geometry.dispose();field.material.dispose()
  }
  this.group.removeFromParent()
 }
}
