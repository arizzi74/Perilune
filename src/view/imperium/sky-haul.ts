import * as T from 'three'
import {Forms,randomSequence,tau,type P} from './forms'
import type {Site} from './site'

const iron=0x5c4d42,carbon=0x332d28,oxide=0x967253,brass=0xc6a06b
const rig=0x604e3c,fabric=0xd6b88a,strip=0xa28565
const straps=[.13,.37,.61,.86]

// Closed transverse sections bow out between suspension lines. The two
// cells only touch their respective circular collars at the lifting yoke.
function wing(a:Forms,metal:Forms,side:number){
 const rows=55,columns=40
 const points:P[]=[],tones:number[]=[],values:number[]=[]
 const random=randomSequence(64809+side)
 function at(t:number,phi:number):P{
  const inflate=.019+Math.sin(Math.PI*t)**.54
  const billow=1-.017*Math.cos(22*Math.PI*t)
  const half=inflate*(24+11*t)*billow
  const bow=inflate*(27+17*t)*billow
  return [side*(4.7+101*t+3.1*inflate*Math.sin(phi)),
   5.2+56*Math.sin(1.98*t)+half*Math.sin(phi),
   14*t*t+bow*Math.cos(phi)]
 }
 for(let i=0;i<=rows;i++){
  const t=i/rows
  const seam=i%5===0,age=.957+.08*random(),end=Math.min(i,rows-i)
  for(let j=0;j<=columns;j++){
   const angle=side*tau*(j%columns)/columns
   points.push(at(t,angle))
   tones.push(end<3||j%10===0||seam?strip:fabric)
   const light=1+.39*Math.sin(angle)
   values.push((.91+.14*random())*age*light*(seam?.85:1))
  }
 }
 a.surface(points,tones,values,columns+1,false,true)
 for(const x of [0,1]){
  const centre:P=[side*(4.7+101*x),5.2+56*Math.sin(1.98*x),14*x]
  for(let i=0;i<columns;i++)metal.face(iron,at(x,i*tau/columns),at(x,(i+1)*tau/columns),centre)
 }
 for(const u of straps){
  const n=28
  for(let i=0;i<n;i++)metal.rod(rig,at(u,i*tau/n),at(u,(i+1)*tau/n),.29,.29,4)
  for(const z of [-1,1]){
   const anchor:P=[side*(6+u*5),.8,z*7]
   const tie=at(u,Math.PI*(z>0?1.82:1.18))
   const bend:P=[(anchor[0]+tie[0])*.48,.5*(anchor[1]+tie[1])-1.9,(anchor[2]+tie[2])*.46]
   metal.rod(rig,anchor,bend,.235,.21,4)
   metal.rod(rig,bend,tie,.21,.23,4)
  }
 }
 metal.rod(carbon,[side*5,0,0],[side*6.5,6.12,0],2.08,1.33,9)
}
function payload(body:Forms,light:Forms){
 const y=-52
 body.block(iron,0,y,0,62,7.8,25,67,22)
 body.block(oxide,0,y+7,0,62,6.4,22,55,17)
 body.block(iron,1,y+13,0,42,1.22,15)
 body.block(oxide,-9,y+14,1,16,5.1,10.2,12,8)
 body.block(carbon,-8,y+18.9,1,14,1.8,9)
 body.block(brass,-8,y+20.7,1,15,.31,9.33)
 for(let i=0;i<5;i++)light.block(0xffcd86,-14+2.7*i,y+19.15,5.67,1.86,.52,.45)
 for(const sign of [-1,1]){
  const z=sign*10
  for(let i=0;i<3;i++){
   const x=(i-1)*23
   body.block(carbon,x,y-5.8,z,18,8.2,10,19,10.6)
   for(let j=0;j<7;j++){
    const u=x+j*2.7-8
    body.block(iron,u,y-5.8,z+sign*5.2,1.35,7,.89,1.42,.79,0,1.2)
   }
  }
  for(let i=0;i<21;i++){
   const x=-29+i*2.9
   body.block(iron,x,y+1,z+sign*2,1.06,9.8,1.98,1.07,1.67,0,0,-1.85*sign)
  }
  for(const side of [-1,1]){
   const lower:P=[side*26,y+12,sign*8]
   body.rod(carbon,[side*9.38,-2,sign*5],lower,.29,.26,6)
   body.rod(carbon,[side*7.7,-2,-sign*6],lower,.19,.25,5)
   body.block(carbon,side*26,y+8.7,sign*8,3.8,4,3.8)
   body.block(brass,side*26,y+12.6,sign*8,4,.74,4)
  }
 }
}

export function aerostat(s:Site){
 const fabricMesh=new Forms(),a=new Forms(),cargo=new Forms(),lamps=new Forms()
 const crane=new T.Group()
 crane.name='Harvester aerostat'
 for(const side of [-1,1])wing(fabricMesh,a,side)
 a.turn(iron,0,0,0,[[-6,0],[-6,7],[-2,14],[1,14],[3,12],[4,0]],28,.77)
 for(let i=-5;i<=5;i++)a.block(i%2?brass:carbon,2*i,-2,10.7-.035*i*i,.98,2.52,1.26)
 payload(cargo,lamps)
 const cloth=s.materials.rock.clone() as T.MeshStandardMaterial
 cloth.normalScale.set(.27,.27)
 cloth.roughness=1
 s.mount(fabricMesh,cloth,'Lift cells',crane,53)
 s.mount(a,s.materials.alloy,'Suspension rig',crane,18)
 const suspended=new T.Group()
 s.mount(cargo,s.materials.alloy,'Sling load',suspended,11)
 s.mount(lamps,s.materials.lamps,'Harvester bridge',suspended)
 crane.add(suspended)
 s.group.add(crane)
 const centre=new T.Vector3(-528,295,1159)
 s.animate.push((time,eye)=>{
  const t=s.reduced?.matches?0:time
  const psi=.056*t
  crane.position.set(centre.x+67*Math.sin(psi),centre.y+38*Math.cos(psi+.42),centre.z+136*Math.sin(psi*.61))
  crane.rotation.set(.036*Math.sin(.31*t),-.45+.19*Math.sin(.093*t),.057*Math.cos(.18*t))
  // pendulum with a roughly 46 m suspension in the gravity of Arrakis
  suspended.rotation.x=.088*Math.sin(.435*t+1.6)
  suspended.rotation.z=.082*Math.sin(.435*t)
  crane.visible=eye.distanceToSquared(crane.position)<9200**2
 })
 s.shadow(centre.x,centre.z,132,49,.31)
}
export function liftClearance(x:number,z:number){
 const a=Math.max(0,Math.abs(x+528)-67),b=Math.max(0,Math.abs(z-1159)-136)
 return a*a+b*b<=128**2?438:-Infinity
}
