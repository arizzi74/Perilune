import {type P,tau,randomSequence,polar} from './forms'
import type {Site} from './site'

export function crag(s:Site,x:number,z:number,r:number,d:number,h:number,stone:number,cap?:number,base=-22){
 // Each outcrop uses its own seed and has no animated parts.
 if(s.prepared)return
 const random=randomSequence((x*913+z*131-h*79)|0)
 const desert=s.world.biome==='desert',glacial=s.world.biome==='ice'||s.world.id==='ix'
 const n=r>150?(desert?58:42):r>80?28:r>40?18:12
 const m=r>150?19:r>80?13:r>40?9:6
 const peaks=Array.from({length:5},()=>random()*tau)
 const points:P[]=[],colors:number[]=[],values:number[]=[]
 const lean=r*(random()-.5)*.49
 const tilt=(random()-.5)*.3
 const weather=(t:number)=>Math.sin(t*21+peaks[1])*.033+.031*Math.cos(t*38+peaks[0])+.024*Math.cos(t*77)
 for(let row=0;row<=m;row++){
  const t=row/m
  const w=(1-Math.pow(t,desert?11:6)*(desert?.26:.52))*(.87+Math.pow(1-t,6)*.5-t*.24)+.63*weather(t)
  for(let i=0;i<n;i++){
   const a=tau*i/n
   // The fault planes lean and curve, with breaks where bands of softer
   // sediment have been eroded further than their neighbours.
   const b=a+tilt*t+.046*Math.sin(t*7+a*2+peaks[4])+.012*Math.sin(t*16+peaks[2])
   const ledge=.042*Math.sin(24*t+3*Math.sin(a*4+peaks[1]))+.025*Math.cos(41*t+2*a)
   const high=desert?.95+.027*Math.cos(a*3+peaks[3]):.88+.093*Math.cos(a*2+peaks[1])+.046*Math.sin(a*7+peaks[2])
   const fold=.89+.154*Math.sin(b*3+peaks[2])+.127*Math.sin(b*7+peaks[3])+.091*Math.sin(b*13+t+peaks[4])+.072*Math.sin(b*21+peaks[0])
   const sharp=.029*Math.sin(16*a+t*2+peaks[0])+.021*Math.cos(a*27-t*4+peaks[3])
   const rough=fold+random()*.093+sharp+ledge
   // Keep the apron broad and low, without extending each thin
   // pinnacle into an equally thin tongue of rock across the valley.
   const foot=desert&&r>106?Math.max(0,1-t*3.48)**1.5:0
   const k=(w-.168*foot)*(rough+(.93-rough)*.74*foot)
   const v=t*(high+random()*.034)
   points.push([x+Math.sin(a)*k*r+t*lean,base+(h-base)*v,z+Math.cos(a)*k*d])
   const stratum=Math.sin(81*t+peaks[2])*.144+Math.sin(39*t+peaks[0])*.086
   const l=(.51+random()*.44)*(.53+t*.61+stratum+ledge)*(.7+.4*fold)
   values.push(l)
   colors.push(cap&&t>.92?cap:stone)
  }
  points.push(points[points.length-n]);values.push(values[values.length-n]);colors.push(colors[colors.length-n])
 }
 if(desert&&r>106){
  // Talus and loose sand soften the contact between vertical, wind-
  // carved rock and the erg. Follow the actual sampled surface so a
  // sloping dune can bury one end of the apron without lifting the other.
  const skirt:P[]=[],tones:number[]=[],weights:number[]=[]
  const detail=randomSequence((x*55677-z*2299)|0)
  for(let row=0;row<5;row++){
   const t=row/5
   for(let i=0;i<n;i++){
    const a=tau*i/n
    const radius=(.145+.035*Math.sin(6*a+peaks[0])+.025*Math.cos(9*a+peaks[1]))*(1-t)
    const p1=points[n+1+i],p2=points[(n+1)*2+i]
    const tx=(1-t)*Math.sin(a),tz=(1-t)*Math.cos(a)
    const u=p1[0]+r*(Math.sin(a)*radius+tx*(detail()-.5)*.037)
    const v=p1[2]+d*(Math.cos(a)*radius+tz*(detail()-.5)*.039)
    const room=Math.hypot(u,v)>238&&(Math.abs(u)>255||v< -165)
    const ridge=Math.max(0,Math.min(1,(Math.hypot(u,v)-245)/110))
    const y=s.ground(u,v)
    const lift=Math.min(35,r*.074)*(.73+.59*detail())*Math.pow(t,1.64)
    const bank=room?y-5+ridge*(lift+8*t):Math.min(y-9,0)
    const py=Math.min(bank,p2[1]-6*(1-t))
    skirt.push([u,py,v]);tones.push(row<3?0xf9d799:row===3?0xd6a265:stone)
    weights.push((.93+.23*detail())*(1.68-1.18*t))
   }
   skirt.push(skirt[skirt.length-n]);tones.push(tones[tones.length-n]);weights.push(weights[weights.length-n])
  }
  // The buried original foot ring is replaced to keep the surface monotone.
  const end=skirt.length-(n+1)
  for(let i=0;i<=n;i++){
   const p=points[n+1+i],q=skirt[end+i]
   points[n+1+i]=[p[0],Math.max(p[1],q[1]+1),p[2]]
  }
  points.splice(0,n+1,...skirt);colors.splice(0,n+1,...tones);values.splice(0,n+1,...weights)
 }
 const top=points.length-(n+1)
 for(let i=0;i<n;i++)s.rock.face(cap??stone,points[top+i],points[top+i+1],[x+lean,h,z],undefined,.52,.62,.95)
 s.rock.surface(points,colors,values,n+1,false,true)
 // Fallen plates at the foot of the escarpment break up the contact line.
 // Their long axes run radially down the slope. No individual draw calls.
 if(r>140&&z> -1590&&Math.abs(x)<1500){
  const slabs=glacial?23:14
  for(let i=0;i<slabs;i++){
   const a=random()*tau,k=.93+random()*.37
   const px=x+r*k*Math.sin(a),pz=z+d*k*Math.cos(a)
   if(Math.hypot(px,pz)<260||Math.abs(px)<255&&pz>0)continue
   if(s.world.id==='ix'&&Math.abs(px-91)<261&&pz> -940)continue
   const y=s.ground(px,pz),size=(.012+.13*random()**3)*r
   const outline=Array.from({length:6},(_,j)=>polar(a+j*tau/6,size*(.58+random()*.67),y-size*.57,px,pz))
   const crown:P=[px-size*.19,y+size*(.35+.85*random()),pz+size*.23]
   for(let j=0;j<6;j++){
    const u=outline[j],v=outline[(j+1)%6]
    const q:P=[u[0],y+size*(.12+random()*.39),u[2]]
    s.rock.face(stone,u,v,q,undefined,.31,.29,.85)
    s.rock.face(stone,q,v,crown,undefined,.68,.33,1.23)
    s.rock.face(stone,u,q,crown,undefined,.34,.68,1.12)
   }
  }
 }
}

export function cypress(s:Site,x:number,y:number,z:number,h:number,broad=false){
 const r=h*(broad?.54:.218)
 const color=s.pick(s.world.id==='rossak'?[0x916a97,0xac97af,0x896a81]:[0x475637,0x405039,0x405744,0x627153,0x304839])
 s.rock.rod(0x3c3930,[x,y-2,z],[x,y+h*.94,z],h*.024,h*.004,4)
 const offset=(s.random()-.5)*h*.11
 const stem=1+s.random()*.17
 for(let j=0;j<4;j++){
  const a=j*tau/8+offset,dx=Math.sin(a)*r,dz=Math.cos(a)*r
  const lo=y+h*(.017+s.random()*.145),hi=y+h*stem*(1-j*.048)
  const span=broad?1.13:.79
  s.trees.surface([[x-dx,lo,z-dz],[x+dx,lo,z+dz],[x-dx*span+offset,hi,z-dz*span],[x+dx*span+offset,hi,z+dz*span]],
   [color,color,color,color],[.84,.77,2.24,2.11],2,true)
 }
}

export function forest(s:Site,x:number,z:number,rx:number,rz:number,n:number){
 for(let i=0;i<n;i++){
  const f=s.random()*tau,d=Math.sqrt(s.random())
  const a=x+Math.sin(f)*d*rx,b=z+Math.cos(f)*d*rz
  if(Math.hypot(a,b)<152||(b>0&&Math.abs(a)<222))continue
  const ht=12+s.random()*32,broad=s.random()<.42
  const y=s.ground(a,b)-.8
  cypress(s,a,y,b,ht,broad)
  if(s.world.id==='ix'){
   // Smaller saplings cluster where the taller trunks shelter the soil.
   const wind=f*3.13+d*6
   for(let j=0;j<4;j++){
    const u=a+Math.cos(wind+j*1.76)*(j+2)*3.2,v=b+Math.sin(wind+j*1.76)*(j+2)*3.2
    const base=s.ground(u,v)
    const w=ht*(.17+.28*Math.abs(Math.sin(j+wind)))
    const c=j%3===0?0x536343:0x364535
    for(let i=0;i<3;i++){
     const dx=Math.cos(i+wind)*w,dz=Math.sin(i+wind)*w
     const hi=base+w*(1.85-.15*i),lo=base-w*.22
     s.trees.surface([[u-dx,lo,v-dz],[u+dx,lo,v+dz],[u-dx*.7,hi,v-dz*.7],[u+dx*.7,hi,v+dz*.7]],
      [c,c,c,c],[.65,.53,1.92,1.68],2,true)
    }
   }
  }
 }
 s.shadow(x,z,rx*1.14,rz*1.14,.42)
}

// The landing circle is a surveyed 110 m radius. The rings and the four
// small threshold lights are recessed into its top, leaving a clear deck.
export function landingDeck(s:Pick<Site,'world'|'dark'|'lamp'|'alloy'|'lamps'>){
 const dark=s.dark||s.world.biome==='storm'
 const warm=s.world.biome==='desert'
 const stone=dark?0x49494b:warm?0xb49878:s.world.id==='kaitain'?0xcac1ab:0x797875
 const line=dark?0xb6b8b8:warm?0xdec6a0:0xc9c4b0
 const deep=dark?0x1a1b1b:warm?0x705238:0x343b3c
 const {alloy,lamps}=s
 alloy.turn(stone,0,0,0,[[-4,110,.38],[-.35,110],[-.05,109.64],[0,109.5],[0,0]],128)
 const mark=(color:number,r:number,width:number,n=128,start=0,arc=tau,lit=false)=>{
  const y=lit?.069:.035
  const forms=lit?lamps:alloy
  forms.turn(color,0,y,0,[[0,r],[0,r-width]],n,1,false,start,arc)
 }
 for(const r of [14.2,36,64.7,85.3,101.8,108.9])mark(deep,r,r>100?1.1:.23)
 mark(line,35.28,.6)
 mark(line,84.6,.37)
 mark(line,100,.9)
 for(let i=0;i<48;i++){
  const a=i*tau/48
  mark(deep,98.55,11.9,1,a,.0025)
  if(i%3===0)mark(deep,84,47.55,1,a,.0027)
  mark(line,98.1,i%3===0?8.8:4.7,1,a+.005,i%3===0?.016:.008)
  // Separate wedge plates surround the deck. Chamfered drain channels,
  // inlaid datum lines and flush tie-downs remain visible from a cockpit.
  mark(deep,72.9,1.17,4,a+.008,.114)
  mark(line,73.46,.17,4,a+.008,.114)
  mark(deep,34.2,.39,3,a+.012,.103)
  if(i%3===0){
   mark(deep,39.6,1.76,3,a+.138,.11)
   mark(deep,38.2,1.23,1,a+.181,.024)
   mark(s.lamp,39.2,.53,2,a+.152,.082,true)
   for(let j=0;j<13;j++){
    const t=a+.034+j*.0089
    mark(deep,68.2,2.4,1,t,.0044)
   }
  }
  if(i%2===0){
   mark(deep,27.7,1.27,2,a+.05,.053)
   mark(deep,15.2,.6,2,a+.066,.067)
   const [u,,v]=polar(a+.073,27.08,0)
   alloy.turn(line,u,.046,v,[[0,.44],[0,.32]],8)
  }
  if(i%6===0){
   mark(s.lamp,105,1.28,7,a-.048,.096,true)
   mark(line,64,1.24,6,a-.22,.44)
  }
 }
 for(const side of [-1,1]){
  for(let j=0;j<18;j++){
   alloy.block(deep,side*23,.035,j*1.72-14.64,.8,.013,1.28)
   alloy.block(deep,side*11,.035,j*1.42-12.1,.09,.013,1.35)
  }
  for(let i=0;i<8;i++){
   const z=42+i*7.7
   alloy.block(line,side*3,.035,z,.5,.015,4.2)
  }
  for(const z of [-20,20]){
   alloy.block(line,side*16,.035,z,8,.014,.43)
   alloy.block(line,side*20,.035,z*.81,.43,.014,7.83)
  }
 }
}

export function landingCircle(s:Site){
 const dark=s.dark||s.world.biome==='storm'
 const warm=s.world.biome==='desert'
 const stone=dark?0x49494b:warm?0xb49878:s.world.id==='kaitain'?0xcac1ab:0x797875
 const line=dark?0xb6b8b8:warm?0xdec6a0:0xc9c4b0
 const deep=dark?0x1a1b1b:warm?0x705238:0x343b3c
 const {alloy,lamps}=s
 if(s.world.id!=='ix'){
  s.shadow(0,0,131,131,.66)
  landingDeck(s)
 }
 if(!s.world.gasGiant)apron(s,stone,deep,line)
 // The outer pylons act as scale references on the last few seconds of descent.
 for(const side of [-1,1])for(let i=0;i<4;i++){
  const x=side*(i===0?139:261+i*33),z=i===0?-104:50+i*195
  if(i&&s.world.gasGiant)continue
  const h=i===0?14:26,y=s.world.gasGiant?-1.3:s.ground(x,z)
  s.shadow(x+3,z-3,h*.61,h*.8,.62)
  s.stone.block(stone,x,y-5,z,8,7,9,6,6)
  alloy.block(deep,x,y+1,z,4,h-1,4,1.8,2)
  alloy.block(stone,x-side,y+1,z,2,h+1,4,1.2,1.6)
  alloy.rod(deep,[x-side,y+h,z],[x-side,y+h+5,z],.081,.047,6)
  alloy.block(deep,x-side,y+h+2,z,1.4,.74,1.8)
  for(let k=0;k<4;k++)alloy.block(deep,x,y+1.6+k*.36,z,4.78,.18,4.25)
  lamps.block(s.lamp,x,y+h-1.6,z,2.2,1,2.18,2,2,0,0,0,3.8)
  for(let j=0;j<3;j++)lamps.block(s.lamp,x+side*.4,y+h-3.1-j*.8,z+1.65,.27,.39,.2)
 }
}


// Small-scale activity between the runway and the monumental skyline.
// The two sheltered loading bays sit entirely outside the landing envelope.
function apron(s:Site,stone:number,deep:number,line:number){
 const {alloy,lamps}=s
 const industrial=s.world.biome==='industrial'
 const open=s.world.biome==='garden'||s.world.biome==='ocean'
 const random=randomSequence(s.grain+47)
 for(const sign of [-1,1]){
  const x=sign*(74+random()*14),z=-176-random()*6
  const y=s.ground(x,z)+1.8
  const w=open?37:59
  const accent=industrial?0x766c58:open?0x947f56:0x856347
  s.shadow(x+2,z-3,w*.99,34,.48)
  s.stone.block(stone,x,y-6,z,w+13,6,36,w+9,34)
  alloy.block(deep,x,y,z-6,w,8,19,w-4,17)
  s.stone.block(stone,x,y+8,z-3,w+4,2,27,w,21)
  for(let j=-2;j<=2;j++){
   const p=x+j*w/5
   s.stone.block(stone,p,y,z+6,1.46,8,8,1.07,5,0,0,-1.7)
   alloy.block(accent,p,y+6.6,z+8,1.62,.45,1.4)
   lamps.block(s.lamp,p,y+7.4,z+8,1.23,.25,.49,1.23,.25,0,0,0,4)
   if(j===0||j===2)continue
   for(let i=0;i<5;i++){
    const cx=p+random()*6-3,cy=y+(i>2?1.86:0),cz=z+10+i*.91
    alloy.block(i%2?stone:accent,cx,cy,cz,3.8,1.79,1.83)
    alloy.block(deep,cx,cy+1.6,cz,3.91,.15,1.92)
    alloy.block(line,cx,cy+.84,cz+.91,1,.31,.05)
   }
  }
  if(open){
   for(let j=-2;j<=2;j++)cypress(s,x+j*6,y+10,z-5,6+random()*4)
  }else{
   const a=x-sign*17
   alloy.block(stone,a,y+10,z-5,11,3.75,8,9,7)
   alloy.block(deep,a,y+13,z-5,9,2,7)
   alloy.block(stone,a,y+15,z-5,11,.85,8)
   alloy.rod(line,[a,y+15,z-4],[a,y+23,z-4],.16,.11,5)
   for(let i=0;i<4;i++)lamps.block(s.lamp,a-3+i*1.82,y+13.6,z-1.42,1.02,.37,.14)
  }
  if(s.world.biome==='ocean'){
   const u=x-sign*9,v=z+27
   alloy.block(deep,u,y-3,v,14,2.7,4.76,19,6.83)
   alloy.block(stone,u,y-.3,v,19,1,6.83,18.3,6.39)
   alloy.block(deep,u-sign*3,y+.57,v,7,3.8,5.1,5,4.6)
   alloy.block(stone,u-sign*3,y+4.3,v,6.6,.59,5.6)
   alloy.rod(deep,[u-sign*4,y+4,v],[u-sign*4,y+11,v],.19,.11)
   lamps.block(s.lamp,u-sign*4,y+11,v,.54,.42,.46)
   continue
  }
  // An unattended low hauler and its locating beacons.
  const px=x-sign*23,pz=z+28,py=s.ground(px,pz)+.62
  s.shadow(px,pz,8,5,.68)
  alloy.block(deep,px,py-.85,pz,9,1.71,4)
  alloy.block(accent,px,py,pz,11,1.81,4,10,3.8)
  alloy.block(deep,px+sign*3,py+1,pz,4,2,3.54,3,3.21)
  alloy.block(stone,px+sign*3,py+3,pz,3.53,.39,3.66)
  for(let i=0;i<5;i++){
   const a=px-4+i*2
   alloy.turn(deep,a,py,pz+1.77,[[0,.77],[.54,.77],[.54,0]],8,1,true)
  }
  for(const d of [-1,1])lamps.block(s.lamp,px+d*4.2,py+1.12,pz+2,.84,.34,.21)
 }
}
