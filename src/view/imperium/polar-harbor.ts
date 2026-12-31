import type {Site} from './site'
import {type P,polar,randomSequence,tau} from './forms'
import {crag} from './landscape'
import {lighter} from './movement'
import {plumes} from './weather'

const slate=0x46525b,iron=0x323d45,glaze=0x9ca9ac,black=0x202c38
const basalt=0x57595b,oxblood=0x86453a,ivory=0xd6e0de,amber=0xff9951

// The stranded icebreaker has a pointed keel, five working decks and
// two bridge wings. Interior ribs descend into the locked sea ice.
function icebreaker(s:Site,x:number,z:number){
 const a=s.alloy,coaming=0x4c3331
 const ribs=[[-186,14,34],[-164,31,42],[-97,51,48],[9,53,49],[90,50,53],[159,29,59],[177,2,68]]
 const section=(i:number,side:number)=>{
  const [offset,w,top]=ribs[i]
  return [[x+w*.69*side,-7,z+offset-12],[x+w*side,13,z+offset],
   [x+w*side,top*.67,z+offset],[x+w*1.04*side,top,z+offset+6],[x,top,z+offset+6]] as P[]
 }
 for(const sign of [-1,1]){
  for(let i=1;i<ribs.length;i++){
   const p=section(i-1,sign),q=section(i,sign)
   for(let j=1;j<5;j++){
    const color=j===1?coaming:j===2?black:j===3?oxblood:iron
    if(sign>0)a.face(color,p[j-1],p[j],q[j],q[j-1],.61,1,.89,.73)
    else a.face(color,q[j-1],q[j],p[j],p[j-1],.61,1,.89,.73)
   }
   a.rod(glaze,p[3],q[3],.65,.65,4)
  }
  for(const end of [0,ribs.length-1]){
   const p=section(end,sign)
   const points:P[]=[p[0],p[3],p[4],[x,p[0][1],p[0][2]]]
   if(sign===(end===0?1:-1))points.reverse()
   a.face(black,points[0],points[1],points[2],points[3])
  }
  for(let i=0;i<18;i++){
   const k=z-99+i*10.4
   a.block(black,x+sign*50,22,k,6,6,4)
   if(i%3!==0)s.lamps.block(amber,x+54*sign,24,k,.46,2.4,2.8)
  }
  a.rod(glaze,[x+41*sign,50,z+52],[x+61*sign,131,z+28],3.7,1.9,8)
  a.rod(iron,[x+61*sign,131,z+28],[x+42*sign,52,z+7],2.1,2.1,6)
  a.rod(iron,[x+61*sign,131,z+28],[x+32*sign,63,z+116],.37,.37,4)
 }
 for(let i=0;i<4;i++){
  const y=44+12*i,w=85-7*i,d=120-13*i,k=z-15-i*7
  a.block(glaze,x,y,k,w,10,d,w*.91,d-4)
  a.block(black,x,y+9.7,k,w+4,2.1,d+3)
  for(let j=-5;j<=5;j++){
   a.block(black,x+j*4.68,y+4.1,k+d*.5-.24,3.8,4,1.1)
   if((i*3+j)%4!==0)s.lamps.block(amber,x+j*4.68,y+4.48,k+d*.5+.42,3.07,2.8,.34,3,1,0,0,0,2.4)
  }
 }
 a.block(oxblood,x,91,z-48,23,29,31,21,24,0,0,-10)
 a.block(black,x,120,z-58,23,5,26)
 a.rod(glaze,[x,92,z-14],[x,158,z-14],2.1,.71,8)
 for(let i=0;i<4;i++){
  const y=124+8*i,v=13-i*1.8
  a.rod(iron,[x-v,y,z-14],[x+v,y,z-14],1,1,5)
 }
 s.lamps.turn(0xec5942,x,157,z-14,[[0,1.44,4],[4,1.54,4],[4,0,4]],7)
 a.turn(black,x,0,z+108,[[49,22],[55,22],[58,21],[59,0]],28)
}

// Compact blue fractures below the polished snow crust. Faces change
// scale by two orders of magnitude along the cliff front.
function floes(s:Site){
 if(s.prepared)return
 const random=randomSequence(12783)
 for(let i=0;i<489;i++){
  const far=i<111,sign=i%2===0?-1:1
  const x=sign*((far?710:268)+random()*(far?929:839))
  const z=(far?-1085:-277)+random()*(far?1160:1077)
  const w=far?35+random()*84:3+random()**3*25
  const y=s.ground(x,z)
  const ax=far?1.09:1.55
  const h=far?26+random()**2*108:w*(.18+random()*.68)
  const a=random()*tau
  const skirt:P[]=[],crown:P[]=[]
  for(let j=0;j<7;j++){
   const b=a+j*tau/7
   const c=polar(b,w*(.78+random()*.39),y,x,z)
   const u=c[0],v=z+(c[2]-z)*ax
   skirt.push([u,s.ground(u,v)-4-w*.28,v])
   crown.push([x+(u-x)*.79,y+h*(.79+.29*random()),z+(v-z)*.71])
  }
  for(let j=0;j<7;j++){
   const u=(j+1)%7
   s.rock.face(j%3?0x77a4b9:0x95b5bf,skirt[j],skirt[u],crown[u],crown[j],.39,.51,1.14,1.24)
   s.rock.face(ivory,crown[j],crown[u],[x,y+1.09*h,z],undefined,.93,.95,1.33)
  }
 }
}

export function lankiveil(s:Site){
 const a=s.stone,metal=s.alloy
 s.landmark.set(0,123,-542)
 icebreaker(s,0,-517)
 for(const sign of [-1,1]){
  for(let k=0;k<6;k++){
   const z=-338-k*111
   const x=sign*(175+Math.sin(k*2)*28),h=81+31*s.random()
   a.block(slate,x,-31,z,147,h+31,107,124,94)
   a.block(glaze,x,h,z,130,3.1,99)
   a.block(ivory,x,h+3,z,109,3.5,91,105,87)
   if(k%2===1){
    a.turn(iron,x,h,z,[[0,25],[8,23],[99,19],[109,15],[112,0]],23)
    metal.turn(oxblood,x,h,z,[[82,19.92],[94,20]],23)
    s.lamps.turn(amber,x,h,z,[[101,19,3],[103,19,3]],23)
   }
   for(let i=0;i<7;i++){
    const k=x-54+i*18
    a.block(iron,k,15,z+53,11,h-15,12,8,7,0,0,-6)
    if(i%2)s.lamps.block(amber,k,34,z+61,6.6,2.1,1,undefined,undefined,0,0,0,2.9)
   }
  }
  for(let i=0;i<17;i++){
   const x=sign*(342+456*s.random()),z=-388-740*s.random()
   const h=81+s.random()**2*231
   a.block(slate,x,-27,z,69,h,94,53,77)
   a.turn(glaze,x,h-29,z,[[-4,29],[0,31],[4,29],[6,0]],13)
   for(let j=0;j<6;j++){
    const k=x-24+j*9
    metal.block(iron,k,7,z+47,3.1,h-42,6,2.1,5.4,0,0,-8)
    if(j%2===0&&h>152)s.lamps.block(amber,k,h-65,z+44,.9,11,4)
   }
  }
  for(let i=0;i<9;i++){
   const x=sign*(587+122*i),z=-1422+201*s.random()
   crag(s,x,z,174,240,247+287*s.random(),basalt,ivory)
  }
  // Shipyard winches along the leading edge of the dock.
  for(const k of [0,1,2]){
   const x=sign*(319+129*k),z=-279-37*k
   a.turn(iron,x,0,z,[[-22,36],[44,23],[67,13],[71,0]],16)
   metal.block(oxblood,x,70,z,25,124,21,18,14,0,-26*sign,-13)
   metal.rod(oxblood,[x+22*sign,159,z-39],[x-115*sign,161,z+22],9,4,4)
   metal.rod(iron,[x-26*sign,194,z-13],[x-115*sign,161,z+22],1.3,1.3)
   metal.rod(black,[x-114*sign,161,z+22],[x-114*sign,48,z+22],.34,.34)
   metal.block(glaze,x-114*sign,43,z+22,6,7,5)
  }
 }
 // The bay doors are permanently locked open by the ice. Floodlights
 // pick out the underside of each structural arch in the long twilight.
 for(let i=0;i<6;i++){
  const z=-747-i*48,r=174+14*i
  for(const j of [-1,1]){
   const a=j<0?Math.PI*.5:Math.PI
   metal.turn(slate,0,0,z,[[-18,r],[0,r+4],[8,r+7],[11,r-14],[-11,r-14],[-18,r]],36,1.29,true,a,Math.PI*.5-.012)
   s.lamps.turn(amber,0,0,z,[[10,r-10,2],[13,r-11,2],[13,r-15,2]],46,1.29,true,a,.97)
  }
 }
 a.block(black,0,0,-1060,302,291,147)
 for(let k=-13;k<=13;k++){
  const x=k*10
  a.block(slate,x,1,-984,6.9,264,11)
  s.lamps.block(amber,x,69,-978,.84,91,1.2)
 }
 floes(s)
 plumes(s,[[0,124,-575],[199,177,-660],[-402,153,-708],[216,188,-775]],0xa6b8bf,92,155,278,.41)
 lighter(s,336,254,-435,22,1)
}
