import {TAU,v} from '../../sim/math'
import {kind,local,site,type Batch,type Layout,type Point,type P} from './batch'

const cream=0xe0ded2,dark=0x323d46,rail=0x8c9798,signal=0xde5229,amber=0xf5a435
const steel=(g:Batch,c=rail)=>g.tint(c,1,kind.metal)
const lamp=(g:Batch,c=0xff4a21)=>g.tint(c,1,kind.beacon)
function feet(l:Layout,x:number,z:number,r:number,y:number,n:number){
 const g=l.rock
 for(let i=0;i<n;i++){
  const a=i*TAU/n+Math.PI*.25,u=Math.cos(a),w=Math.sin(a)
  const px=x+r*u,pz=z+r*w
  const py=l.height(px,pz)-.15
  const anchor:P=[x+r*u*.61,y,z+r*w*.61],base:P=[px,py,pz]
  steel(g,dark).tube(base,[px,py+.24,pz],.34,.29,10)
  steel(g,cream).tube(anchor,base,.12,.064,6)
  steel(g).tube(base,[x+.22*u,y+.21,z+.22*w],.048,.036,5)
  steel(g,amber).tube([px,py+.24,pz],[px,py+.36,pz],.12,.12,7)
 }
}
function beacon(l:Layout,p:Point,y:number,r:number){
 const {x,z}=p,g=l.rock
 for(let i=0;i<4;i++){
  steel(g,i%2?cream:signal).tube([x,y+i*r,z],[x,y+(i+1)*r,z],r*.087,r*.087,7)
 }
 lamp(g).tube([x,y+3.99*r,z],[x,y+4.18*r,z],r*.129,r*.131,7)
}
function dish(g:Batch,x:number,y:number,z:number,r:number){
 const center=v(x,y,z),axis=v(.607,.531,-.586).normalize()
 const side=v().crossVectors(axis,v(0,1,0)).normalize(),vertical=v().crossVectors(axis,side)
 const where=(theta:number,q:number,d:number):P=>center.clone().addScaledVector(side,r*q*Math.cos(theta))
  .addScaledVector(vertical,r*q*Math.sin(theta)).addScaledVector(axis,r*d).toArray()
 const count=21
 let prev:P[]=[]
 for(let j=0;j<=4;j++){
  const q=.055+j*.236,layer:P[]=[]
  for(let i=0;i<count;i++)layer.push(where(i*TAU/count,q,.321*q*q))
  if(j)steel(g,j===4?0xb8c3c4:cream).join(prev,layer)
  prev=layer
 }
 for(let i=0;i<count;i++){
  if(i%3===0)steel(g,dark).tube(where(0,0,-.12),prev[i],.021*r,.012*r,4,false)
  if(i%7===0)steel(g).tube(where(0,0,.77),prev[i],.014*r,.014*r,4,false)
 }
 steel(g,0x444a51).tube(where(0,0,.73),where(0,0,.86),r*.097,r*.087)
 steel(g,signal).tube(where(0,0,.86),where(0,0,.96),r*.081,r*.096)
}
function photovoltaics(l:Layout,x:number,y:number,z:number,w:number){
 const g=l.rock
 steel(g,dark).tube([x,y-1.6,z],[x,y,z],.081,.061)
 steel(g).box(x,y-.05,z,w+.14,.12,1.87)
 const n=Math.max(2,Math.round(w/1.49)),a=w/n
 for(let i=0;i<n;i++){
  g.tint(0x163467,1,kind.cell).box(x-.5*w+(i+.5)*a,y+.038,z,a-.051,.061,1.81)
 }
}
function lander(l:Layout,p:Point){
 const {x,z}=p,g=l.rock,y=l.height(x,z)+1.08
 const venus=l.id==='venus',wide=venus?2.45:1.75
 feet(l,x,z,wide,y,6)
 steel(g,dark).tube([x,y-.35,z],[x,y+.71,z],1.26,.78,15)
 for(let i=0;i<3;i++){
  const h=y+i*.31
  steel(g,i===1?amber:cream).tube([x,h,z],[x,h+.17,z],1.32-.113*i,1.31-.113*i,15)
  for(let j=0;j<12;j++){
   const a=j*TAU/12
   const c=Math.cos(a),s=Math.sin(a)
   steel(g,dark).box(x+(1.33-.11*i)*c,h+.087,z+(1.33-.11*i)*s,.079,.139,.24,-a)
  }
 }
 steel(g,rail).tube([x,y+.61,z],[x,y+1.27,z],.93,.36,16)
 if(venus){
  // Thermal shields, pressure vessel and a sunshade for a short-lived
  // fictional station. No rain reaches the surface under Venus's clouds.
  steel(g,dark).tube([x,y+1.26,z],[x,y+1.89,z],.23,.23)
  steel(g,0xc0ad82).tube([x,y+1.78,z],[x,y+2.01,z],1.34,.65,19)
  steel(g,amber).tube([x,y+2.01,z],[x,y+2.13,z],.66,.25,19)
  beacon(l,{x:x+.93,z:z+.14},y+.5,.45)
 }else{
  steel(g,dark).tube([x,y+1.08,z],[x,y+2.13,z],.154,.18)
  dish(g,x,y+2.13,z,1.1)
  for(const s of [-1,1]){
   steel(g,dark).box(x+s*1.65,y+.48,z,1,.142,.131)
   photovoltaics(l,x+3.18*s,y+.56,z,3.54)
   l.field.block(x+3.18*s,z,1.65)
  }
  beacon(l,{x:x+.66,z:z+.29},y+.79,.81)
 }
 for(const s of [-1,1]){
  const tx=x+wide*s,tz=z+1.1,ty=l.height(tx,tz)
  steel(g).tube([x,y+.59,z],[tx,ty+.19,tz],.043,.029)
  steel(g,dark).box(tx,ty+.16,tz,.49,.39,.45)
  lamp(g,s<0?0xff842e:0x5ee8da).box(tx,ty+.37,tz,.26,.062,.27)
 }
 l.field.block(x,z,wide)
}

export function relay(l:Layout,p:Point){
 const {x,z}=p,g=l.rock,y=l.height(x,z),h=l.id==='earth'?15.4:10.3
 const at=(i:number,j:number):P=>{
  const a=i*TAU/3,r=1.36-.61*j/7
  return [x+r*Math.cos(a),y+j*h/7,z+r*Math.sin(a)]
 }
 for(let i=0;i<3;i++){
  const base=at(i,0)
  base[1]=l.height(base[0],base[2])-.42
  steel(g,dark).tube(base,at(i,1),.177,.131)
  for(let j=0;j<7;j++){
   const paint=j%2?cream:l.id==='earth'?signal:rail
   steel(g,paint).tube(at(i,j),at(i,j+1),.087,.08,5,false)
   steel(g,paint).tube(at(i,j),at(i+1,j+1),.052,.049,4,false)
   steel(g).tube(at(i,j+1),at(i+1,j+1),.05,.05,4,false)
  }
  const theta=i*TAU/3,mx=x+5.33*Math.cos(theta),mz=z+5.33*Math.sin(theta)
  const foot:P=[mx,l.height(mx,mz),mz]
  steel(g,dark).tube(at(i,5),foot,.022,.028,4,false)
  steel(g,amber).box(mx,foot[1]+.13,mz,.49,.46,.49)
 }
 l.field.block(x,z,1.32)
 steel(g,dark).box(x,y+h,z,1.69,.2,1.69)
 steel(g,cream).box(x,y+h+.42,z,1.27,.67,1.09)
 beacon(l,p,y+h+.47,.53)
 const offset={x:x-3.68,z:z+1.5},base=l.height(offset.x,offset.z)
 steel(g,dark).box(offset.x,base+.56,offset.z,2.1,1.75,1.73)
 steel(g,cream).box(offset.x,base+1.23,offset.z,2.19,1.11,1.97)
 for(let i=0;i<8;i++)steel(g,rail).box(offset.x,base+.81+.108*i,offset.z+1.02,1.78,.054,.11)
 photovoltaics(l,offset.x,base+1.94,offset.z,2.34)
 l.field.block(offset.x,offset.z,1.41)
 if(l.id==='earth'){
  steel(g,dark).box(x,y+h+1.41,z,2.3,.092,.092)
  for(const side of [-1,1])steel(g,cream).tube([x+side*1.14,y+h+1.04,z],[x+side*1.14,y+h+1.74,z],.15,.12)
 }else dish(g,x-.89,y+h-1.15,z,1.27)
}

function lab(l:Layout,p:Point){
 const {x,z}=p,g=l.rock,y=l.height(x,z)+2.4
 const tint=l.id==='mars'?0xba4729:0xb99144
 // A small pressure laboratory on adjustable levelling feet.
 for(const side of [-1,1]){
  const ox=x+4.16*side
  const z0=z-2.9,z1=z+2.9
  for(const sign of [-1,1]){
   const pin=z+sign*2.35
   feet(l,ox,pin,2.25,y-1.17,4)
  }
  steel(g,cream).tube([ox,y,z0],[ox,y,z1],1.61,1.61,15)
  for(let i=0;i<5;i++){
   const a=z0+1.412*i
   steel(g,i===0||i===4?tint:0x757b7c).tube([ox,y,a],[ox,y,a+.17],1.67,1.67,15)
  }
  steel(g,dark).tube([ox,y,z1],[ox,y,z1+.25],1.29,.94,12)
  steel(g,rail).tube([ox,y,z1+.23],[ox,y,z1+.42],.89,.83,12)
  steel(g,dark).tube([ox,y,z1+.38],[ox,y,z1+.44],.63,.65,12)
  steel(g,cream).box(ox,y,z1+.46,1.18,1.61,.12)
  steel(g,dark).box(ox,y+.22,z1+.56,.71,.39,.15)
  lamp(g,0x7ad3ec).box(ox,y+.22,z1+.65,.54,.265,.06)
  for(let j=0;j<7;j++){
   steel(g,rail).box(ox,y-.83-j*.22,z1+.6+j*.27,1.37,.14,.366)
  }
  for(const s of [-1,1]){
   const x0=ox+s*.67
   steel(g,tint).tube([x0,y+.42,z1+.51],[x0,y-1.01,z1+2.54],.046)
   steel(g,tint).tube([x0,y+.42,z1+.51],[x0,y-.83,z1+.51],.046)
   steel(g,tint).tube([x0,y-1.01,z1+2.54],[x0,y-2.43,z1+2.54],.046)
  }
  for(const dz of [-1.62,0,1.62,3.67])l.field.block(ox,z+dz,1.92)
  const panelX=ox+4.53*side
  for(const dz of [-1.28,1.28]){
   const height=l.height(panelX,z+dz)+1.4
   photovoltaics(l,panelX,height,z+dz,4.35)
   l.field.block(panelX,z+dz,2.11)
  }
 }
 steel(g,rail).tube([x-3.1,y,z],[x+3.1,y,z],1.06,1.06,12)
 l.field.block(x,z,1.78)
 beacon(l,{x:x-4.1,z:z-.85},y+1.53,.61)
 dish(g,x+4.16,y+2.12,z-2.24,1.51)
}

export function stations(l:Layout){
 if(l.water)return
 const near={x:l.x+26,z:l.z-28}
 if(l.id==='moon'||l.id==='mars'){
  const p=l.id==='moon'?local(l,49,-29):{x:l.x+39,z:l.z-25}
  lab(l,p)
  site(l,'lab','Field laboratory',p,10)
  const mast={x:p.x+14,z:p.z-7}
  relay(l,mast)
 }else if(l.id==='venus'||l.id==='titan'){
  const dry=l.id==='venus'||l.height(near.x,near.z)>.36
  const p=dry?near:{x:l.x-21,z:l.z+11}
  if(l.id==='titan'&&l.height(p.x,p.z)<.12)return
  lander(l,p)
  site(l,'probe',l.id==='venus'?'Pressure probe':'Rain collector',p,5)
 }
}

// Long, submerged piles keep the instrument platform above the crest.
// The towers are fixed to the bed instead of sharing the camera's bob.
export function marine(l:Layout,liquidAt?:(x:number,z:number)=>boolean){
 const g=l.rock
 const mast=(x:number,z:number)=>{
  steel(g,dark).tube([x,-6,z],[x,1.15,z],.78,.61,12)
  steel(g,amber).tube([x,.11,z],[x,1.43,z],1.21,.94,12)
  steel(g,cream).tube([x,1.26,z],[x,1.55,z],.97,.91,12)
  beacon(l,{x,z},1.53,.83)
  steel(g,dark).box(x,3.47,z,1.53,.11,.73)
  g.tint(0x173252,1,kind.cell).box(x,3.58,z,1.38,.08,.71)
 }
 let pole={x:l.x+21,z:l.z-41}
 if(liquidAt){
  // A mapped shoreline can pass right through the landing ellipse.
  // Keep the gauge in open water, including its whole submerged pile.
  const clear=({x,z}:Point)=>liquidAt(x,z)&&liquidAt(x+2,z)&&liquidAt(x-2,z)&&liquidAt(x,z+2)&&liquidAt(x,z-2)
  for(let i=0;i<18&&!clear(pole);i++)pole=local(l,46+14*Math.floor(i/6),0,i*TAU/6)
  if(!clear(pole))return
 }
 mast(pole.x,pole.z);l.field.block(pole.x,pole.z,1.27)
 site(l,'buoy',l.id==='titan'?'Methane gauge':'Wave gauge',pole,3)
 if(l.id!=='earth')return
 const p=local(l,182,89)
 const {x,z}=p
 for(const s of [-1,1])for(const u of [-1,1]){
  const xx=x+s*11,zz=z+u*7
  steel(g,dark).tube([xx,-23,zz],[xx,9.3,zz],1.93,1.27,10)
  steel(g,amber).tube([xx,2,zz],[xx,9.4,zz],1.54,1.48,10)
  steel(g,rail).tube([xx,.8,zz],[xx,8.9,z-u*7],.42)
  steel(g,rail).tube([xx,.8,zz],[x-s*11,8.9,zz],.42)
  l.field.block(xx,zz,1.85)
 }
 steel(g,dark).box(x,9.1,z,32,1.82,21)
 steel(g,amber).box(x,10.15,z,31.7,.5,20.7)
 g.tint(cream,1,kind.window).box(x+7,13.7,z,12,6.45,12)
 steel(g,cream).box(x+7,17.1,z,12.4,.41,12.3)
 dish(g,x+8,18.3,z+1,3)
 beacon(l,{x:x+2,z:z+4},17.3,2.7)
 for(let i=0;i<3;i++){
  const q=x-11+i*3.86
  steel(g,cream).tube([q,10.3,z-3],[q,16,z-3],1.76,1.74,12)
  steel(g,dark).tube([q,12.3,z-3],[q,12.9,z-3],1.8,1.8,12)
 }
 site(l,'platform','Research platform',p,15)
}
