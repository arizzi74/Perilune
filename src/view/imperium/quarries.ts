import * as T from 'three'
import {Forms,polar,randomSequence,tau,type P} from './forms'
import {crag,forest} from './landscape'
import {lighter,skiffs} from './movement'
import {plumes} from './weather'
import type {Site} from './site'

const brass=0xb38957,iron=0x323234,bronze=0x6a493c,fire=0xff9638
const jade=0x156557,stem=0x826149

// Transport a section along the cambium, keeping the same ridges on
// successive rings. A radius at each knot controls the taper of the wood.
type Knot=readonly [number,number,number,number]
function bough(s:Site,path:Knot[],tint:number,sides=12,steps=14){
 const curve=new T.CatmullRomCurve3(path.map(([x,y,z])=>new T.Vector3(x,y,z)))
 const {normals,binormals}=curve.computeFrenetFrames(steps,false)
 const points:P[]=[],colors:number[]=[],values:number[]=[]
 const center=new T.Vector3(),p=new T.Vector3()
 for(let j=0;j<=steps;j++){
  const t=j/steps,v=t*(path.length-1)
  const k=Math.min(path.length-2,Math.floor(v))
  const r=T.MathUtils.lerp(path[k][3],path[k+1][3],v-k)
  curve.getPoint(t,center)
  for(let i=0;i<=sides;i++){
   const a=tau*i/sides+t*1.1
   const ridge=.12*Math.sin(a*7-t*7.7)+.09*Math.cos(a*4+t*.6)+.05*Math.sin(13*a+t*7)
   p.copy(center).addScaledVector(normals[j],r*(1+ridge)*Math.cos(a))
    .addScaledVector(binormals[j],r*(1+ridge)*Math.sin(a))
   points.push([p.x,p.y,p.z])
   colors.push(tint)
   values.push((.69+.66*t)*(1+ridge*2.35))
  }
 }
 s.rock.surface(points,colors,values,sides+1,false,true)
 // A trimmed crown remains visible from the descending approach.
 if(path[path.length-1][3]>4){
  const end=points.length-sides-1
  for(let i=end;i<end+sides;i++){
   s.rock.face(tint,points[i],points[i+1],[center.x,center.y,center.z],undefined,.92,.97,.61)
  }
 }
}

function fogwood(s:Site){
 const random=randomSequence(49713)
 const {stone,alloy,lamps}=s
 // Four fingers and the curling thumb are cultivated out of the same
 // knotted wrist. The outer roots cradle a series of low gallery roofs.
 bough(s,[[0,-46,-756,163],[-28,99,-780,91],[4,194,-792,114],[-8,274,-789,146],[-12,327,-808,84]],stem,36,26)
 const fingers:Knot[][]=[
  [[-12,133,-732,63],[-87,209,-676,60],[-196,234,-628,53],[-248,312,-596,39],[-217,382,-566,22],[-182,393,-578,5]],
  [[-69,208,-779,73],[-152,329,-785,50],[-192,460,-768,39],[-178,542,-719,29],[-151,570,-692,9]],
  [[-43,206,-814,89],[-49,333,-840,54],[-51,469,-855,46],[-39,576,-817,31],[-20,645,-757,7]],
  [[31,174,-799,79],[48,341,-836,57],[84,452,-833,39],[111,527,-808,32],[97,574,-755,9]],
  [[62,151,-731,55],[90,252,-784,67],[184,337,-782,46],[232,427,-738,32],[225,493,-696,7]]
 ]
 for(const [j,path] of fingers.entries()){
  bough(s,path,j%2?0x926f48:0x937961,24,24)
  for(let i=0;i<8;i++){
   const a=i*tau/8
   const tendril:Knot[]=path.map(([x,y,z,r],k)=>{
    const t=a+k*.39
    return [x+Math.sin(t)*r*.92,y,z+Math.cos(t)*r*.92,r*(i%3?.14:.24)]
   })
   bough(s,tendril,i%2?0x9c835c:0x786044,6,13)
  }
  const [x,y,z]=path[path.length-1]
  for(let i=0;i<13;i++){
   const a=i*2.39,dist=(22+random()*74)*(j===0?.73:1),up=33+random()*72
   const prev=path[path.length-2]
   const tip=polar(a,dist,y+up*.84,x,z)
   const branch=polar(a,dist*.63,y+up*.35,x,z)
   bough(s,[[prev[0],prev[1],prev[2],13],[x,y,z,8],[...branch,4.1],[...tip,.83]],stem,5,7)
   const leaf=s.pick([0x5a9875,0x90a45a,0x65894c,0x4e8c67,0x62935e,0xb5a25e])
   for(let k=0;k<59;k++){
    const r=Math.sqrt(random()),t=random()*tau,b=t+.46*(random()-.5)
    const [u,h,v]=polar(t,r*(j?44:36),tip[1]-29*r*r+27*random(),tip[0],tip[2])
    const d=9+random()*12,dx=d*Math.cos(b),dz=d*Math.sin(b)
    const reach=12+random()*23,w=reach*Math.sin(t),q=reach*Math.cos(t)
    const h1=h+3+random()*13
    s.trees.surface([[u-dx,h-11,v+dz],[u+dx,h-11,v-dz],[u-dx+w,h1,v+dz+q],[u+dx+w,h1,v-dz+q]],
     [leaf,leaf,leaf,leaf],[.42,.51,1.93,2.18],2,true)
   }
   if(i%3===0)for(let k=0;k<6;k++){
    const u=tip[0]+k*2.5,v=tip[2]+random()*15,h=tip[1]
    const end=h-59-random()*130
    s.rock.rod(0x50764c,[u,h,v],[u+2,end,v+7],.78,.18,4)
    if(k%2===0)lamps.rod(0xf6c059,[u+2,end,v+7],[u+2,end-3,v+7],.96,.29)
   }
  }
 }
 for(let i=0;i<24;i++){
  const a=i*tau/24,r=277+random()*171
  const base=polar(a,r,-49,0,-756)
  const knee=polar(a-.28,r*.56,49+random()*62,0,-756)
  const elbow=polar(a-.27,132,169+random()*47,0,-756)
  const upper=polar(a+.36,82,288,0,-786)
  bough(s,[[...base,38],[...knee,26],[...elbow,35],[...upper,18]],i%2?0x786045:0x9b8064,10,14)
  const t=a+.033,q=polar(t,r+26,-13,0,-756)
  bough(s,[[...q,14],[...knee,7],[...elbow,5]],0x907451,5,6)
  bough(s,[[...polar(a-.28,r*.92,-23,0,-756),11],[...knee,9],[...elbow,4]],0x55452f,6,9)
 }
 s.shadow(0,-756,425,355,.85)
 // The gallery is open toward the apron to frame the more distant roots.
 for(const side of [-1,1]){
  const cx=side*390
  stone.turn(0xb49871,cx,0,-473,[[-24,116],[31,93],[37,115],[45,114],[46,0]],42,.84)
  alloy.turn(bronze,cx,0,-473,[[46,89],[61,83],[71,116],[72,113],[74,0]],40,.8)
  for(let j=0;j<20;j++){
   const t=(j-10)*.145
   const [x,,z]=polar(t,91,0,cx,-473)
   alloy.block(brass,x,46,.8*z-94.6,2.7,23,4,2.2,3,t)
   lamps.block(0xffc482,x+4,59,.8*z-94.6,3,.8,2,3,2,t,0,0,2)
  }
  for(let i=0;i<8;i++){
   const x=side*(486+103*i)
   crag(s,x,-758-200*random(),86+58*random(),217,191+random()*334,0x4c5f5a,0x638d54)
  }
  forest(s,side*668,-337,271,345,295)
  forest(s,side*390,-1014,550,350,239)
  forest(s,side*1037,-193,315,515,204)
  forest(s,side*190,-426,198,142,123)
 }
 for(let j=-5;j<=5;j++){
  crag(s,j*154,-1371-200*random(),127,188,302+random()*289,0x454451,0x628867)
 }
}

// A slowly turning seed in the palm of the living sculpture.
export function ecaz(s:Site){
 s.landmark.set(0,248,-763)
 if(!s.prepared)fogwood(s)
 const seed=new Forms(),glow=new Forms()
 for(let i=0;i<9;i++){
  const a=i*tau/9
  seed.turn(i%2?brass:0x835639,0,0,0,[[-42,2],[-24,22],[6,33],[24,22],[49,1]],5,1,false,a,.58)
 }
 glow.turn(0xffa849,0,0,0,[[-39,0,2],[-23,21,2.5],[5,30,3],[23,21,2.5],[45,0,2]],32)
 const group=new T.Group()
 s.mount(seed,s.materials.alloy,'Fogwood seed',group,16)
 s.mount(glow,s.materials.lamps,'Inner scales',group)
 s.group.add(group)
 s.animate.push(time=>{
  const t=s.reduced?.matches?0:time
  group.position.set(-11,342+9*Math.sin(t*.3),-575)
  group.rotation.set(.16,t*.19,.11)
 })
 plumes(s,[[-816,39,-715],[-486,34,-605],[266,26,-540],[682,29,-601]],0x9fcbc2,255,86,359,.28)
 plumes(s,[[-443,12,-297],[46,9,-262]],0xc9decc,151,35,327,.19)
 skiffs(s,2)
}

// A continuous cut rises around three sides of the valley. The quarry
// follows level haul roads. The caldera keeps the folds of the lava beds.
function terraces(s:Site,caldera:boolean){
 const random=randomSequence(caldera?27543:65877),n=238
 const points:P[]=[],colors:number[]=[],values:number[]=[]
 const beds=caldera?8:7
 const wall=caldera?[0x423742,0x522f32,0x664945,0x553e3f]:[0x64675b,0x80766a,0x625e54,0x8e8369]
 const fault=Array.from({length:n+1},(_,i)=>{
  const a=Math.PI+(i/n-.5)*4.37
  const ridge=Math.sin(a*7)+.52*Math.cos(21*a-.3)+.21*Math.cos(51*a+.71)
  const cut=(caldera?82:36)*ridge+46*Math.cos(a*4)+13*random()
  const uplift=(caldera?112:43)*(ridge+.19*random())+35*Math.sin(a*6)
  const taper=T.MathUtils.smoothstep(Math.min(i,n-i),0,17)
  return {a,cut,uplift,taper}
 })
 const rows=caldera?[[0,0,.68],[.45,.29,1],[.85,.46,1.14],[1,.85,1.06]]:
  [[0,0,.58],[.72,.14,.87],[1,.21,1.22],[1,.29,1.14],[1,.97,.74]]
 for(let j=0;j<beds;j++){
  const base=wall[j%4]
  for(const [w,r,albedo] of rows){
   const t=(j+w)/beds
   for(const {a,cut,uplift,taper} of fault){
    const y=-52+t*taper*((caldera?560:372)+uplift)+(caldera?18:3)*random()
    const rad=843+cut+(j+r)*(caldera?72:113)+(caldera?32:8)*random()
    points.push(polar(a,rad,y,0,-353))
    colors.push(base)
    values.push((.52+random()*.45)*albedo*(.46+.76*t))
   }
  }
 }
 // The far shoulder turns down into the surrounding mountain terrain.
 for(const {a,cut} of fault){
  points.push(polar(a,1860+cut,-76,0,-353))
  colors.push(wall[0]);values.push(.46)
 }
 s.rock.surface(points,colors,values,n+1,false,true)
}

const greens=[0x2d5949,0x61b598,0x35846e,0x5baf92,0x4ea485,0x44796c]

// Hexagonal quartz terminated by alternating long and short rhombs.
// Preserve the same prism edges from root to point so that bands and
// acicular inclusions follow the inclination of each individual crystal.
function quartz(s:Site,base:P,h:number,r:number,lean:number,azimuth:number,roll:number){
 const [x,y,z]=base
 const dir=Math.sin(azimuth),cross=Math.cos(azimuth)
 const sin=Math.sin(lean),cos=Math.cos(lean)
 const point=(angle:number,t:number,w:number):P=>{
  const u=Math.sin(angle)*r*w,v=Math.cos(angle)*r*w
  const run=t*h*sin+v*cos
  return [x+dir*run+cross*u,y+t*h*cos-v*sin,z+cross*run-dir*u]
 }
 const tip=point(0,1,0)
 const detailed=h>166
 const random=randomSequence((x*1065+h*8629)|0)
 const profile=detailed?[0,.14,.34,.357,.36,.53,.74,1]:[0,.58,1]
 for(let i=0;i<6;i++){
  const a=roll+i*tau/6,b=a+tau/6
  const left=(i%2?.81:.72),right=i%2?.72:.81
  const swatch=greens[i],boost=.74+.6*Math.sin(a*.5)**2
  let p=point(a,0,1),q=point(b,0,1),value=.088
  for(let j=1;j<profile.length;j++){
   const t=profile[j],u=point(a,t*left,1),v=point(b,t*right,1)
   const light=(.24+1.66*t)*(j===3?1.38:1)*boost
   s.alloy.face(swatch,p,q,v,u,value*.86,value,light,light*.86)
   p=u;q=v;value=light
  }
  s.alloy.face(i%2?0x95ecc8:0x67bfa5,p,q,tip,undefined,value*.64,value*.85,2.1)
  if(!detailed)continue
  const bottom=point(a,.18,1.002)
  s.lamps.face(0x84f9cb,bottom,p,point(a+.023,left,1.005),point(a+.023,.18,1.006),.008,.78,.85,.008)
  s.lamps.face(0xd7ffeb,p,tip,point(a+.022,left,1.005),undefined,.21,1.45,.32)
  for(let j=0;j<7;j++){
   const t=.112+.074*j+.04*Math.cos(a*13+j*.73)
   const l=point(a,t*left,1.005),u=point(b,t*right,1.005)
   s.shade.face(0x9fe5ce,l,u,point(b,(t+.004)*right,1.005),point(a,(t+.009)*left,1.005),
    1,1,1,1,[.19,.01,.04,.22])
  }
  // Trapped minerals fan out in fine, almost parallel sheets from a
  // common fault line. Interpolate directly on the flat prism face.
  const inside=(u:number,t:number):P=>{
   const l=point(a,t,1.003),v=point(b,t,1.003)
   return [l[0]+u*(v[0]-l[0]),l[1]+u*(v[1]-l[1]),l[2]+u*(v[2]-l[2])]
  }
  const slope=(random()-.5)*.49
  for(let m=0;m<3;m++){
   const origin=.22+random()*.35
   for(let j=0;j<9;j++){
    const u=random()*.48,v=u+random()*(1-u),t=origin+.056*random()
    const k=j===0?.077:.003+random()*.011
    const t0=t+slope*(u-.5),t1=t+slope*(v-.5)
    const tint=j%4?0x9fe5ce:0x061815
    s.shade.face(tint,inside(u,t0),inside(v,t1),inside(v,t1+k),inside(u,t0+k*.3),1,1,1,1,[.012,.086,.005,.14])
   }
  }
 }
}

function crownQuarry(s:Site){
 const random=randomSequence(1539)
 const {stone,alloy,lamps}=s
 terraces(s,false)
 quartz(s,[-72,-66,-788],661,128,.153,-1.23,.2)
 quartz(s,[31,-42,-762],443,87,.43,1.31,-.23)
 quartz(s,[-241,-76,-778],448,78,.58,-1.19,.16)
 quartz(s,[24,-53,-958],526,119,.21,2.69,.67)
 for(let j=0;j<5;j++){
  const x=[-118,-163,-666,676,583][j],z=[-891,-731,-784,-694,-267][j],hero=j<2
  const span=hero?223:109
  for(let i=0;i<17;i++){
   const a=i*2.39+j,r=span*(.17+.8*random())
   const base=polar(a,r,-23,x,z)
   const h=(hero?306:207)*(.41+.71*random())*(1.17-.52*r/span)
   quartz(s,base,h,h*(.12+random()*.17),.79*r/span,a,random())
  }
  for(let i=0;i<7;i++){
   const [u,,v]=polar(i*tau/7,span*.7,0,x,z)
   crag(s,u,v,span*.52,span*.41,34+random()*54,0x595751,j%2?0x5d9275:jade)
  }
  for(let i=0;i<68;i++){
   const a=random()*tau
   const [u,,v]=polar(a,span*(.96+random()*.46),0,x,z)
   const y=s.ground(u,v),r=2+random()**3*22
   s.rock.turn(i%4?0x5e6256:0x446353,u,y,v,[[-r,1.4*r,.45],[.22*r,r],[.67*r,.4*r],[.76*r,0]],5,1.47,false,a)
  }
  s.shadow(x,z,span*1.48,span*1.23,.83)
 }
 // Main boom ends in a thick bearing behind the cutter hub. Its far
 // end carries a counterweight and feeds the crushing plant on the rim.
 const ore=0xb4793e
 stone.turn(0x54504b,496,0,-489,[[-32,93],[55,78],[65,75],[66,0]],38,.71)
 alloy.turn(iron,496,0,-489,[[66,66],[78,64],[82,61],[84,0]],32,.72)
 alloy.block(ore,496,82,-489,114,52,76,108,71)
 alloy.block(iron,580,105,-489,105,46,74)
 for(const dz of [-19,19]){
  const p:P=[503,85,-489+dz],q:P=[494,226,-489+dz]
  alloy.rod(ore,p,q,11,6,6)
  alloy.rod(iron,q,[591,139,p[2]],6,9)
  alloy.rod(iron,q,[280,103,p[2]],1.24)
  alloy.rod(iron,q,[336,116,p[2]],1.42)
  for(let j=0;j<10;j++){
   const x=246+24*j,y=85+j*2
   alloy.rod(ore,[x,y,p[2]],[x+24,y+31,p[2]],2.16)
   alloy.rod(iron,[x,y+29,p[2]],[x+24,y+2,p[2]],1.78)
  }
  for(const y of [83,113])alloy.rod(ore,[242,y,p[2]],[506,y+22,p[2]],4)
 }
 alloy.turn(iron,251,103,-482,[[-46,0],[-46,66],[-18,77],[3,72],[4,0]],44,1,true)
 alloy.turn(ore,251,103,-482,[[3,24],[7,19],[38,16]],22,1,true)
 for(let i=0;i<14;i++){
  alloy.block(0x343233,448+i*7,87,-450,4,36,3)
  lamps.block(fire,447+i*7,122,-449,5,.9,2,5,2,0,0,0,2.6)
 }
 alloy.block(ore,520,130,-477,59,25,48,61,51)
 alloy.block(0x172326,520,142,-451,52,7,5)
 lamps.block(0xef4620,494,225,-489,5,5,56,4,55,0,0,0,3.8)
 s.shadow(417,-491,239,125,.86)
 // Cableway and exchange stations, looking across the west ledge.
 for(const x of [-808,-334]){
  const y=x===-334?169:222
  stone.block(0x726252,x,-36,-416,111,y+7,81,62,54)
  alloy.block(iron,x,y-29,-416,62,53,52,61,58)
  alloy.block(ore,x,y+21,-416,89,13,72)
  alloy.block(iron,x,y+34,-416,41,12,53)
  for(let j=0;j<5;j++){
   const w=34-j*3.1,h=y*.14*j+9
   alloy.block(iron,x,h,-416,w*2+36,3.8,w*2+12)
   alloy.block(ore,x,h+3.8,-416,w*2+37,1.2,w*2+14)
   alloy.block(iron,x,h-5,-416,w*2+22,6,w*2+3)
   for(let i=-3;i<=3;i++)lamps.block(fire,x+9*i,h-3,-414+w,4,1.3,1)
  }
  for(const sign of [-1,1]){
   for(const z of [-463,-373])alloy.rod(iron,[x+sign*47,-11,z],[x+sign*22,y+21,z-sign*2],2.7,1.2)
   alloy.rod(iron,[x+sign*29,y+31,-417],[x+sign*29,y+78,-417],1.2,.41)
   lamps.block(0xff3527,x+sign*29,y+77,-417,2.4,2.4,2.4,2,2,0,0,0,2.3)
  }
  for(let i=0;i<9;i++){
   alloy.block(ore,x-29+i*7,y-28,-388,3.3,49,7)
   lamps.block(0xfdc277,x-29+i*7,y+24,-379,4,2,2,4,2,0,0,0,2.4)
  }
  s.shadow(x,-417,111,87,.64)
 }
 for(const z of [-436,-396])alloy.rod(iron,[-808,234,z],[-334,181,z],1.7)
 for(let i=0;i<16;i++){
  const x=-381-random()*307,z=-318+random()*95,h=29+random()*45
  stone.block(0x625951,x,-17,z,42,h,49,36,45)
  alloy.block(iron,x,h-18,z,31,9,38)
  alloy.block(ore,x,h-9,z,22,3,33)
  for(let j=0;j<4;j++)lamps.block(fire,x-11+j*7,h-13,z+19.2,4,1,1,4,1,0,0,0,2)
 }
}

function excavator(s:Site){
 const cutter=new Forms()
 cutter.turn(iron,0,0,0,[[-8,1],[-8,24],[13,24],[16,21],[16,0]],26,1,true)
 cutter.turn(0x765040,0,0,0,[[-14,61],[-14,78],[14,78],[14,62],[-14,61]],52,1,true)
 cutter.turn(brass,0,0,0,[[14,62],[15,64],[15,66],[14,68]],56,1,true)
 cutter.turn(iron,0,0,0,[[13,71],[16,73],[16,77],[13,78]],64,1,true)
 cutter.turn(brass,0,0,0,[[16,18],[18,17],[18,6],[17,0]],32,1,true)
 const point=(a:number,r:number,z:number):P=>[r*Math.sin(a),r*Math.cos(a),z]
 for(let i=0;i<21;i++){
  const a=i*tau/21
  if(i%3===0)for(const z of [-8,8]){
   cutter.rod(iron,point(a,19,z),point(a-.23,65,z),4,2.75)
   cutter.rod(brass,point(a,19,z),point(a+.23,65,z),4,2.75)
   for(let j=0;j<5;j++){
    const r=24+j*7.8
    cutter.rod(iron,point(a-.049*j,r,z),point(a+.049*(j+1),r+7.8,z),1)
    cutter.rod(iron,point(a+.049*j,r,z),point(a-.049*(j+1),r+7.8,z),1)
   }
  }
  cutter.rod(iron,point(a,68,13),point(a,68,18),2.1,1.5)
  cutter.rod(iron,point(a,14,16),point(a,14,20),1.2,.94)
  const p=point(a,77,-17),q=point(a,77,17),u=point(a+.13,92,-17),v=point(a+.13,92,17)
  const e=point(a+.19,76,-17),f=point(a+.19,76,17)
  cutter.face(iron,p,q,v,u)
  cutter.face(brass,q,f,v)
  cutter.face(brass,p,u,e)
  cutter.face(iron,e,u,v,f)
  for(const z of [-12,0,12])cutter.rod(0x645449,point(a+.13,90,z),point(a+.073,96,z),3,.7)
 }
 const rotor=s.mount(cutter,s.materials.alloy,'Quarry cutter',s.group,27)
 rotor.position.set(251,103,-450)
 const gondolas:T.Mesh[]=[]
 for(const sign of [-1,1]){
  const car=new Forms()
  car.block(iron,0,-3,0,16,6,5)
  car.rod(iron,[0,-3,0],[0,-19,0],1.6)
  car.block(brass,0,-35,0,19,17,15,32,19)
  car.block(jade,0,-21,0,28,8,16,16,10)
  for(let i=-1;i<=1;i++)car.block(iron,i*6,-34,0,1.5,17,18,1.5,20,0,i*3)
  gondolas.push(s.mount(car,s.materials.alloy,sign===1?'Quartz gondola':'Return gondola',s.group,13))
 }
 s.animate.push(time=>{
  const t=s.reduced?.matches?0:time
  rotor.rotation.z=t*.23
  for(let i=0;i<2;i++){
   const u=.5+.4*Math.sin(t*.139+i*Math.PI)
   gondolas[i].position.set(-808+u*474,234-53*u,-436+i*40)
  }
 })
}

export function hagal(s:Site){
 s.landmark.set(-84,318,-788)
 if(!s.prepared)crownQuarry(s)
 excavator(s)
 plumes(s,[[268,17,-423],[-561,33,-304]],0xc8bc9d,82,62,139,.23)
 lighter(s,-67,135,-246,13)
}

const basalt=0x433941,obsidian=0x312c34,copper=0xb06d45
// The two wings open like an almond around a sheltered court. Each
// rib turns away from the visitor as it rises out of the colonnade.
function refuge(s:Site){
 const {stone,alloy,lamps}=s
 for(const sign of [-1,1]){
  const ribs=15
  for(let i=0;i<ribs;i++){
   const k=i/(ribs-1),height=578*(1-.79*k**1.65)
   const blade=(v:number)=>{
    const x=sign*(34+307*k+(129-79*k)*Math.sin(Math.PI*v)-21*v**3)
    const z=-729-138*k-52*v+109*Math.sin(v*Math.PI)
    const span=(1-v**6)*(.62+.42*Math.sin(Math.PI*v))+.11
    return {x,z,y:-37+v*height,w:44*span,d:242*span}
   }
   for(let j=0;j<20;j++){
    const a=blade(j/20),b=blade((j+1)/20),h=b.y-a.y
    const u=b.x-a.x,v=b.z-a.z
    stone.block(i%3===0?basalt:obsidian,a.x,a.y,a.z,a.w,h,a.d,b.w,b.d,0,u,v)
    const p:P=[a.x,a.y,a.z+a.d*.5],q:P=[b.x,b.y,b.z+b.d*.5]
    alloy.rod(i<3?brass:copper,p,q,a.w*.112,b.w*.112,6)
    if(i<2||j%3===1){
     lamps.rod(i<2?0xffbe66:0xea5d29,[p[0],p[1],p[2]+a.w*.107],[q[0],q[1],q[2]+b.w*.107],a.w*.022,b.w*.022,4)
    }
   }
  }
  for(let i=0;i<12;i++){
   const x=sign*(277+42*i),z=-598+51*Math.sin(i*.65),h=91+111*Math.cos(i*.48)**2
   stone.block(basalt,x,-26,z,66,h,113,36,68,0,sign*27,-17)
   stone.block(obsidian,x+sign*27,h-26,z-17,37,8,72)
   alloy.block(copper,x,h*.1,z+44,9,h*.63,8,4,7,0,sign*18,-21)
   for(let j=0;j<7;j++){
    lamps.block(0xff923a,x+sign*2.7*j,23+j*h*.066,z+47-j*3.1,2.1,h*.042,4)
   }
  }
  // The inhabited vaults break up the scale of the ceremonial steps.
  for(let i=0;i<7;i++){
   const x=sign*(244+i*19),z=-497+17*Math.cos(i*.63)
   const h=57+34*Math.sin(i*.68)+7*i
   stone.block(obsidian,x,-22,z,28,h+21,77,18,53)
   alloy.block(bronze,x,h,z,19,3,56)
   for(let j=0;j<4;j++){
    const y=h-6-j*10,v=z+27+j*1.6
    stone.block(0x756060,x,y,v,21,2.1,10)
    if((i*3+j)%5)lamps.block(i%2?0xff8445:0xffac68,x,y-4,v+3,11,1.4,1)
   }
  }
  s.shadow(sign*346,-625,446,235,.73)
 }
 // A false crest, with its old owner's device planed away.
 alloy.turn(bronze,0,242,-771,[[-31,86],[-16,94],[18,94],[31,87],[31,0]],96,1,true)
 alloy.turn(brass,0,242,-771,[[30,87],[33,86],[37,81],[37,78],[30,75]],96,1,true)
 alloy.turn(0x432d24,0,242,-771,[[32,79],[34,77],[36,0]],86,1,true)
 lamps.turn(0xffaa52,0,242,-771,[[32,88,2],[34,89,2]],86,1,true)
 for(let i=0;i<80;i++){
  const t=i*tau/80
  const p:P=[89*Math.sin(t),242+89*Math.cos(t),-743]
  const q:P=[(i%4?99:110)*Math.sin(t),242+(i%4?99:110)*Math.cos(t),-735]
  alloy.rod(brass,p,q,1.43,.46,4)
 }
 for(const sign of [-1,1])for(const z of [-794,-750]){
  alloy.rod(copper,[0,242,z],[sign*46,495,z],2.47,1.71)
  alloy.rod(copper,[sign*58,279,z],[sign*176,410,z],1.53)
 }
 // Protected approach rising in terraces, remote from the public apron.
 for(let i=0;i<11;i++){
  const z=-397-31*i,y=13+10*i,r=235-i*8
  stone.block(obsidian,0,-28,z,r*2,y+26,37)
  stone.block(0x675455,0,y-3,z,r*2,4,37)
  for(let j=0;j<6;j++){
   const rise=y-10+j*1.88,v=z+44-j*4.5
   stone.block(j%2?basalt:0x605451,0,rise,v,111,1.93,6)
   for(const sign of [-1,1]){
    stone.block(obsidian,sign*57,rise,v,5,4,6)
    if(j%3===0)lamps.block(fire,sign*57,rise+2,v+3,2,.63,.45)
   }
  }
  for(const sign of [-1,1]){
   const x=sign*(r-18)
   stone.block(basalt,x,y,z,32,31,34,26,27)
   alloy.turn(bronze,x,y,z,[[30,6],[33,12],[37,13],[37,0]],12)
   lamps.turn(fire,x,y,z,[[37,12,2],[39,11,2],[40,0,3]],12)
   lamps.block(0xffb169,sign*(r-63),y-6,z+19,65,1.1,1)
  }
 }
 stone.block(basalt,0,-37,-751,292,181,99,216,71)
 alloy.block(0x211c23,0,61,-702,68,76,33,49,11)
 for(let j=-2;j<=2;j++)lamps.block(0xfca64e,6*j,108,-685,1.3,25,6,1,6,0,0,-5,2)
}

function vents(s:Site,sign:number){
 const random=randomSequence(9912+sign)
 const x=sign*393,z=-343,h=121+sign*21
 // Feed the near cascades from between clusters of cooling columns.
 for(let i=-6;i<=6;i++){
  const y=h+Math.abs(i)*10+random()*34
  const v=z-7+Math.sin(i*.8)*16
  s.rock.turn(i%2?basalt:0x664746,x+13*i,0,v,[[-23,25,.36],[y-6,13],[y,12],[y,0]],6,1.84)
 }
 const spill=(t:number)=>30+46*t**1.37
 for(let i=-5;i<5;i++){
  const u=x+7*i
  for(let j=0;j<7;j++){
   const p=j/7,q=(j+1)/7
   const b=h+14-(h+33)*p,c=h+14-(h+33)*q
   const a=z+spill(p),d=z+spill(q)
   s.rock.face(0x7d3523,[u,b,a],[u+7,b,a],[u+7,c,d],[u,c,d],
    .2+random(),.2+random(),.2+random(),.2+random())
  }
 }
 for(let i=0;i<18;i++){
  const u=x+random()*43-22
  const high=h+14
  const r=.39+random()**3*2.35
  const color=i%4?0xdb4014:0xff8a30
  let prev:P=[u,high,z-7]
  for(let j=0;j<8;j++){
   const t=j/7
   const q:P=[u+5*Math.sin(t*4.5+u*.16)+random()*2.9,high-(high+18)*t,z+spill(t)+random()*2]
   s.lamps.rod(color,prev,q,r*(.58+random()*.55),r*(.39+random()*.66),4)
   prev=q
  }
  for(const d of [-1,1]){
   s.shade.face(0xff5112,[u,-3,z+83],[u+d*53,-3,z+83],[u+29*d,high,z+49],[u,high,z+49],1,1,1,1,[.041,0,0,.023])
  }
 }
}

// Columnar joints step down to the valley. The hot fissures open at
// varying heights among the basalt, feeding ribbons of fluid below.
function caldera(s:Site){
 const random=randomSequence(65041)
 terraces(s,true)
 refuge(s)
 for(const sign of [-1,1]){
  vents(s,sign)
  for(let j=0;j<10;j++){
   const x=sign*(508+random()*422),z=-960+122*j
   crag(s,x,z,138,209,204+413*random(),0x524147,0x45323a)
  }
  for(let i=0;i<57;i++){
   const x=sign*(395+i*11),z=-447+random()*71+313*(i/57)**2
   const h=94+132*(i/57)+57*Math.cos(i*.26)+random()*63
   const tint=s.pick([basalt,0x544346,0x393038])
   s.rock.turn(tint,x,0,z,[[-23,34,.43],[h*.46,29,.61],[h*.95,21],[h,18],[h,0,.91]],6,1,false,random())
   const a=sign*x
   s.rock.turn(tint,x,0,z+49,[[-25,29,.42],[h*.39,23],[h*.47,20],[h*.47,0]],6,1,false,random())
   if(i%3===0)s.shadow(x,z+27,62,132,.57)
   if(i===9||i===26||i===36){
    const upper=h-3
    for(let k=0;k<8;k++){
     const u=sign*(a+(random()-.5)*35)
     const w=2+random()*5,top=upper*(1-random()*.26)
     const p:P=[u,top,z+15],q:P=[u+1,h*.47,z+34],r:P=[u,h*.45,z+69],end:P=[u-5,-16,z+102]
     const color=k%3?0xff4a12:0xff9827
     s.lamps.rod(color,p,q,w*.56,w,4)
     s.lamps.rod(color,q,r,w,w,4)
     s.lamps.rod(color,r,end,w,w*.36,4)
     s.shade.face(0xff5112,[u-46,-11,z+109],[u+43,-11,z+109],[u+27,top,z+27],[u-25,top,z+27],1,1,1,1,[0,.1,.036,0])
    }
   }
  }
 }
 for(let i=-6;i<=6;i++){
  const x=i*93,z=-1129+43*random()
  crag(s,x,z,126,185,253+238*random(),0x483a42)
 }
}

// Independent moving lights set into the burnished face of the crest.
// The slow change in alignment can be seen clearly from the survey deck.
export function tupile(s:Site){
 s.landmark.set(0,242,-747)
 if(!s.prepared)caldera(s)
 const dial=new Forms(),lights=new Forms()
 for(let i=0;i<9;i++){
  const start=i*tau/9
  dial.turn(copper,0,0,0,[[-1,42],[.4,71],[2,62],[2,50],[0,42]],16,1,true,start,.58)
  lights.turn(0xff9d49,0,0,3,[[0,62,2],[0,64,2]],16,1,true,start,.58)
  for(let j=0;j<4;j++){
   const a=start+j*.13+.11
   lights.turn(fire,0,0,3,[[0,j%2?53:48],[0,58]],3,1,true,a,.022)
  }
 }
 dial.turn(brass,0,0,0,[[0,27],[2,44],[4,32],[5,26],[4,0]],72,1,true)
 lights.turn(0xffae56,0,0,5,[[0,25,.76],[0,26,1.67]],72,1,true)
 const group=new T.Group()
 s.mount(dial,s.materials.alloy,'Sanctuary seal',group,33)
 s.mount(lights,s.materials.lamps,'Exile lights',group)
 group.position.set(0,242,-733)
 s.group.add(group)
 s.animate.push(time=>{group.rotation.z=s.reduced?.matches?0:time*.113})
 plumes(s,[[-812,51,-278],[-401,22,-246],[391,25,-262],[717,70,-209]],0xe48667,133,117,127,.23)
 plumes(s,[[-591,16,-246],[217,27,-412]],0xb7918d,256,89,376,.18)
 lighter(s,0,163,-237,12)
}
