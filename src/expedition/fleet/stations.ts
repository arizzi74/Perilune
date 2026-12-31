import * as T from 'three'
import {v,TAU} from '../../sim/math'
import type {Flight} from '../../sim/flight'
import {type P,decalMap} from '../../view/model'
import {Yard,dirs} from './yard'
import {stations,type StationId} from './orbit'
import {PortLights} from './port-lights'

function radiator(p:Yard,x:number,y:number,z:number,dir:number,fold=.3){
 const m=p.m,c=Math.cos(fold),s=Math.sin(fold)
 for(let i=0;i<7;i++){
  const h=(i+.5)*2.65
  p.box([2.83,2.59,.094],[x,y+dir*h*c,z+h*s],m.blanket,0,[dir*fold,0,0])
  for(const side of dirs){
   p.box([.07,2.65,.14],[x+side*1.35,y+dir*h*c,z+h*s],m.metal,0,[dir*fold,0,0])
  }
 }
}
function arm(p:Yard,points:P[]){
 const m=p.m
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[i+1]
  p.ball(a,.34,m.grey)
  if(!b)continue
  p.tube(a,b,.19,m.blanket,12)
  for(const k of [.1,.9])p.tube(v(...a).lerp(v(...b),k-.036).toArray(),v(...a).lerp(v(...b),k+.036).toArray(),.245,m.carbon)
 }
}
function dish(p:Yard,x:number,y:number,z:number,r:number){
 const m=p.m
 p.tube([x,y,z-r*.66],[x,y,z],r*.2,m.grey)
 p.tube([x,y,z-r*.13],[x,y,z+r*.25],r*.37,m.white,24,r)
 p.tube([x,y,z+r*.25],[x,y,z+r*.67],.044*r,m.grey,8)
 p.ball([x,y,z+r*.7],.11*r,m.brass)
 for(let j=0;j<3;j++){
  const a=j*TAU/3
  p.tube([x+r*Math.cos(a),y+r*Math.sin(a),z+r*.23],[x,y,z+r*.66],r*.022,m.metal,6)
 }
}
function iss(p:Yard){
 const {m}=p
 // The integrated truss is an open box girder running port to starboard.
 for(const side of dirs){
  for(const y of dirs)for(const z of dirs)p.tube([0,4.6+y*1.32,z*1.24],[side*53.5,4.6+y*1.32,z*1.24],.116,m.metal,7)
  p.tube([0,4.6,0],[side*53.5,4.6,0],.51,m.grey,10)
  for(let i=0;i<20;i++){
   const x=i*2.67*side,next=(i+1)*2.67*side,alt=i%2?1:-1
   for(const a of dirs){
    p.tube([x,4.6+alt*1.32,a*1.24],[next,4.6-alt*1.32,a*1.24],.085,m.white,5)
    p.tube([x,4.6+a*1.32,-1.24*alt],[next,4.6+a*1.32,1.24*alt],.09,m.blanket,5)
    p.tube([x,3.28,a*1.24],[x,5.92,a*1.24],.066,m.grey,5)
   }
   if((i%3||i<8)&&i!==10){
    p.box([2.32,1.79,1.56],[x+1.23*side,4.6,.01],i%4?m.blanket:m.gold)
    p.box([1.37,.7,.62],[x+1.23*side,4.6+alt*.61,1.04],m.white)
   }
   if(i%4===0){
    p.box([1.68,.74,2.25],[x,6.1,0],m.grey)
    p.box([1.5,.6,1.14],[x,6.74,-.49],m.blanket)
   }
  }
  for(const x of [25,38,53])p.tube([side*(x-.5),4.6,0],[side*(x+.5),4.6,0],1.95,m.grey,20)
  // Two articulated masts in each quarter, with split amber blankets.
  // Six newer roll-out blankets sit above the root sections.
  for(const X of [32,48])for(const a of dirs){
   const x=X*side,root=4.6+a*3.1,end=4.6+a*36,tilt=side*(X===32?.19:.31)
   p.tube([x,4.6,0],[x,end,0],.148,m.grey,8)
   p.tube([x,4.6,0],[x,root,0],.63,m.white,14)
   p.box([12.58,.46,.81],[x,root,0],m.brass,0,[0,tilt,0])
   p.box([12.41,.19,.28],[x,end,0],m.metal,0,[0,tilt,0])
   for(const k of dirs){
    const dx=k*3.3
    p.blanket([x+dx*Math.cos(tilt),root,-dx*Math.sin(tilt)],[x+dx*Math.cos(tilt),end,-dx*Math.sin(tilt)],5.73,m.amber,tilt)
   }
   if(X===32||a===side){
    const sx=x-1.6*side
    p.blanket([sx,root,2.4],[sx,root+a*17.84,5.85],5.97)
    p.tube([x,root,0],[sx,root,2.4],.24,m.white)
   }
  }
  for(let j=0;j<3;j++){
   const x=side*(12.67+j*3.26)
   radiator(p,x,3.88,-1.26,-1,-.54)
   p.tube([x,4.6,0],[x,3.85,-1.26],.3,m.grey)
  }
  p.vessel([side*1.7,0,17.1],[side*(side>0?13.25:9.55),0,17.1],2.08)
  // Remote-sensing pallet and exposed facility.
  if(side>0){
   p.box([5,1.43,4],[15.4,0,17.1],m.grey)
   for(let j=0;j<3;j++){
    p.box([1.22,1.3,1.41],[13.93+j*1.49,1.25,17.74],j===2?m.gold:m.blanket)
    p.box([1.07,.6,1.1],[13.93+j*1.49,-.01,19.5],m.white)
   }
   p.vessel([7.5,1.56,17.1],[7.5,5.06,17.1],1.93,m.white)
  }
  // Solar arrays of the Russian segment.
  for(const z of [-14.45,-23.5]){
   p.tube([0,0,z],[4*side,0,z],.24,m.grey)
   p.blanket([side*3,0,z],[side*(z< -20?14.64:10.4),0,z],2.95,m.silicon,.17)
  }
 }
 p.tube([0,1.36,0],[0,3.88,0],2.23,m.grey,16)
 p.vessel([0,0,-6.12],[0,0,3.6],2.23)
 p.vessel([0,0,3.5],[0,0,12.85],2.18,m.white)
 p.vessel([0,0,12.7],[0,0,20.44],2.22)
 p.vessel([0,0,19.99],[0,0,23.14],1.6,m.black)
 p.tube([0,0,23],[0,0,24.5],1.24,m.white,24)
 p.vessel([0,0,-18.04],[0,0,-5.95],2.04,m.grey)
 p.vessel([0,0,-30.8],[0,0,-17.85],2.07)
 p.vessel([0,0,-32.35],[0,0,-30.73],1.13,m.grey,false)
 // Lower modules, nadir cupola, airlock and docked resupply vehicle.
 p.vessel([0,-1.34,-13],[0,-8.97,-13],2.04,m.white)
 p.vessel([0,-8.75,-13],[0,-11.63,-13],1.25,m.black,false)
 p.vessel([0,-11.45,-13],[0,-15.27,-13],1.28,m.grey,false)
 p.vessel([-1.87,0,-.8],[-8.84,0,-.8],2.07)
 p.tube([-6.31,-1.79,-.8],[-6.31,-2.83,-.8],1.32,m.metal,16,.91)
 p.tube([-6.31,-2.32,-.8],[-6.31,-2.65,-.8],1.14,m.glass,8,1.08)
 p.vessel([1.4,0,1.5],[7.72,0,1.5],1.85)
 p.vessel([0,-1.65,7.44],[0,-7.85,7.44],2.12,m.blanket)
 for(const a of dirs){
  p.blanket([a*1.15,-14.55,-13],[a*5.2,-14.55,-13],1.31)
  p.tube([a*11,5.75,-.6],[a*11,9.3,-.6],.14,m.metal)
  dish(p,a*11,9.3,0,1.09)
 }
 arm(p,[[12.47,6.3,0],[14,9,1],[9,12.2,6],[4.4,11.44,12],[3.75,11.79,13]])
 arm(p,[[16,1.46,17],[19.1,3.5,17],[17.71,5.1,13]])
 p.plane(3.21,.85,[8.43,0,19.2],decalMap('KIBO'),[0,0,0])
 p.plane(3.58,.94,[-5.66,0,19.2],decalMap('COLUMBUS'),[0,0,0])
}
function gateway(p:Yard){
 const {m}=p
 // Concept configuration with power and propulsion element, HALO and
 // an international habitat. Hardware blocks are illustrative.
 p.box([3.08,3.58,4.47],[0,0,-7.49],m.gold,.18)
 for(const side of dirs){
  p.box([.27,3.18,3.64],[side*1.53,0,-7.54],m.white)
  p.tube([side*1.39,0,-7.2],[side*4.3,0,-7.2],.284,m.grey)
  p.tube([side*2.1,0,-7.2],[side*3.14,0,-7.2],.53,m.gold)
  p.blanket([side*3.8,0,-7.2],[side*26.7,0,-7.2],8.3,m.silicon,.14)
  p.tube([side*1.22,-1.58,-9.6],[side*2.13,-1.81,-10.07],.12,m.metal)
  for(const j of [0,1]){
   const x=side*(1.71+j*.9)
   p.tube([x,-1.81,-9.74],[x,-1.81,-10.43],.38,m.grey,20,.43)
   p.rim([x,-1.81,-10.44],.31,.048,m.brass)
  }
  p.tube([side*1.38,1.69,-7],[side*2.06,2.58,-6.37],.081,m.grey)
  dish(p,side*2.06,2.58,-6,1.15)
  p.tube([side*1.55,0,-.6],[side*2.87,0,-.6],1.16,m.white,24)
  p.tube([side*2.76,0,-.6],[side*3.01,0,-.6],1.27,m.grey,24)
 }
 p.vessel([0,0,-5.34],[0,0,1.69],1.97)
 p.vessel([0,0,1.54],[0,0,9.56],2.04,m.white)
 p.vessel([0,0,9.4],[0,0,10.43],1.15,m.black,false)
 p.vessel([-2.77,0,-.6],[-8.31,0,-.6],1.91,m.blanket)
 p.vessel([0,-1.72,5.67],[0,-4.31,5.67],1.43,m.metal,false)
 p.plane(2.48,.67,[-5.52,0,1.33],decalMap('GATEWAY'),[0,0,0])
 arm(p,[[1.93,0,4.15],[4.78,.5,4.41],[6.62,5.14,4.31],[5.98,7.46,3.63]])
 for(let j=0;j<3;j++){
  p.box([1.79,.16,2.11],[0,2.04,2.77+2.18*j],m.blanket)
  p.box([1.84,.086,.084],[0,2.17,2.77+2.18*j],m.grey)
 }
}
function wheel(p:Yard){
 const {m}=p
 p.vessel([0,0,-25],[0,0,20],5.14,m.grey)
 p.vessel([0,0,19],[0,0,25.8],2.96,m.white)
 p.tube([0,0,25.8],[0,0,27],2.13,m.grey,24,1.27)
 for(const side of dirs){
  p.vessel([side*4,0,-19],[side*14,0,-19],2.37)
  p.blanket([side*11,0,-19],[side*42,0,-19],10.6,m.silicon)
  p.tube([0,side*4,-19],[0,side*8,-19],1.22,m.metal)
  p.blanket([0,side*7,-19],[0,side*39,-19],10.6,m.silicon)
  p.vessel([0,side*3.1,14.4],[0,side*10.26,14.4],2.7,m.grey)
  p.vessel([0,side*9.6,14.4],[0,side*14.15,14.4],2.27,m.blanket)
  for(const a of dirs){
   p.tube([side*4,a*2.7,2],[side*3.54,a*2.88,16.3],.48,m.metal)
   p.tube([side*3.54,a*2.88,16.3],[side*2.37,a*1.98,20.2],.42,m.metal)
  }
  dish(p,0,side*11.6,17.1,1.94)
  if(side>0)for(const z of [-8,6]){
   p.tube([0,0,z-2.85],[0,0,z+2.85],6.1,m.carbon,32)
   for(const h of dirs){
    p.rim([0,0,z+h*2.76],6,.28,m.metal,undefined,44)
    p.rim([0,0,z+h*2.38],6.13,.052,m.green,undefined,44)
   }
  }
 }
 p.plane(5.1,1.34,[0,4.35,20.07],decalMap('ASTER',true),[0,0,0])
}
// Habitat rings rotate in opposite directions. Cylindrical berths between
// the spokes face outwards under ~0.24 g at 2 rpm and a 54 m radius.
function drum(z:number,front:boolean){
 const rotor=new T.Group(),p=new Yard(),{m}=p
 rotor.position.z=z
 const R=54,segments=36
 const at=(k:number,r=R,h=0):P=>[r*Math.sin(k*TAU/segments),r*Math.cos(k*TAU/segments),h]
 p.rim([0,0,0],7,.85,m.white,undefined,48)
 for(const r of [R+3.46,R-3.46])p.rim([0,0,0],r,.39,m.grey,undefined,108)
 for(let i=0;i<segments;i++){
  const rot:P=[0,0,-(i+.5)*TAU/segments]
  p.tube(at(i),at(i+1),3.49,i%6===0?m.grey:m.blanket,12)
  p.tube(at(i-.052),at(i+.052),3.69,i%3===0?m.brass:m.carbon,16)
  p.box([7.03,1.38,.28],at(i+.5,R,3.39),m.carbon,0,rot)
  for(let j=0;j<7;j++){
   p.box([.65,.44,.17],at(i+.2+j*.10,R,3.59),(i+j)%3===0?m.glass:front?m.warm:m.lamp,0,rot)
  }
  p.box([6.86,.18,.18],at(i+.5,R-1.6,3.00),i%4?m.grey:m.green,0,rot)
  if(i%6===0){
   p.tube(at(i,7),at(i,R),1.16,m.white,12)
   for(const side of dirs){
    p.tube(at(i,7,side*1.48),at(i+side*2,R),.321,m.metal,6)
    p.tube(at(i,24,side*.57),at(i+side*1,R),.221,m.metal,6)
    p.tube(at(i,14,side*1.19),at(i,51,side*1.19),.14,m.orange,6)
   }
   for(const r of [9,20,37,48])p.tube(at(i,r),at(i,r+1.66),1.46,m.grey,12)
   p.tube(at(i,R,2),at(i,R,4.3),1.61,m.grey,12)
   p.ball(at(i,R,4.34),.355,front?m.green:m.warm)
  }
 }
 p.finish(rotor)
 return rotor
}
function annex(p:Yard,id:StationId){
 const {m}=p
 const r=id==='wheel'?3.19:id==='iss'?2.17:1.75
 const start=id==='wheel'?4.64:id==='iss'?1.89:2.87
 const z=id==='wheel'?14.8:id==='iss'?17.17:-.6,len=r*4.43
 const at=(d:number,x=0,h=0):P=>id==='iss'?[x,start+d,z+h]:[start+d,x,z+h]
 p.vessel(at(0),at(len),r,m.blanket)
 p.tube(at(len-.15),at(len+r*.49),r*.61,m.grey,20)
 p.tube(at(len+r*.43),at(len+r*.56),r*.74,m.metal,20)
 for(const k of dirs)p.blanket(at(len*.71,k*r*.92),at(len*.71,k*r*3.21),r*1.32,m.silicon,.28)
 const point=at(len*.43,0,r*1.02)
 p.plane(1.47*r,.46*r,point,decalMap('LAB 02'),[0,0,id==='iss'?Math.PI/2:0])
}
export class StationModel{
 readonly group=new T.Group()
 private lab=new T.Group()
 private glow=new T.Group()
 private beacons=new T.Group()
 private lights:PortLights
 private rotors:T.Group[]=[]
 private showing=false
 private deploy=1
 constructor(readonly id:StationId){
  const p=new Yard(),m=p.m,port=stations[id].port
  if(id==='iss')iss(p)
  else if(id==='gateway')gateway(p)
  else{
   wheel(p)
   this.rotors=[drum(6,true),drum(-8,false)]
   this.group.add(...this.rotors)
  }
  p.port(port)
  // Port approach markers and backlit docking target.
  for(const k of dirs){
   p.tube([k*.84,0,port-1.01],[k*2.41,0,port-.58],.073,m.grey,7)
   p.box([.66,.25,.17],[k*2.41,0,port-.57],m.carbon)
   p.box([.47,.112,.12],[k*2.41,0,port-.478],k>0?m.red:m.green)
  }
  p.finish(this.group)
  this.lights=new PortLights(p,port)
  this.group.add(this.lights.group)
  annex(p,id);p.finish(this.lab)
  p.rim([0,0,port-.125],1.22,.034,m.green,undefined,36)
  p.finish(this.glow,false)
  for(const k of dirs){
   const x=k*(id==='iss'?53.5:id==='gateway'?26.7:42)
   p.ball([x,id==='iss'?5.8:0,id==='iss'?1.2:id==='gateway'?-7.2:-19],.181,k>0?m.red:m.lamp)
  }
  p.finish(this.beacons,false)
  this.group.add(this.lab,this.glow,this.beacons)
  this.lab.visible=this.glow.visible=false
 }
 update(f:Flight){
  const t=f.s.station!
  this.group.position.fromArray(t.p).sub(f.s.p)
  this.group.quaternion.fromArray(t.q)
  this.group.visible=true
  this.lights.update(f)
  this.glow.visible=t.docked||t.assist
  this.beacons.visible=f.time%1.21<.19
  this.rotors.forEach((g,i)=>g.rotation.z=(i?-1:1)*f.time*TAU/30+i*.5)
  this.lab.visible=t.assembled
  if(t.assembled&&!this.showing)this.deploy=f.time
  this.showing=t.assembled
  // Translate the prebuilt lab along its berthing path.
  this.lab.position.setScalar(0)
  const remaining=Math.max(0,1-(f.time-this.deploy)/2.6)
  this.lab.position[this.id==='iss'?'y':'x']=remaining**2*5
 }
}
