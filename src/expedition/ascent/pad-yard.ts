import * as T from 'three'
import {seeded,TAU} from '../../sim/math'
import {Kit,type Pt} from './pad-kit'
import {lamp,type Glint} from './pad-steel'

const steel=0x65727b,gasket=0x39464d,silver=0xb2babc,white=0xe1e0db,
 cool=0x9ca6a6,warm=0xaca394,coal=0x30363c,concrete=0xacaba6,cream=0xd5cfbf,
 ochre=0xc48528,orange=0xd06331
const sides=[-1,1]

function vessel(c:Kit,x:number,z:number,r:number,h:number,tint:number,mobile:boolean){
 const n=mobile?14:24
 c.post(x,.52,z,r+1.15,.85,0x787777,n)
 c.post(x,1.3,z,r+.29,1.22,steel,n)
 c.post(x,h*.5+1.17,z,r,h,tint,n)
 c.post(x,1.72,z,r+.12,.35,cool,n)
 c.post(x,h+1.18,z,r+.19,.46,silver,n)
 c.post(x,h+1.85,z,r,1.11,tint,n,r*.48)
 c.post(x,h+2.7,z,r*.48,.59,white,n,r*.13)
 c.post(x,h+3.3,z,.94,1.1,tint,10)
 c.box(x,h+3.81,z,2.4,.22,2.4,steel)
 // Service ribs and a vertical ladder spine visually divide the shells.
 const dx=r*.713
 c.box(x+dx,h*.5+1.35,z+dx,.89,h+.3,.31,steel,.785)
 c.box(x+dx+.14,h*.5+1.34,z+dx+.14,.29,h+.4,.88,cream,.785)
 c.rod([x+dx-.3,h+1.56,z+dx+.61],[x,h+3.08,z],.17,gasket,6)
 c.box(x+dx,h+1.32,z+dx,2.53,.39,1.59,steel,.785)
 const lip=mobile?10:17
 for(let i=0;i<lip;i++){
  const a=i*TAU/lip,b=(i+1)*TAU/lip,rail=(t:number):Pt=>[x+Math.cos(t)*r*.973,h+2.44,z+Math.sin(t)*r*.973]
  c.span(rail(a),rail(b),.085,.085,steel)
  c.box(...rail(a),.089,1.89,.089,steel)
 }
 if(!mobile){
  for(let i=0;i<3;i++)c.post(x,1.67+(i+1)*h*.216,z,r+.032,.086,0xbec5c3,n)
  c.post(x,h*.72,z,r+.049,.43,silver,n)
  c.post(x,h*.72+.51,z,r+.051,.32,0xc3c9c4,n)
  for(let i=0;i<Math.floor(h/.79);i++)c.box(x+dx+.32,1.45+i*.79,z+dx+.32,.88,.083,.15,steel,.785)
 }
 c.pipe([[x+r+.28,h*.83,z],[x+r+.22,3.8,z],[x+r+1.1,2.91,z],[x+r+2.2,2.91,z]],.28,white)
}

function dewar(c:Kit,x:number,z:number,r:number,half:number,mobile:boolean){
 const y=1.6+r,n=mobile?10:16
 c.rod([x-half,y,z],[x+half,y,z],r,white,n,true)
 for(const s of sides){
  c.bulb(x+s*half,y,z,r*.6,r,r,white,n)
  c.box(x+s*half*.64,1.39,z,1.15,2.66,r*1.93,steel)
  c.box(x+s*half*.64,.48,z,1.55,.65,r*2.35,concrete)
  if(!mobile)c.rod([x+s*half*.63,y,z],[x+s*half*.63+.19,y,z],r+.05,silver,n,true)
 }
 c.rod([x+half+r*.53,y,z],[x+half+r*.92,y,z],.36,steel,8)
 c.post(x+r,y+r+.33,z,.21,1.18,steel,6)
 c.box(x+half-r*.6,y+r+.22,z,1.71,.19,1.91,silver)
}

function shed(c:Kit,x:number,z:number,w:number,h:number,d:number,tint:number,detail=true){
 c.box(x,h*.5,z,w,h,d,tint)
 c.box(x,.61,z,w+.48,1.22,d+.48,steel)
 c.box(x,h,z,w+.83,.57,d+.78,white)
 c.box(x,h+.37,z,w*.98,.19,d*.97,cool)
 for(const s of sides){
  c.box(x,h-.63,z+s*(d*.5+.15),w+.18,.48,.21,gasket)
  if(detail){
   c.box(x-w*.25,h*.384,z+s*(d*.5+.23),w*.23,h*.71,.33,steel)
   c.box(x+w*.16,h*.64,z+s*(d*.5+.19),w*.39,.89,.24,0x4c5f6b)
   for(let j=0;j<4;j++)c.box(x+w*(.027+j*.09),h*.64,z+s*(d*.5+.35),w*.066,.65,.11,0xf6d8a1,0,.68)
   c.box(x+s*w*.25,h+.88,z,3.54,.9,2.73,cream)
   c.post(x+s*w*.25,h+1.39,z,.91,.17,gasket,8)
  }
 }
}

function trailer(c:Kit,x:number,z:number,tint:number){
 c.box(x,.88,z,7.23,.52,2.56,coal)
 c.box(x+2.07,1.98,z,2.97,1.72,2.27,tint)
 c.box(x+2.25,2.28,z,2.75,.65,2.32,0x223342)
 c.box(x-1.6,1.59,z,3.98,.96,2.37,concrete)
 c.box(x+2.12,2.93,z,.49,.25,1.07,ochre)
 for(const i of [-2.49,-1.34,2.55])c.rod([x+i,.64,z-1.29],[x+i,.64,z+1.29],.53,0x141819,7)
}

// An empty multi-axle carrier and its chocks give the road in front of
// the camera a familiar scale. The looser equipment sits on low skids.
function motorPool(c:Kit,mobile:boolean){
 const x=-6,z=68.5
 c.box(x,1.08,z,21,.79,5.84,0x694525)
 c.box(x,1.63,z,21.43,.37,6.17,0xc58237)
 c.box(x,1.85,z,21.52,.11,5.38,0x595b5e)
 for(let i=0;i<8;i++){
  const u=x+(i-3.5)*2.44
  c.rod([u,.62,z-3.06],[u,.62,z+3.06],.61,0x181b1f,mobile?6:9)
  c.box(u,1.91,z,.42,.12,4.92,steel)
  for(const s of sides){
   c.box(u,1.53,z+s*3.1,.98,.12,.08,cream)
   if(!mobile)c.rod([u,.62,z+s*3.061],[u,.62,z+s*3.11],.34,steel,7)
  }
 }
 c.box(x+8.66,2.38,z,3.54,.95,4.12,0xb7b9b8)
 c.box(x+9.34,2.95,z,1.71,.23,3.16,coal)
 c.box(x-9.16,2.27,z,2.43,.84,3.39,steel)
 c.box(x-9.16,2.78,z,2.42,.19,3.46,cream)
 for(let i=0;i<3;i++){
  const u=x-6.12+i*7.65
  c.box(u,.26,56.5,6.88,.5,3.17,gasket)
  c.box(u,1.44,56.5,6.19,1.99,2.84,i===0?0xc7b99b:0x9ca7a9)
  c.box(u,2.46,56.5,6.79,.16,3.1,silver)
  c.box(u-1.11,1.35,57.94,3.51,1.36,.1,steel)
  c.post(u+1.47,2.59,56.5,.9,.20,gasket,8)
  c.box(u+1.93,1.56,58,.65,.29,.12,ochre)
 }
 for(let i=0;i<5;i++)c.box(-17+5.88*i,.66,50.2,5.46,1.23,.84,i===1||i===4?0xb36132:concrete)
 for(const a of [-18.5,9.54])for(const b of [59.43,73.64]){
  c.post(a,.63,b,.19,1.23,orange,6)
  c.post(a,.96,b,.2,.26,cream,6)
 }
}

function serviceLine(c:Kit,z:number,from:number,to:number,n:number,mobile:boolean){
 for(let j=0;j<n;j++){
  const x=from+j*(to-from)/(n-1)
  c.box(x,.97,z,.96,1.82,5.81,steel)
  c.box(x,1.85,z,1.77,.38,6.51,gasket)
 }
 for(let j=0;j<(mobile?3:5);j++){
  const p=z-2.33+j*1.12,q=p+7
  c.pipe([[from,3.2,q],[from,2.53,p],[to-1.28,2.53,p],[to,1.43,p],[to,.36,p]],j===1?.59:.38,[silver,white,steel,cool,silver][j],mobile?6:9)
 }
}

function flood(c:Kit,lights:Glint[],x:number,z:number,h:number,mobile:boolean){
 c.box(x,1.18,z,2.49,2.19,2.46,concrete)
 c.post(x,h*.5,z,.51,h,steel,mobile?6:8,.26)
 c.box(x,h,z,4.31,.33,1.21,gasket)
 c.box(x,h+1.01,z,4.14,1.64,.52,coal)
 for(let j=-1;j<2;j++){
  c.box(x+1.37*j,h+1.09,z+.28,1.16,1.33,.16,0xd1e8ff,0,3.3)
  c.box(x+1.37*j,h+1.09,z-.28,1.16,1.33,.16,0xffe6d0,0,2.95)
 }
 lamp(lights,x,h+1.09,z,11)
 if(!mobile){
  c.box(x,h-1.26,z,4.06,.17,2.03,edge)
  for(const s of sides)c.box(x,h-.7,z+s,.078,1.05,.078,steel)
  c.box(x+.54,h*.5,z,.13,h,.15,white)
 }
}
const edge=0x7d898c

// Keep moving-stage silhouettes clean. The low apron and tank yard
// occupy different quadrants from the two open tracking-camera angles.
export function yard(material:T.Material,lights:Glint[],mobile:boolean){
 const c=new Kit(),rng=seeded(88)
 for(const [x,z,r,h] of [
  [-119,-93,9.3,32],[-94,-94,8.35,30.5],[-71,-94,8.37,31.8],
  [-117,-69,8.87,26.8],[-93,-69,8.19,27.7],[-71,-70,7.48,24.3]
 ]){
  vessel(c,x,z,r,h,rng()>.44?white:0xbfc6c6,mobile)
  lamp(lights,x,h+4.4,z,3.5,2)
 }
 for(let j=0;j<6;j++){
  dewar(c,-111,48+j*8.54,2.88,12.6,mobile)
  if(!mobile||j<3)dewar(c,-144,47+j*6.79,2.34,10.38,mobile)
 }
 c.box(-95,1.57,-48,86,3.05,2.81,0xa4a09a)
 c.box(-144,1.57,-79,2.86,3.05,64,0x858380)
 c.box(-84,1.15,70,2.14,2.25,51,concrete)
 serviceLine(c,-27,-119,-34,11,mobile)
 serviceLine(c,7,-131,-31,10,mobile)
 for(let i=0;i<5;i++){
  const x=-130+i*12.67
  c.post(x,4.68,-9.41,3.16,8.4,i%2?silver:white,10)
  c.post(x,9.09,-9.41,3.16,.54,silver,10,1.49)
  c.box(x,9.74,-9.41,1.21,.86,1.16,steel)
 }
 for(const a of [[-64,55,18,7.5,14],[-56,83,27,6.06,22],[87,-80,39,9.35,18],[101,-52,17,7.84,15],[41,-90,20,6.02,13]]){
  shed(c,a[0],a[1],a[2],a[3],a[4],rng()>.44?white:cool)
  lamp(lights,a[0],a[3],a[1]+a[4]*.51,4.3,2)
 }
 for(const [x,z,h] of [[-45,35,28],[39,-57,32],[56,28,21],[-139,-21,24],[-63,-46,19],[-89,41,20],[103,66,16]])flood(c,lights,x,z,h,mobile)
 for(let i=0;i<23;i++){
  const x=46+i%8*8.9,z=71+Math.floor(i/8)*4.41
  c.box(x,1.63,z,7.65,3,3.37,[0x97a8b2,0xdfd7bd,0x905143,0x456372,0xc2c0bc][i%5])
  c.box(x,3.17,z,7.71,.18,3.45,i%4?silver:cool)
 }
 for(const [x,z] of [[50,61],[62,60],[-53,-35],[85,-52],[-64,66],[-124,20]])trailer(c,x,z,rng()>.33?white:ochre)
 motorPool(c,mobile)
 for(let j=0;j<13;j++){
  c.box(34+j*5.87,.79,53,5.67,1.41,.84,j%3?concrete:cream)
  c.box(34+j*5.87,1.61,53,1.51,.3,.28,orange)
 }
 for(let i=0;i<15;i++){
  const x=-148-i*41.7,z=31+(-x-148)*.085
  c.post(x,4.4,z-8.8,.14,9.18,0x595c5e,5,.068)
  c.box(x,8.93,z-8.5,.51,.31,1.26,0xffd4a3,0,2.8)
  lamp(lights,x,8.99,z-8.19,5.4,2)
 }
 return c.mesh(material,'Storage and service yard')
}

export function horizon(material:T.Material,lights:Glint[]){
 const c=new Kit(),rng=seeded(47)
 for(const [x,z,w,h,d] of [[-2640,660,94,83,90],[-2770,682,109,117,129],[-2920,639,111,113,102],[-2620,797,83,31,104]]){
  shed(c,x,z,w,h,d,0x879294,false)
  c.box(x+w*.5,h*.45,z,1.21,h*.9,d*.6,gasket)
  c.box(x-w*.5,h*.45,z,1.27,h*.9,d*.65,steel)
  lamp(lights,x,h,z,14,3)
 }
 for(let j=0;j<27;j++){
  const x=-3310+1160*rng(),z=281+246*rng(),w=35+42*rng()
  shed(c,x,z,w,8+27*rng(),32+47*rng(),rng()>.5?0x9a9e97:steel,false)
 }
 return c.mesh(material,'Distant high bays',false)
}
