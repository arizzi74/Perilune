import * as T from 'three'
import {Forms,polar,tau,type P} from './forms'
import type {Site} from './site'
import {breakers,type Shoal} from './surf'
import {cypress} from './landscape'
import {skiffs} from './movement'
import {plumes} from './weather'

const charcoal=0x293232,marble=0xd0cdc0,gilt=0xac7838,bronze=0x65523a,steel=0x728089
const storm=0x384459,pewter=0x9099a1,ebony=0x181b24,brine=0x325965,quartz=0xb6DBD9

// Survey the exposed rim of each reef for the surf. The rock itself
// has three irregular bearings: a foot, a notch and a wind-scoured lip.
function stack(s:Site,reefs:Shoal[],x:number,z:number,r:number,d:number,h:number,moss=false){
 const n=r>70?26:9,foot:P[]=[],notch:P[]=[],crest:P[]=[]
 const stone=s.pick([0x454947,0x535f62,0x454344,0x545450])
 for(let i=0;i<n;i++){
  const t=tau*i/n,k=.94+.2*s.random(),dx=r*Math.sin(t)*k,dz=d*Math.cos(t)*k
  foot.push([x+dx,-13,z+dz])
  notch.push([x+dx*.94,Math.min(.46*h,8.5),z+dz*.94])
  crest.push([x+dx*.8,h*(.78+s.random()*.37),z+dz*.8])
 }
 for(let i=0;i<n;i++){
  const j=(i+1)%n
  s.rock.face(stone,foot[i],foot[j],notch[j],notch[i],.18,.18,.51,.49)
  s.rock.face(stone,notch[i],notch[j],crest[j],crest[i],.49,.51,.91,1.14)
  s.rock.face(moss?0x587343:stone,crest[i],crest[j],[x,h*.87,z],undefined,.97,1.14,.91)
 }
 reefs.push([x,z,.95*r,.95*d])
}

function signal(s:Site,x:number,y:number,z:number,height:number){
 const pole=s.alloy
 pole.rod(charcoal,[x,y,z],[x,y+height,z],.81,.39,6)
 const w=height*.4,h=height*.97
 const geo=new T.PlaneGeometry(w,h,12,18)
 const cloth=new T.Mesh(geo,new T.MeshStandardMaterial({roughness:.88,color:0x913022,side:T.DoubleSide}))
 cloth.name='Sword hall pennant'
 cloth.position.set(x+w*.5,y+height*.48,z)
 s.group.add(cloth)
 const p=geo.attributes.position as T.BufferAttribute
 p.setUsage(T.DynamicDrawUsage)
 let last=NaN
 s.animate.push((time,eye,low)=>{
  cloth.visible=eye.distanceToSquared(cloth.position)<3800**2
  const t=s.reduced?.matches?0:low?Math.floor(time*15)/15:time
  if(!cloth.visible||t===last)return
  last=t
  for(let i=0;i<p.count;i++){
   const u=i%13/12,v=Math.floor(i/13)/18
   p.setX(i,(u-.5)*w-.12*w*u*Math.sin(u*4-2.7*t+x)**2)
   p.setY(i,(.5-v)*h+u*h*.039*Math.sin(5.5*u-2.41*t+z))
   p.setZ(i,u*w*.24*Math.sin(12*u+2.6*v-4.9*t+x)+w*.03*Math.sin(2.4*t+v*5)*u)
  }
  p.needsUpdate=true
  geo.computeVertexNormals()
 })
}

// Broad at the heel, nearly a knife edge at the tip. A second,
// offset bevel scatters sunlight along each curved surface.
function sail(s:Site,x:number,y:number,z:number,h:number,side:number){
 const a=s.stone
 const point=(u:number,w:number,d:number):P=>[
  x+side*(h*.18*u*u-w*h*.16*(1-u**2.5)),y+u*h,z+d*h*.066*(1-u*.92)]
 for(let i=0;i<36;i++){
  const t=i/36,u=(i+1)/36
  const curve=(q:number)=>[point(q,0,-.08),point(q,.72,1),point(q,1,.42),
   point(q,1,-.38),point(q,.64,-1)]
  const lo=curve(t),hi=curve(u)
  for(let k=0;k<5;k++){
   const j=(k+1)%5,color=k===2?bronze:k===3?charcoal:i===5||i===6?steel:marble
   const l=(.64+.54*t)*(k===0?1.18:.82)
   if(side<0)a.face(color,lo[k],lo[j],hi[j],hi[k],l,l*.88,l*.98,l*1.11)
   else a.face(color,lo[j],lo[k],hi[k],hi[j],l*.91,l,l*1.08,l*.99)
  }
  const p=point(t,0,0),q=point(u,0,0)
  s.alloy.rod(gilt,p,q,1.46,1.45,5)
 }
}

export function ginaz(s:Site){
 const a=s.stone,m=s.alloy,reefs:Shoal[]=[]
 const x=-67,z=-645
 s.landmark.set(x,187,z)
 stack(s,reefs,x,z,274,213,51,true)
 a.turn(charcoal,x,0,z,[[1,224],[64,194],[74,169],[74,0]],86,.824)
 a.turn(marble,x,0,z,[[51,209],[54,227],[61,223],[65,200]],85,.822)
 for(let j=0;j<4;j++){
  const r=169-18*j,y=73+j*26
  a.turn(charcoal,x,y,z,[[0,r],[24,r-9],[27,r-6],[28,0]],64,.791)
  a.turn(marble,x,y,z,[[24,r-9],[32,r+26],[37,r+21],[42,r-16],[42,0]],71,.79)
  for(let i=0;i<29;i++){
   const u=tau*i/29
   const [px,,pz]=polar(u,r,0,x,z)
   m.block(i%2?bronze:marble,px,y,z+(pz-z)*.804,3.8,25,5.1,3.1,6.3,u)
  }
 }
 for(const sign of [-1,1]){
  const cx=x+sign*116
  sail(s,cx,48,z+48,sign===1?401:358,sign)
  sail(s,cx+sign*63,43,z-78,289,sign)
  a.block(marble,x+sign*229,11,z+31,114,52,157,92,139)
  signal(s,x+sign*42,195,z,49)
  // Narrow roofed crossings connect the sea stacks.
  for(let i=0;i<12;i++){
   const v=x+sign*(238+i*49)
   const level=41+7.5*Math.sin(i*Math.PI/11)
   a.block(marble,v,level,z+68,49.5,4,36)
   a.block(charcoal,v,level+4,z+68,49.5,1.8,27)
   a.block(marble,v,-12,z+63,12,level+12,32,8,21,0,sign*4)
   for(const dz of [51,84]){
    m.block(bronze,v,level+4,z+dz,2.1,23.5,2.2)
    m.block(marble,v,level+27.5,z+dz,49.32,2.9,3.1)
   }
  }
  for(const [u,v,r] of [[504,68,124],[783,63,169],[876,-161,103]]){
   const b=x+u*sign
   stack(s,reefs,b,z+v,r,r*.94,52,true)
   a.turn(marble,b,0,z+v,[[32,r*.77],[61,r*.74],[68,r*.75],[68,0]],42)
   a.turn(charcoal,b,0,z+v,[[65,r*.68],[93,r*.61],[94,r*.48]],40)
   a.turn(marble,b,0,z+v,[[92,r*.76],[96,r*.75],[113,r*.54],[114,0]],42)
   for(let j=0;j<13;j++){
    const u=tau*j/13
    cypress(s,b+Math.sin(u)*r*.8,41,z+v+Math.cos(u)*r*.78,15+s.random()*32,true)
   }
   signal(s,b,114,z+v,35)
  }
 }
 for(let i=0;i<48;i++){
  const y=1+i*1.55
  a.block(i%9?marble:gilt,x,y,z+330-i*3.93,116-i*.44,2.12,6)
 }
 for(let i=0;i<52;i++){
  const sign=i%2?1:-1,u=sign*(252+s.random()*644),v=-434+455*s.random()
  const r=6+s.random()*33
  stack(s,reefs,u,v,r,r*.7,6+s.random()*17)
 }
 for(let j=0;j<3;j++){
  const cx=295+j*99,cz=-302-j*74
  a.turn(marble,cx,0,cz,[[-12,61],[15,49],[17,55],[17,0]],30)
  a.turn(charcoal,cx,0,cz,[[17,49],[18,46],[18,0]],40)
  a.turn(gilt,cx,0,cz,[[18.28,27],[18.28,26]],44)
  reefs.push([cx,cz,54,54])
 }
 breakers(s,reefs)
 skiffs(s,2)
}

// A sea farming settlement. The two floating sorting barges move as a
// unit on each swell. Hard mooring posts stay fixed in the shallows.
function floatHouse(s:Site,x:number,z:number,scale:number){
 const group=new T.Group(),hull=new Forms(),light=new Forms()
 group.position.set(x,-.1,z);group.name='Soostone tender'
 group.scale.setScalar(scale)
 hull.block(ebony,0,-4,0,58,8,23,67,25)
 hull.block(pewter,-6,4,1,39,7,21,36,19)
 hull.block(brine,-13,11,0,21,6,14,18,11)
 hull.block(quartz,-13,17,0,25,.91,15)
 for(let i=0;i<5;i++){
  hull.rod(steel,[7+5*i,3,7],[7+5*i,17,2],.54,.38,5)
  hull.rod(steel,[7+5*i,17,2],[7+5*i,4,-8],.38,.54,5)
  light.block(0x9beee4,-18+i*3,14,6.34,2,1.7,.91,2,1,.0,0,0,3.1)
 }
 hull.rod(pewter,[-9,16,0],[-7,31,0],.57,.29)
 s.mount(hull,s.materials.alloy,'Tender hull',group,24)
 s.mount(light,s.materials.lamps,'Cabin lights',group)
 s.group.add(group)
 s.animate.push(time=>{
  const t=s.reduced?.matches?0:time
  group.position.y=.54*Math.sin(.63*t+x)+.18*Math.cos(1.47*t+z)
  group.rotation.set(.044*Math.sin(t*.73+x),x>0?.48:-.37,.026*Math.cos(t*.49+z))
 })
}
function pearl(s:Site,x:number,y:number,z:number,r:number){
 const g=new T.SphereGeometry(r,66,38)
 const p=g.attributes.position
 const paint=new Float32Array(p.count*3)
 const c=new T.Color()
 for(let i=0;i<p.count;i++){
  const t=p.getY(i)/r,u=p.getX(i)/r,v=p.getZ(i)/r
  const wave=Math.sin(t*17+2.61*v+u*6.28+.67*Math.sin(t*31+u*25))
  c.setHSL(.56+.139*wave,.264,.622+.114*t+.043*wave).toArray(paint,i*3)
 }
 g.setAttribute('color',new T.BufferAttribute(paint,3))
 const opal=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,metalness:.482,roughness:.181,envMapIntensity:2.81}))
 opal.name='Nacre observatory'
 opal.position.set(x,y,z)
 s.group.add(opal)
}
export function buzzell(s:Site){
 const a=s.stone,m=s.alloy,reefs:Shoal[]=[]
 s.landmark.set(47,208,-687)
 for(let j=0;j<8;j++){
  const d=j*tau/8
  const [x,,z]=polar(d,260,0,47,-687)
  const r=82+23*Math.sin(d)
  stack(s,reefs,x,z,r*1.21,r*1.17,29)
  a.turn(storm,x,0,z,[[-24,r],[24,r*.78],[55,r*.68],[65,r*.72],[71,r*.68],[71,0]],48)
  a.turn(pewter,x,0,z,[[56,r*.68],[62,r*.76],[66,r*.81],[71,r*.74],[74,r*.61]],49)
  a.turn(brine,x,0,z,[[71,r*.63],[86,r*.56],[98,r*.34],[99,0]],46)
  for(let i=0;i<18;i++){
   const angle=i*tau/18
   s.lamps.turn(j%3?0xffdda1:0x96eddf,x,0,z,[[48,r*.718,2.9],[51,r*.708,3.1]],4,1,false,angle,.204)
  }
  a.rod(steel,[x,64,z],[47,119,-687],9,12,7)
 }
 a.turn(ebony,47,0,-687,[[-23,223],[11,195],[83,147],[122,191],[149,204],[161,171],[170,164],[170,0]],82)
 a.turn(pewter,47,0,-687,[[146,204],[152,209],[154,198],[168,164]],80)
 a.turn(brine,47,0,-687,[[166,164],[178,141],[179,0]],76)
 a.turn(charcoal,47,0,-687,[[173,112],[205,78],[230,46],[293,63],[296,0]],60)
 pearl(s,47,286,-687,93)
 // Nacre collector vanes cup the observatory. A narrow submerged web
 // of supports remains inside the conservative flight obstruction map.
 for(let k=0;k<31;k++){
  const arc=k*tau/31
  const edge=308+43*Math.sin(arc-1.6)
  a.turn(k%3?pewter:quartz,47,0,-687,[[8,213],[56,189],[93,177],[179,158],[236,139],[edge,126],[edge-12,121],[239,126],[170,145],[39,176]],4,1,false,arc,.113)
  if(k%2===0)s.lamps.turn(0xbdeadc,47,0,-687,[[edge-14,126.73,2.4],[edge-11,126.58,2.8]],3,1,false,arc,.072)
 }
  for(const sign of [-1,1]){
  for(let i=0;i<9;i++){
   const x=sign*(394+i*67),z=-511-44*Math.sin(i*.674)
   const y=45+79*s.random()
   a.turn(i%2?storm:steel,x,0,z,[[-17,37],[17,31],[68,22],[y+45,19],[y+61,24],[y+66,0]],22)
   m.turn(quartz,x,0,z,[[y+47,22],[y+54,24],[y+56,26]],22)
   a.rod(brine,[x-52,35,z],[x+52,35,z],4,6,7)
   reefs.push([x,z,35,35])
  }
  for(let i=0;i<23;i++){
   const x=sign*(284+534*s.random()),z=-192-143*s.random()
   stack(s,reefs,x,z,7+14*s.random(),7+19*s.random(),3+18*s.random())
  }
 }
 floatHouse(s,-257,-287,.96)
 floatHouse(s,218,-235,.82)
 plumes(s,[[-246,6,-338],[302,6,-241],[-504,4,-289]],0xc3e6ee,123,24,213,.19)
 breakers(s,reefs)
}
