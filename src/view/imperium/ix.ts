import {Forms, type P, polar,tau} from './forms'
import {crag,forest} from './landscape'
import {lighter} from './movement'
import {plumes} from './weather'
import type {Site} from './site'

const nickel=0x978d7f,titanium=0x55626a,dark=0x22292c,copper=0xb16532,heat=0xff722c

// The visible end of a much larger underground works. The baffles throw
// shifting silhouettes over the incandescent pressure chamber behind them.
function iris(s:Site,x:number,y:number,z:number){
 const a=s.alloy
 a.turn(titanium,x,y,z,[[-150,241,.3],[-59,236],[8,221],[16,210],[14,194],[1,183],[-66,161,.3]],112,1,true)
 a.turn(0x221f1c,x,y,z,[[-62,166],[-62,0]],96,1,true)
 for(const [r,w,depth] of [[214,3,14],[201,4,19],[178,6,-5],[141,9,-44],[62,9,-39],[36,5,-29]]){
  a.turn(nickel,x,y,z,[[depth-12,r],[depth,r],[depth,r-w],[depth-12,r-w]],100,1,true)
 }
 for(let i=0;i<36;i++){
  const t=tau*i/36
  a.turn(i%4?titanium:nickel,x,y,z,[[-18,231],[26,207],[29,194],[20,187],[-9,183]],6,1,true,t,.112)
  s.lamps.turn(heat,x,y,z,[[17,198,2],[17,195,3]],4,1,true,t+.12,.04)
 }
 for(let i=0;i<4;i++){
  const r=157-i*28
  s.lamps.turn(i===0?0xffc777:heat,x,y,z,[[-54,r,4],[-54,r-8,1.8]],87,1,true)
 }
 // Alternating small grilles and paired inspection ports establish the size
 // of the chamber. The service ring sits just ahead of the rotor.
 for(let i=0;i<136;i++){
  const t=tau*i/136
  a.turn(i%4===0?copper:dark,x,y,z,[[11,217],[18,215],[18,212],[14,211]],1,1,true,t,.031)
  if(i%4!==0)s.lamps.turn(i%3?heat:0xffe6c6,x,y,z,[[19,213.8,1.6],[19,212.9,1.7]],1,1,true,t+.007,.016)
 }
 for(let i=0;i<8;i++){
  const t=tau*i/8
  a.turn(copper,x,y,z,[[8,183],[28,183],[28,174],[4,172]],4,1,true,t-.17,.048)
 }
 const blades=new Forms()
 const tip=(r:number,t:number,depth:number):P=>[Math.sin(t)*r,Math.cos(t)*r,depth]
 for(let i=0;i<31;i++){
  const t=tau*i/31
  const p=tip(42,t,0),q=tip(42,t+.174,0),j=tip(176,t+.47,-16),k=tip(176,t+.33,-18)
  blades.face(i%3?titanium:0x626568,p,q,j,k,.23,.55,1,.87)
  blades.rod(nickel,p,k,3,1.2)
 }
 const rotor=s.mount(blades,s.materials.alloy,'Heat exchange vanes',s.group,43)
 rotor.position.set(x,y,z-15)
 s.animate.push(time=>{rotor.rotation.z=time*.078})
 a.turn(dark,x,y,z,[[-29,53],[3,52],[22,44],[26,27],[26,0]],52,1,true)
 a.turn(nickel,x,y,z,[[24,32],[30,30],[30,24],[24,22]],48,1,true)
 s.lamps.turn(heat,x,y,z,[[27,14,2],[27,11,3]],32,1,true)
 // A tram descending from a suspended factory floor.
 for(const side of [-1,1]){
  const tx=x+side*167
  for(const off of [-14,14]){
   a.rod(dark,[tx+off,0,z+38],[tx+off,421,z+38],1.3,1.3,6)
  }
  a.block(titanium,tx,399,z-7,44,21,114)
  for(const off of [-14,14]){
   const u=tx+off
   a.rod(dark,[u,410,z+37],[u+side*94,328,z-98],2.42,3.54,8)
   a.rod(dark,[u,409,z+37],[u+side*85,177,z-87],1.22,1.22,6)
  }
  // Passenger galleries tucked into the cliff and tiny lit access windows.
  for(let j=0;j<7;j++){
   const h=78+42*j,p=x+side*(237+6*Math.cos(j))
   a.block(dark,p+side*48,h,z-84,116,18,77)
   a.block(nickel,p+side*48,h+18,z-84,124,3,83)
   for(let i=0;i<13;i++){
    const u=p+side*(i*7)
    a.block(titanium,u,h,z-44,3.65,18,8)
    if((i*3+j)%7!==0)s.lamps.block(i%3?heat:0xcedfe4,u+3.4,h+12,z-44,2.1,1.3,1)
   }
  }
  const lift=new Forms()
  lift.block(nickel,0,-13,0,31,16,24)
  lift.block(dark,0,3,0,31,5,21)
  lift.block(titanium,0,8,0,38,5,27,34,24)
  for(let i=-2;i<=2;i++)lift.block(0xffc874,i*5.2,4,11,3.8,3,1,3.8,1,0,0,0,2.5)
  const car=s.mount(lift,s.materials.alloy,'Freight lift',s.group,14)
  s.animate.push(time=>car.position.set(tx,221+side*Math.sin(time*.084)*156,z+38))
 }
}

function stack(s:Site,x:number,z:number,h:number,r:number){
 const b=s.alloy
 s.shadow(x+r*.34,z-r*.3,r*2.7,r*2.1,.84)
 b.turn(titanium,x,0,z,[[-43,r*1.63,.24],[h*.18,r*1.49],[h*.23,r*1.29],[h*.8,r*.85],[h*.8,r*.71],[h,r*.67],[h,r*.59],[h*.7,r*.56,.13]],26)
 for(let i=0;i<16;i++){
  const t=i*tau/16
  b.turn(i%4?nickel:copper,x,0,z,[[5,r*1.7],[h*.74,r],[h*.76,r*.7]],2,1,false,t,.113)
  if(i%4===0){
   b.rod(0x626260,polar(t,r*1.8,0,x,z),polar(t,r*1.38,h*.51,x,z),r*.12,r*.12,6)
   b.rod(0x626260,polar(t,r*1.38,h*.51,x,z),polar(t,r,h*.61,x,z),r*.12,r*.12,6)
  }
 }
 for(const level of [.75,.89,.98]){
  const a=level*h,w=level===.75?r*1.05:r*.84
  b.turn(dark,x,0,z,[[a-4,w],[a+2,w],[a+4,w*.74]],32)
  s.lamps.turn(heat,x,0,z,[[a+1,w+.3,3],[a+2.3,w+.3,2]],32)
 }
 s.lamps.turn(heat,x,0,z,[[h-6,r*.62,3],[h-6,0,6]],26)
}

export function ix(s:Site){
 const x=91,y=222,z=-731
 s.landmark.set(x,y,z+22)
 s.shadow(x,z,472,279,.97)
 // An opening cut through a forested basalt escarpment.
 for(let i=0;i<22;i++){
  const a=(i-11)*137,h=385+188*Math.cos(a*.003)+s.random()*231
  crag(s,x+a,z-526-s.random()*127,276,398,h,0x596068,0x778477)
 }
 for(const side of [-1,1]){
  for(let i=0;i<19;i++){
   const a=x+side*(358+s.random()*453)
   crag(s,a,z-170+s.random()*179,162,183,203+s.random()*368,0x535b60,0x788877)
  }
  forest(s,x+side*648,z+411,261,223,246)
 }
 s.stone.block(0x474e51,x,-50,z-228,704,495,321,588,285)
 iris(s,x,y,z)
 // Service bridge and a pair of tall tension pylons.
 s.stone.block(0x545450,x,-32,z+126,502,77,226,427,168)
 s.alloy.block(dark,x,45,z+168,402,7,90)
 for(let i=-10;i<=10;i++){
  s.stone.block(titanium,x+i*18,-16,z+225,11,61,24,9,16)
  s.lamps.block(heat,x+i*18,37,z+239,4,1.44,.45,4,.45,0,0,0,4)
 }
 // One high bridge with a tram, cables and a dark loading sleeve.
 s.alloy.block(0x282e2e,x,39,z+216,119,8,35)
 s.alloy.block(0x171e22,x,9,z+234,97,30,22)
 s.alloy.block(titanium,x,37,z+239,128,6,26,133,28)
 for(let i=-6;i<=6;i++){
  s.alloy.block(0x393e3d,x+i*7,8,z+246,4.6,26,3)
  s.lamps.block(heat,x+i*7,32,z+248,5.1,.69,.76,5.1,.69,0,0,0,2.4)
 }
 for(const sign of [-1,1]){
  const tx=x+sign*181
  for(const level of [0,1]){
   const h=76+level*21
   s.alloy.rod(titanium,[tx,h,z+28],[tx,53,z+114],2,2,7)
   s.alloy.rod(titanium,[tx,h,z+28],[tx+sign*227,h-21,z+139],3,3,7)
  }
  for(let j=0;j<9;j++){
   const p=tx+sign*(26*j)
   s.alloy.block(titanium,p,0,z+25+j*13,5,104-3*j,12)
  }
 }
 const steam:P[]=[]
 for(const [tx,tz,h,r] of [[-247,-349,138,29],[-314,-393,197,36],[-443,-539,284,49],[378,-387,93,26],[467,-441,158,29],[1025,-682,331,34],[1151,-723,241,46]]){
  stack(s,tx,tz,h,r)
  steam.push([tx,h,tz])
 }
 for(const sign of [-1,1]){
  const p=sign*155
  for(let k=0;k<4;k++){
   const a=k*4*sign
   s.alloy.rod(titanium,[p+a,7,-349],[sign*112+a,7,-178],2,2,7)
   s.alloy.rod(nickel,[sign*112+a,7,-178],[sign*111+a,-4,-169],2,2,7)
  }
  for(let j=0;j<7;j++){
   s.stone.block(0x645f55,p-5.8*j*sign,-14,-333+j*24,31,21,4)
  }
 }
 plumes(s,steam,0xb7bdba,64,259,124,.25)
 // The smaller release valves straddle the pressure hall, on the roof of
 // the service bridge. Exposed bends lead down into the concrete footing.
 const valves:P[]=[]
 for(const side of [-1,1]){
  const tx=x+side*166,tz=z+186,h=side===1?73:81
  s.alloy.turn(nickel,tx,0,tz,[[46,17],[54,18],[58,11],[h-3,10],[h,12],[h,8],[h-8,8,.13]],24)
  s.lamps.turn(heat,tx,0,tz,[[h-3,11,2],[h-2,11,2]],24)
  for(const k of [-1,1]){
   const tz2=tz+5*k
   s.alloy.rod(titanium,[tx,h-8,tz2],[tx+side*28,h-18,tz2],3)
   s.alloy.rod(titanium,[tx+side*28,h-18,tz2],[tx+side*28,49,tz2],3)
  }
  valves.push([tx,h,tz])
 }
 plumes(s,valves,0xb7b8b2,26,93,119,.21)
 lighter(s,-119,148,-202,18,2)
}
