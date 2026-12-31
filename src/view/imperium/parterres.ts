import type {Site} from './site'
import {polar,randomSequence,tau,type P} from './forms'

const sandstone=0xcfc7b3,ivory=0xe6e1d5,shade=0x6d6958,bronze=0x9e865a
const cypress=0x314834,holt=0x485533
const reeds=[0x4f6342,0x596c35,0x818141,0x768647,0x38503c,0x516842]

// A branching canopy above a sunken court, with narrow gaps cut through
// the foliage. Solid limbs and alpha-tested branches share two draws with
// the rest of the planted terraces.
function cedar(s:Site,x:number,y:number,z:number,h:number,seed:number){
 const r=randomSequence(seed),lean=h*(.04+r()*.13),trunk=0x504033
 const centre:P=[x+lean,y+h*.42,z]
 s.rock.rod(trunk,[x,y-1,z],centre,h*.047,h*.034)
 const colour=reeds[Math.floor(r()*reeds.length)]
 for(let j=0;j<7;j++){
  const theta=j*2.4+r()*.16,t=j/7,height=y+h*(.62+.42*t)
  const arm=polar(theta,h*(.45-.33*t),height,x+lean,z)
  s.rock.rod(trunk,centre,arm,h*.027,h*.006,4)
  for(let k=0;k<4;k++){
   const yaw=tau*k/4+r()*.73
   const c=polar(yaw,h*.135,height+r()*.12*h,arm[0],arm[2])
   const width=(.18+.1*r())*h,top=h*.235
   const x0=Math.sin(yaw)*width,z0=Math.cos(yaw)*width
   const [u,v,w]=c
   s.trees.surface([[u-x0,v-top,w-z0],[u+x0,v-top,w+z0],
    [u-x0*.94,v+top,w-z0*.94],[u+x0*.96,v+top,w+z0*.96]],
    [colour,colour,colour,colour],[.61,.71,2.1,2.24],2,true)
  }
 }
}

export function gardens(s:Site,axis:number){
 if(s.prepared)return
 const a=s.stone,metal=s.alloy,random=randomSequence(9956142)
 // Pairs of walks, with stepping stones on bronze supports. The outer
 // walls jog as they reach the shaded private garden at the western end.
 a.block(sandstone,axis,-16,-322,188,23,260,184,257)
 for(let j=0;j<23;j++){
  a.block(j%6?ivory:sandstone,axis,6.99-j*.341,-193+1.88*j,163,.85,2.35)
 }
 for(let i=0;i<36;i++){
  const u=axis-88+i*5,z=-231-(i%3)*1.3
  a.block(shade,u,7.035,z,.063,.17,174)
 }
 for(const sign of [-1,1]){
  const cx=axis+sign*223
  // Flight of shallow risers along the edge of the old marble lagoon.
  for(let i=0;i<20;i++){
   const u=axis+sign*(68+i*2.46)
   a.block(ivory,u,6.6+i*.51,-394,2.56,.84,292)
  }
  for(const side of [-1,1]){
   const u=cx+side*93
   a.block(sandstone,u,17.42,-409,5.6,.72,298)
   for(let j=0;j<19;j++){
    const c=-542+j*15.3
    a.block(j%2?holt:cypress,u,18.05,c,4,1.63+random()*.46,14.4,3.8,14.1)
    if(j%4===0){
     a.block(shade,u,17.89,c,5.2,3.83,1.21)
     s.lamps.block(0xffddb4,u,21.73,c,4,.27,1.06,4,1.01,0,0,0,2.4)
    }
   }
  }
  for(let i=0;i<23;i++){
   const v=-535+i*11.3
   metal.block(shade,cx,17.39,v,1.29,.66,6.18)
   a.block(ivory,cx,18.04,v,8.48,.36,9.81)
  }
  const u=axis+sign*346
  a.block(sandstone,u,-35,-214,455,40,118,452,117)
  a.block(0x78844c,u,4.7,-214,446,.79,110)
  a.block(ivory,u,5.48,-184,448,.46,7.16)
  a.block(ivory,u,5.48,-242,448,.46,4.2)
  for(let i=0;i<15;i++){
   const b=u-211+30*i
   const p=-213+Math.sin(i*.801)*4
   if((i+3)%5===0){
    a.block(ivory,b,5.45,-212,3,.43,71)
   }else{
    a.block(holt,b,5.39,p,26,2.3,28,25,26)
    a.block(0x8c8a47,b,7.69,p,21,.78,15,20,14)
    if(i%3===0)cedar(s,b,7.95,p,21+13*random(),Math.floor(random()*65535))
   }
   for(let k=0;k<4;k++){
    const b0=b-10+7*k
    if(i%5!==2)a.block(k%3?cypress:holt,b0,5.37,-170,6.98,3.78,4.02,6.8,3.66)
   }
  }
  const arcade=u+sign*132
  a.block(shade,arcade,5.48,-228,151,1.23,74)
  a.block(sandstone,arcade,29.24,-228,157,3.7,79.7)
  a.block(bronze,arcade,32.95,-228,158,.38,81)
  for(let k=0;k<13;k++)for(const dz of [-31,31]){
   const b=arcade-72+k*12
   a.block(sandstone,b,6.69,-228+dz,2.98,22.64,5.9)
   metal.block(bronze,b+sign*1.35,6.98,-227+dz,.26,20,6.8)
  }
  a.block(sandstone,arcade,6.69,-249,122,22.6,2.74)
  for(let i=0;i<34;i++){
   const b=sign*(351+i*11)+21*random(),z=-82+17*random()-i*1.8
   cedar(s,b,s.ground(b,z),z,12+random()*27,Math.floor(random()*65535))
   s.shadow(b,z,17,12,.48)
  }
 }
}
