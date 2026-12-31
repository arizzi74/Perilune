import * as T from 'three'
import {type P,tau} from './forms'
import {crag,cypress,forest} from './landscape'
import {lighter,skiffs} from './movement'
import {plumes} from './weather'
import {breakers,type Shoal} from './surf'
import {procession} from './procession'
import {gardens} from './parterres'
import type {Site} from './site'

function pennant(s:Site,x:number,y:number,z:number){
 s.alloy.rod(0x584e3f,[x,y,z],[x,y+48,z],.81,.49,9)
 const cloth=new T.PlaneGeometry(33,16,19,6)
 const mesh=new T.Mesh(cloth,new T.MeshStandardMaterial({color:0x37534b,roughness:.71,side:T.DoubleSide}))
 mesh.position.set(x+16.5,y+38,z)
 mesh.name='Signal flag'
 s.group.add(mesh)
 const p=cloth.getAttribute('position') as T.BufferAttribute
 p.setUsage(T.DynamicDrawUsage)
 s.animate.push(time=>{
  for(let i=0;i<p.count;i++){
   const t=i%20/19,v=Math.floor(i/20)/6
   p.setXYZ(i,t*33-16.5-.8*t*Math.sin(5*t-time*3),8-v*16-4*t+.64*t*Math.sin(9*t-time*4),t*(3.74*Math.sin(10*t+.7*v-time*4)+.79*Math.cos(21*t-time*8)))
  }
  p.needsUpdate=true
  cloth.computeVertexNormals()
 })
}

function keep(s:Site,x:number,z:number,y:number,h:number,r:number){
 const a=s.stone,slate=0x5c5754,stone=0x817973
 a.turn(slate,x,y,z,[[-127,r*1.52,.23],[0,r*1.25],[h*.29,r*1.14],[h*.7,r],[h*.84,r*.9],[h*.96,r*.82],[h,r*.78],[h,0]],32,.98,false,0,tau,.62)
 for(let i=0;i<8;i++){
  const t=i*.12+.11
  a.turn(i%4?stone:0x675e58,x,y,z,[[h*t-1,r*(1.28-.44*t),.6],[h*t+1,r*(1.28-.44*t)],[h*t+3.1,r*(1.25-.44*t)]],32,.98,false,0,tau,.62)
 }
 s.alloy.turn(0x252928,x,y+h*.63,z+r*1.024,[[-5,r*.241],[5,r*.223],[5,0]],35,1,true)
 a.turn(0x756d61,x,y+h*.63,z+r*1.04,[[-2,r*.292],[6,r*.254],[6,r*.238],[-3,r*.225]],40,1,true)
 const u=y+h*.63,v=z+r*1.04+7
 s.alloy.turn(0x24343b,x,u,v,[[-3,r*.226],[0,r*.226],[0,0]],38,1,true)
 for(let j=-2;j<=2;j++){
  const p=j*r*.079
  const diameter=2*Math.sqrt((r*.22)**2-p*p)
  s.alloy.block(0x675c49,x+p,u-diameter*.5,v+1,.48,diameter,1.8)
  s.alloy.block(0x675c49,x,u+p,v+1,diameter,.38,1.8)
 }
 s.stone.block(0x978573,x,u-r*.29,v-9,r*.69,3.8,29,r*.71,32)
 for(let i=0;i<8;i++){
  const u=x+r*(i-3.5)*.084
  s.alloy.rod(0x3e382a,[u,y+h*.63-r*.29,v+6],[u,y+h*.63-r*.29+7,v+6],.23)
 }
 s.alloy.block(0x9a8159,x,u-r*.29+7,v+6,r*.67,.38,.38)
 for(let k=0;k<4;k++){
  const side=k%2?-1:1,depth=k>1?-1:1
  a.block(stone,x+side*r*.83,y-23,z+depth*r*.83,r*.32,h*.8,r*.32,r*.19,r*.2,.78,-side*r*.14,-depth*r*.14)
 }
 for(let i=-4;i<=4;i++){
  const d=i*r*.128
  const p=z+r*(.956-.063*Math.abs(i/4)**2)
  s.alloy.block(0x212423,x+d,y+h*.81,p,3.8,h*.079,6,3.4,6,0,0,-r*.054)
  if(i%3===0)s.lamps.block(0xffcc98,x+d,y+h*.83,p+2,1.15,h*.034,1.2)
 }
}

// Tilted shelves of slate, broken at different heights along the sea cliff.
// A shared undulating bedding plane runs through the individual slabs.
function headland(s:Site,x:number,z:number,r:number,d:number,h:number,moss:boolean){
 const b=s.rock
 const count=r>170?45:r>70?25:13
 const top=h-7.5
 const shift=(s.random()-.5)*Math.min(.31,h*.91/r)
 const phase=s.random()*tau
 const stone=s.pick([0x505a5c,0x596165,0x49514d,0x665f55,0x495050])
 const grass=s.pick([0x767749,0x5d6e44,0x696d37,0x74794f,0x556740])
 const edge=Array.from({length:count},(_,i)=>{
  const t=i*tau/count,l=1+.09*Math.sin(t*7+phase)+.12*s.random()
  const u=r*l*Math.sign(Math.cos(t))*Math.abs(Math.cos(t))**.81
  const v=d*l*Math.sign(Math.sin(t))*Math.abs(Math.sin(t))**.81
  return {u,v,cut:h*(.14*Math.sin(t*2+phase)+.048*Math.sin(t*9)+.061*s.random())}
 })
 const points:P[]=[],colors:number[]=[],values:number[]=[]
 const layers=r>170?17:r>70?10:6
 for(let j=0;j<=layers;j++){
  const t=j/layers,k=1-.36*t+.022*Math.sin(t*24+phase)
  for(const {u,v,cut} of edge){
   const b=k*(.97+.052*s.random())
   const y=-15+(top+15+cut+shift*u)*t
   points.push([x-u*b+r*t*.145,y,z+v*b-d*t*.17])
   values.push((.54+.62*s.random())*(.63+t*.44)*(j%3===0?.73:1))
   const shelf=moss&&t>.68+Math.sin(j*.7+u*.049)*.13&&Math.cos(v*.07+phase)>.12
   colors.push(shelf?grass:stone)
  }
  points.push(points[points.length-count]);values.push(values[values.length-count]);colors.push(stone)
 }
 b.surface(points,colors,values,count+1)
 const last=points.length-count-1,center:P=[x+r*.145,top,z-d*.17]
 for(let j=0;j<count;j++){
  const a=points[last+j],q=points[last+j+1]
  const tint=moss&&s.random()>.13?grass:stone
  b.face(tint,a,q,center,undefined,.53,.74,1.12)
  if(moss&&r>78&&s.random()<.39)cypress(s,a[0],a[1]-3,a[2],4+s.random()*9,true)
 }
}

function harbourSpur(s:Site){
 const a=s.stone,slate=0x5e6462,trim=0x8e8d7e,iron=0x313939
 const z=-526
 for(let j=0;j<4;j++){
  const x=126+j*91
  a.turn(slate,x,8,z,[[-21,38],[-21,49],[22,49],[22,38],[-21,38]],24,.93,true,Math.PI*.5,Math.PI)
  a.turn(trim,x,8,z,[[21,44],[23,44],[23,40],[21,40]],24,.93,true,Math.PI*.5,Math.PI)
 }
 for(let j=0;j<=4;j++){
  const x=80.5+j*91
  a.block(slate,x,-14,z,28,69,55,18,44)
  a.block(iron,x,2,z,32,3,56)
  a.block(trim,x,45,z,22,10,49,38,53)
 }
 a.block(iron,265,50,z,413,5,45)
 a.block(trim,265,55,z,426,6,49)
 a.block(slate,265,61,z,419,3,43)
 for(let j=0;j<47;j++){
  const x=61+j*9
  a.block(slate,x,62,z+20,1.43,4,1.6)
  if(j%4===0)s.lamps.block(0xffcc88,x,66,z+20,2,.75,2)
 }
 a.block(iron,266,65,z+20,414,.35,1)
 // A sheltered light and a docking platform at the far end of the pier.
 a.turn(slate,450,0,z,[[-26,37],[17,34],[59,31],[66,29],[69,18],[116,11],[120,17],[123,14],[123,0]],18)
 a.turn(iron,450,0,z,[[122,11],[129,11],[133,0]],21)
 s.lamps.turn(0xffdeb1,450,0,z,[[124,11.3,1.7],[127,11.3,2.4]],21)
 a.block(iron,473,19,z+16,107,3,37)
 for(let j=0;j<7;j++)a.block(slate,439+j*14,-6,z+16,4,25,29)
}

export function caladan(s:Site){
 const a=s.stone
 const reefs:Shoal[]=[]
 s.landmark.set(-189,276,-731)
 for(const side of [-1,1])for(let i=0;i<11;i++){
  const x=side*(1027+s.random()*741),z=-1177-s.random()*1291
  headland(s,x,z,314+s.random()*287,324,213+s.random()*342,i%3!==0)
 }
 for(let k=0;k<13;k++){
  const x=-671+57*k,h=139+29*Math.sin(k*.46)+s.random()*27
  headland(s,x,-814-s.random()*112,211,242,h,true)
 }
 for(let i=0;i<29;i++){
  const x=-722+s.random()*771,h=124-(x+367)*.071+Math.sin(x*.027)*21
  headland(s,x,-641-s.random()*57,85+s.random()*100,106,h,s.random()>.22)
 }
 for(let i=0;i<87;i++){
  const x=-723+s.random()*816,z=-593+s.random()*173
  const r=22+s.random()*29
  headland(s,x,z,r,44,12+s.random()*42,s.random()<.19)
  reefs.push([x+r*.05,z-3,r*.86,37])
 }
 // Fortified galleries by the sea, with projecting piers and signals.
 a.block(0x635d58,-241,36,-748,583,146,209,563,155)
 a.block(0x777166,-214,167,-727,481,34,182,460,164)
 a.block(0x3f4240,-212,201,-731,459,5,157)
 a.block(0xa6a090,-212,206,-731,468,6,163)
 for(let i=0;i<37;i++){
  const x=-433+i*12
  a.block(0x55514b,x,123,-637,7,83,14,7,14,0,0,-10)
  a.block(0x282e2c,x+5,168,-646,4,28,5)
  if(s.random()<.54)s.lamps.block(0xffc886,x+5,188,-643,1,7,1)
  if(i%3===1)cypress(s,x,212,-685,27+s.random()*18)
 }
 for(const [x,z,y,h,r] of [[-366,-796,193,111,66],[-190,-818,177,186,101],[-41,-737,164,101,47],[-482,-659,114,148,74],[44,-774,112,117,43]]){
  keep(s,x,z,y,h,r)
 }
 pennant(s,-190,363,-818)
 harbourSpur(s)
 for(let i=0;i<4;i++)reefs.push([80.5+i*91,-526,15,28])
 reefs.push([450,-526,36,36])
 for(let i=0;i<18;i++){
  const x=-523-s.random()*315,z=-220-s.random()*257,r=85+s.random()*74
  headland(s,x,z,r,106,45+(-x-462)*.39,i%3!==0)
  reefs.push([x,z,r,102])
 }
 const reef=(x:number,z:number,r:number,h:number,color:number)=>{
  crag(s,x,z,r,17,h,color)
  reefs.push([x,z,r*.62,10.5])
 }
 for(let i=0;i<87;i++){
  const x=-721+s.random()*836,z=-525+s.random()*152
  reef(x,z,9+s.random()*19,5+s.random()*16,0x3e4848)
 }
 for(let i=0;i<43;i++){
  const x=-319-s.random()*374
  reef(x,-312+s.random()*413,9+s.random()*19,4+s.random()*17,0x353c3c)
 }
 breakers(s,reefs)
 plumes(s,[[-554,9,-387],[-273,13,-391],[-146,9,-412],[183,4,-433]],0xa9bbc4,101,21,151,.14)
 skiffs(s,2)
}

export function kaitain(s:Site){
 const a=s.stone,marble=0xddd4bc,white=0xe6ddc9,gold=0xc39c56,umber=0x64583c,glass=0x394342
 const x=48,z=-895
 s.landmark.set(x,176,z+169)
 s.shadow(x,z,658,462,.74)
 // Long thin imperial terraces, with colonnades between them and a
 // deep circular canopy. Each upper garden steps back from the lower one.
 for(let i=0;i<4;i++){
  const w=1064-i*124,y=48+i*39,d=483-i*44
  a.block(i===0?umber:glass,x,i?y-31:-25,z,w-39,i?33:77,d-32)
  a.block(marble,x,y,z,w,8,d)
  a.block(white,x,y+8,z,w+14,3,d+9)
  a.block(gold,x,y-1.6,z,w+9,1.6,d+2)
  for(let k=0;k<19;k++){
   for(const sign of [-1,1]){
    const p=x+sign*(101+k*(w*.5-122)/18)
    a.block(white,p,y-31,z+d*.5-7,5.7,30,17,5.7,15)
   }
  }
 }
 a.turn(0xd0b576,x,0,z,[[174,241],[182,257],[213,217],[236,162],[252,79],[252,0]],72,.82)
 for(let i=0;i<44;i++)a.turn(white,x,0,z,[[176,261],[202,234],[237,163],[254,79]],3,.82,false,i*tau/44,.076)
 a.turn(umber,x,0,z,[[250,82],[271,71],[283,63],[283,0]],52)
 a.turn(gold,x,0,z,[[269,79],[272,84],[279,77],[279,68]],56)
 s.alloy.rod(gold,[x,277,z],[x,351,z],3.7,.73,10)
 // Overlapping sun disks and a deep bronze portal.
 a.block(marble,x,21,z+198,254,182,77,238,71)
 a.block(0x53432a,x,22,z+234,144,141,16)
 for(const sign of [-1,1]){
  const cx=x+sign*36
  s.alloy.turn(gold,cx,123,z+258,[[0,52],[9,52],[12,49],[12,44],[2,44]],72,1,true)
  a.block(white,x+sign*121,23,z+257,23,172,46)
  for(let j=0;j<5;j++)a.block(marble,x+sign*(127+j*14),29,z+263,11,146-j*13,21)
 }
 for(let i=0;i<57;i++)a.block(i%7?marble:white,x,7+i*.89,z+437-i*3.1,172-i*.95,1.8,12)
 for(const sign of [-1,1]){
  // Mirror pools lined with cypresses.
  const p=x+sign*223
  a.block(marble,p,-31,-405,236,48,348)
  s.alloy.block(0x406158,p,17,-405,218,.31,327)
  for(let i=0;i<11;i++){
   for(const side of [-1,1])cypress(s,p+side*113,17,-546+i*29,23+s.random()*12)
   if(i%5===0)a.block(white,p,17.1,-557+i*29,228,.6,.81)
  }
  for(let i=0;i<7;i++){
   const b=x+sign*(398+i*36)
   a.block(marble,b,-15,-499,35,51,279,32,271)
   cypress(s,b,36,-451,32+s.random()*12,true)
   cypress(s,b,36,-490,29+s.random()*12,true)
   cypress(s,b,36,-529,26+s.random()*12,true)
  }
  forest(s,sign*660,-363,287,323,179)
  forest(s,sign*661,-955,529,617,282)
 }
 gardens(s,x)
 lighter(s,-398,219,-464,17,2)
 procession(s)
}
