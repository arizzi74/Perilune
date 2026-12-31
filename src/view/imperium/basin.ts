import type {Site} from './site'
import {type P,tau} from './forms'
import {cypress,crag} from './landscape'
import {skiffs,lighter} from './movement'
import {plumes} from './weather'

const gold=0xb78750,travertine=0xd4ad85,mud=0xa77556,oxide=0x6a4832,voidRock=0x241d19

function palm(s:Site,x:number,y:number,z:number,h:number){
 const lean=(s.random()-.5)*h*.18
 s.alloy.rod(oxide,[x,y-1,z],[x+lean,y+h,z],h*.024,h*.012,5)
 const color=s.pick([0x626335,0x6b7941,0x698441,0x495b2b])
 for(let i=0;i<11;i++){
  const a=i*2.39,r=h*(.26+.2*s.random()),dy=h*(.08+.23*s.random())
  const point=(k:number,t:number,d:number):P=>[x+lean+Math.sin(a)*r*k+Math.cos(a)*t,y+h+d,z+Math.cos(a)*r*k-Math.sin(a)*t]
  const tip=point(1.14,0,dy*.89-r*.42)
  const left=point(.58,-r*.154,dy),right=point(.58,r*.154,dy)
  const base=point(0,0,-.013*h)
  s.rock.face(color,base,left,right,undefined,.31,1,1.04)
  s.rock.face(color,left,tip,right,undefined,.98,1.26,1)
 }
}

function hedge(s:Site,x:number,y:number,z:number,w:number,d:number){
 s.stone.block(0x494535,x,y,z,w,1.6,d)
 for(let i=0;i<7;i++){
  const u=x+w*(s.random()-.5)*.88,v=z+d*(s.random()-.5)*.76
  if(i===2)palm(s,u,y+1,v,21+s.random()*16)
  else cypress(s,u,y+1,v,6+s.random()*12,i%3!==0)
 }
}

// Successive cantilevered shells leave a deep unsupported band of shade
// above the processional causeway. The gardens can be seen from above.
export function palace(s:Site){
 const a=s.stone,metal=s.alloy,z=-1050
 s.landmark.set(0,295,z)
 a.block(oxide,0,-18,z,578,69,579,447,473)
 a.block(voidRock,0,51,z,482,45,474,504,478)
 a.block(0x4d3021,0,91,z,482,242,476,1260,1008)
 // Each half has a battered inner wall and a projecting outer wall.
 for(const side of [-1,1]){
  const cx=side*159
  a.block(mud,cx,63,z,256,242,524,654,1008,0,side*206)
  a.block(oxide,side*366,305,z,658,13,1010,664,1022)
  a.block(0xc39570,side*370,318,z,674,49,1025,733,1121,0,side*29.5)
  a.block(0x76513a,side*400,367,z,734,5,1120,733,1118)
  a.block(travertine,side*400,372,z,739,11,1129,738,1127)
  const p=(u:number,t:number,bias=0):P=>[
   side*(31+7*t+(256+398*t)*u),63+242*t,z+262+242*t+bias
  ]
  function facet(u:number,v:number,t:number,h:number,c:number,bias:number){
   const l=side>0?u:v,r=side>0?v:u
   a.face(c,p(l,t,bias),p(r,t,bias),p(r,h,bias),p(l,h,bias),.61,.62,1,.97)
  }
  for(let i=0;i<39;i++){
   const u=i/39
   const c=s.pick([0xc79a75,0xb18466,0xb78a6d,0xc59b7b,0x9d7155])
   facet(u+.001,u+.024,.012,.986,c,1.4)
   if(i%5===0){
    const from=p(u+.011,.003,1.6),to=p(u+.011,.987,1.6)
    metal.rod(gold,from,to,1.16,2.1,4)
   }
   for(let j=0;j<4;j++){
    const t=.076+.241*j+.09*s.random()
    facet(u+.002,u+.021,t,t+.012,oxide,2.5)
   }
  }
  for(let i=0;i<57;i++){
   const x=side*(44+i*12.44),h=5+s.random()*23,r=2.24
   const near=z+559-4.1*(367-337)
   a.block(i%7?voidRock:oxide,x,338,near,5,h,7,5,7,0,0,h)
   if(i%3===0)s.lamps.block(0xd68648,x,344,near+9,1.8,r,4)
  }
  // An inhabited upper court, ringed by irrigated terraces.
  for(let i=0;i<5;i++){
   const x=side*(92+i*143)
   a.block(0x765b48,x,383,z+411,120,23,54,93,29)
   hedge(s,x,383,z+489,118,62)
   hedge(s,x,383,z-459,117,99)
  }
  for(let i=0;i<3;i++){
   const x=side*(i===0?218:541),u=i===0?z:z+(i===1?184:-172)
   a.block(mud,x,383,u,323,i===0?110:74,286,185,173)
   const top=i===0?493:457
   a.block(oxide,x,top,u,176,6,171)
   a.block(travertine,x,top+6,u,184,63,171,103,87)
   a.block(0x614933,x,top+69,u,97,5,86)
   hedge(s,x,top+74,u,83,70)
   for(let j=0;j<9;j++)a.block(oxide,x-72+18*j,top+9,u+83,3,44,4,3,3,0,0,-29)
  }
  a.block(0xb2896a,side*734,383,z,58,66,1042,36,1014)
  for(let i=0;i<7;i++)hedge(s,side*674,383,z-341+i*104,43,87)
  // Deep reflecting channels run between the terraced promenades.
  for(let i=0;i<4;i++){
   const x=side*(221+i*297),u=-330-i%2*81
   a.block(0x967965,x,-9,u,153,16,277,148,274)
   a.block(travertine,x,7,u,149,2,275)
   hedge(s,x,9,u,123,253)
   a.block(mud,x,9,u-22,85,54,97,55,61)
   a.block(oxide,x,63,u-22,54,4,61)
   a.block(travertine,x,67,u-22,55,8,66,47,51)
  }
  for(let i=0;i<6;i++)a.block(oxide,side*(99+i*216),-4,-182,212,7,8)
  for(let i=0;i<16;i++){
   const x=side*(949+s.random()*544),u=-619-i*72,h=81+s.random()*257
   a.block(i%4?mud:0x9d6f54,x,-49,u,141,h+49,189,72,131)
   a.block(oxide,x,h,u,64,5,102)
  }
  for(let i=0;i<10;i++)a.block(travertine,side*83,-9,-190-i*60,14,12+i*.48,59)
  for(let i=0;i<7;i++)palm(s,side*68,3,-197-i*80,31+s.random()*9)
 }
 // A covered central stair disappears into a tall recess beneath the fold.
 a.block(voidRock,0,42,z+272,111,205,68,124,44,0,0,222)
 a.block(gold,0,44,z+291,9,180,44,8,46,0,0,193)
 for(let i=0;i<41;i++){
  a.block(i%6?travertine:0xb88862,0,-8,-137-i*15.3,124,10+i*1.03,15.2)
 }
 for(let i=0;i<36;i++){
  const x=(i-17)*89,h=s.random()*168+112
  a.block(0xaf835f,x,-45,-1831,86,h+45,277,78,174)
  a.block(0x754d37,x,h,-1831,71,7,169)
 }
 s.shadow(0,-820,965,635,.71)
 skiffs(s,2)
 lighter(s,598,170,-517,52)
 plumes(s,[[-823,1,-176],[695,1,-168]],0xe4c49c,107,24,141,.13)
}

// A collapsed wind-trap district. Massive rows of inclined stone fins
// bracket a shaded fissure, with fragments of brass mesh and dust below.
export function ruins(s:Site){
 const a=s.stone,m=s.alloy
 s.landmark.set(-59,124,-640)
 const base=0x805034,shade=0x372117,rose=0xb3794f
 for(const sign of [-1,1]){
  for(let j=0;j<7;j++){
   const x=sign*(238+82*j),z=-554-j*29
   const rise=228-14*j+s.random()*33
   a.block(s.pick([rose,0xc08d60,0x9a6344]),x,-27,z,76,rise+27,637,54,216,0,-sign*112,-211)
   a.block(mud,x-sign*112,rise,z-211,51,6,215,48,211)
   for(let i=0;i<12;i++){
    const px=x-sign*(i*8+9),y=rise*i/12
    a.block(oxide,px,y,z+240-i*28,31,3,19,25,11)
   }
  }
  for(let j=0;j<13;j++){
   const x=sign*(125+j*105),z=-978-s.random()*374
   crag(s,x,z,127+s.random()*142,208,182+s.random()*299,0x875439,0xba7b52)
  }
  for(let i=0;i<11;i++){
   const x=sign*(562+68*i),z=147-i*74,r=29+s.random()*37,h=52+s.random()*53
   a.turn(base,x,0,z,[[s.ground(x,z)-17,r*1.62],[h-2,r],[h,r*.8],[h-14,r*.73],[h-43,0]],14)
   for(let j=0;j<9;j++){
    const u=j*tau/9
    m.rod(gold,[x+Math.cos(u)*r*.9,h,z+Math.sin(u)*r*.88],[x,h+7,z],1,2.8)
   }
   s.lamps.turn(0xef8d3c,x,h-32,z,[[0,r*.26],[0,0]],13)
  }
  a.block(base,sign*177,-34,-534,183,262,205,99,199,0,-sign*91)
  a.block(0x412518,sign*143,-12,-452,108,214,105,66,74,0,-sign*74)
  a.block(rose,sign*156,-12,-420,108,216,68,70,56,0,-sign*72)
  for(let i=0;i<24;i++){
   const x=sign*(146-i*3.1)
   scrawl(s,x,12+i*7.4,-385-i*.24,sign)
  }
  for(let i=0;i<79;i++){
   const x=sign*(264+s.random()*735),z=-222+s.random()*477
   const h=s.ground(x,z),r=2+s.random()*33
   a.block(i%5?rose:shade,x,h-14,z,r*1.27,r+11,r,r*.75,r*.83,s.random()*1.7)
  }
 }
 // Receding rough lintels, with a bright opening at the far end of the cleft.
 for(let i=0;i<8;i++){
  const z=-408-i*68
  a.block(i%2?rose:base,0,164-i*9,z,166,45,39,149,36,.051*i)
  m.block(shade,0,158-i*9,z,133,6,22)
  s.lamps.block(0xd5742c,0,157-i*9,z,51,1.3,2)
 }
 a.block(0x1d1410,0,-21,-858,259,215,127)
 a.block(oxide,0,0,-785,116,124,18)
 a.block(shade,0,0,-771,91,99,19)
 s.lamps.block(0xea8a37,0,4,-759,12,72,9)
 for(let j=0;j<23;j++)a.block(0x926142,0,-9,-227-j*18,134+35*Math.cos(j*.082),11+j*.63,17.92)
 s.shadow(0,-532,493,227,.84)
 plumes(s,[[45,2,-244],[126,11,-320],[-388,12,-141]],0xe59a50,84,29,116,.27)
 skiffs(s,1)
}

function scrawl(s:Site,x:number,y:number,z:number,sign:number){
 const count=1+Math.floor(s.random()*5)
 for(let i=0;i<count;i++){
  const w=2+s.random()*6
  s.alloy.block(oxide,x+sign*i*8,y,z,w,.7+s.random()*3,1.8)
 }
}
