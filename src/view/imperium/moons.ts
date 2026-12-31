import * as T from 'three'
import {Forms,randomSequence,tau,type P} from './forms'
import {crag} from './landscape'
import type {Site} from './site'

const dark=0x1b1b20,iron=0x504b48,basalt=0x585352,ash=0x8c8479,ivory=0xc6bca7,ochre=0xa2693d
const gold=0xc89b5b,signal=0xffac43,white=0xe6f3ff
const cx=-78,cz=-930,rx=821,rz=656

// The loaded hauler spans 55 m across the track. Include its overhang
// on the bends, then raise the roof with the terrain on the far rim.
// The closest point is still 235 m beyond the centre of the pad.
export function caravanClearance(x:number,z:number){
 const u=(x-cx)/rx,v=(z-cz)/rz,r2=u*u+v*v
 return r2<.89||r2>1.12?-Infinity:Math.min(73,50-.03*z)
}

// A sealed freight caravan. The runners carry all the way through
// the chassis, with a battery of suspensors beneath each pressure tank.
function caravan(s:Site){
 const chassis=new Forms(),lit=new Forms(),shadow=new Forms()
 chassis.block(dark,0,-4,0,28,8,82,32,89)
 chassis.turn(ash,0,6,0,[[-42,0],[-42,9],[-36,13],[25,13],[37,10],[41,7],[41,0]],14,.72,true,0,tau,.62)
 chassis.turn(iron,0,8,0,[[31,11.4],[36,11.5],[44,9],[45,0]],13,.56,true,0,tau,.64)
 chassis.block(iron,-6,12,26,17,5,21,17,15)
 chassis.block(dark,-6,17,26,17.1,3,14,16,13)
 chassis.block(ivory,-6,20,26,18,1.3,15,16,13)
 for(let i=0;i<5;i++){
  const z=-32+i*12
  chassis.turn(i===1?ochre:ivory,0,6,z,[[0,12.9],[.9,13.8],[10,13.8],[11,12.9]],12,.74,true,0,tau,.62)
  chassis.block(iron,0,15,z+5.5,9,2,7)
 }
 for(const d of [-1,1]){
  const x=d*15
  chassis.block(iron,x,-7,-1,6.4,12,81,7,82)
  chassis.block(ash,x,4,-1,8,4,85,6,77)
  chassis.block(dark,x,-3,39,7,7,7)
  lit.block(white,x,1,42.7,5.6,1.3,.72)
  lit.block(signal,x,-1,-42,5,1.2,1.5)
  lit.block(signal,-6+d*8.15,18,26,.36,1,7)
  for(let i=0;i<8;i++){
   const z=-36+10*i
   chassis.block(i%4?ivory:ochre,x,-6,z,8,8,9,8.5,7.6)
   chassis.block(dark,x,-8,z,6,2,8)
   lit.block(signal,x+d*4.32,.21,z,.7,.81,4.7)
   chassis.rod(iron,[x,7,z],[x*.69,14,z-2],.83,.69)
  }
 }
 for(let i=0;i<4;i++)lit.block(white,i*3.3-11,18,33.2,2.8,1.1,.52)
 // The relief under the orbiting train is sampled just once. Take the
 // highest point under a loaded sled, then smooth the neighbouring crests
 // to avoid a sudden climb over an isolated piece of ejecta.
 const n=256
 const ground=(t:number,d:number)=>{
  const x=cx+Math.sin(t)*(rx+d),z=cz+Math.cos(t)*(rz+d)
  return s.ground(x,z)-(x*x+z*z)/(2000*s.world.radiusKm)
 }
 const sample=Float32Array.from({length:n},(_,i)=>ground(i*tau/n,0))
 const peak=sample.map((h,i)=>Math.max(h,ground(i*tau/n,31),ground(i*tau/n,-31)))
 const envelope=peak.map((h,i)=>{
  for(let j=-5;j<=5;j++)h=Math.max(h,peak[(n+i+j)%n])
  return h
 })
 const loft=envelope.map((h,i)=>.5*h+.25*(envelope[(i+n-1)%n]+envelope[(i+1)%n]))
 const shape=(angle:number,r:number):P=>[r*21*Math.sin(angle),0,r*51*Math.cos(angle)]
 for(let i=0;i<18;i++){
  const t=i*tau/18,u=(i+1)*tau/18
  const p=shape(t,.78),q=shape(u,.78)
  shadow.face(0x151515,[0,0,0],p,q,undefined,1,1,1,1,[.84,.77,.77])
  shadow.face(0x151515,p,shape(t,1),shape(u,1),q,1,1,1,1,[.77,0,0,.77])
 }
 // Distinctly separated trains of large ore haulers and smaller escorts.
 const cars=[[0,1.43],[-.211,1.14],[-.401,1.11],[-.574,.87],[.33,.81],[.516,1.27],
  [2.28,1.13],[2.49,1.31],[2.684,.88],[-1.81,1.31],[-1.614,.94]]
 const batch=(f:Forms,m:T.Material,name:string)=>{
  const mesh=new T.InstancedMesh(f.geometry(9),m,cars.length)
  mesh.name=name;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  s.group.add(mesh)
  return mesh
 }
 const convoy=batch(chassis,s.materials.alloy,'Mouse Trail caravan')
 const lamps=batch(lit,s.materials.lamps,'Caravan lamps')
 const shades=batch(shadow,s.materials.shade,'Caravan shadows')
 const pose=new T.Object3D()
 let last=-1,detail=false
 s.animate.push((time,_,low)=>{
  const t=s.reduced?.matches?0:time
  if(t===last&&detail===low)return
  last=t;detail=low
  const total=low?9:cars.length
  let shadows=0
  for(let i=0;i<total;i++){
   const [lag,k]=cars[i]
   const a=t*.013+lag-.115,co=Math.cos(a),si=Math.sin(a)
   const x=cx+rx*si,z=cz+rz*co,angle=Math.atan2(rx*co,-rz*si)
   const step=(a/tau+1)*n,j=Math.floor(step)%n,u=step-Math.floor(step)
   const h=loft[j]*(1-u)+loft[(j+1)%n]*u
   const y=sample[j]*(1-u)+sample[(j+1)%n]*u
   const pitch=(loft[(j+n-1)%n]-loft[(j+1)%n])/(2*rx*tau/n)
   pose.rotation.set(Math.atan(pitch),angle,0,'YXZ')
   pose.position.set(x,h+11*k+2+.28*Math.sin(t*.34+i),z)
   pose.scale.setScalar(k);pose.updateMatrix()
   convoy.setMatrixAt(i,pose.matrix);lamps.setMatrixAt(i,pose.matrix)
   if(h-y>6)continue
   pose.rotation.set(0,angle,0)
   pose.scale.setScalar(k*(1-T.MathUtils.smoothstep(h-y,1,6)))
   pose.position.set(x+4,y+.42,z-2)
   pose.updateMatrix()
   shades.setMatrixAt(shadows++,pose.matrix)
  }
  convoy.count=lamps.count=total;shades.count=shadows
  for(const field of [convoy,lamps,shades])field.instanceMatrix.needsUpdate=true
 })
}

// The cuttings expose layers of pale breccia beneath the rim. A low
// pressure house shelters the haulage cables from the ejecta field.
function quarry(s:Site,x:number,z:number,sign:number){
 const {alloy:a,stone,lamps}=s,y=s.ground(x,z)
 stone.block(basalt,x,y-86,z,161,97,135,118,83)
 a.block(dark,x,y+11,z,119,15,85)
 a.block(ash,x,y+26,z,126,6,92,122,85)
 for(let i=-6;i<=6;i++){
  const u=x+i*8.6
  a.block(iron,u,y+11,z+43,2.3,15,6)
  lamps.block(i%4?signal:white,u+2.6,y+21,z+43,4,1.5,.9)
 }
 for(const d of [-1,1]){
  const p=x+d*45
  a.turn(ivory,p,y+32,z,[[0,13],[17,13],[22,9],[23,0]],12)
  a.turn(ochre,p,y+32,z,[[4,13.3],[9,13.3]],12)
  a.rod(dark,[p,y+53,z],[p,y+79,z],1.2,.46)
  lamps.block(signal,p,y+79,z,1.45,1.44,1.4)
 }
 s.shadow(x,z,107,94,.8)
 if(sign<0)return
 // A cantilever and its return cables descend over the crater floor.
 const top=y+168
 for(const d of [-1,1]){
  const w=z+17*d
  a.rod(iron,[x+36,y+27,w],[x,top,w],8,4,6)
  a.rod(ash,[x-32,y+27,w],[x,top,w],7,4,6)
  a.rod(ash,[x+82,y+88,w],[x-238,y+101,w],6,3,5)
  a.rod(iron,[x+82,y+88,w],[x,top,w],2.2,2.1,5)
  for(const length of [117,231])a.rod(iron,[x,top,w],[x-length,y+93+length*.033,w],1.3,1.2,6)
  const belt=x-230
  const bottom=s.ground(belt,w)+11
  a.rod(dark,[belt,bottom,w],[belt,y+101,w],1.54)
  a.block(ochre,belt,bottom-31,w,21,42,18,18,13)
 }
 a.block(iron,x,top-5,z,16,9,43)
 a.block(ochre,x+70,y+62,z,28,26,38)
 for(let j=0;j<20;j++){
  const u=x+62-j*15,v=y+89+j*.61
  a.block(j%4?ash:ochre,u,v,z,2.4,7,37)
  if(j%2===0)lamps.block(signal,u,v+7,z+17,2,1.43,1.58)
 }
}

export function arvon(s:Site){
 s.landmark.set(cx,81,cz)
 caravan(s)
 if(s.prepared)return
 const random=randomSequence(7851)
 quarry(s,cx+460,cz-55,1)
 quarry(s,cx-435,cz+97,-1)
 // A ruptured central peak and nested whorls of impact melt, all
 // anchored to the same crater floor as the altimeter.
 for(let i=0;i<12;i++){
  const t=i*2.39,x=cx+Math.sin(t)*(13+i*11),z=cz+Math.cos(t)*(11+i*7)
  const r=94-i*4.8,y=s.ground(x,z)
  crag(s,x,z,r,r*.81,y+r*(1.71+random()*.97),i%4?basalt:ash,ivory,y-r*.61)
 }
 for(let i=0;i<79;i++){
  const t=(i+random())*tau/79,r=424+random()*59
  const x=cx+Math.sin(t)*r,z=cz+Math.cos(t)*r,y=s.ground(x,z)
  if(Math.abs(x-cx)>377&&Math.abs(z-cz)<153)continue
  const w=14+random()**2*46
  s.rock.block(i%3?ash:basalt,x,y-32,z,w*1.6,38+w*.41,34,w*.83,12,t,7,5)
  for(let j=0;j<6;j++){
   const a=t+(j-2.5)*.021,d=r+random()*37
   const u=cx+Math.sin(a)*d,v=cz+Math.cos(a)*d,high=s.ground(u,v)
   s.rock.block(j%2?ivory:ash,u,high-8,v,3+w*.31,11+random()*w*.49,9,2,4,a,.8,-1.4)
  }
 }
 // The pale track curls from the outer ejecta apron toward the basin.
 for(let i=0;i<110;i++){
  const t=i/109,x=-394-1133*t,z=-178-441*t*t+74*Math.sin(t*7.7)
  const w=3+random()**2*19
  for(let j=0;j<3;j++){
   const u=x+random()*28,v=z+random()*38,y=s.ground(u,v)
   s.rock.block(j?ivory:ash,u,y-6,v,w,6+w*.44,w*.74,w*.56,w*.43,i*1.43,-2,2)
  }
 }
 for(const side of [-1,1]){
  for(let i=0;i<8;i++){
   const x=cx+side*(1034+i*72),z=-696-random()*1110,y=s.ground(x,z)
   const w=65+random()*70
   crag(s,x,z,w,w*1.4,y+w*(.59+random()*1.14),basalt,ash,y-66)
  }
 }
}

const eyeX=-41,eyeY=219,eyeZ=-685,pivot=121

// The eclipse stop swings about a pivot in the sill of the sight.
// A bore through both the arm and disc picks out the sky on axis.
function occultor(s:Site){
 const metal=new Forms(),lit=new Forms(),lever=pivot-4
 metal.turn(dark,0,lever,0,[[-8,10],[-8,57],[-4,62],[2,62],[6,58],[8,37],[9,9],[-8,10]],64,1,true)
 for(const r of [12,35,55,59]){
  metal.turn(r===55?ochre:gold,0,lever,0,[[5,r],[9,r],[9,r-1.6],[5,r-1.6]],51,1,true)
 }
 for(let i=0;i<32;i++){
  const t=tau*i/32
  metal.turn(i%4?iron:gold,0,lever,0,[[9.24,53],[9.24,i%4?47:38]],1,1,true,t,.035)
 }
 for(const d of [-1,1]){
  metal.rod(gold,[d*13,-11,0],[d*23,lever-46,0],4.6,2.1,8)
  metal.rod(iron,[d*7,-7,0],[d*9,lever-37,0],6.1,3.8,8)
  lit.block(signal,d*16,24,4,1.3,17,1.7)
 }
 metal.turn(iron,0,0,0,[[-13,0],[-13,17],[14,17],[16,12],[16,0]],28,1,true)
 lit.turn(signal,0,lever,0,[[9.4,11,1.6],[9.4,9,2]],42,1,true)
 lit.turn(0xf1bd7f,0,lever,0,[[9.67,55,.54],[9.67,53,.81]],72,1,true)
 for(let i=0;i<13;i++)lit.turn(0xffac65,0,lever,0,[[9.76,51,.77],[9.76,48,.43]],4,1,true,i*tau/13,.17)
 const arm=s.mount(metal,s.materials.alloy,'Eclipse sight',s.group,19)
 s.mount(lit,s.materials.lamps,'Sighting aperture',arm)
 arm.position.set(eyeX,eyeY-pivot,eyeZ)
 s.animate.push(time=>arm.rotation.z=s.reduced?.matches?0:.34*Math.sin(time*.057-.29))
}

// Each radial voussoir is cut from a separate block. Its outer edge
// follows a different centre to the bore, leaving a crescent of stone.
function megalith(s:Site){
 const {stone,alloy:a,lamps}=s
 const random=randomSequence(3108),x=eyeX,y=eyeY,z=eyeZ
 const point=(t:number,r:number,d:number,outer=false):P=>[
  x+r*Math.sin(t)+(outer?44:0),y-r*Math.cos(t)+(outer?29:0),z+d
 ]
 const count=51
 for(let i=0;i<count;i++){
  const t=tau*i/count,end=t+tau/count-.0018
  const crown=.5-.5*Math.cos(t)
  const r=262+random()*15+11*Math.sin(5*t)+13*crown
  const d=57+random()*11,back=-63-random()*22
  const tint=i%9===1?ash:i%5===3?0x756f66:0x9e9584
  const p=point(t,159,d),q=point(end,159,d)
  const u=point(t,r,d-16,true),v=point(end,r,d-16,true)
  const b=point(t,159,back),c=point(end,159,back)
  const k=point(t,r,back,true),l=point(end,r,back,true)
  stone.face(tint,p,u,v,q,.42,.83,1,.48)
  stone.face(tint,k,b,c,l)
  stone.face(basalt,p,q,c,b)
  stone.face(tint,u,k,l,v)
  stone.face(ash,p,b,k,u)
  stone.face(ash,q,v,l,c)
  // Groove in the face, incomplete where a stone has sheared away.
  if(i%7!==3){
   const f=(t:number,h:number)=>{
    const l=point(t,159,d),r1=point(t,r,d-16,true)
    return [l[0]+(r1[0]-l[0])*h,l[1]+(r1[1]-l[1])*h,l[2]+(r1[2]-l[2])*h+.44] as P
   }
   for(const [w,h] of [[.33,.36],[.81,.827]]){
    a.face(i%3?iron:ochre,f(t,w),f(t,h),f(end,h),f(end,w))
   }
   // The calendar is read from the dark side of the stones. Fine gold
   // bars mark each pair of lunar passages. A severed block stays dark.
   const band=(a:number,b:number,h0:number,h1:number,tone:number,gain:number)=>{
    const start=t+(end-t)*a,stop=t+(end-t)*b
    lamps.face(tone,f(start,h0),f(start,h1),f(stop,h1),f(stop,h0),gain,gain*.81,gain*.82,gain)
   }
   band(.062,.932,.752,.769,0xedc490,.38)
   band(.03,.951,.129,.15,0xface96,.71)
   for(let j=0;j<3;j++){
    const u=j*.272+.17
    band(u,u+.053,.167,j===1&&i%3===0?.524:.211+.067*((2*i+j)%2),0xffbd73,j===1?.92:.46)
   }
   if(i%5===1)band(.237,.76,.636,.699,0xdaa462,.705)
  }
  if(i%5===1){
   const mid=(t+end)*.5
   const u=point(mid,152,d+5),w=point(mid,r+7,d-13,true)
   a.rod(iron,u,w,5.6,3.1)
   a.rod(gold,[u[0],u[1],u[2]+3.9],[w[0],w[1],w[2]+3.9],3.1,2.1)
  }
 }
 // The two lips, polished inside edge and radial scale line a dark core.
 a.turn(dark,x,y,z,[[-79,162],[67,162],[72,156],[72,143],[-61,143],[-76,147],[-79,162]],112,1,true)
 for(const r of [144,158])a.turn(gold,x,y,z,[[69,r+2],[74,r+1],[74,r-1],[69,r-1]],112,1,true)
 for(let i=0;i<180;i++){
  const t=i*tau/180
  a.turn(i%5?ivory:gold,x,y,z,[[73,156],[73,i%5?153:147]],1,1,true,t,.009)
  if(i%6===0){
   lamps.turn(0xecac63,x,y,z,[[74.5,145,.88],[74.5,143.5,.9]],5,1,true,t,.176)
   lamps.turn(signal,x,y,z,[[62,142.6,1.4],[58,142.6,1.9]],2,1,true,t,.039)
  }
 }
 // The pivot runs through the two cheeks of the instrument. Both
 // supports stop clear of the moving counterweight and front scale.
 for(const d of [-1,1]){
  const h=y-pivot
  a.block(iron,x,h-38,z+d*28,41,46,16,24,14)
  a.rod(gold,[x,h,z+d*12],[x,h,z+d*37],7,8,13)
 }
}

function finger(s:Site,x:number,z:number,h:number,dx:number){
 const {stone,alloy:a,lamps}=s
 // Long fissures divide the sighting stones along the five valley axes.
 for(const d of [-1,1]){
  const p=x+d*35
  stone.block(0x877e70,p,-67,z,65,h+67-(d<0?61:0),117,21,26,0,dx-d*19,-81)
  a.block(iron,p,11,z+58,16,h-101,11,6,8,0,dx*.81-d*9,-104)
  a.block(gold,p+6*d,43,z+41,2,h-152,5,1.5,4,0,dx*.65-d*8,-81)
  stone.block(basalt,x+d*76,-22,z+6,63,h*.67,156,18,57,0,dx*.62-d*39,-62)
  a.rod(iron,[p,18,z+59],[p-d*21+dx,h-(d<0?74:13),z-68],2.41,.7)
 }
 a.block(dark,x,-19,z+48,13,h*.74,19,6,5,0,dx*.7,-83)
 for(let i=0;i<9;i++){
  const t=.19+i*.09,u=x+dx*.7*t,v=z+57-88*t,h1=-19+h*.74*t
  a.block(iron,u,h1,v,21,4,12)
  if(i===1||i===7)lamps.block(signal,u,h1+1,v+6,13,1.4,1.4)
 }
 s.shadow(x,z,171,134,.8)
}

export function krelln(s:Site){
 s.landmark.set(eyeX,eyeY,eyeZ)
 occultor(s)
 if(s.prepared)return
 megalith(s)
 const {stone,alloy:a}=s
 // The old aperture sits on a stack of five shallow foundation courses.
 for(let i=0;i<5;i++){
  const u=i*.04,w=777-51*i
  stone.block(i%2?ash:basalt,7,9*i-22,-684,w,31,358-22*i,w-14,338-22*i,u)
 }
 for(let i=0;i<18;i++){
  const w=218-4*i,z=-338-12.5*i
  stone.block(i%3?ash:0x706861,eyeX,-12,z,w,15+i*2.39,17,w-1,15)
  a.block(i%6?iron:gold,eyeX,2.92+i*2.39,z+6,w-3,.29,1.56)
 }
 for(const d of [-1,1]){
  for(let i=0;i<9;i++){
   const h=14+i*4.8,x=eyeX+d*(121-i*3.4),z=-347-i*25
   stone.block(basalt,x,-27,z,29,h+27,24,31,22)
   a.block(ochre,x,h,z,22,1.5,16)
   if(i%3===0)s.lamps.block(signal,x,h+1.5,z,12,.87,3)
  }
  // Narrow stelae cast an hour scale across the processional shelf.
  for(let i=0;i<11;i++){
   const x=d*(207+39*i),z=-401+Math.cos(i*.39)*57,h=29+9*Math.sin(i*.83)+i*4
   stone.block(i%4?ash:iron,x,-13,z,24,h+13,26,9,11,0,-d*7,-17)
   a.block(gold,x-d*7,h-.4,z-17,9.3,3,11)
   if(i%3===0)a.block(iron,x,h*.4,z+3,4,11,4,3.5,2,0,-2,-4)
   s.shadow(x,z,34,41,.63)
  }
 }
 for(const [x,z,h,dx] of [[-378,-746,293,-61],[-753,-824,393,-159],[-1210,-951,504,-226],
  [518,-762,331,117],[996,-930,461,223]]){
  finger(s,x,z,h,dx)
 }
 const random=randomSequence(6843)
 for(let i=0;i<44;i++){
  const x=(i%2?1:-1)*(309+random()*1121),z=-492-random()*498
  const y=s.ground(x,z),r=28+random()*50
  crag(s,x,z,r,r*1.25,y+r*(.29+random()*.83),i%4?basalt:ash,ash,y-33)
 }
 s.shadow(7,-669,464,268,.87)
}
