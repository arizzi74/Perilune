import {seeded,TAU} from '../sim/math'
import {amber,bands,black,blueGray,gold,graphite,gray,ice,loft,navy,pale,paint,pearl,profile,rust,sides,Skin,steel,tint,white,type Surface} from './enterprise-geometry'

const engineeringRings=[
 [-104,-38,50,25],[-94,-38,54,27],[-76,-38.5,62,29],[-48,-40,68,29],[-13,-42,70,26.8],
 [24,-43,68,24.5],[58,-41.8,64,23],[104,-38,57,20.8],[141,-34,47,19.5],
 [174,-29.4,35,17.1],[206,-26,25,14.4],[233,-23.9,19,10.4],[249,-22,13,7.5],[260,-21,6,3.8],[265,-21,.04,.04],
]
const engineering=loft(engineeringRings)
const dorsalRings=[
 [-41,23,37,77],[-30,23,38,86],[-18,19,34,81],[-4,9,29,76],[8,-13,28,69],
 [16,-27,33,66],[24,-40,46,74],[31,-55,57,80],[36,-64,58,66],
]
const neckSpan=profile(dorsalRings)
const neck:Surface=(a,y)=>{
 const [z,w,d]=neckSpan(y)
 return [w*Math.cos(a),y,z-d*Math.sin(a)]
}

function hullPlating(hull:Skin,p:Surface,lengths:number[],color:number,angular=60,flip=false){
 const random=seeded(70912)
 for(let row=1;row<lengths.length;row++){
  const a=lengths[row-1],b=lengths[row]
  for(let i=0;i<angular;i+=4){
   const u=TAU*i/angular,v=TAU*(i+4)/angular,r=random(),shade=r<.10?gray:r<.19?pale:color
   hull.grid(p,u,v,a,b,4,Math.max(1,Math.ceil((b-a)/4.3)),tint(shade,.91+.11*random()),flip)
  }
 }
}
function deflector(hull:Skin,lights:Skin,blue:Skin){
 // The aperture shares its outer vertices with the stardrive pressure hull.
 // Its center is recessed 19 m further aft than its curved rim.
 const recess=profile([[0,-85],[.43,-87.5],[.56,-91],[.71,-96.8],[.8,-102],[.867,-106],[.917,-107.5],[.967,-106.5],[1,-104]])
 const dish:Surface=(a,r)=>[r*50*Math.cos(a),-38+r*25*Math.sin(a),recess(r)[0]]
 const rings=[
  [0,0],[.105,navy],[.124,0x55798d],[.219,graphite],[.264,0x305171],[.319,navy],
  [.353,gold],[.376,0x9a8f69],[.45,0x355e79],[.492,blueGray],[.55,0x304c67],
  [.6,0x466e8b],[.661,0x375979],[.703,navy],[.725,graphite],[.77,0x455b67],
  [.799,gold],[.817,steel],[.851,blueGray],[.881,black],[.913,graphite],[.953,steel],[.978,gray],[1,pearl],
 ] as const
 for(let j=1;j<rings.length;j++){
  const [lo]=rings[j-1],[hi,color]=rings[j]
  for(let i=0;i<20;i++)hull.grid(dish,TAU*i/20,TAU*(i+1)/20,lo,hi,3,2,tint(color,i%4===0?.89:1))
 }
 for(const [a,b,c] of [[.07,.103,ice],[.169,.197,0x76ceff],[.27,.297,0x559dff],[.396,.425,0x73caff],
  [.507,.548,0x73baff],[.577,.601,0x80ccff],[.626,.651,0x55aaf6],[.674,.70,0x62a3e6],[.866,.877,0x92d8ff]]){
  for(let i=0;i<20;i++){
   const k=TAU/20
   blue.grid(dish,k*i+.019,k*(i+1)-.019,a,b,4,2,c,false,.13)
  }
 }
 for(const s of sides)for(let i=0;i<12;i++){
  const a=s*TAU*(i+.22)/12
  paint(dish,lights,a-.009,a+.009,.899,.925,i%4===0?amber:ice,false,.18)
 }
}

function windows(hull:Skin,details:Skin,lights:Skin){
 const rows=[.12,.33,.62,.92,1.21,-.19,-.52,-.87,-1.23]
 for(const s of sides){
  const adj=(a:number)=>s>0?a:Math.PI-a
  for(const [row,p] of rows.entries()){
   const [a,b]=[adj(p-.021),adj(p+.021)].sort((a,b)=>a-b)
   for(let i=0;i<57;i++){
    const z=-81+i*5.45+(row%3)*1.57
    if((i+row*3)%11>7||z>241-row*4.5||(z>125&&z<167&&p<.1&&p>-.8))continue
    paint(engineering,details,a-.013,b+.013,z-1.42,z+1.42,black,false,.14)
    if((i+row)%9!==3)paint(engineering,lights,a,b,z-.97,z+.97,(i+2*row)%6===1?white:ice,false,.24)
   }
  }
  // Hull paint follows the side curvature beyond the neck root and fades
  // into a long streamlined maroon stripe down the secondary hull.
  for(const [al,ar,z0,z1,c] of [[.055,.084,-64,78,rust],[.06,.104,83,106,rust],
   [.075,.133,-70,-66,gold],[.015,.042,-56,52,gray],[.016,.036,63,105,rust],[-.109,-.081,-65,36,gray]]){
   const [a,b]=[adj(al),adj(ar)].sort((a,b)=>a-b)
   hull.grid(engineering,a,b,z0,z1,3,Math.max(5,Math.round((z1-z0)/3)),c,false,.24)
  }
  for(const p of [-.24,.19,.61,.87])for(let i=0;i<13;i++){
   const y=-15+i*2.7,a=adj(p)
   paint(neck,details,a-.041,a+.041,y-.38,y+.38,graphite,false,.22)
   if(i%5!==0)paint(neck,lights,a-.027,a+.027,y-.24,y+.24,i%7===0?amber:ice,false,.29)
  }
 }
}

function pylons(hull:Skin,lights:Skin){
 const wingSection=profile([[36,-34,151,7,48],[51,-32,150,8.5,58],[67,-25.5,145,8.8,63],
  [85,-14,138,7.8,56],[103,1,132,7.3,47],[117,16,130,6,40],[129,27,135,5,27]])
 for(const s of sides){
  const wing:Surface=(a,x)=>{
   const [y,z,h,w]=wingSection(x)
   return [s*x,y+h*Math.sin(a),z+w*Math.cos(a)]
  }
  hullPlating(hull,wing,[36,51,63,77,91,105,117,129],pearl,64,s>0)
  for(const a of [1.0,1.74,2.52,4.35]){
   hull.grid(wing,a,a+.036,55,120,2,20,steel,s>0,.22)
  }
  for(let i=0;i<9;i++){
   const x=64+i*6,a=1.90
   paint(wing,hull,a,a+.089,x-1.4,x+1.55,blueGray,s>0,.11)
   paint(wing,lights,a+.021,a+.061,x-.93,x+.92,i%5===0?white:ice,s>0,.38)
  }
  for(const a of [1.28,1.4])hull.grid(wing,a,a+.057,70,113,3,20,a>1.3?gold:rust,s>0,.35)
 }
}

function impulse(hull:Skin,lights:Skin){
 const frame=loft([[1,20.5,14,4],[12,20,19,5],[26,18.3,31,5.5],[37,16.3,28,5.85],
  [52,12.9,24,5.55],[58,12,22,5.2],[61,12,20.5,4.9],[62,12,19.8,4.65]])
 bands(hull,frame,[[1,0],[12,pearl],[26,gray],[40,pale],[52,pearl],[56,steel],[58,blueGray],[59,gold],[61,gray],[62,steel]],64)
 const aperture:Surface=(a,r)=>[19.8*r*Math.cos(a),12+4.65*r*Math.sin(a),61+r*r]
 bands(hull,aperture,[[0,0],[.79,black],[.83,graphite],[.91,steel],[.946,rust],[1,graphite]],64,true)
 const throat:Surface=(x,y)=>[x,12+y,61.1+(x/20)**2]
 for(let i=-9;i<=9;i++){
  const x=i*1.72,w=1.32,h=2.92*Math.sqrt(1-(x/18.5)**2)
  lights.grid(throat,x-w/2,x+w/2,-h,h,3,1,i%4===0?0xffad7a:0xeb5338,false,.17)
 }
}

export function stardrive(hull:Skin,details:Skin,lights:Skin,deflectorLight:Skin,impulseLight:Skin){
 hullPlating(hull,engineering,[-104,-94,-83,-74,-64,-52,-39,-23,-10,5,18,31,49,66,79,93,105,122,135,149,164,177,190,205,217,231,242,253,261,265],pearl)
 hullPlating(hull,neck,[-41,-28,-19,-10,-1,7,13,19,25,31,36],pearl)
 deflector(hull,lights,deflectorLight)
 windows(hull,details,lights);pylons(hull,lights);impulse(hull,impulseLight)
}

export const impulseExit=[0,12,62] as const
