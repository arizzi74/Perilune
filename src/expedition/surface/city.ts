import {TAU,seeded} from '../../sim/math'
import {kind,site,type Layout,type P} from './batch'

const charcoal=0x323d49,alloy=0x858d94,silver=0xc9cfd2
const gold=0xffa45b,blue=0x49ace0
function tower(l:Layout,x:number,z:number,h:number,w:number,d:number,express=false){
 const {rock:g,rand,height}=l
 const y=height(x,z)
 const color=[0xb8c3c4,0x596f82,0x42546d,0xc0ad95,0x5c6468,0x85909a][Math.floor(rand()*6)]
 const neon=rand()<.52?gold:blue
 const steps=express?4:h>75?2:1
 let a=w,b=d
 for(let j=0;j<steps;j++){
  const floor=y+h*j/steps,part=h/steps
  const support=j===0?10:.7
  g.tint(color,.86+.18*rand(),kind.window).box(x,floor+(part-support)*.5,z,a,part+support,b)
  g.tint(charcoal,1,kind.metal).box(x,floor+part-.54,z,a+.31,1.3,b+.31)
  if(express||h>126){
   g.tint(neon,.35,kind.beacon).box(x,floor+part-.69,z,a+.46,.43,b+.46)
   for(const s of [-1,1])for(const t of [-1,1]){
    const luminous=express&&s===1
    g.tint(luminous?neon:silver,luminous?.49:1,luminous?kind.beacon:kind.metal)
     .box(x+s*a*.497,floor+part*.5,z+t*b*.497,.721,part,.743)
   }
  }
  a*=.83;b*=.86
 }
 g.tint(alloy,1,kind.metal).box(x,y+h+1.5,z,a*.6,3,b*.6)
 if(express||h>82){
  g.tint(alloy,1,kind.metal).tube([x,y+h+2,z],[x,y+h+3.3+h*.087,z],.41,.2,6)
  g.tint(0xff3519,1,kind.beacon).box(x,y+h+3.3+h*.087,z,.67,.67,.67)
 }
 l.field.building(x,z,w,d)
}

function needle(l:Layout,x:number,z:number){
 const {rock:g}=l,y=l.height(x,z)
 const n=14
 l.field.block(x,z,7)
 for(let i=0;i<3;i++){
  const a=i*TAU/3
  l.field.block(x+Math.cos(a)*34,z+Math.sin(a)*34,5.25)
  const p:P=[x+Math.cos(a)*12,y+62,z+Math.sin(a)*12]
  g.tint(silver,1,kind.metal).tube([x+Math.cos(a)*34,y-4,z+Math.sin(a)*34],p,5,3.8,n)
  g.tube(p,[x+Math.cos(a)*6,y+258,z+Math.sin(a)*6],3.72,2.1,n)
 }
 g.tint(0x697786,1,kind.metal).tube([x,y,z],[x,y+321,z],6.9,1,n)
 for(const [e,r] of [[86,27],[238,20],[302,6]]){
  const pos=(u:number):P=>[x,y+e+u*r,z]
  for(let j=0;j<9;j++){
   const h=Math.PI*j/9,b=Math.PI*(j+1)/9
   g.tint(j===4?0x198daa:0x633842,1,kind.window)
    .tube(pos(-Math.cos(h)),pos(-Math.cos(b)),r*Math.sin(h),r*Math.sin(b),n,false)
   if(j===3||j===5)g.tint(j===5?0xefa3ae:0x9ac4ff,.52,kind.beacon)
    .tube(pos(-Math.cos(h)),pos(-Math.cos(h)+.061),r*Math.sin(h)+.5,r*Math.sin(h)+1,n,false)
  }
 }
 g.tint(0xeb5b35,.57,kind.beacon).tube([x,y+319,z],[x,y+357,z],1.2,.51,n)
}

function avenue(l:Layout){
 const {rock:g,height}=l
 for(const x of [-16,16])for(let i=0;i<10;i++){
  const z=-214+21*i
  const p=x+l.x,t=z+l.z,y=height(p,t)
  const arm=p-Math.sign(x)*1.23
  g.tint(charcoal,1,kind.metal).tube([p,y-.24,t],[p,y+5.23,t],.097,.064,6)
  g.tube([p,y+5.21,t],[arm,y+5.38,t],.064,.072,6)
  g.tint(0xffd69a,1.2,kind.beacon).box(arm,y+5.32,t,.81,.17,.37)
  l.field.block(p,t,.17)
 }
 for(const s of [-1,1]){
  const x=l.x+19.7*s
  for(let i=0;i<11;i++){
   const z=l.z-38-i*16,y=height(x,z)
   g.tint(alloy,1,kind.metal).box(x,y+.22,z,.73,.11,2.16)
   for(let j=0;j<3;j++)g.tint(0x825a38).box(x-.22+j*.21,y+.338,z,.2,.11,2.21)
   g.tint(0x825a38).box(x+.33*s,y+.65,z,.083,.4,2.21)
   for(const a of [-.77,.77])g.tint(charcoal).box(x,y+.1,z+a,.53,.32,.15)
   l.field.block(x,z,.89)
  }
 }
 const station={x:l.x+55,z:l.z-63},y=height(station.x,station.z)
 const {x,z}=station
 site(l,'transit','Transit pavilion',station,8)
 for(let i=-1;i<=1;i++)for(const t of [-1,1]){
  const u=x+t*4,w=z+i*6
  g.tint(charcoal,1,kind.metal).tube([u,y-1,w],[u,y+4.4,w],.136,.129)
  l.field.block(u,w,.21)
 }
 g.tint(charcoal,1,kind.metal).box(x,y+4.38,z,13,.44,18.3)
 g.tint(blue,1,kind.beacon).box(x,y+4.31,z,13.07,.116,18.38)
 g.tint(silver,1,kind.metal).box(x,y+4.73,z,13.4,.28,18.62)
 g.tint(0xe4f9ff,1,kind.beacon).box(x,y+4.15,z,.17,.067,15.87)
 g.tint(0x16416c,1,kind.window).box(x,y+1.31,z,4.62,3.69,8.5)
 l.field.block(x,z,3.52)
}

function river(l:Layout){
 const {rock:g,height}=l
 // Keep the walkable quay walls and bridge supports in the same frame
 // as their visible fronts. Beyond the quays the suit floats in the river.
 const y=height(0,-271)+1.65
 const inside=(x:number,z:number)=>Math.abs(x)<1075&&z< -289&&z> -554
 l.field.relief=(x,z)=>inside(x,z)?y:-Infinity
 l.field.liquid=(x,z)=>inside(x,z)&&height(x,z)<y
 for(let i=-25;i<25;i++){
  const x=i*43
  g.tint(0x111f2a,1,kind.water).quad([x,y,-289],[x+43,y,-289],[x+43,y,-554],[x,y,-554])
 }
 for(const z of [-288,-559]){
  l.field.building(0,z,1700,7)
  g.tint(0x615e5b).box(0,y-1,z,1700,4.47,7)
  g.tint(gold,.71,kind.beacon).box(0,y+1.41,z,1700,.23,1.31)
 }
 const x=339
 g.tint(alloy,1,kind.metal).box(x,y+17,-451,23,3,548)
 for(const s of [-1,1]){
  const a=x+s*10
  g.tint(0x93d4e1,.79,kind.beacon).box(a,y+19,-451,.34,.52,548)
  for(const b of [-336,-536]){
   l.field.block(a,b,2.77)
   const peak:P=[a,y+112,b]
   g.tint(silver,1,kind.metal).tube([a,y-5,b],peak,2.72,1.33,9)
   for(let k=-8;k<=8;k++)if(k)g.tint(0xb7b9b9,1,kind.metal).tube(peak,[a,y+18,b+13*k],.242,.171,5)
   g.tint(0xff4c27,.78,kind.beacon).box(a,y+112,b,1.7,1.2,1.7)
  }
 }
}

export function metropolis(l:Layout){
 const {rand}=l
 if(l.level<2)avenue(l)
 river(l)
 site(l,'quay','Riverfront gardens',{x:l.x+5,z:l.z-207},8)
 site(l,'promenade','Park promenade',{x:l.x-38,z:l.z-72},6)
 needle(l,156,-599)
 for(const [x,z,h,w] of [[-139,-602,288,53],[286,-684,253,47],[-58,-684,382,62],[642,-254,232,41],
  [478,-77,137,35],[517,-167,241,47],[51,-701,274,42],[-231,-72,132,34]])tower(l,x,z,h,w,w*.93,true)
 for(let i=-4;i<5;i++)for(let j=-5;j<4;j++){
  if(!j||Math.abs(i)<2||Math.abs(i)===2&&rand()<.44)continue
  const x=i*51+(rand()-.5)*8,z=j*48+rand()*5
  const w=17+rand()*13,d=17+rand()*14
  const h=14+rand()**1.6*61
  tower(l,x,z,h,w,d)
 }
 for(let i=0;i<(l.small?113:198);i++){
  const a=rand()*TAU,d=340+rand()**1.38*1220
  const x=d*Math.cos(a),z=d*Math.sin(a)
  if(z< -273&&z> -607||Math.abs(x-156)<93&&Math.abs(z+599)<109)continue
  tower(l,x,z,27+rand()**1.7*143,22+rand()*29,19+rand()*21)
 }
 // Give the express towers a built context. Simple blocks sit in lots
 // between the avenues, with gaps for parks, the bridge and the river.
 const row=seeded(6231),bands=l.small?16:21
 const colors=[0x4f565f,0x93908d,0x64666a,0x75624e,0x414852,0x656055]
 for(let i=-bands;i<=bands;i++)for(let j=-bands;j<=bands;j++){
  const x=i*102,z=j*96
  const distance=Math.hypot(x,z)
  if(distance<318||distance>bands*100||row()<.16)continue
  if(z< -257&&z> -607||Math.abs(x-156)<83&&Math.abs(z+599)<105)continue
  const rise=.6+.46*Math.cos(.0037*x+.0019*z)+row()*.61
  const tall=9+row()**1.35*53*rise
  for(const s of [-1,1]){
   const px=x+s*(18+row()*10),pz=z+(row()-.5)*36
   const h=tall*(.61+row()*.62),width=17+row()*22,depth=21+row()*34
   const color=colors[Math.floor(row()*colors.length)]
   const y=l.height(px,pz)
   l.field.building(px,pz,width,depth)
   l.rock.tint(color,1,kind.window).box(px,y+h*.5-3,pz,width,h+6,depth)
   if(h>41&&s===1)l.rock.tint(charcoal,1,kind.metal).box(px,y+h+.9,pz,width*.41,2,depth*.62)
  }
 }
}
