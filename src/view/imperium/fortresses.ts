import * as T from 'three'
import {Forms,type P,polar,tau} from './forms'
import {lighter} from './movement'
import {plumes} from './weather'
import {arena} from './arena'
import type {Site} from './site'

function refinery(s:Site,x:number,z:number,r:number,h:number){
 const a=s.alloy
 a.turn(0x333333,x,0,z,[[-42,r*1.6],[h*.11,r*1.27],[h*.34,r],[h*.81,r*.91],[h*.88,r],[h*.96,r*.92],[h,r*.74],[h,r*.55],[h*.66,r*.42,.16]],28)
 for(let i=0;i<11;i++){
  const t=tau*i/11
  a.turn(0x252525,x,0,z,[[-12,r*1.7],[h*.14,r*1.32],[h*.51,r*1.16],[h*.91,r*1.05],[h*.95,r*.91]],3,1,false,t,.25)
 }
 s.shadow(x,z,r*2.7,r*2.1)
}

// The walls are cast in contiguous lobes. Behind them the roofs descend
// from the industrial skyline to the crowded mass of the lower galleries.
export function giedi(s:Site){
 const x=-83,z=-871
 const a=s.alloy
 s.landmark.set(x,153,z+459)
 s.shadow(x,z,890,661,.87)
 a.turn(0x202020,x,0,z,[[-45,595],[53,581],[111,514],[183,554],[214,543],[227,533],[233,512],[230,493],[47,307,.19],[42,0,.2]],134,.8)
 for(let i=0;i<96;i++){
  const t=tau*i/96
  // Slots between the ribs reveal the galleries on the inside wall.
  const path=(r:number,h:number):P=>[x+Math.sin(t)*r,h,z+.8*r*Math.cos(t)]
  const q=path(545,157)
  a.turn(i%4?0x393939:0x444444,x,0,z,[[-10,632],[39,604],[61,583],[148,576],[204,588],[229,566],[235,541],[232,498],[206,487]],5,.8,false,t,.056)
  if(i%2===0)a.rod(0x141414,path(659,4),path(577,192),11,7,9)
  if(i%3===0)s.lamps.block(0xcdcdcd,q[0],160,q[2],.79,.89,.73)
 }
 for(let i=0;i<18;i++){
  const r=333+i*8.15,h=69+i*8.11
  a.turn(i%4?0x343434:0x4d4d4d,x,0,z,[[h-6,r],[h,r],[h,r-8]],96,.8)
 }
 for(const side of [-1,1]){
  const cx=x+side*167
  // Inward curving blast screens and rounded entrance towers.
  a.turn(0x383838,cx,0,-411,[[-19,99],[58,93],[102,87],[145,80],[196,72],[232,81],[251,77],[257,69],[260,0]],36,.92,false,0,tau,.62)
  a.turn(0x0d0d0d,cx,0,-413,[[178,86],[182,81],[189,81],[192,85]],36,.94,false,0,tau,.62)
  for(let k=0;k<8;k++){
   const px=cx+side*(85+k*42)
   a.turn(0x323232,px,0,-365,[[-18,38],[43,34],[126-k*4,24],[133-k*4,17],[136-k*4,0]],12,3.54)
  }
  for(let i=0;i<6;i++)refinery(s,side*(635+123*i),-620+s.random()*292,58+s.random()*47,112+s.random()*292)
 }
 a.block(0x131313,x,-13,-334,219,140,98)
 for(let i=0;i<13;i++){
  const dx=(i-6)*13.2
  a.block(0x303030,x+dx,4,-285,9,83,22,9,15)
  s.lamps.block(0xfafafa,x+dx,91,-273,8,1,1)
 }
 a.turn(0x373737,x,0,-358,[[94,134],[128,142],[147,135],[152,114],[152,0]],42,.84)
 const smoke:P[]=[]
 for(let i=0;i<46;i++){
  const rx=s.random()*3220-1610,rz=-1463-s.random()*437,h=234+s.random()**2*521,r=65+67*s.random()
  refinery(s,rx,rz,r,h)
  if(i%4===0)smoke.push([rx,h,rz])
 }
 plumes(s,smoke,0x353535,166,440,301)
 lighter(s,237,317,-459,49,2)
 // Suspended refinery barges drift over the avenue.
 for(const side of [-1,1]){
  const haul=new Forms(),u=side*226
  haul.turn(0x2d2d2d,0,0,0,[[-34,0],[-32,17],[-17,37],[7,44],[23,39],[35,27],[38,0]],36,.76)
  for(let j=0;j<9;j++){
   const t=tau*j/9
   haul.turn(0x404040,0,0,0,[[-34,16],[-6,46],[12,47],[31,34],[38,16]],4,.76,false,t,.53)
   haul.rod(0x0c0c0c,polar(t,16,-32),polar(t,8,-69),.5,.4)
  }
  haul.block(0x131313,0,-78,0,17,11,15)
  const pod=s.mount(haul,s.materials.alloy,'Suspensor barge',s.group,15)
  s.animate.push(time=>{
   pod.position.set(u+Math.cos(time*.044)*36,164+side*29+19*Math.sin(time*.13),-162+Math.sin(time*.09)*19)
   pod.rotation.y=time*.047
  })
 }
 arena(s)
}

function parade(s:Site){
 // The individual files are drawn in a single call, even on the full square.
 const brass=new Forms()
 brass.block(0x202727,0,.1,0,.62,1.36,.41,.69,.48)
 brass.block(0x47535a,0,1.34,0,.75,.32,.5,.61,.53)
 brass.turn(0x181d22,0,1.58,0,[[0,.221],[.29,.21],[.39,.12],[.39,0]],5)
 const n=19,m=15
 const troops=new T.InstancedMesh(brass.geometry(6),s.materials.alloy,n*m*8)
 const mat=new T.Matrix4()
 for(let c=0;c<8;c++)for(let j=0;j<n;j++)for(let i=0;i<m;i++){
  const x=(c<4?-1:1)*(41+(c%4)*61+i*2.74),z=-213-j*4.5
  mat.makeTranslation(x,10.38,z)
  troops.setMatrixAt(c*n*m+j*m+i,mat)
 }
 troops.name='Garrison on parade'
 s.group.add(troops)
 s.animate.push((_,eye,low)=>{troops.visible=eye.z<(low?340:1520)})
}
export function salusa(s:Site){
 const a=s.stone,gunmetal=0x44494a,ash=0x5e676a,black=0x24292e
 s.landmark.set(0,164,-578)
 s.shadow(0,-617,378,349,.9)
 a.block(gunmetal,0,-21,-375,608,31,348)
 s.alloy.block(ash,0,10,-375,604,.38,343)
 parade(s)
 // The parade ground is inset above two flights of flood stairs.
 for(const side of [-1,1]){
  const u=side*178
  for(let i=0;i<20;i++)a.block(ash,u,9.3-i*.64,-203+i*1.63,153,1,2.1)
  for(const sign of [-1,1]){
   const q=u+sign*79
   a.block(black,q,-9,-188,8,21,43,8,9,0,0,-13)
   s.lamps.block(0xcbe4f3,q,11.8,-199,2,.8,4,2,4,0,0,0,2.4)
  }
  for(let j=0;j<20;j++){
   const q=u-72+j*7.5
   s.alloy.block(black,q,10.36,-310,.16,.042,191)
  }
 }
 a.block(black,0,8,-559,392,104,219,267,122)
 for(const sign of [-1,1]){
  const x=sign*124
  a.block(ash,x,8,-474,133,109,245,81,69,0,-sign*27,-56)
  a.block(gunmetal,x,111,-527,79,12,105,73,109,0,-sign*18)
  a.block(black,x*.95,118,-521,42,197,72,17,46,0,sign*34)
  for(let j=0;j<5;j++)a.block(0x1d2124,sign*(158+j*24),13,-411,13,49,42,11,25,0,-sign*8,-29)
  a.block(ash,sign*71,85,-579,41,131,45,33,45)
  for(let j=0;j<13;j++){
   const q=sign*(61+j*6.4)
   s.alloy.block(gunmetal,q,102,-476,4,9,19,3,13,0,0,-8)
  }
  for(let i=0;i<13;i++){
   const q=sign*(110.5+i*2.7)
   s.alloy.block(black,q,116,-481,1.3,188,7,1.3,6,0,sign*34,-13)
  }
  for(let i=0;i<12;i++){
   const q=sign*(327+i*44)
   a.block(i%2?gunmetal:ash,q,-28,-508,44,151+i*6,304,41,220)
   a.block(black,q,22,-358,30,71+i*4,15,28,12,0,0,-31)
   const lintel=81+i*4
   a.block(0x191d20,q,-12,-338,26,lintel,26,22,18,0,0,-23)
   s.alloy.block(black,q,43,-332,13,3,9)
   s.lamps.block(0xcbe4f3,q,45,-327,9,.63,2,9,2,0,0,0,5)
   for(let j=0;j<4;j++)s.alloy.block(black,q-13+j*8,lintel,-370,2.3,14,24,1.9,17,0,0,-9)
  }
  for(let j=0;j<6;j++){
   const u=sign*(371+112*j)
   a.block(gunmetal,u,-42,-1140,109,273+s.random()*195,474,95,320)
   a.block(ash,u+31,0,-799,29,235,277,25,176)
  }
  for(let j=0;j<14;j++){
   const z=-206-j*17
   s.lamps.block(0xd0eaff,sign*18,10.51,z,1.35,.2,3.5,undefined,undefined,0,0,0,4)
  }
 }
 for(let i=0;i<65;i++)a.block(i%3?ash:gunmetal,0,9+i*1.64,-339-i*2.5,96-i*.6,3,7)
 a.block(gunmetal,0,117,-557,97,57,84,66,54)
 a.block(black,0,166,-557,39,89,29,8,19)
 a.block(0x783c34,0,117,-525,15,53,4,12,2,0,0,-7)
 for(let i=0;i<16;i++){
  const q=(i-7.5)*39,h=309+s.random()*47
  a.block(gunmetal,q,18,-813,37,h,208,34,179)
  if(i%4===0)continue
  a.block(black,q,11,-707,17,h-33,38,7,28,0,0,-19)
  for(let k=0;k<8;k++)s.alloy.block(black,q-15+k*4,206,-715,1.44,h-249,8,1.44,6,0,0,-6)
 }
 carrier(s)
 lighter(s,229,159,-222,22,3)
 plumes(s,[[-476,19,-318],[-208,13,-382],[177,21,-344]],0xbecdd4,134,41,451)
}

// A garrison carrier loiters well clear of the parade square. The black
// sloped flanks cover a recessed flight deck and two shuttered lift bays.
function carrier(s:Site){
 const hull=new Forms(),lights=new Forms()
 const black=0x14191c,blue=0x343d44,iron=0x292f33
 hull.block(iron,0,-41,0,322,54,165,490,253)
 hull.block(black,0,13,0,482,9,246)
 hull.block(blue,0,22,0,512,29,261,405,190)
 hull.block(iron,-41,51,-19,268,7,71,237,42)
 hull.block(black,-127,58,-16,48,5,25,30,18)
 for(const side of [-1,1]){
  for(let i=0;i<18;i++){
   const u=(i-8.5)*18
   hull.block(i%3?iron:blue,u,-41,side*82,17,54,4,25,4,0,u*.5,side*44)
   hull.block(black,u,24,side*127,14,16,6,13,6,0,-u*.17,-side*18)
  }
  for(let i=0;i<32;i++){
   const u=(i-15.5)*14.4
   hull.block(iron,u,14,side*124,2.7,7,4.1)
   if(i%7!==0)lights.block(0xbdd7dd,u+4,17,side*124,4,.9,1)
  }
  hull.block(iron,side*222,7,0,46,19,166,43,147)
  hull.block(black,side*236,12,0,26,6,156,23,144)
  for(let i=0;i<9;i++){
   const d=(i-4)*15
   hull.block(blue,side*251,11,d,6,9,9,5,8,0,-side*4)
  }
  hull.block(black,side*81,-46,0,153,7,152)
  hull.block(blue,side*81,-48,66,156,8,9)
  hull.block(blue,side*81,-48,-66,156,8,9)
  for(let j=0;j<9;j++){
   const q=side*(11+j*17.6)
   hull.block(iron,q,-47,0,15,4,110)
   lights.block(0x95afb9,q,-47.5,59,11,1,2.4)
  }
  lights.block(0xed6445,side*249,16,72,5,2.3,1)
 }
 const ship=new T.Group()
 s.mount(hull,s.materials.alloy,'Garrison carrier',ship,28)
 s.mount(lights,s.materials.lamps,'Carrier bay lights',ship)
 s.group.add(ship)
 s.animate.push(time=>{
  ship.position.set(-261+Math.sin(time*.041)*121,508+11*Math.sin(time*.07),-1034)
  ship.rotation.y=.23+Math.sin(time*.023)*.19
 })
}
