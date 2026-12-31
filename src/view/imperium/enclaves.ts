import {Forms,tau} from './forms'
import {forest} from './landscape'
import {lighter} from './movement'
import {plumes} from './weather'
import type {Site} from './site'

export function richese(s:Site){
 const a=s.alloy,brass=0xb48c52,bronze=0x886e4b,enamel=0x3e3737,cream=0xc4baa6,ebony=0x241e1b
 const y=238,z=-671
 s.landmark.set(0,y,z)
 // Three concentric gimbals. Each has a graduated brass rim and broad
 // bearing shoes. Their swept envelopes fit inside the 194 metre sphere.
 for(let i=0;i<3;i++){
  const r=193-i*32
  const gimbal=new Forms()
  gimbal.turn(i===1?enamel:bronze,0,0,0,[[-8,r-14],[-9,r],[-7,r+.6],[7,r+.6],[9,r],[9,r-14],[-8,r-14]],106,1,true)
  gimbal.turn(brass,0,0,0,[[9,r-6],[10,r-6],[10,r-10],[9,r-10]],96,1,true)
  gimbal.turn(ebony,0,0,0,[[-7,r-13],[-6,r-15],[5,r-15],[7,r-13]],96,1,true)
  for(let j=0;j<90;j++){
   const k=tau*j/90
   gimbal.turn(j%5?cream:brass,0,0,0,[[10.3,r],[10.3,r-(j%5?4:14)]],1,1,true,k,.009)
   if(j%15===0){
    gimbal.turn(ebony,0,0,0,[[-10,r-1],[12,r-1],[13,r-18],[9,r-19],[-9,r-19],[-10,r-1]],3,1,true,k-.054,.108)
    gimbal.turn(brass,0,0,0,[[13.2,r-3],[14,r-4],[14,r-16],[13,r-16]],3,1,true,k-.037,.074)
   }
  }
  const ring=s.mount(gimbal,s.materials.alloy,'Calibration circle',s.group,45)
  ring.position.set(0,y,z)
  s.animate.push(time=>{
   const t=s.reduced?.matches?0:time
   ring.rotation.set(Math.sin(t*.084+i*1.41)*.93,Math.cos(t*.047+i)*1.59,t*.071)
  })
 }
 const sphere=new Forms()
 const latitude=(t:number,r=84)=>[r*Math.sin(t),Math.abs(t)>=Math.PI*.5-1e-8?0:r*Math.cos(t)] as const
 for(let j=0;j<17;j++){
  const t=-Math.PI*.5+j*Math.PI/17,u=t+Math.PI/17
  sphere.turn(ebony,0,0,0,[latitude(t,82),latitude(u,82)],36)
  sphere.turn(j%3?bronze:brass,0,0,0,[latitude(t+.011,82),latitude(t+.015),latitude(u-.013),latitude(u-.01,82)],36)
  if(j===8){
   for(let i=0;i<72;i++){
    sphere.turn(i%4?cream:ebony,0,0,0,[[-5,84.6],[5,84.6]],1,1,false,tau*i/72,.019)
   }
  }
 }
 const globe=s.mount(sphere,s.materials.alloy,'Standard mass',s.group,32)
 globe.position.set(0,y,z)
 s.animate.push(time=>globe.rotation.z=s.reduced?.matches?0:time*.11)
 lighter(s,-92,109,-278,13)
 plumes(s,[[-448,146,-453],[562,87,-461],[-947,227,-747],[722,236,-872]],0xe3dbca,61,195,114,.25)
 plumes(s,[[-639,14,-361],[269,9,-385],[831,41,-590]],0xbba990,164,45,158,.18)
 const window=(x:number,h:number,front:number,w:number,n:number)=>{
  a.block(ebony,x,h,front,w,7,8)
  a.block(bronze,x,h+7,front,w+2,1.8,11)
  for(let i=0;i<n;i++){
   const u=x+w*((i+.5)/n-.5)
   a.block(brass,u-w*.5/n,h,front+4,1.08,7,1.87)
   if(i%5!==2){
    const r=w*.3/n,z=front+4.4
    s.lamps.face(i%4?s.lamp:0xffae56,[u-r,h+3,z],[u+r,h+3,z],[u+r,h+4.61,z],[u-r,h+4.61,z])
   }
  }
 }
 // The ends of both magnetic supports stop short of the outer ring.
 for(const side of [-1,1]){
  const x=side*277
  s.stone.block(cream,x,-44,z,168,325,216,61,97,0,-12*side)
  s.stone.block(enamel,x,90,z+78,56,159,57,38,33,0,-8*side,-29)
  a.rod(ebony,[side*206,y,z],[x,y,z],11,21,24)
  for(let j=0;j<4;j++){
   const u=side*(201+j*8)
   a.rod(j===1?enamel:brass,[u,y,z],[u+side*5,y,z],14+j*2,15+j*2,12)
  }
  for(const d of [-1,1]){
   const u=x+d*35
   a.block(brass,u,46,z+116,6,220,10,4,8,0,-side*10-d*14,-58)
   a.block(ebony,u+d*4,46,z+117,3,179,8,2,6,0,-side*8-d*11,-47)
  }
  for(let i=0;i<7;i++){
   const h=94+21*i,p=x-i*side,v=z+110-i*5.7
   a.block(i===4?brass:bronze,p,h,v,43-i*2.7,6,7)
   s.lamps.block(s.lamp,p,h+6,v+1,19-i,1.41,6)
  }
  a.block(ebony,x-side*12,281,z,62,7,97,61,90)
  a.block(brass,x-side*12,288,z,48,3,91,46,87)
  // Precision halls under long roof lanterns. An offset fan of brass
  // fins in front of each air intake gives the wall its fine scale.
  for(let i=0;i<16;i++){
   const p=x+side*(134+i*53),h=91+133*s.random()+29*Math.cos(i*.5)
   const front=-562-i*6
   s.stone.block(i%5?cream:0x9f907c,p,-16,front-191,54,h+16,382,48,301)
   a.block(bronze,p,h,front-191,48,9,301)
   a.block(enamel,p,33,front,36,h-58,27,30,11,0,0,-33)
   for(let j=-2;j<=2;j++)a.block(j===1?brass:bronze,p+j*6.2,38,front+14,2.4,h-68,7,1.8,6,0,-j*.76,-39)
   window(p,h-17,front-36,41,6)
   a.block(i%3?cream:brass,p,h+9,front-147,14,9,165,11,144)
  }
  // Instrument vats differ in elevation and depth, with a distribution
  // manifold down one side. The clear space in front is the shuttle lane.
  for(let i=0;i<5;i++){
   const p=side*(306+i*103),h=54+s.random()*58,d=-452-24*Math.sin(i+side)
   a.turn(enamel,p,0,d,[[-18,43],[h-7,37],[h,39],[h+3,33],[h+3,0]],28)
   for(let j=0;j<6;j++){
    const t=j*h/7
    a.turn(j===1?brass:bronze,p,0,d,[[t,44-j],[t+2,44-j],[t+3,37-j*.5]],20)
   }
   a.turn(ebony,p,0,d,[[h+3,29],[h+6,25],[h+6,0]],24)
   a.turn(brass,p,0,d,[[h+6,18],[h+7,18],[h+7,15],[h+6,15]],20)
   for(const dir of [-1,1]){
    const u=p+dir*11
    a.rod(bronze,[u,-1,d+46],[u,h-8,d+43],2,2,6)
    a.rod(brass,[u,h-8,d+43],[u,h+4,d+17],2,2,6)
   }
   window(p,h*.62,d+43,29,6)
   s.shadow(p,d,89,79)
  }
 }
 // A colonnaded metrology bench below the instrument.
 s.stone.block(cream,0,-32,z+61,711,68,335,639,236)
 a.block(enamel,0,4,-463,504,25,46,504,42)
 a.block(bronze,0,29,-456,506,4,51,512,44)
 for(let i=-9;i<=9;i++){
  const p=i*25
  a.block(i%4?cream:brass,p,-7,-432,7,36,23,5,21)
  a.block(ebony,p+12,6,-437,13,16,8)
  s.lamps.block(s.lamp,p+12,23,-434,12,1,6)
 }
 s.shadow(0,z,675,293)
 // Silhouettes of graduated reservoirs and tall spring towers recede
 // beyond the workshops. Leave open sky around the moving instrument.
 for(let i=0;i<61;i++){
  const x=i*59-1770,h=(86+s.random()**2*305)*(Math.abs(x)<413?.41:1),v=-1476-s.random()*464
  s.stone.block(i%2?0xa19783:bronze,x,-24,v,76,h+24,184,39,99)
  a.block(enamel,x,h,v,39,9,96)
  a.block(brass,x,h+9,v,32,14,73,28,66)
 }
 for(const [x,h,d,r] of [[-712,434,-1114,89],[-911,387,-1093,55],[-533,236,-1164,51],[992,297,-1009,74],[794,341,-1175,61],[1213,532,-1270,78]]){
  s.stone.turn(cream,x,0,d,[[-37,r*1.31],[h*.29,r*1.09],[h*.65,r*.74],[h,r*.49],[h,0]],19)
  for(let i=0;i<7;i++){
   const y=h*(.62+.057*i),w=r*(.84-i*.038)
   a.turn(i%3?enamel:brass,x,0,d,[[y-4,w*.83],[y,w],[y+4,w],[y+5,w*.77]],16)
   s.lamps.turn(s.lamp,x,0,d,[[y,w+.5],[y+1,w+.5]],16)
  }
  a.turn(bronze,x,0,d,[[h,r*.62],[h+5,r*.56],[h+19,r*.31],[h+28,r*.18],[h+67,1],[h+67,0]],22)
  for(let i=0;i<12;i++){
   const t=i*tau/12
   a.rod(brass,[x+r*Math.sin(t),h*.51,d+r*Math.cos(t)],[x+r*.41*Math.sin(t),h+9,d+r*.41*Math.cos(t)],2.4,1.4)
  }
 }
}

// Bandalong is sealed. The gate's concentric pressure doors descend into
// the earth, their bronze seals only visible from the public approach.
export function tleilax(s:Site){
 const a=s.stone,b=s.alloy,light=s.lamps,bone=0xd4c9a9,fossil=0x938873,moss=0x4c6058,dark=0x222b29
 const copper=0xa57343,bronze=0x704830,deep=0x132625,amber=0xffbc5f
 s.landmark.set(0,164,-406)
 for(const side of [-1,1]){
  // Tall ventilation stacks rise out of the mist, their slotted crowns
  // barely clearing a handful of broad, round-shouldered roofs.
  for(let i=0;i<11;i++){
   const x=side*(97+i*167+s.random()*72),z=-1021-774*s.random(),h=158+s.random()**1.74*568
   const c=56+s.random()*125,q=h>452?.59:.88
   a.turn(i%4?fossil:moss,x,0,z,[[-68,c*1.25],[h*.29,c],[h*.79,c*q],[h*.91,c*q*.89],[h*.965,c*q*.67],[h*.991,c*q*.44],[h,c*q*.26],[h,0]],21,1.22)
   b.turn(dark,x,0,z,[[h*.54,c*(.51+q*.5)],[h*.584,c*(.45+q*.56)],[h*.588,c*(.389+q*.6)]],21,1.22)
   b.turn(bronze,x,0,z,[[h*.87,c*q*.95],[h*.89,c*q*.932],[h*.891,c*q*.86]],21,1.22)
   if(h>430){
    for(let k=0;k<8;k++){
     const v=k*tau/8
     b.rod(dark,[x+Math.sin(v)*c*.32,h*.962,z+Math.cos(v)*c*.42],[x+Math.sin(v)*c*.26,h+25+31*(k%3),z+Math.cos(v)*c*.33],5,2)
    }
   }
  }
  for(let i=0;i<17;i++){
   const x=side*(223+78*i),z=-590-1.42*i*i,h=126+73*Math.cos(i*.37+.13)+s.random()*27
   const tone=i%3?bone:fossil
   a.turn(tone,x,0,z,[[-32,74,.49],[h*.32,61],[h*.87,47],[h,37],[h+6,25],[h+7,0]],16,2.12)
   b.turn(dark,x,0,z,[[h*.67,52.74],[h*.716,51.57],[h*.73,50]],16,2.12)
   b.turn(moss,x,0,z,[[h-3,40],[h+4,36],[h+8,26],[h+12,21],[h+12,13],[h+6,12],[h+6,0]],16,2.12)
   for(let j=-1;j<=1;j++){
    const dx=j*19
    b.block(j===0?dark:bronze,x+dx,-7,z+155-Math.abs(j)*8,4,7+h*.86,9,2,9,0,-dx*.32,-54)
    if(i%2===0)light.block(amber,x+dx*.713,h*.64,z+117-Math.abs(j)*8,1.6,4,1,1.6,1,0,0,-1.7,2)
   }
  }
  forest(s,603*side,-494,300,175,207)
  const x=side*201
  a.block(moss,x,-49,-614,147,322,322,57,195,0,-side*29)
  a.block(fossil,x,-51,-466,61,340,86,20,33,0,-side*48,-69)
  // Tapered ribs and dark ventilation wells set the scale of the arch.
  for(let i=0;i<8;i++){
   const xx=side*(181+9*i),y=292-12*i
   a.block(i%3?bone:fossil,xx,-43,-420-1.03*i*i,7.44,y+43,57,3,31,0,-side*54,-67)
   b.block(dark,xx-side*4.43,-35,-431-1.03*i*i,2.43,y-1,38,1.7,16,0,-side*50,-61)
  }
  for(let i=0;i<3;i++){
   const x=side*(159+43*i)
   const z=-331-51*i
   a.block(fossil,x,-28,z,29,53-i*7.9,91,16,79,0,0,-9)
   b.block(deep,x,2,z+41,9,19-i*6,7)
   light.block(amber,x,18-i*5.7,z+45,7,.6,1,7,1,0,0,0,3.8)
  }
  s.shadow(x,-522,302,229,.69)
 }
 // A half-ellipse of real recessed arches, inset radially from the outer
 // vault. Each pair of rings has a deep bronze return in the reveal.
 const arch=(radius:number,z:number,depth:number,thickness:number,tone:number)=>{
  a.turn(tone,0,0,z,[[-184,radius,.58],[0,radius],[0,radius-thickness*.4],[depth,radius-thickness*1.3],[depth,radius-thickness*2.7,.32]],91,1.56,true,Math.PI*.5,Math.PI)
 }
 arch(227,-472,41,20,bone)
 for(let i=0;i<6;i++)arch(197-15.5*i,-448+6.6*i,17,11,i%2?fossil:bone)
 b.turn(dark,0,0,-392,[[-89,121],[0,114.4],[2,104],[0,0]],79,1.56,true,Math.PI*.5,Math.PI)
 for(let i=0;i<3;i++){
  const r=181-31*i,z=-424+13.2*i
  b.turn(copper,0,0,z,[[0,r],[4,r-3],[4,r-4],[0,r-7]],91,1.56,true,Math.PI*.5,Math.PI)
 }
 for(let i=0;i<71;i++){
  const t=Math.PI*.5+Math.PI*(i+.5)/71,sn=Math.sin(t),cs=-Math.cos(t)*1.56
  b.rod(i%5?moss:bronze,[sn*227,cs*227,-470],[sn*178,cs*178,-408],i%5?1.26:3.64,i%5?.84:2.08)
 }
 // A rotating annulus reveals the illuminated slits of the iris behind it.
 for(const side of [-1,1]){
  for(let i=0;i<11;i++)b.block(i%3?moss:dark,side*(5+9.4*i),-7,-388,8.7,7+138*Math.sqrt(1-(i/11)**2),6)
  b.block(0x92603e,side*3.8,-1,-380,3.2,145,11,1.2,12)
 }
 light.block(amber,0,4,-382,1.74,141,3,1.24,2,0,0,0,4)
 b.turn(bronze,0,92,-380,[[-11,69],[0,68],[6,64],[6,58],[0,55]],93,1,true)
 b.turn(deep,0,92,-380,[[.8,58],[.8,0]],84,1,true)
 b.turn(copper,0,92,-376,[[0,24],[4,21],[4,16],[0,14]],63,1,true)
 light.turn(amber,0,92,-378,[[0,51,3],[0,47,3]],78,1,true)
 light.turn(0xb6ece4,0,92,-376,[[0,14,2],[0,11,2]],63,1,true)
 const iris=new Forms()
 for(let i=0;i<29;i++){
  const t=tau*i/29
  iris.turn(i%4?bronze:copper,0,0,0,[[0,56],[1,55],[1,24],[0,20]],3,1,true,t,.192)
 }
 const seal=s.mount(iris,s.materials.alloy,'Bandalong · pressure seal',s.group,11)
 seal.position.set(0,92,-374)
 s.animate.push(time=>{seal.rotation.z=s.reduced?.matches?0:time*.044})
 s.shadow(0,-441,322,193,.63)
 plumes(s,[[-438,18,-412],[107,16,-383],[593,101,-541]],0xc8d7ce,133,44,170)
 lighter(s,-342,130,-220,12,1,true)
}

export {wallach} from './wallach'
