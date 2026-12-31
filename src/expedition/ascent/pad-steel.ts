import * as T from 'three'
import {mix,smooth,TAU} from '../../sim/math'
import {Kit,type Pt} from './pad-kit'

// An original launch complex assembled for the simulator’s scale. All
// spans and arrangements are artistic, including the moving service gear.
const paint=0xb6c2c6,iron=0x46525b,edge=0x829096,silver=0xd4d8d6,shadow=0x283038,
 dark=0x222932,gold=0xe6a13d,lead=0x626e76,coal=0x383e42
const sides=[-1,1]
const x=-25,z=-10,bearing=Math.atan2(-z,-x)
const pitch=13.8
export type Glint={x:number,y:number,z:number,radius:number,kind:number}
export const lamp=(at:Glint[],x:number,y:number,z:number,radius:number,kind=1)=>at.push({x,y,z,radius,kind})
function towerLight(at:Glint[],u:number,y:number,w:number,radius:number,kind=1){
 lamp(at,x+u*Math.cos(bearing)-w*Math.sin(bearing),y,z+u*Math.sin(bearing)+w*Math.cos(bearing),radius,kind)
}

function frame(c:Kit,at:Glint[],mobile:boolean){
 const top=30+9*pitch,post=5.1
 c.box(0,1.3,0,16.9,2.6,16.9,0x848582)
 c.box(0,3.8,0,14.4,2.5,14.4,0x4c5051)
 c.box(0,17,0,11.8,26.8,11.8,0x565c60)
 for(const a of sides){
  c.box(a*6,17,0,.38,26.8,11.85,shadow)
  c.box(0,17,a*6,11.85,26.8,.38,0x323d46)
  for(let i=0;i<8;i++){
   c.box(0,5+i*3.48,a*6.2,12.15,.12,.08,0x172125)
   c.box(a*6.2,5+i*3.48,0,.08,.12,12.15,0x191d20)
  }
  for(const s of sides){
   c.box(a*post,91.8,s*post,1.48,125.5,1.48,0x8c999d)
   c.box(a*post,17,s*post,1.19,27.5,1.19,lead)
   c.box(a*(post-.64),92,s*(post-.64),.33,124,.33,iron)
   c.box(a*post,31,s*post,2.05,2.07,2.05,lead)
   c.box(a*post,153.51,s*post,1.85,1.8,1.85,silver)
   if(a>0){
    c.box(6.11,89,s*post,.6,121,.58,coal)
    c.box(6.46,89,s*post,.17,121,.26,paint)
   }
  }
 }
 // The dark interior and chilled pale pipes remain visible through
 // the main braces, breaking up the sky seen through the truss.
 c.box(-2.87,91,2.55,3.34,121.8,3.12,shadow)
 c.box(-2.64,91,2.9,2.9,121.8,2.64,0x56666c)
 for(let i=0;i<7;i++){
  const u=-3.3+i*1.14,w=i%2?-1.86:-2.95
  c.post(u,88,w,i%3?.335:.46,115,[0xbfc6bf,0x596566,0x8b928e,0x384653][i%4],mobile?6:9)
  if(i<4)c.box(u,92,3.53,.18,122,.24,i===0?paint:iron)
 }
 for(let i=0;i<9;i++){
  const y=30+pitch*i,y1=y+pitch
  c.box(0,y+.34,0,11.66,.68,11.66,i%3===0?0x879597:iron)
  c.box(0,y+1.15,0,9.12,.27,9.12,coal)
  c.box(0,y+pitch*.5,0,8.35,.17,8.35,0x283139)
  for(const s of sides){
   const color=i%2?edge:0x9ca7a9
   c.span([-4.9,y+.54,s*5.09],[4.9,y1-.22,s*5.09],.87,.81,color)
   c.span([4.9,y+.54,s*5.09],[-4.9,y1-.22,s*5.09],.85,.78,color)
   c.span([s*5.03,y+.54,4.9],[s*5.03,y1-.22,-4.9],.78,.87,edge)
   c.span([s*5.03,y+.54,-4.9],[s*5.03,y1-.22,4.9],.81,.85,0x89979b)
   c.box(0,y+pitch*.5,s*5.09,1.81,1.32,.94,lead)
   c.box(s*5.09,y+pitch*.5,0,.94,1.32,1.81,lead)
   c.box(-3.2,y+2.35,s*4.12,1.85,1.37,.64,iron)
   c.box(-2.8,y+2.92,s*4.55,1.56,.26,.25,0xffddb4,0,2.4)
   towerLight(at,-2.8,y+2.92,s*4.56,4.2,2)
   if(!mobile){
    c.box(0,y+.74,s*5.08,11.27,.11,1.12,shadow)
    c.box(s*5.05,y+.74,0,1.12,.11,11.27,shadow)
    c.box(0,y+1.95,s*5.5,9.32,.067,.067,paint)
    c.box(s*5.5,y+1.95,0,.067,.067,9.32,paint)
    for(let k=-3;k<=3;k+=2)c.box(k,y+1.37,s*5.53,.067,1.15,.067,edge)
    c.span([-3,y+1.4,s*2.35],[2.5,y+pitch*.5,s*2.35],1.2,.23,lead)
    c.span([2.5,y+pitch*.5,s*2.35],[-3,y1,s*2.35],1.2,.23,iron)
   }
   for(const a of sides)c.box(a*post,y+.54,s*post,1.8,1.25,1.8,lead)
  }
  if(i%2===1){
   c.box(-6.07,y+.56,0,1.65,.43,10.05,iron)
   c.box(-6.07,y+1.8,-1.7,1.41,2.22,5.1,edge)
   c.box(-6.89,y+2,-1.7,.32,1.08,3.8,0x273440)
  }
 }
 c.box(0,top-.24,0,13.43,1.3,13.26,lead)
 c.box(0,top+.51,0,13.61,.26,13.56,0x89979b)
 c.box(-1.64,top+1.36,-1.07,6.32,1.59,6.39,edge)
 c.box(-3.23,top+2.56,.74,2.33,.81,2.54,paint)
 for(const s of sides){
  c.box(0,top+1.68,s*6.5,13.26,.092,.092,paint)
  c.box(s*6.5,top+1.68,0,.092,.092,13.26,paint)
  for(let j=-6;j<=6;j+=3){
   c.box(j,top+1.19,s*6.5,.096,1.01,.096,paint)
   c.box(s*6.5,top+1.19,j,.096,1.01,.096,paint)
  }
  c.box(6.27,top-2.33,s*5.1,2.74,2.95,1.98,shadow)
  c.rod([6.46,top-1.6,s*5.1],[6.46,78,s*5.1],.112,0xaab5b7,5)
  c.box(5.96,top+1.35,s*5.96,.29,.45,.29,0xff3521,0,6)
  towerLight(at,5.96,top+1.6,s*5.96,3.8,3)
 }
 c.post(-4.5,top+5.9,-4.32,.32,10.9,0xb6c4c6,8,.13)
 c.post(-4.5,top+12.28,-4.32,.112,3.32,paint,6,.05)
 c.post(-4.5,top+13.99,-4.32,.212,.46,0xff3d24,6,.212,8)
 towerLight(at,-4.5,top+14,-4.32,5.9,3)
}

function boom(c:Kit,length:number,width:number,depth:number,mobile:boolean){
 const bays=Math.round(length/3.3),b=width*.5,h=depth*.5
 for(const s of sides){
  c.box(length*.5,h,s*b,length,.42,.46,shadow)
  c.box(length*.5,h+.26,s*b,length,.13,.5,lead)
  c.box(length*.5,-h,s*b,length,.42,.49,0x141b21)
  for(let i=0;i<bays;i++){
   const u=length*i/bays,w=length*(i+1)/bays
   c.box(u,0,s*b,.28,depth,.36,0x252b30)
   c.span([u,i%2?h:-h,s*b],[w,i%2?-h:h,s*b],.33,.29,0x394147)
   if(s>0)c.box(u,-h,0,.27,.25,width,0x232e36)
   if(!mobile){
    c.box(u,h+.77,s*b,.074,.94,.074,edge)
    c.box((u+w)*.5,h+.77,s*b,.068,.94,.068,edge)
   }
  }
  c.box(length*.5,h+1.16,s*b,length,.083,.086,gold)
 }
 c.box(length*.5,h,0,length,.22,width,0x242931)
 c.box(1.34,0,0,3.47,depth+.53,width+.72,shadow)
 c.box(1.25,.25,0,2.1,depth*.79,width+.79,lead)
 c.post(0,0,0,b*.66,depth+1.26,coal,10)
 c.box(length-.44,0,0,1.28,depth+.48,width+.4,0x2d353b)
 c.box(length-.13,.34,0,.69,depth*.77,width+.51,0x4d565d)
 c.box(length+.22,-.41,0,.11,.41,width+.42,gold)
 c.box(length+.08,h+.21,0,.42,.38,.38,0xff3a12,0,3.3)
}

export class ServiceTower{
 readonly group=new T.Group()
 private readonly booms:T.Mesh[]=[]
 private readonly service:T.Mesh
 private readonly coupler:T.Mesh
 constructor(material:T.Material,at:Glint[],mobile:boolean){
  this.group.name='Launch tower'
  this.group.position.set(x,0,z)
  this.group.rotation.y=-bearing
  const kit=new Kit()
  frame(kit,at,mobile)
  // Two independent articulating beams on a common traveling carriage.
  kit.box(6.3,74,0,3.6,8.68,13.63,dark)
  kit.box(6.5,74,0,4.82,5.26,14.48,shadow)
  kit.box(7.5,72.04,0,4.65,.32,14.68,lead)
  kit.box(6.3,99.5,0,4.65,4.25,13.22,shadow)
  for(const s of sides){
   kit.span([5.4,85,s*5.03],[8.65,74.9,s*5.93],1.32,1.42,dark)
   kit.box(6.54,79,s*5.06,2.87,12.66,1.84,0x23282d)
   kit.box(6.06,74,s*7.33,4.14,3.25,.46,iron)
   kit.box(7.82,74.2,s*7.57,.16,.51,.28,0xff9926,0,3.1)
   kit.box(7.33,99.53,s*6.67,1.73,2.71,1.06,iron)
   const arm=new Kit()
   boom(arm,28.46,2.31,3.56,mobile)
   arm.span([0,5.9,0],[12,1.95,0],.67,.67,dark)
   arm.span([0,-3.52,0],[9,-1.84,0],.62,.65,shadow)
   arm.box(0,1.5,0,1.35,9.19,2.51,dark)
   arm.box(17.92,2.31,-s*.55,17.92,.58,.6,iron)
   for(let j=0;j<6;j++)arm.box(10.47+j*2.95,2.7,-s*.49,.56,.27,.87,paint)
   const mesh=arm.mesh(material,'Handling arm')
   mesh.position.set(8.33,74.25,s*6.03)
   this.group.add(mesh);this.booms.push(mesh)
  }
  const access=new Kit()
  boom(access,12.25,2.12,2.14,mobile)
  access.span([0,4.12,0],[7,1.21,0],.68,.7,shadow)
  access.box(.48,2.32,0,1.73,4.68,2.52,shadow)
  for(const s of sides)access.rod([-.05,.67,s*.63],[12.32,.67,s*.63],.24,s>0?paint:lead)
  this.service=access.mesh(material,'Upper service bridge')
  this.service.position.set(7.88,99.5,-1)
  const head=new Kit()
  head.box(1.13,0,0,2.61,1.98,2.24,lead)
  head.box(2.51,0,0,.31,2.52,2.37,0x393e3e)
  head.box(1.33,.45,0,2.14,.28,2.28,0xe9a743)
  this.coupler=head.mesh(material,'Retracting collar')
  this.service.add(this.coupler)
  this.group.add(kit.mesh(material,'Tower steel'),this.service)
  this.update(-10)
 }
 update(t:number){
  const swing=mix(.085,.812,smooth(t,-9,-4.55))
  this.booms[0].rotation.y=swing;this.booms[1].rotation.y=-swing
  this.coupler.position.x=12-2.33*smooth(t,-1.3,.04)
  this.service.rotation.y=mix(-.054,1.12,smooth(t,-.36,1.64))
 }
}

export function mount(c:Kit,at:Glint[],mobile:boolean){
 const n=mobile?32:48
 c.post(0,.14,0,21,.28,0x686966,n)
 c.post(0,.345,0,17.65,.19,0x373a3a,n)
 c.post(0,.5,0,11.7,.18,0x5d5c59,n)
 c.post(0,.604,0,8.6,.045,0x333333,n)
 c.ring(0,.66,0,11.91,11.34,.29,lead,n)
 c.ring(0,21.98,0,8.28,4.91,3.87,0x454a4d,n)
 c.ring(0,20.07,0,8.36,4.88,.5,0x6d7376,n)
 c.ring(0,23.89,0,8.86,4.77,.68,0x8c8e8d,n)
 c.ring(0,24.27,0,8.76,4.69,.13,0xb4b3ad,n)
 c.ring(0,24.55,0,5.72,4.65,.54,iron,n)
 c.ring(0,19.65,0,7.36,5.02,.36,dark,n)
 for(let i=0;i<6;i++){
  const a=i/6*TAU+.038,u=Math.cos(a),w=Math.sin(a)
  const pt=(r:number,h:number,b=0):Pt=>[u*r-w*b,h,w*r+u*b]
  c.box(...pt(12.32,1.26),4.8,2.2,4.9,0x99978f,-a)
  c.box(...pt(12.2,2.8),3.7,1.33,3.72,0x525457,-a)
  c.rod(pt(12.2,3.29),pt(6.73,20.44),1.69,0x8c9292,mobile?9:14)
  c.rod(pt(11.98,3.47),pt(11.56,5.01),1.81,lead,12)
  c.rod(pt(7.7,17.53),pt(6.71,20.58),1.83,0x696b6b,12)
  c.rod(pt(13.45,3.21,1.2),pt(8.28,20.11,1.2),.27,0x343a3e,7)
  c.rod(pt(13.7,3.4,.51),pt(8.55,20.26,.51),.18,paint,6)
  c.box(...pt(7.3,19.51),3.45,1.23,3.66,iron,-a)
  if(!mobile){
   c.rod(pt(13.72,3.42,-.49),pt(8.49,20.41,-.49),.17,0x494848,5)
   for(let j=0;j<3;j++)c.rod(pt(11.05-j*1.34,6.61+j*4.2),pt(10.968-j*1.34,6.87+j*4.2),1.75,0x505456,12)
  }
  const spot=pt(8.86,23.23)
  c.box(...spot,.48,.21,.9,0xffe6c6,-a,3.5)
  lamp(at,...spot,3.5,2)
 }
 for(let i=0;i<24;i++){
  const a=i*TAU/24,cx=Math.cos(a),sz=Math.sin(a)
  c.box(cx*8.34,21.99,sz*8.34,.27,3.15,.14,0x20262b,-a)
  c.box(cx*5.63,24.66,sz*5.63,1.96,.67,.91,i%3?iron:lead,-a)
  c.box(cx*7.14,24.41,sz*7.14,.62,.27,.46,0x32383b,-a)
  if(i%2&&mobile)continue
  const j=a+.115
  c.box(Math.cos(j)*8.43,22.07,Math.sin(j)*8.43,.44,1.82,1.39,i%2?0x545e60:0x667074,-j)
  c.box(Math.cos(j)*8.69,22.19,Math.sin(j)*8.69,.13,.23,.87,shadow,-j)
 }
 // Shielded equipment boxes and sweeping pipework at ground level.
 c.box(-12.2,3.07,1.45,5.14,5.35,6.03,0x353c3d)
 c.box(-13.65,4.3,1.45,3.23,4.3,6.44,0x889196)
 for(let i=0;i<3;i++){
  const z=1.42*i-.16
  c.pipe([[-12.6,4.25,z],[-11.6,11.69,z],[-10,16.75,z],[-9.21,20.87,z],[-8.23,21.51,z]],.42,i%2?paint:lead)
 }
}
