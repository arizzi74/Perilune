import * as T from 'three'
import {Forms,randomSequence,tau,type P} from './forms'
import type {Site} from './site'
import {plumes} from './weather'

const charcoal=0x1e272b,steel=0x586365,pearl=0xb7b5a9,amber=0xffb560,ice=0xd4e7e5

// The narrow strips of light are set back beneath a single projecting
// lintel. Scatter individual occupied rooms without adding a mesh per lamp.
function gallery(s:Site,x:number,y:number,z:number,n:number,pitch:number,h:number,tint:number,trim:number){
 const width=n*pitch
 s.alloy.block(0x191c1e,x,y,z,width,h*2.7,6)
 s.alloy.block(trim,x,y+h*2.7,z,width+4,h,10)
 for(let i=0;i<n;i++){
  const u=x-width*.5+i*pitch+pitch*.12
  const hash=(i*17+Math.floor(y))%13
  if(hash<4)continue
  const a=y+h,b=a+h,w=pitch*(hash===5?.29:.71),front=z+3.18
  s.lamps.face(hash===11?0xfcf1cf:tint,[u,a,front],[u+w,a,front],[u+w,b,front],[u,b,front],hash*.17)
 }
}

// A long pressure hull secured in the Guild's high berth. All the moored
// sections are part of the static roof map, including the end bells.
function tender(s:Site,x:number,y:number,z:number,k:number,near:boolean){
 const {alloy:a,lamps}=s
 const point=(u:number,t:number,r:number):P=>[x+u*k,y+r*k*Math.cos(t),z+1.31*r*k*Math.sin(t)]
 const skin=(tint:number,from:number,to:number,r:number,q:number,start=0,arc=tau,n=near?36:20)=>{
  for(let i=0;i<n;i++){
   const t=start+arc*i/n,v=start+arc*(i+1)/n
   const color=tint===steel&&i%7===1?0x4b595c:tint
   const u=point(from,t,r),w=point(to,v,q)
   if(!r)a.face(color,u,w,point(to,t,q))
   else if(!q)a.face(color,u,point(from,v,r),w)
   else a.face(color,u,point(from,v,r),w,point(to,t,q),.82,.82,1,1)
  }
 }
 const profile=[
  [-386,0],[-386,57],[-374,78],[-351,91],[-244,108],[-224,111],[-221,104],
  [-204,104],[-199,112],[146,112],[151,107],[173,107],[179,111],[254,106],
  [319,90],[352,74],[378,43],[388,17],[388,0]
 ]
 for(let i=1;i<profile.length;i++){
  const [u,r]=profile[i-1],[v,q]=profile[i]
  skin(i===1||i===7||i===11?charcoal:i<4||i===8||i===12?0x898e8b:steel,u,v,r,q)
 }
 for(const u of [-307,-295,-164,69,105,227]){
  const r=u< -260?103:u>180?110:114
  skin(charcoal,u-3,u,r-7,r)
  skin(0x8c928e,u,u+4,r,r)
  skin(charcoal,u+4,u+7,r,r-6)
 }
 for(const d of [-1,1]){
  const v=z+d*144*k
  a.block(charcoal,x-24*k,y-9*k,v,428*k,18*k,12*k)
  a.block(steel,x-41*k,y+9*k,v,402*k,4*k,14*k)
  a.block(steel,x-51*k,y-41*k,z+d*138*k,335*k,31*k,13*k,359*k,17*k)
  for(let i=0;i<34;i++){
   const u=x+(i*12-222)*k
   a.block(i%7?steel:pearl,u,y-8.5*k,v+d*5.7*k,2.1*k,17*k,3*k)
   if(i%5!==1)lamps.block(i%8?amber:ice,u+5*k,y+3*k,v+d*6.2*k,5.9*k,1.58*k,k)
  }
 }
 a.block(charcoal,x+61*k,y+106*k,z,146*k,22*k,44*k,113*k,31*k,0,-13*k)
 a.block(steel,x+48*k,y+128*k,z,137*k,9*k,48*k,109*k,36*k)
 if(!near)return
 gallery(s,x+49,y+121,z+19,17,5.8,1.13,ice,steel)
 for(let i=0;i<29;i++){
  const u=i*11.3-186
  for(const angle of [.49,1.94,3.83,5.17]){
   skin(i%4?0x677577:steel,u,u+9.9,113.1,113.1,angle,.46,4)
  }
  a.block(i%4?steel:charcoal,x+u,y-123,z,9.3,18,79,10.4,88)
  if(i%3===0)lamps.block(ice,x+u,y-123.5,z,1.4,.75,72)
 }
 for(let i=0;i<22;i++){
  const t=tau*i/22
  a.rod(charcoal,point(-360,t,88),point(-307,t,101),2.1,1.3,4)
  a.rod(pearl,point(260,t,106),point(337,t,84),1.2,2.5,4)
 }
 s.shadow(x,z,594,317,.56)
}

function berth(s:Site,x:number,z:number,h:number,side:number,near:boolean){
 const {stone,alloy:a}=s
 const neck=x+42*side
 stone.block(0x767d7b,x,-49,z,188,h+10,299,84,144,0,42*side)
 a.block(charcoal,neck,h-39,z,83,29,143)
 a.block(steel,neck-side*55,h-11,z,241,26,173,226,151,0,10*side)
 stone.block(0x909491,neck-side*40,h+15,z,210,22,146,153,124,0,26*side)
 // The diagonal braces meet the outboard counterweight below its
 // radiator bank. The shoe projects beyond the last brace at each end.
 a.block(charcoal,neck+side*64,h-16,z,151,28,165,148,159)
 a.block(steel,neck+side*76,h+11,z,125,25,156,111,125)
 a.block(0x989d99,neck+side*75,h-19,z,124,4,166)
 gallery(s,neck+side*94,h-5,z+82,10,6.8,1.4,amber,steel)
 for(let i=0;i<5;i++){
  const p=neck+side*(45+i*16)
  a.block(steel,p,h+34,z,7,10+6*(i%3),79)
 }
 for(const d of [-1,1]){
  const face=z+149*d
  a.block(charcoal,x,-24,face,61,h-40,21,34,17,0,side*41,-d*69)
  for(const q of [-1,1]){
   a.block(0xadb4b1,x+36*q,-19,face,12,h-39,24,7,22,0,side*42-14*q,-d*69)
   s.lamps.block(amber,x+q*19,46,face-d*2,1.62,h-151,4,1.62,4,0,side*30-q*8,-d*46)
  }
  a.rod(charcoal,[neck+31*side,h-167,z+d*78],[neck+127*side,h-9,z+d*71],6,4,6)
  a.block(charcoal,neck-side*91,h-2,z+82*d,125,8,7)
  if(d>0)gallery(s,neck-side*91,h-3,z+85,19,6,1.86,ice,steel)
  a.block(steel,x,12,z+d*121,124,28,187,115,142)
 }
 s.shadow(x,z,192,264,.78)
 if(!near)return
 for(let i=0;i<15;i++){
  const y=61+i*19,x1=x+side*(1+(y+35)*42/h),front=z+166-(y+20)*67/h
  a.block(i%3?steel:pearl,x1,y,front,36-i*.7,2.4,11)
  a.block(charcoal,x1+side*12,y+4,front-3,3,7,6)
 }
 for(let i=0;i<5;i++){
  const p=x+side*(35+i*16),top=h+41+(i===2?65:14)
  a.rod(charcoal,[p,h+20,z],[p,top,z],2.7,.62,5)
  s.lamps.block(amber,p,top,z,1.8,1.5,1.8)
 }
 // Hooked lifting arms carry the load to the upper cantilever.
 for(const d of [-1,1]){
  const u=neck-side*153,v=z+d*69
  a.rod(charcoal,[u,h-8,v],[u,359,v],2.6,2.6,6)
  a.rod(steel,[u+17*side,h-8,v],[u+17*side,350,v],1.6,1.6,6)
  a.block(0x9d713b,u+8*side,329,v,33,38,19,29,14)
 }
}

// Small inter-berth packets share a racetrack below the suspended hulls.
// The two legs are separated in depth, including through each reversal.
function packets(s:Site){
 const shell=new Forms(),lit=new Forms(),count=6
 shell.turn(steel,0,0,0,[[-34,0],[-34,5],[-31,8],[-15,10],[17,9],[29,7],[35,3],[35,0]],13,.61,true,0,tau,.69)
 shell.turn(charcoal,0,0,0,[[21,8.52],[23,8.62],[27,7.77]],13,.62,true,0,tau,.69)
 for(const d of [-1,1]){
  shell.block(0x9e9d8b,d*9,-4,0,3.6,6,39,4,46)
  shell.block(charcoal,d*11,-2,-1,.9,2,34)
  for(let j=0;j<7;j++)lit.block(amber,d*11.53,-1.7,j*4-12,.44,.68,2.4)
  shell.block(steel,6*d,3.4,-23,3,5,14,1.4,8,0,1.5*d,-3)
  lit.block(ice,d*2,0,-34.2,2,1,1)
 }
 const fleet=[new T.InstancedMesh(shell.geometry(8),s.materials.alloy,count),new T.InstancedMesh(lit.geometry(1),s.materials.lamps,count)]
 const pose=new T.Object3D()
 for(const mesh of fleet){
  mesh.name=mesh===fleet[0]?'Guild packets':'Packet lamps'
  mesh.frustumCulled=false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  s.group.add(mesh)
 }
 let last=-1
 s.animate.push(time=>{
  const t=s.reduced?.matches?0:time
  if(t===last)return
  last=t
  for(let i=0;i<count;i++){
   const angle=i*tau/count+.54+t*.061,co=Math.cos(angle),si=Math.sin(angle)
   pose.position.set(782*si,105+29*co,-318+83*co)
   pose.rotation.set(.025*si,Math.atan2(782*co,-83*si),-.18*si,'YXZ')
   pose.scale.setScalar(i%3===0?1.31:.87);pose.updateMatrix()
   for(const mesh of fleet)mesh.setMatrixAt(i,pose.matrix)
  }
  for(const mesh of fleet)mesh.instanceMatrix.needsUpdate=true
 })
}

export function junction(s:Site){
 s.landmark.set(-105,278,-842)
 packets(s)
 plumes(s,[[-514,97,-521],[-638,84,-571],[336,79,-548],[1271,207,-963]],0xc3cdd0,71,219,179,.26)
 plumes(s,[[-760,9,-567],[-230,14,-511],[409,8,-704],[894,38,-588]],0xa1b5b7,225,53,231,.24)
 if(s.prepared)return
 const {stone,alloy:a}=s
 // The empty slip to starboard reveals the scale of the next anchorage.
 for(const [x,z,h,side] of [[-561,-842,474,-1],[351,-842,441,1],[748,-1090,363,-1],[1660,-1090,400,1],
  [-1771,-1707,516,-1],[-859,-1707,459,1],[-456,-2150,491,-1],[456,-2150,437,1],[1258,-2120,511,-1]]){
  berth(s,x,z,h,side,z===-842)
 }
 tender(s,-105,278,-842,1,true)
 tender(s,-1315,307,-1707,.97,false)
 // A stepped slipway, narrow galleries and a folded shell on the control tower.
 for(let i=0;i<4;i++){
  const w=1186-i*66
  stone.block(0x7d817c,-105,i*21-25,-842,w,42,483-i*47,w-24,449-i*47)
  gallery(s,-105,i*21+9,-611-i*23.5,70,14,1.7,amber,steel)
 }
 for(let i=0;i<32;i++){
  const x=i*31-585
  a.block(i%5?steel:pearl,x,74,-843,21,17,288,16,254)
  a.block(charcoal,x,90,-841,13,6,265)
 }
 for(const [x,z,h] of [[-514,-521,97],[-638,-571,84],[336,-548,79],[1271,-963,207]]){
  a.turn(steel,x,0,z,[[-23,58],[27,41],[h-9,24],[h-6,29],[h,29],[h,24],[h-24,24,.24]],20)
  for(let i=0;i<4;i++)a.turn(charcoal,x,0,z,[[h-15-i*7,33+i*2],[h-11-i*7,33+i*2]],20)
  s.shadow(x,z,93,76)
 }
 const random=randomSequence(42871)
 for(let i=0;i<68;i++){
  const x=i*56-1890,h=57+random()**2*288,z=-1399-random()*57
  const w=32+random()*27
  stone.block(i%3?0x5e6c6d:0x848887,x,-33,z,w+8,h+33,229,w,149)
  a.block(charcoal,x,h,z,w,15,144,w-9,132)
  if(i%4===0)gallery(s,x,h-14,z+78,6,w/7,2.1,amber,steel)
 }
 for(const side of [-1,1]){
  for(let i=0;i<14;i++){
   const x=side*(271+i*85),h=19+15*random()
   stone.block(0x6a7271,x,-15,-502,79,h+15,83,74,67)
   a.block(steel,x,h,-502,76,6,72)
   gallery(s,x,h-11,-463,9,6.4,1.24,amber,steel)
  }
 }
 const x=571,z=-640
 stone.block(pearl,x,-13,z,163,232,92,42,71,0,-47)
 a.turn(steel,x-47,0,z,[[215,23],[236,72],[243,75],[245,64],[252,65],[253,0]],36,.87)
 a.turn(charcoal,x-47,0,z,[[245,64],[251,65]],36,.88)
 for(let i=0;i<35;i++)s.lamps.turn(ice,x-47,0,z,[[247,65],[249,65]],1,.88,false,i*tau/35,.13)
 for(const d of [-1,1])a.rod(steel,[x-47+d*8,250,z],[x-47+d*8,277+d*15,z],2,.7,6)
 s.shadow(x,z,181,125)
}

const slag=0x251d1e,oxide=0x8e4333,iron=0x503634,ash=0x78605a,coal=0xff4c1f

// Pair of captive counterweights inside the high central shaft. The roof
// across both guides is baked with the keep, covering their entire travel.
function weights(s:Site){
 for(const side of [-1,1]){
  const mass=new Forms(),seams=new Forms()
  const x=side*42,z=-597
  mass.turn(slag,0,0,0,[[-60,0],[-60,14],[-51,27],[-23,29],[27,29],[57,17],[57,0]],8,.9)
  for(const y of [-49,-36,27,42]){
   const r=Math.abs(y)>39?27:32
   mass.turn(ash,0,0,0,[[y-3,r-4],[y,r],[y+5,r],[y+6,r-4]],8,.9)
   seams.turn(coal,0,0,0,[[y-1,r+.3,2],[y+1,r+.3,2]],8,.9)
  }
  for(const d of [-1,1]){
   mass.block(iron,d*28,-31,0,9,59,23,11,22)
   mass.block(oxide,d*13,-37,24,8,69,11,5,8)
   seams.block(amber,d*4,-28,27,1.1,41,1.2)
  }
  const car=s.mount(mass,s.materials.alloy,'Counterweight',s.group,29)
  s.mount(seams,s.materials.lamps,'Heat seams',car)
  s.animate.push(time=>{
   const t=s.reduced?.matches?0:time
   car.position.set(x,216+side*Math.sin(t*.21+.54)*105,z)
  })
 }
}

// A repeating armour section. Four slits form a broken seam between the
// battered faces, tapering to the narrow head of each buttress.
function bastion(s:Site,x:number,z:number,h:number,w:number,rake:number){
 const {stone,alloy:a}=s
 stone.block(iron,x,-51,z-90,w,51+h,189,.72*w,142,0,rake,-43)
 a.block(slag,x,8,z,w*.81,h-19,28,w*.51,23,0,rake,-57)
 for(let i=0;i<5;i++){
  const d=(i-2)/5
  const p=x+d*w*.89,u=x+rake+d*w*.56
  const top=h-23-(i%3)*7
  a.block(i===1?oxide:i%2?iron:ash,p,-8,z+16,w*.167,top+8,44,w*.103,27,0,u-p,-63)
  if(i===4)continue
  s.lamps.block(coal,p+w*.089,h*.14,z+18,1.33,h*.43,3,.87,3,0,(u-p)*.43,-26)
 }
 a.block(0x302a2b,x+rake,h,z-134,.74*w,14,145,.66*w,117)
 if(w>160)gallery(s,x+rake,h-23,z-53,21,w*.026,2.4,coal,slag)
 s.shadow(x,z-73,w,167,.72)
}

// A ruptured, half-buried armour segment with its cooling leaves exposed.
function wreck(s:Site,x:number,z:number,d:number){
 const {alloy:a,rock}=s
 a.block(slag,x,-21,z,214,44,135,174,113,.14*d,-18*d)
 a.block(iron,x,21,z,162,28,102,87,68,.14*d,-35*d,-4)
 for(let i=0;i<9;i++){
  const u=x+d*(89-i*19),h=19+16*Math.sin(.46*i)+6*(i%3)
  a.block(i%3?ash:oxide,u,-15,z+53+i*.93,14,h+14,60,8,39,.1*d,-23*d,-19)
  a.block(slag,u,1,z+72+i*.85,8,h*.68,23,4,8,.1*d,-14*d,-10)
 }
 for(let i=0;i<6;i++){
  const u=x+d*(31-i*14),h=37+i*7
  a.block(i===2?oxide:iron,u,34,z-17,9,h,55,5,23,.06*d,-h*.88*d,-9)
  a.rod(ash,[u,28,z+8],[u-d*h*.89,31+h,z-18],3,1.7)
 }
 for(let i=0;i<24;i++){
  const w=2+7*(i%5),u=x+92*Math.cos(i*2.7),v=z+91+25*Math.sin(i)
  rock.block(i%3?iron:slag,u,-8,v,w,14+3*(i%4),26,5,6,i*1.41,-5,4)
 }
 s.shadow(x,z,173,149,.84)
}

export function corrin(s:Site){
 const {stone,alloy:a,lamps}=s
 s.landmark.set(0,231,-606)
 weights(s)
 plumes(s,[[-142,390,-746],[-651,244,-881],[420,164,-659],[717,182,-995]],0x65443e,109,282,239,.36)
 plumes(s,[[0,35,-504],[-684,14,-421],[306,26,-465],[-1300,81,-742]],0xb4694b,162,57,208,.29)
 if(s.prepared)return
 const random=randomSequence(52731)
 const front=-657
 // A single slit in a deep wall of black glass. The incandescence is
 // strongest at the base, where the shaft passes beneath the apron.
 stone.block(slag,0,-36,-941,767,493,563,576,446,0,-53)
 a.block(0x130f12,0,21,front,196,392,39)
 for(let i=0;i<13;i++){
  const x=i*13-78
  const tone=i%3?0xf1411d:0xf88831
  lamps.face(tone,[x-5,33,front+20],[x+5,33,front+20],[x+5,393,front+20],[x-5,393,front+20],1.7,1.6,.12,.19)
  a.block(iron,x+6,25,front+22,3,366,7)
 }
 for(let i=0;i<21;i++){
  const y=43+i*17
  a.block(slag,0,y,front+24,186,3.8,8)
 }
 a.block(iron,0,394,-681,285,32,237,301,191,0,-13,-13)
 a.block(slag,0,384,-628,202,13,142)
 gallery(s,0,402,-565,25,7,2.1,coal,slag)
 for(const d of [-1,1]){
  for(const sign of [-1,1]){
   const x=d*42+sign*16
   a.rod(ash,[x,15,-597],[x,398,-597],2.42,2.42,7)
  }
  const h=d<0?646:481
  const x=d*184,rake=d<0?-91:40
  stone.block(iron,x,-62,-880,188,h+62,624,113,253,0,rake,-74)
  // Each tower has a steeply raked blade on its outer face. The other
  // side is nearly vertical, framing the bright machinery below.
  for(let i=0;i<4;i++){
   const p=x+d*(114+i*32),height=h-41-i*36
   stone.block(i%2?slag:iron,p,-31,-885,49,height+31,528,24,181,0,rake-d*i*21,-73)
   a.block(i%2?iron:oxide,p,8,-620,22,height-32,26,13,18,0,rake-d*i*21,-246)
  }
  for(let i=0;i<6;i++){
   const u=x+d*(i*29-71),v=x+rake+d*(i*17-38)
   const top=h-14-(i===1?29:i%3*8)
   a.block(i===3?oxide:i%2?iron:slag,u,13,-567,29,top-13,42,16,19,0,v-u,-268)
   a.block(ash,u,21,-545,6,top-24,9,4,8,0,v-u,-282)
   if(i%2)lamps.block(coal,v,top-28,-811,2,17,5)
  }
  const head=x+rake
  a.block(slag,head,h-9,-959,119,21,254,108,223)
  for(let i=0;i<7;i++){
   const u=head+d*(i*14-36),top=h+31+(i%3)*14
   a.block(iron,u,h+12,-954,11,top-h-12,166,6,75,0,-9,4)
   if(i===2||i===6){
    a.rod(slag,[u-8,top,-957],[u-8,top+29,-957],2.4,.62)
    lamps.block(coal,u-8,top+29,-957,2.1,2.7,2.1)
   }
  }
  // Closely spaced red-hot contact shoes line both sides of the shaft.
  a.block(slag,d*90,14,-619,22,386,102)
  for(let i=0;i<18;i++){
   const y=39+i*19
   a.block(oxide,d*88,y,-576,25,12,29,26,22)
   lamps.block(i%5?coal:amber,d*82,y+6,-562,9,2,3)
  }
 }
 stone.block(slag,0,-25,-584,708,58,277,631,216)
 for(let i=0;i<6;i++){
  const y=i*5
  stone.block(i%2?iron:slag,0,y-18,-417-12*i,304-i*12,23,92,293-i*12,86)
 }
 gallery(s,0,21,-463,47,5.3,1.43,coal,iron)
 for(let i=0;i<14;i++){
  const u=-120+i*18.5
  a.block(iron,u,31,-504,11,16,69,7,48)
  lamps.block(coal,u,36,-471,3,1.6,4)
 }
 for(const d of [-1,1]){
  // Different generations of the perimeter step back into the haze.
  for(let i=0;i<8;i++){
   const x=d*(270+i*206),z=-564-i*55-random()*91
   const h=(i===0?153:145+random()*267)*(d<0?1:.87)
   bastion(s,x,z,h,196,d*(17+random()*72))
  }
  const x=263*d
  a.block(slag,x,-14,-503,164,92,115,117,91,0,d*16)
  for(let i=0;i<7;i++){
   const u=x+d*(i*25-74)
   a.block(i%3?iron:oxide,u,-15,-444,21,96-i*6,45,17,23,0,d*17,-16)
  }
  gallery(s,x+16*d,68,-446,13,7.4,2.25,coal,iron)
 }
 for(let i=0;i<48;i++){
  const x=i*79-1837,z=-1510-random()*550
  const h=77+random()**2*393
  stone.block(i%2?iron:slag,x,-44,z,103,h+44,267,37,106,0,-57,-36)
  a.block(iron,x-57,h,z-36,36,32,96,16,31,0,-12,9)
 }
 wreck(s,-417,-321,-1)
 wreck(s,593,-394,1)
 s.shadow(-28,-778,636,466,.82)
}
