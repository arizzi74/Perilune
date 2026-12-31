import * as T from 'three'
import {Forms,tau} from './forms'
import type {Site} from './site'

function scout(s:Site,parent:T.Group){
 const hull=new Forms(),light=new Forms()
 const steel=0x5f594e
 hull.turn(steel,0,0,0,[[-12,.12],[-5,.62],[-2,1.58],[2,1.78],[4,1.4],[5,.29],[5,0]],10,.91,true)
 hull.turn(0x282e2d,0,.4,0,[[1.5,1.59],[3,1.75],[5.3,.73],[5.6,0]],9,.83,true)
 for(const side of [-1,1]){
  hull.rod(steel,[.9*side,.34,-1.7],[.65*side,1.21,4.7],.19,.06)
  hull.block(0x26221b,side*1.5,-1,-1,.62,1.61,4)
  hull.rod(steel,[0,0,-9],[side*2.7,.7,-11],.48,.21)
  light.block(s.lamp,side*1.12,-.84,2,.56,.32,1,undefined,undefined,0,0,0,4)
 }
 s.mount(hull,s.materials.alloy,'Survey skiff',parent,6)
 s.mount(light,s.materials.lamps,'Forward lamps',parent)
 const wings=new Forms()
 for(let j=0;j<4;j++){
  const z=j*1.02-2,l=17-j*.86,sweep=z*3.2-1.6
  wings.rod(steel,[0,0,z],[l,.43,sweep],.21,.06,4)
  wings.face(0x4d483e,[0,0,z],[l,.43,sweep],[l*.75,.25,sweep-.91],[1,-.06,z-.55])
 }
 const wing=s.mount(wings,s.materials.rock,'Flight vanes',parent)
 wing.position.set(1.38,.47,0)
 const left=wing.clone()
 left.scale.x=-1
 left.position.x*=-1
 parent.add(left)
 return (t:number)=>{
  wing.rotation.z=.24+.37*Math.sin(t*35)
  left.rotation.z=-wing.rotation.z
 }
}

export function skiffs(s:Site,count=3){
 for(let i=0;i<count;i++){
  const group=new T.Group()
  s.group.add(group)
  const flap=scout(s,group)
  group.scale.setScalar(i===0?1.32:.93)
  s.animate.push((time,eye,low)=>{
   group.visible=!low||!i||eye.z<880
   if(!group.visible)return
   const t=time*.123-.28*i+.22
   group.position.set(Math.sin(t)*420,90+i*12+Math.sin(2*t+i)*18,-237+(79-i*14)*Math.cos(t))
   group.rotation.set(.04*Math.cos(2*t),Math.atan2(420*Math.cos(t),-(79-i*14)*Math.sin(t)),.15*Math.sin(t),'YXZ')
   flap(time+i*.12)
  })
 }
}

// A large cargo lighter moving slowly enough for the escort to overtake it.
// Local +Z points along its long axis.
export function lighter(s:Site,x:number,y:number,z:number,r:number,n=1,docked=false){
 const convoy=new T.Group(),body=new Forms(),glow=new Forms()
 const steel=s.dark?0x222326:s.world.biome==='desert'?0x75634e:0x5c605f
 for(let i=0;i<n;i++){
  const a=i%2===0?i*1.6:-i*1.6,b=-i*1.79
  body.turn(steel,a,0,b,[[-1.88,0],[-1.84,.6],[-1.38,.94],[-.45,1],[.89,.94],[1.68,.78],[1.91,.54],[1.98,0]],26,.65,true,0,tau,.62)
  body.turn(0x171b1c,a,.06,b,[[1.69,.759],[1.73,.79],[1.8,.72],[1.82,.38]],24,.56,true)
  for(const d of [-1,1]){
   body.block(steel,a+d*.84,-.38,b-.22,.35,.59,2.1,.39,2.19)
   for(let j=0;j<4;j++)glow.block(s.lamp,a+d*1.038,-.18,b+.62-j*.133,.01,.025,.068,undefined,undefined,0,0,0,4)
  }
  for(let j=0;j<5;j++)body.block(0x3e4140,a,-.68,b+.75-j*.36,1.1,.28,.31)
  for(const z of [-1.57,-1.47,-1.37,.89,.94]){
   const r=z>0?.95:1.04-.79*(-z-1.37)
   body.turn(0x333333,a,0,b+z,[[0,r],[.033,r]],23,.65,true,0,tau,.62)
  }
  for(const side of [-1,1]){
   body.block(steel,a+side*.64,.42,b-.37,.132,.21,1.67,.083,1.32)
   body.block(0x2d3031,a+side*.78,.51,b-.48,.02,.034,.94)
   for(let j=0;j<11;j++)body.block(0x232528,a+side*1.049,.01,b-j*.047,.011,.1,.023)
   body.block(steel,a+side*.72,-.63,b-.43,.23,.26,1.2,.22,1.26)
   glow.block(s.lamp,a+side*.72,-.763,b-.41,.06,.02,.25,.06,.02,0,0,0,1.8)
  }
  body.turn(0x262525,a,0,b,[[-1.88,.5],[-1.97,.45],[-1.97,0]],24,.72,true)
  for(let j=-1;j<=1;j++)glow.block(s.lamp,a+j*.19,-.056,b-1.986,.09,.13,.017,.09,.017,0,0,0,1.6)
 }
 s.mount(body,s.materials.alloy,'Cargo lighter',convoy,.82)
 s.mount(glow,s.materials.lamps,'Position lamps',convoy)
 s.group.add(convoy)
 convoy.scale.setScalar(r)
 s.animate.push(time=>{
  const a=time*.047
  if(docked){
   convoy.position.set(x+8*Math.sin(a),y+9*Math.sin(a*2),z+28*Math.cos(a*1.6))
   convoy.rotation.set(.013*Math.cos(a),.04*Math.sin(a),.008*Math.cos(a*3))
   return
  }
  convoy.position.set(x+Math.sin(a)*160,y+Math.sin(a*1.5)*11,z+Math.cos(a)*62)
  convoy.rotation.set(.054*Math.cos(a*1.5),Math.atan2(160*Math.cos(a),-62*Math.sin(a)),.03*Math.sin(a),'YXZ')
 })
}
