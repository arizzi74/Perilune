import {G0,smooth,v} from '../../sim/math'
import {callBreach,wander} from '../../imperium/worm-path'
import {WormBody} from './worm-body'
import {SandFountain,sandBed} from './worm-sand'
import {particles} from './weather'
import type {Site} from './site'

export function desertLife(s:Site){
 let residents:WormBody|undefined,visitor:WormBody|undefined,geyser:SandFountain|undefined
 const {field,plane,finish}=particles
 const shade=field(s,'haze',27,'Shadow on the erg',0x401b0d,.29)
 const zenith=v()
 const floor=sandBed((x,z)=>s.ground(x,z)-(x*x+z*z)/(s.world.radiusKm*2000),12)
 const last=v()
 let frame=NaN,lured=false,simple=false
 s.animate.push((time,eye,low)=>{
  const reduced=!!s.reduced?.matches,lure=s.thumperAge>=0
  const t=lure?reduced?15:s.thumperAge:s.wormClock??time
  const b=lure?callBreach(t,reduced):wander(t,s.district)
  const distance=eye.distanceToSquared(zenith.set(b.x,Math.max(0,b.height),b.z))
  const hidden=s.danger||!lure&&reduced||distance>5400**2||b.force<.005||b.height< -b.diameter*1.72
  const far=low||distance>1490**2
  if(frame===t&&lured===lure&&simple===far&&last.equals(eye)&&!hidden)return
  frame=hidden?NaN:t;lured=lure;simple=far;last.copy(eye)
  if(residents)residents.group.visible=false
  if(visitor)visitor.group.visible=false
  if(geyser)geyser.group.visible=false
  finish(shade,0)
  if(hidden)return
  const body=lure?(visitor??=new WormBody(88,8322+s.grain,false)):
   (residents??=new WormBody(64,554+s.grain,true))
  if(!body.group.parent)s.group.add(body.group)
  body.group.visible=true
  body.draw(b,t,floor,far)
  if(!geyser){geyser=new SandFountain();s.group.add(geyser.group)}
  geyser.draw(body,b,t,eye,far,s.day,s.world.gravity*G0,floor,reduced)
  // Soft projected darkening follows the bend along the full body.
  const dx=s.sunSlope.x,dz=s.sunSlope.y
  let n=0
  for(const p of body.points){
   if(p.y< -4||n>=27)continue
   const x=p.x+dx*p.y,z=p.z+dz*p.y,y=floor(x,z)+.48
   const w=b.diameter*1.35*smooth(p.y-y,-32,7)
   if(w<1)continue
   zenith.set(x,y+100,z)
   plane(shade,n++,zenith,x,y,z,w,w*1.16,dx,0,dz)
  }
  finish(shade,n)
 })
}
