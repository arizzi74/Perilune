import type {PerspectiveCamera} from 'three'
import type {Flight} from '../sim/flight'
import {onPad} from '../selene/approach'
import {portFrame} from '../selene/site'
import {clamp,delta,orient,smooth,v,type V} from '../sim/math'

// The two close cameras move with the vehicle. The last two stay attached
// to the rotating Moon so the last metres of vertical travel stay visible.
export function seleneCamera(cam:PerspectiveCamera,f:Flight){
 const {s,guidance:g}=f
 if((!f.seleneLander&&!f.seleneMission)||s.primary!=='moon'||s.destroyed||f.jump)return
 if(!g?.selene?.onFinal&&!(onPad(s,f.e)&&!g))return
 const t=Math.max(0,g?.selene?.remaining??0),narrow=1-smooth(cam.aspect,.47,1.42)
 const frame=(eye:V,aim:V,top:V,lens:number)=>{
  cam.position.copy(eye);cam.quaternion.copy(orient(aim.sub(eye),top))
  cam.fov=lens;cam.near=t>37?1.5:t>9.3?2.4:.28;cam.far=230000
 }
 const body=(x:number,y:number,z:number)=>v(x,y,z).applyQuaternion(s.q)
 if(!f.seleneLander){
  // Clear the deployed wings and legs. Keep the pad below the vehicle
  // in the frame until the tower takes over.
  const {x,y,z,center}=portFrame(f.e.axes('moon'))
  const size=Math.max(s.spec.length,s.spec.beam)
  const offset=(u:number,h:number,w:number)=>x.clone().multiplyScalar(u).addScaledVector(y,h).addScaledVector(z,w)
  if(f.d.height>115){
   const distance=size*(1.68+1.24*narrow)
   frame(offset(-distance*.54,distance*.88,distance*.44),offset(size*.2,-size*.34,0),x,49+14*narrow)
  }else{
   const deck=delta(center,s.p),scale=Math.max(.56,size/20)
   const tower=f.d.height>12
   const aim=deck.clone().addScaledVector(y,f.d.height+s.spec.gearHeight-size*.14*narrow)
   const eye=tower?offset(-188-1.6*size,61+size*.35,88):offset(-36*scale,2.4*scale,34*scale)
   frame(eye.add(deck),aim,y,tower?Math.min(62,23+.26*size+11*narrow):42+24*narrow)
  }
  cam.near=Math.max(.35,size*.10)
 }else if(t>37){
  const swing=clamp((47-t)/10)
  frame(body(-8.8,-7.2,-4+3*swing),body(-4.9,-4.8,11),body(0,1,0),52+18*narrow)
 }else if(t>9.3){
  const deployment=smooth(36.7-t,0,1.7)
  frame(body(2.16,-5.88,.25),body(1.46,-7.55-.3*deployment+.42*narrow,9.78),body(-1,0,0),53+20*narrow)
 }else{
  const {center,x,y,z}=portFrame(f.e.axes('moon')),deck=delta(center,s.p)
  const pad=(u:number,h:number,w:number)=>deck.clone().addScaledVector(x,u).addScaledVector(y,h).addScaledVector(z,w)
  if(t>3.9)frame(pad(-218,78,40),pad(10-9*narrow,39+clamp(f.d.height-43,0,45)*.55,0),y,32+9*narrow)
  else{
   // In portrait, hold the hull between the guidance strip and navball.
   // The camera stays on the apron and tilts down as the feet settle.
   const portrait=1-smooth(cam.aspect,.59,.98),aim=11.6+3.1*smooth(t,1.8,3.8)
   const height=aim+portrait*(5.7+.93*clamp(f.d.height,0,14)-aim)
   frame(pad(-34,1.85,36),pad(10-10*narrow,height,0),y,40+11*narrow+15*portrait)
  }
 }
}
