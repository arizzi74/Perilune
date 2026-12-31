import * as T from 'three'
import {Forms,polar,randomSequence,tau,type P,type Section} from './forms'
import type {Site} from './site'
import {plumes} from './weather'

const coal=0x28222c,slate=0x52505c,iron=0x665458,bronze=0xad7553,gold=0xd6ac78
const pearl=0xe7d9c9,wine=0x653341,lamplight=0xffc882,signal=0xff5523

// Keep the one-bar platform independent of any terrain surface. The two
// forward guide lights sit on narrow outriggers below the walking deck.
function flightDeck(s:Site){
 const {alloy,lamps}=s
 alloy.turn(iron,0,0,0,[[-91,14],[-78,42],[-58,75],[-49,84],[-38,86],[-31,78],[-25,89],[-19,96],[-12,110],[-4,110]],72)
 alloy.turn(coal,0,0,0,[[-41,86],[-35,91],[-31,91],[-30,81]],64)
 lamps.turn(0xbde7ef,0,0,0,[[-35,91],[-34,91]],64)
 alloy.turn(slate,0,0,0,[[-115,0],[-114,14],[-97,22],[-86,22],[-77,14]],36)
 for(let i=0;i<36;i++){
  const a=i*tau/36
  alloy.rod(i%3?slate:bronze,polar(a,41,-81),polar(a,109,-10),2.3,1.34)
  if(i%3)continue
  const [u,,v]=polar(a,90,-32)
  alloy.turn(coal,u,0,v,[[-55,0],[-54,5],[-42,12],[-26,11],[-18,9],[-12,0]],14)
  lamps.turn(lamplight,u,0,v,[[-49,8],[-46,9.52]],14)
 }
 for(const sign of [-1,1]){
  const x=sign*139,z=-104
  alloy.turn(coal,x,0,z,[[-39,3],[-25,9],[-12,11],[-7,14],[-3,14],[-1.4,11],[-1.4,0]],24)
  lamps.turn(lamplight,x,0,z,[[-13,11],[-12,12]],20)
  for(const dz of [-5,5]){
   alloy.rod(slate,[sign*55,-42,-59+dz],[x,-12,z+dz],5,2.4)
   alloy.rod(iron,[sign*72,-9,-64+dz],[x,-9,z+dz],3,1.4)
  }
  for(let i=0;i<8;i++){
   const k=i/8
   alloy.rod(bronze,[sign*(72+67*k),-9,-64-40*k],
    [sign*(66+76*k),-38+30*k,-66-40*k],1.3,1.4)
  }
 }
}

function tether(s:Site,a:P,b:P,sag:number,gauge:number){
 let p=a
 const n=14
 for(let i=1;i<=n;i++){
  const t=i/n
  const q:P=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-4*sag*t*(1-t),a[2]+(b[2]-a[2])*t]
  s.alloy.rod(coal,p,q,gauge,gauge,4)
  if(i%3===0)s.lamps.rod(lamplight,q,[q[0],q[1]-3,q[2]],gauge*1.6,gauge*1.6,4)
  p=q
 }
}

type Anchorage={x:number,y:number,z:number,r:number,cloth:number}
const flagship={x:-76,y:117,z:-970,r:263,cloth:pearl}
const west={x:-552,y:124,z:-595,r:135,cloth:0xc9977c}
const east={x:487,y:76,z:-525,r:119,cloth:0xe6c5a6}
const horizon:Anchorage[]=[
 {x:-1432,y:84,z:-1290,r:153,cloth:0xa58886},
 {x:1429,y:164,z:-1434,r:138,cloth:0xdfbdb6},
 {x:-1116,y:348,z:25,r:99,cloth:0xc58064},
 {x:1095,y:61,z:236,r:123,cloth:0xc59c94}
]

// A superpressure envelope is inflated between meridional tendons.
// The gores narrow toward the two collars and billow out in the middle.
// The largest ship carries two rings of walkways at the broadest section.
function canopy(s:Site,c:Anchorage,level:number){
 const {x,y,z,r,cloth}=c
 const random=randomSequence(922+z)
 const lobes=level===2?24:level===1?16:12
 const width=level===2?7:level===1?4:3
 const n=lobes*width,m=level===2?34:level===1?20:11
 const profile=(a:number,t:number,extra=0):P=>{
  const v=t*Math.PI,k=Math.sin(v),u=Math.cos(v)
  const flare=Math.pow(k,c===west?1.19:c===east?.67:.83)*(1-(c===west?.34:c===east?-.15:.138)*u)
  const band=1-.036*Math.cos(a*lobes)+.003*Math.cos(2*a*lobes)
  const rad=r*((.112+.89*flare)*band+extra)
  return polar(a,rad,y+r*(1.18-.92*u+(c===west?.17:c===east?-.155:0)*k*k),x,z)
 }
 const points:P[]=[],tones:number[]=[],values:number[]=[]
 const dyes=Array.from({length:lobes},()=>.89+random()*.2)
 for(let j=0;j<=m;j++){
  const t=j/m,edge=Math.min(t,1-t)
  for(let i=0;i<=n;i++){
   const a=tau*(i%n)/n,index=Math.floor(i/width)%lobes
   const lap=i%width===0,stripe=index%6===0
   points.push(profile(a,t))
   const shade=edge<.11?bronze:edge<.18||stripe&&edge<.24?wine:cloth
   tones.push(lap?bronze:shade)
   const light=(.55+.58*t)*dyes[index]
   values.push(light*(lap?.54:1)*(.928+.12*random()))
  }
 }
 s.alloy.surface(points,tones,values,n+1,false,true)
 const {alloy,lamps}=s
 const turn=(color:number,section:Section[],count=36)=>{
  alloy.turn(color,x,y,z,section.map(([h,u,k])=>[h*r,u*r,k]),count)
 }
 turn(bronze,[[.23,.09],[.254,.147],[.271,.16],[.284,0]],lobes*2)
 turn(iron,[[2.05,.11],[2.08,.21],[2.12,.16],[2.13,0]],lobes*2)
 if(!level)return
 // Steel straps and smaller catenaries meet the radial spars at the
 // suspended harbour. Alternating braces leave clear docking portals.
 for(let i=0;i<lobes;i++){
  const a=i*tau/lobes
  const foot=polar(a,.65*r,y+.066*r,x,z)
  let p=profile(a,.04,.007)
  const count=level===2?24:13
  for(let j=1;j<=count;j++){
   const q=profile(a,.04+.9*j/count,.007)
   alloy.rod(i%3===0?gold:iron,p,q,r*.0052,r*.0052,4)
   p=q
  }
  const neck=profile(a,.224,.005)
  alloy.rod(iron,foot,neck,r*.012,r*.008,5)
  if(i%2===0)alloy.rod(iron,foot,profile(a+tau/lobes,.223),r*.006,r*.004,4)
  const bend=profile(a,.425,.006)
  alloy.rod(coal,foot,bend,r*.004,r*.0035,4)
  const lamp=polar(a,.73*r,y+.12*r,x,z)
  alloy.rod(iron,polar(a,.73*r,y-.01*r,x,z),lamp,r*.005)
  lamps.rod(signal,lamp,[lamp[0],lamp[1]+r*.021,lamp[2]],r*.004,r*.004,4)
 }
 turn(coal,[[2.119,.12],[2.16,.116],[2.17,.085],[2.17,0]])
 turn(iron,[[2.16,.02],[2.27,.011],[2.35,.003]],16)
 lamps.turn(signal,x,y+2.35*r,z,[[0,1.33,2],[3,1,3],[3,0]],7)
 if(level<2)return
 // Walkways follow the slightly scalloped surface rather than slicing
 // into it. Supports repeat at the same pitch as the seams of the bag.
 for(const t of [.45,.53]){
  for(let i=0;i<n;i++){
   const a=i*tau/n,b=(i+1)*tau/n
   const p=profile(a,t,.008),q=profile(b,t,.008)
   const u=profile(a,t,.029),v=profile(b,t,.029)
   alloy.face(bronze,u,v,q,p)
   alloy.face(iron,p,q,v,u)
   const hi:P=[v[0],v[1]+3.7,v[2]],lo:P=[u[0],u[1]+3.7,u[2]]
   alloy.face(iron,u,v,hi,lo)
   if(i%width===0)lamps.face(lamplight,lo,hi,[hi[0],hi[1]+.94,hi[2]],[lo[0],lo[1]+.94,lo[2]])
   if(t===.45){
    const upper=profile(a,.53,.029)
    if(i%width===0){
     alloy.rod(coal,u,upper,3,2)
     alloy.rod(gold,p,profile(a,.53,.015),1)
    }
    if(i%width===2){
     const lower=profile(a,.46,.026),top=profile(a,.471,.026)
     alloy.block(coal,lower[0],lower[1],lower[2],13,6.1,8,11,7,a,top[0]-lower[0],top[2]-lower[2])
     const light=profile(a,.47,.048)
     lamps.block(lamplight,light[0],light[1],light[2],6,.89,2,6,2,a)
    }
   }
  }
 }
}

// The gondola is a compact city. Horizontal courses hold residential
// galleries, the outboard docks and a dark skirt of dehumidifier fins.
function harbour(s:Site,c:Anchorage,level:number){
 const {x,y,z,r}=c
 const {alloy,stone,lamps}=s
 const count=level===2?72:level===1?40:19
 const turn=(material:Forms,color:number,section:Section[])=>{
  material.turn(color,x,y,z,section.map(([h,u,k])=>[h*r,u*r,k]),count)
 }
 turn(alloy,slate,[[-1.01,0],[-.93,.11],[-.59,.18],[-.46,.44],[-.2,.51],[-.07,.72],[0,.77],[.034,.68],[.07,.59],[.11,.26],[.32,.08],[.34,0]])
 turn(alloy,bronze,[[-.067,.728],[-.048,.76],[-.016,.776],[0,.762]])
 turn(lamps,lamplight,[[-.05,.765],[-.038,.774]])
 if(!level)return
 turn(stone,coal,[[-.56,.331],[-.48,.442],[-.46,.46],[-.418,.456],[-.412,.36]])
 turn(alloy,iron,[[-.77,.165],[-.73,.23],[-.68,.22],[-.64,.144]])
 turn(alloy,coal,[[.024,.67],[.069,.681],[.078,.612],[.08,.54]])
 turn(alloy,bronze,[[.054,.675],[.062,.69],[.07,.674]])
 turn(lamps,signal,[[-.684,.22],[-.673,.213]])
 const n=level===2?48:24
 for(let i=0;i<n;i++){
  const a=i*tau/n
  const [u,,v]=polar(a,r*.622,0,x,z)
  const deck=y+r*.074,h=r*(.042+.091*((i*17)%11)/10)
  alloy.block(i%2?iron:slate,u,deck,v,r*.071,h,r*.089,r*.064,r*.084,a)
  alloy.block(coal,u,deck+h,v,r*.067,r*.009,r*.091,undefined,undefined,a)
  if(i%3===0)alloy.rod(bronze,polar(a,r*.14,y-r*.62,x,z),polar(a,r*.73,y-r*.053,x,z),r*.019,r*.007)
  if(level===2){
   const [q,,w]=polar(a,r*.477,0,x,z)
   const h=r*(.136+.095*((i*11)%7)/6)
   stone.block(slate,q,y+r*.078,w,r*.059,h,r*.091,r*.042,r*.07,a)
   alloy.block(iron,q,y+r*.078+h,w,r*.046,r*.018,r*.08,undefined,undefined,a)
   const [b,,d]=polar(a,r*.667,0,x,z)
   lamps.block(i%4?lamplight:0x9bdbee,b,deck+1,d,r*.032,1.16,r*.004,undefined,undefined,a)
   for(let j=0;j<3;j++){
    const [u,,v]=polar(a,r*.53,0,x,z)
    const e=y+r*.078+h*(.18+.26*j)
    alloy.block(coal,u,e,v,9.3,1.52,4,undefined,undefined,a)
    if((i*3+j)%7>1)lamps.block(j===2?0xa5ccdb:lamplight,u,e,v,6.72,.92,6,undefined,undefined,a)
   }
  }
 }
 // Recessed windows are lit in clusters along the outside galleries.
 for(const [h,u] of [[-.31,.491],[-.36,.476],[-.431,.46],[.036,.685]]){
  const n=level===2?177:77
  for(let i=0;i<n;i++){
   if((i*37+Math.round(h*100))%19>12)continue
   const a=i*tau/n,b=a+.66*tau/n,w=r*(h>0?.006:.008)
   const p=polar(a,r*u,y+h*r,x,z),q=polar(b,r*u,y+h*r,x,z)
   lamps.face(i%4?lamplight:0xe9f9ff,p,q,[q[0],q[1]+w,q[2]],[p[0],p[1]+w,p[2]])
  }
 }
}

// Smaller unmanned stations sample winds at two heights. Their flattened
// cells and long hanging instrument trains stand out against the storm.
function sonde(s:Site,x:number,y:number,z:number,r:number){
 const {alloy,lamps}=s
 const top=y+1.94*r,bottom=y-2.37*r
 alloy.rod(iron,[x,bottom,z],[x,top,z],.05*r,.029*r,7)
 for(let i=0;i<2;i++){
  const h=y+i*1.12*r,w=i===0?r:r*.71
  const ring=(color:number,a:number,b:number)=>{
   alloy.turn(color,x,h,z,[[-.073*w,0],[-.32*w,.53*w],[-.23*w,.81*w],[-.12*w,.95*w],
    [0,w],[.16*w,.93*w],[.35*w,.7*w],[.48*w,.35*w],[.48*w,0]],4,1,false,a,b)
  }
  for(let j=0;j<10;j++)ring(j%2?bronze:pearl,j*tau/10,tau/10)
  alloy.turn(coal,x,h,z,[[-.082*w,w],[0,1.034*w],[.035*w,w]],33)
  lamps.turn(lamplight,x,h,z,[[-.058*w,1.024*w],[-.038*w,1.033*w]],28)
  for(let j=0;j<8;j++)alloy.rod(coal,polar(j*tau/8,w,h,x,z),[x,h-r*.92,z],.013*r,.009*r,4)
 }
 alloy.turn(slate,x,bottom,z,[[0,0],[.26*r,r*.18],[.57*r,r*.28],[.84*r,.092*r],[.89*r,0]],16)
 lamps.turn(signal,x,top,z,[[0,r*.033],[r*.06,r*.038],[r*.068,0]],8)
}

type Mast={x:number,z:number,h:number,sign:number}
const masts:Mast[]=[
 {x:-327,z:-317,h:161,sign:-1},
 {x:326,z:-282,h:124,sign:1},
 {x:697,z:441,h:240,sign:1}
]

function station(s:Site,m:Mast){
 const {x,z,h,sign}=m,{alloy,lamps}=s
 const y=h-61
 if(!s.prepared){
  alloy.turn(slate,x,0,z,[[-119,0],[-94,9],[-52,11],[-12,26],[4,32],[17,28],[22,14],[y-24,8],[y-4,9],[y,32],[y+7,34],[y+9,0]],28)
  alloy.turn(iron,x,0,z,[[-31,18],[-18,38],[-9,40],[-7,39],[3,28]],28)
  alloy.turn(bronze,x,0,z,[[y+8,19],[y+21,13],[y+23,4],[h,2.1],[h,0]],16)
  lamps.turn(lamplight,x,0,z,[[y+3,34],[y+4,35],[y+5,35]],28)
  lamps.turn(signal,x,0,z,[[-13,39],[-11,41]],28)
  for(let i=0;i<8;i++){
   const a=i*tau/8
   const p=polar(a,29,4,x,z),q=polar(a,32,y+4,x,z)
   const neck=polar(a,14,y*.51,x,z)
   alloy.rod(bronze,p,neck,2.6,1.3)
   alloy.rod(iron,neck,q,1.3,1.8)
   alloy.rod(iron,p,polar(a,10,-79,x,z),2,1.7)
   alloy.rod(iron,q,polar(a,6,h-27,x,z),1.2,.73)
   lamps.rod(signal,neck,[neck[0],neck[1]+4,neck[2]],1.54)
  }
  if(z<0){
   const host=sign===1?east:west
   for(const side of [-1,1]){
    tether(s,[x+side*25,y+4,z],[host.x+side*29,host.y,host.z],37,1.2)
    tether(s,[x+side*13,1,z],[sign*139,-8,-104+side*5],28,.89)
   }
  }
 }
 const rotor=new Forms()
 for(let i=0;i<5;i++){
  const a=i*tau/5
  rotor.rod(bronze,[0,0,0],polar(a,29,0),1.3,1)
  for(let j=0;j<7;j++){
   const p=polar(a+.85*j/7,29,0),q=polar(a+.85*(j+1)/7,29,0)
   const u=polar(a+.4+.85*j/7,32,14),v=polar(a+.4+.85*(j+1)/7,32,14)
   rotor.face(i%2?bronze:slate,p,q,v,u)
   rotor.face(iron,p,u,v,q)
  }
 }
 rotor.turn(iron,0,0,0,[[-4,3],[6,3],[8,0]],12)
 const moving=s.mount(rotor,s.materials.alloy,'Cyclone vane',s.group,13)
 moving.position.set(x,h-25,z)
 s.animate.push(time=>{moving.rotation.y=s.reduced?.matches?0:time*1.41+x})
}

// Spanwise battens bow under pressure, curving two layers of taut sail
// into an arched foil. The four lower bridles meet at the line swivel.
function glider(){
 const cloth=new Forms(),lights=new Forms()
 for(const sign of [-1,1]){
  const panel=(t:number,u:number):P=>{
   const arc=Math.sin(t*Math.PI)
   return [sign*(t*61+1.6),28+12*arc-16*t*t-4*u+Math.sin(7*Math.PI*t)*1.6,
    15-49*t*t-u*(35+18*arc-26*t)]
  }
  for(let i=0;i<28;i++){
   const t=i/28,v=(i+1)/28
   for(let j=0;j<6;j++){
    const u=j/6,q=(j+1)/6
    const a=panel(t,u),b=panel(v,u),c=panel(v,q),d=panel(t,q)
    const dye=j===0?gold:i>24||i<3?wine:j===5?bronze:pearl
    cloth.face(dye,a,b,c,d)
    cloth.face(dye,a,d,c,b,.7)
   }
   cloth.rod(iron,panel(t,0),panel(v,0),.67)
   if(i%4===0){
    cloth.rod(iron,panel(t,0),panel(t,1),.57)
    for(const k of [.1,.8])cloth.rod(coal,[0,0,-6],panel(t,k),.136)
   }
  }
  const tip=panel(1,0)
  lights.rod(sign===1?0x99dbf3:signal,tip,panel(.965,0),1.11)
  cloth.rod(iron,panel(0,0),panel(0,1),1.87)
 }
 cloth.block(coal,0,-3,-5,9,6,12,11,19)
 cloth.block(bronze,0,3,-4,8,2,14,7,9)
 lights.block(lamplight,0,.5,4,8,.6,1)
 return {cloth,lights}
}

function stormKite(s:Site,m:Mast){
 const {x,z,h,sign}=m
 const {cloth,lights}=glider()
 const gliderMesh=new T.Group()
 s.group.add(gliderMesh)
 s.mount(cloth,s.materials.alloy,'Storm kite',gliderMesh,17)
 s.mount(lights,s.materials.lamps,'Wing lights',gliderMesh)
 const rig=new Forms()
 rig.rod(iron,[0,0,0],[0,1,0],.46,.32,5)
 const cable=s.mount(rig,s.materials.alloy,'Kite mooring',s.group)
 cable.position.set(x,h,z)
 const lift=new T.Vector3(),up=new T.Vector3(0,1,0)
 s.animate.push((time,eye,low)=>{
  const t=(s.reduced?.matches?0:time)+x*.05
  const visible=!low||z<0||eye.z>330
  gliderMesh.visible=cable.visible=visible
  const sweep=.42*Math.sin(t*.28)+.11*Math.sin(t*.63)
  const elevation=.71+.091*Math.sin(t*.45)
  const a=sign*.65+sweep
  // The tether stays the same length even as the kite changes elevation.
  lift.set(Math.sin(a)*Math.cos(elevation),Math.sin(elevation),Math.cos(a)*Math.cos(elevation))
  cable.quaternion.setFromUnitVectors(up,lift)
  cable.scale.y=174
  gliderMesh.rotation.set(.16+.13*Math.cos(t*.45),a*.68,-.68*sweep,'YXZ')
  gliderMesh.position.set(0,0,6).applyQuaternion(gliderMesh.quaternion)
   .add(cable.position).addScaledVector(lift,174)
 })
}

// A conservative envelope for the line, rotor and both wingtips. The
// height atlas already protects the stationary parts of each station.
export function kiteClearance(x:number,z:number){
 let ceiling=-Infinity
 for(const m of masts){
  const u=(x-m.x)*m.sign,v=z-m.z
  if(u>=-69&&u<=211&&v>=-35&&v<224)ceiling=Math.max(ceiling,m.h+198)
 }
 return ceiling
}

export function ven(s:Site){
 s.landmark.set(flagship.x,426,flagship.z)
 if(!s.prepared){
  flightDeck(s)
  for(const c of [flagship,west,east,...horizon]){
   const level=c===flagship?2:c===west||c===east?1:0
   canopy(s,c,level)
   harbour(s,c,level)
  }
  sonde(s,-657,281,-1820,78)
  sonde(s,471,337,-1592,96)
  sonde(s,713,219,-1862,52)
  for(const c of [west,east]){
   for(const dz of [-39,39]){
    tether(s,[flagship.x,flagship.y,flagship.z+dz],[c.x,c.y,c.z+dz],61,1.32)
   }
  }
 }
 for(const m of masts){
  station(s,m)
  stormKite(s,m)
 }
 plumes(s,[[-1161,-12,-885],[-575,-34,-622],[30,-55,-838],[481,-55,-624]],0xe9b8cb,287,125,433,.21)
 plumes(s,[[-476,-42,-312],[207,-37,-202]],0xf8d4e5,121,59,236,.17)
}
