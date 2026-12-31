import {sandWake} from './sand-wake'
import {crag} from './landscape'
import {aerostat} from './sky-haul'
import {lighter,skiffs} from './movement'
import {plumes} from './weather'
import type {Site} from './site'

const buff=0xc5a077,cream=0xd4b68f,rust=0xa87953,shadow=0x493729

// The windward face is blind. An arcade of deep sawtooth buttresses casts
// its shadow over the galleries and the service entrances on the lee side.
function shield(s:Site,x:number,z:number,w:number,h:number,n:number){
 const a=s.stone,d=h*.88
 a.block(rust,x,-25,z,w,h+25,d,w-14,d*.77)
 s.shadow(x,z,w*.76,d*1.14,.67)
 a.block(buff,x,h-5,z, w-10,9,d*.81,w-12,d*.73)
 a.block(shadow,x,h*.21,z+d*.408,w-10,h*.62,d*.055,w-18,d*.05,0,0,-h*.069)
 for(let i=0;i<n;i++){
  const p=x+w*((i+.5)/n-.5)
  a.block(i%4?buff:cream,p,-12,z+d*.64,w/n*.58,h+12,d*.74,w/n*.5,d*.39,0,0,-h*.375)
  a.block(rust,p,h*.976,z-.05*d,w/n*.56,h*.048,d*.53)
  for(let j=0;j<3;j++){
   a.block(0x91694c,p+w/n*.32,h*(.18+j*.2),z+d*(.5-j*.023),w/n*.56,h*.042,d*.32)
  }
 }
}

function citadel(s:Site){
 const a=s.stone
 const x=-147,z=-935
 s.landmark.set(x,218,z+123)
 s.shadow(x+55,z,630,395,.84)
 a.block(rust,x,-48,z,926,199,614,775,503)
 a.block(shadow,x,128,z,788,16,526)
 a.block(cream,x,144,z,807,12,522,798,503)
 // Three stepped volumes around a high shaded fissure.
 for(const side of [-1,1]){
  const cx=x+side*185
  a.block(buff,cx,138,z,330,204,482,263,358,0,-side*24)
  a.block(rust,cx-side*24,342,z,258,8,355,253,351)
  a.block(cream,cx-side*24,350,z,255,4,353,252,348)
  for(let i=0;i<8;i++){
   const off=side*i*27.5,edge=x+side*49+off
   a.block(i%3?buff:cream,edge,149,z+249,19,189,90,17,26,0,0,-67)
   a.block(rust,edge,338,z+113,17,2,146)
   a.block(shadow,edge,338,z-21,6,3,111)
  }
  for(const dz of [-117,3,116]){
   a.block(0xad845f,cx-side*24,354,z+dz,201,1.8,96)
   a.block(buff,cx-side*24,355.8,z+dz,197,1.9,93)
  }
  // Wind scoops and their black slits.
  for(let i=0;i<3;i++){
   const u=x+side*(64+i*90)
   a.block(rust,u,354,z-153,37,8,37,30,30)
   a.block(shadow,u,362,z-153,22,6,24)
   a.block(cream,u,368,z-153,39,2,32,31,29)
  }
  shield(s,x+side*276,z+281,294,143,12)
  shield(s,x+side*528,z+177,204,92,9)
 }
 a.block(0x64462f,x,140,z,67,182,193)
 a.block(shadow,x,155,z+105,58,162,20)
 a.block(buff,x,303,z+106,100,26,116,94,105)
 for(let i=0;i<4;i++)a.block(0x261c15,x,159+i*35,z+116,44,28,5)
 // Cast bronze relief set into the split between the two towers.
 const b=s.alloy
 b.turn(0xb78c50,x,249,z+124,[[0,21],[4,21],[4,18],[0,18]],46,1,true)
 b.turn(0xd0a557,x,249,z+125,[[0,9],[4,9],[4,0]],28,1,true)
 b.block(0xd0a557,x,160,z+125,2.1,70,2)
 // A ceremonial approach rising from the bastions.
 a.block(rust,x,-25,z+337,202,183,321,121,99,0,0,-83)
 a.block(0x916540,x,-29,z+449,128,180,254,92,107,0,0,-194)
 for(const side of [-1,1]){
  a.block(cream,x+side*72,-15,z+438,25,178,209,18,151,0,-side*24,-201)
  a.block(buff,x+side*89,0,z+411,49,61,163,36,101)
 }
 for(let i=-9;i<62;i++){
  const y=14+i*2.35
  a.block(i%4?0xb5906b:cream,x,y-6,z+515-i*3.47,101-i*.29,8,11)
 }
 // An aerie high over the stair. Deep-set slit windows, the relief of a
 // solar calendar and parallel runoff grooves weather the sheltered walls.
 for(const side of [-1,1]){
  const cx=x+side*276
  a.block(shadow,cx,131,z+339,281,6,13)
  a.block(cream,cx,137,z+339,287,1.3,19)
  for(let k=0;k<39;k++){
   const u=cx+(k-19)*7
   a.block(0x986c49,u,131,z+346,1.3,6,1.6)
   if((k*13)%19<8)s.lamps.block(0xffc686,u+2,133,z+346,2.1,1.1,.7)
  }
  for(let j=0;j<7;j++){
   const q=x+side*(63+j*27.5)
   for(let i=0;i<12;i++){
    const t=i/12
    a.block(i%3?0x62452f:0x855b36,q+1,158+171*t,z+275-89*t,4.7,2.1,4,4.7,3.6,0,0,-1.7)
   }
  }
  a.block(rust,x+side*31,0,z+546,26,34,32,14,24)
  a.block(0x443425,x+side*31,31,z+546,12,4,22)
  a.block(cream,x+side*31,35,z+546,18,2,27)
  for(let j=0;j<11;j++)a.block(0x795b43,x+side*140,-11,z+533-16*j,4.7,26,5)
 }
 for(let j=0;j<34;j++){
  const t=2*Math.PI*j/34
  s.alloy.rod(0xd8ae6b,[x+Math.sin(t)*23,249+Math.cos(t)*23,z+124],[x+Math.sin(t)*27,249+Math.cos(t)*27,z+124],.77,.56)
 }
}


function crawler(s:Site,x:number,z:number){
 const a=s.alloy,y=s.ground(x,z)+3
 s.shadow(x+7,z-6,80,40,.81)
 for(const d of [-1,1])for(let i=0;i<4;i++){
  const p=x+(i-1.5)*22
  a.block(0x41382e,p,y-6,z+d*14,19,11,11,17,10)
  for(let j=0;j<7;j++)a.block(0x6f5842,p-8+j*2.5,y-5.8,z+d*19.7,1.44,10,1.74,2,1.2,0,2)
 }
 a.block(0x5e4937,x,y+3,z,88,7,32)
 a.block(0xa77b4b,x,y+10,z,93,13,38,86,32)
 for(let j=0;j<19;j++){
  const p=x-39+j*4.3
  a.block(0x342d25,p,y+12,z+18.19,3,8.6,2)
  a.block(0x9a7046,p-1.76,y+10,z+19.5,1.3,13,2.4,1.4,1.8,0,0,-2.8)
  a.block(0x634936,p,y+23,z+6,3.8,1,16)
 }
 a.block(0x785840,x-21,y+23,z-4,38,6,19,29,14)
 a.block(0x25231e,x-22,y+29,z-4,27,2,12)
 a.block(0xba935e,x-22,y+31,z-4,30,1,16)
 for(let i=0;i<3;i++){
  a.rod(0x2d2925,[x+17,y+22,z-9+i*7],[x+21,y+33,z-9+i*7],2.7,2.44,8)
 }
 for(let j=0;j<5;j++)s.lamps.block(s.lamp,x-31+j*4.8,y+29.7,z+2.6,3.4,.51,.88)
 // Alternating tread imprints, graded to the local sand surface.
 for(const sign of [-1,1]){
  for(let j=0;j<53;j++){
   const u=x+45+j*3.1,v=z+sign*14+j*j*.008
   s.shade.block(0x9b6f47,u,s.ground(u,v)+.07,v,1.54,.034,11,1.45,11,-j*.005)
  }
 }
 for(const sign of [-1,1])for(let i=0;i<4;i++){
  const p=x+(i-1.5)*22
  for(let j=0;j<3;j++){
   const q=p+(j-1)*5.7
   a.turn(0x42372c,q,y-.9,z+sign*20.8,[[-1.4,2.48],[1,2.48],[1,0]],10,1,true)
   a.turn(0xa18562,q,y-.9,z+sign*21,[[1,.81],[1.3,.81],[1.3,0]],8,1,true)
  }
 }
 for(let j=0;j<6;j++){
  const u=x-35+10*j
  a.rod(0x4d4640,[u,y+24,z+11],[u,y+28,z+11],.19)
  a.rod(0x4d4640,[u,y+28,z+11],[u+10,y+28,z+11],.14)
 }
 plumes(s,[[x+21,y+33,z-9],[x+21,y+33,z-2],[x+21,y+33,z+5]],0x625448,12,56,89,.19)
}

export function arrakis(s:Site){
 citadel(s)
 // Low districts gather in rectilinear blocks outside the palace precinct.
 const a=s.stone
 for(let j=0;j<25;j++)for(let i=0;i<53;i++){
  const x=(i-26)*59,z=-351-j*58
  if(x>-831&&x<550&&z>-1265||x>-300&&x<643&&z>-751||s.random()<.14)continue
  const w=29+s.random()*27,d=30+s.random()*24
  const y=s.ground(x,z)+20+s.random()**2*70
  a.block(s.pick([0xbd946c,buff,rust,0xa18060]),x,-34,z,w,y+34,d,w*.84,d*.84)
  if(s.random()<.71)a.block(0xac8966,x,y,z,w*.68,2+s.random()*11,d*.69)
  if(s.random()<.24)a.block(shadow,x,y-6,z+d*.43,w*.46,1.93,2)
 }
 shield(s,-615,-337,465,83,23)
 shield(s,555,-453,513,71,25)
 for(let i=0;i<29;i++){
  const side=i%2?1:-1
  const x=i<10?(i-5)*355:side*(1000+s.random()*670)
  const z=i<10?-1710-s.random()*280:-1100+s.random()*1710
  crag(s,x,z,185+s.random()*383,281,174+s.random()*445,0x966d50,0xcf9d68)
 }
 crawler(s,157,-221)
 aerostat(s)
 sandWake(s)
 plumes(s,[[-651,8,-258],[-371,15,-271],[234,11,-356],[614,20,-314]],0xeec998,147,46,412)
 skiffs(s,3)
 lighter(s,440,219,-654,41)
}
