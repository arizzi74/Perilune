import * as T from 'three'
import {Forms,polar,tau,type P} from './forms'
import type {Site} from './site'

const night=0x141d23,slate=0x39464d,grey=0x687a80,titanium=0x89969a
const oxide=0x6a4835,amber=0xffa64a,white=0xe3fbff

// A storm anchorage made from a temporary apron of interlocking caissons.
// A single level walking surface meets the dark sand at the 110 m rim.
export function shorePad(s:Site){
 const {alloy,lamps}=s
 alloy.turn(0x4a5357,0,0,0,[[-3,110,.38],[-.27,110],[-.02,109.64],[0,109.56],[0,0]],144)
 const band=(metal:Forms,tint:number,r:number,w:number,t:number,arc:number,n=3)=>{
  metal.turn(tint,0,metal===lamps?.075:tint===night?.024:.05,0,[[0,r],[0,r-w]],n,1,false,t,arc)
 }
 for(const r of [12,26,47,63,82,91,105])band(alloy,night,r,r>90?1.2:.26,0,tau,144)
 for(let i=0;i<36;i++){
  const t=i*tau/36
  const broad=i%3===0
  band(alloy,night,103,10.7,t,.004,1)
  band(alloy,night,89,6,t,.004,1)
  band(alloy,night,81,17.4,t,.005,1)
  band(alloy,night,62,14.4,t,.005,1)
  band(alloy,night,45,17.5,t,.005,1)
  band(alloy,0x939d9d,96,broad?6.7:3.2,t+.012,.018,1)
  band(alloy,0x8c9798,80.8,.59,t+.02,.14,4)
  band(alloy,night,73,3.8,t+.036,.102,5)
  for(let j=0;j<4;j++)band(alloy,slate,72.7,3.2,t+.042+j*.025,.011,1)
  const [x,,z]=polar(t+.08,39,0)
  alloy.turn(0x191f21,x,.044,z,[[0,1.3],[0,.86]],10)
  if(!broad)continue
  band(lamps,amber,102,1.28,t+.048,.082,5)
  band(lamps,white,89,1.14,t+.07,.04,3)
  band(alloy,0xa8ac9f,26.8,.5,t-.17,.34,9)
  band(alloy,night,25.25,12.76,t,.014,1)
  for(const a of [-.04,.04])band(lamps,amber,42,.35,t+a,.025,2)
 }
 for(const sign of [-1,1]){
  for(let i=0;i<12;i++){
   const k=i===7||i===11
   alloy.block(k?0xd4c19b:0x9ba5a6,sign*4.85,.024,28+i*4.55,.65,.031,2.4)
  }
  for(const z of [-17,17]){
   alloy.block(0xc8beac,sign*13.4,.04,z,6.2,.018,.58)
   alloy.block(0xc8beac,sign*16.25,.04,z*.817,.51,.018,5.5)
  }
  for(let i=0;i<16;i++)alloy.block(slate,sign*7.9,.024,i*1.41-10.6,1.4,.03,.69)
 }
}

type Profile=readonly [z:number,y:number][]
// The landing craft have a low, broad side gate and a double skin. Local
// +Z is the direction in which a ramp runs down to the shore.
class Barge {
 private c:number
 private d:number
 constructor(readonly s:Site,readonly x:number,readonly z:number,readonly yaw:number,readonly k:number,
   readonly hull=s.alloy,readonly lights=s.lamps){
  this.c=Math.cos(yaw)
  this.d=Math.sin(yaw)
 }
 p(x:number,y:number,z:number):P{
  return [this.x+this.k*(this.c*x+this.d*z),this.k*y,this.z+this.k*(this.c*z-this.d*x)]
 }
 box(color:number,x:number,y:number,z:number,w:number,h:number,l:number,tw=w,tl=l,dx=0,dz=0,light=1){
  const k=this.k
  this.hull.block(color,...this.p(x,y,z),k*w,k*h,k*l,k*tw,k*tl,this.yaw,k*(this.c*dx+this.d*dz),k*(this.c*dz-this.d*dx),light)
 }
 light(color:number,x:number,y:number,z:number,w:number,h:number,l:number,power=2){
  const k=this.k
  this.lights.block(color,...this.p(x,y,z),k*w,k*h,k*l,undefined,undefined,this.yaw,0,0,power)
 }
 // Extrude the continuous cross-section. Closed ends let a landing pilot
 // pass behind a craft without seeing through to the lit loading bay.
 beam(color:number,x:number,width:number,profile:Profile){
  const edge=(u:number)=>profile.map(([z,y])=>this.p(u,y,z))
  const a=edge(x-width*.5),b=edge(x+width*.5)
  for(let i=0;i<a.length;i++){
   const j=(i+1)%a.length
   const age=i%2?.91:1
   this.hull.face(color,a[i],b[i],b[j],a[j],age,.92*age,.87*age,age)
   if(i>0&&i<a.length-1){
    this.hull.face(color,a[0],a[i],a[i+1],undefined,.71)
    this.hull.face(color,b[0],b[i+1],b[i],undefined,.83)
   }
  }
 }
 rod(color:number,a:P,b:P,w:number,end=w){
  this.hull.rod(color,this.p(...a),this.p(...b),this.k*w,this.k*end,6)
 }
}

function skin(b:Barge,close:boolean){
 // A deep keel, armoured lid, insulated bridge slit and clipped end boxes.
 b.beam(slate,0,158,[[22,-3],[26,3],[26,6.65],[-24,6.65],[-23,-3]])
 b.beam(grey,0,158,[[29,20],[28,24],[20,29.3],[-19,29.3],[-27,24],[-27,20]])
 b.box(slate,0,5,-12.1,155,17,26,157,31)
 b.box(night,0,19,21.5,156,1.55,12)
 b.box(titanium,0,21,28.31,151,1.04,.88)
 b.box(night,0,24,26.4,147,.88,2.74)
 b.box(slate,-12,28.2,-4,120,2.77,34,111,30)
 b.box(grey,-46,30.4,-5,40,4.71,23,34,19,1,-1.7)
 b.box(night,-46,33.7,4.77,35,1.16,1.7,34,1.49)
 b.box(grey,-45.5,34.9,-4.8,37,1.59,21,31,18,.5,-1)
 b.light(0xffcd86,-48,33.93,5.67,9,.31,.16,1.08)
 b.light(0xd2e1df,-39,33.93,5.67,4.8,.31,.16,.81)
 for(const d of [-1,1]){
  b.beam(grey,84*d,12.42,[[29,-1.7],[29,19.5],[21,29],[-21,29],[-30,20],[-28,-1.7]])
  b.beam(slate,92.4*d,5,[[26,4],[25,20],[19.1,25],[-19,25],[-25,21],[-26,4]])
  b.beam(night,d*95.7,2.6,[[24,5],[24,18],[17,23],[-16,23],[-23,20],[-22,5]])
  b.beam(grey,d*97.6,2.64,[[22,6],[22,17],[16,21],[-15,21],[-21,18],[-20,6]])
  b.box(night,d*99.25,8,-.4,1.8,10.8,31,2,27)
  b.box(slate,d*100.2,9,-.6,1.1,8.52,25,1.5,24)
  b.box(night,d*84,1,29,10.4,19,2.13)
  b.box(slate,d*84,2,30,8.8,16,2.7,8.1,2.83)
  b.light(amber,d*84,18.64,30.17,5.3,.51,.69)
  b.box(slate,d*73,28,2,9,4,36,6.1,27)
  b.rod(grey,[d*73,30,6],[d*73,37,6],.41,.2)
  b.rod(night,[d*73,36.8,6],[d*73,40,6],.19,.1)
  b.box(titanium,d*73,34.5,6,1.48,2.1,1.8,.71,1.35)
  if(close){
   for(let j=0;j<7;j++){
    const z=-10.3+3.26*j
    b.box(night,d*100.59,10,z,1.25,6.8,1.82,.81,1.25,0,-.8)
   }
   for(let j=0;j<5;j++)b.box(grey,d*84,3.4+j*2.9,31.3,7.3,.38,.9)
  }
 }
 // Sparse seams at the broad scale, with a second layer of drip edges,
 // drains, stained ribs and lift points that resolves by the landing pad.
 for(let i=0;i<15;i++){
  const x=-68.6+i*9.8
  b.box(i%3?slate:grey,x,29.14,-3.57,8.89,2.42,20,7.9,17)
  if(!close)continue
  b.box(night,x,31.49,1.2,6.4,.24,4.08)
  for(let j=0;j<4;j++)b.box(grey,x,31.64,j*1.04-.62,5.7,.32,.49)
  b.rod(i%5===1?oxide:grey,[x,24.7,27.28],[x,29.49,19.9],.38,.26)
  b.box(i%4===0?oxide:slate,x,21.49,28.78,1.1,2.24,.62,.56,.58,.21)
 }
 if(close)for(let i=0;i<9;i++){
  const u=-68+i*16.66
  b.rod(night,[u,29.2,16],[u,31.4,16],.14)
  b.rod(slate,[u,31.4,16],[u+1.6,31.4,16],.15)
  b.rod(night,[u+1.6,31.4,16],[u+1.6,29.2,16],.14)
 }
}

export function enfeil(s:Site){
 s.landmark.set(-36,31,-266)
 const steel=s.materials.alloy as T.MeshStandardMaterial
 steel.roughness=.38
 steel.metalness=.29
 steel.normalScale.set(.66,.93)
 const beached=[
  [-36,-266,.359,1.08],[224,-221,-.877,.91],[-385,-61,1.02,1.16],
  [429,183,-1.37,.91],[561,-330,-.57,.96],[-502,-476,.59,.78],
  [115,-546,-.25,1.22],[-512,277,1.59,.73]
 ]
 for(const [i,[x,z,yaw,scale]] of beached.entries()){
  const b=new Barge(s,x,z,yaw,scale)
  skin(b,i<3)
  const open=i<4
  b.box(night,0,4.78,19,157,2.1,14.4)
  for(const end of [-1,1]){
   b.box(grey,end*71.8,5,14,13,16,26,12,25)
   b.box(slate,end*72,6,26,12,14.7,4,10,5.2)
  }
  if(open)bay(b,i<2,[2,0,1,-1][i])
  else{
   b.box(slate,0,5.12,12,132,14.14,25.19)
   for(let j=0;j<20;j++){
    const u=-61.75+j*6.5
    b.box(j%5===1?slate:grey,u,7,24,5.9,11.86,3.54,5.3,3.9)
    b.box(night,u,10,25.96,5.1,5,1.45,3.7,1.71)
   }
  }
  for(const u of [-63,0,63]){
   const [px,,pz]=b.p(u,0,0)
   s.shadow(px,pz,60*scale,57*scale,.69)
  }
 }
 // Crooked lines of wave-rounded basalt break up the shore. Keep the
 // central approaches and the area swept by a loaded lighter clear.
 for(const side of [-1,1])for(let i=0;i<34;i++){
  const outer=i>10
  const z=outer?-647+s.random()*1094:27+s.random()*398
  const x=side*(outer?710+s.random()*168:271+s.random()*42)
  const count=3+Math.floor(s.random()*6)
  for(let j=0;j<count;j++){
   const r=(.29+s.random()**3)*(outer?16:4.7)
   const a=x+s.random()*54-27,b=z+s.random()*31-15
   const y=s.ground(a,b)
   s.rock.block(j%4?0x343737:0x56595a,a,y-r*.44,b,2*r,.54*r+s.random()*.61*r,1.39*r,1.12*r,.78*r,s.random()*tau,.2*r,.12*r)
  }
 }
 flotilla(s)
 carrier(s)
}

function bay(b:Barge,close:boolean,shut:number){
 const {s}=b
 for(let j=0;j<3;j++){
  const u=(j-1)*43.7
  // A deep loading bay lit from inside. The amber doors are set well
  // behind the frames, with darker air locks, benches and empty stowage.
  const gate=(x:number,y:number,d=4.26)=>b.p(u+x,y,d)
  const glow=b.lights
  b.box(night,u,6.55,2.1,43.2,12.7,3)
  for(const sign of [-1,1]){
   if(j&&sign<0)continue
   const x=u+sign*21.85
   b.box(grey,x,6.4,14,2.48,13.38,23.41,2.9,24)
   b.box(night,x,5.6,26,2.74,14.4,3.8,3.91,4.4)
   b.box(slate,x,6.1,27.3,1.87,13.24,2.4,2.88,3.1)
   b.light(amber,x,13.65,28.76,.39,3.2,.26,1.44)
  }
  if(j===shut){
   b.box(night,u,6.31,18,40.6,13.15,15)
   b.box(grey,u,7.19,25,38.94,11.44,2.1,38.84,2.2)
   for(let i=0;i<8;i++){
    const t=u-16.5+4.71*i
    b.box(i%3===0?0x667277:0x5e6667,t,7.77,26.29,4.59,10.48,.9,4.18,1.33)
    b.box(slate,t,9.24,26.87,4.2,6.9,.87,3.71,1.61,0,.24)
    b.box(0x758186,t,13.56,27.68,3.7,1.28,.97,2.9,.59)
   }
   b.box(slate,u,18,26.4,39.27,1.68,5.3,39.27,5)
   b.light(amber,u+11.7,17.1,27.42,3.1,.38,.42)
   continue
  }
  ramp(b,u,close)
  for(let i=0;i<5;i++){
   const l=-19+i*7.6,r=l+7.6
   const power=[.59,.41,.83,.62,.47][(i+j)%5]
   glow.face(0xff741e,gate(l,6.46),gate(r,6.46),gate(r,19.1),gate(l,19.1),power*.22,power*.22,power,power)
   b.box(oxide,u+l,6.1,5.3,.52,13.14,2.1,.71,2.65)
   const door=(i+j)%3!==1
   const height=door?7.2:3.37
   b.box(night,u+l+3.46,6.5,6.88,5.8,height,2.2,5.4,2.5)
   b.box(0x814f36,u+l+3.46,6.61,7.66,4.76,height-.66,1.5,4.4,1.5)
   if(door)b.light(amber,u+l+3.46,11.38,8.48,1.57,.34,.19,1.4)
   if(close){
    b.box(slate,u+l+3.51,6.45,12.3,4.71,1.71,2.14)
    b.box(oxide,u+l+3.51,8,11.2,4.04,1.47,.65)
   }
  }
  for(const v of [10.4,17.4,24.4]){
   b.box(slate,u,18.43,v,41,.86,1.67)
   for(let i=-1;i<=1;i++)b.light(0xffab46,u+12.3*i,18.14,v+.18,7.31,.43,1.32,2.86)
  }
  // The door projects past the armour as a weather hood.
  b.box(grey,u,18.75,29,39.16,1.01,12.2,39,9.3,0,-1.7)
  b.box(slate,u,18.54,34.41,39.1,1.07,1.72)
  b.light(0xffb351,u,18.09,33.2,27.07,.42,.71,2.1)
  // Soft falloff in the rain at the door, made with vertex alpha on
  // the existing mist layer rather than a light per silhouette.
  for(const z of [11,23,29]){
   s.shade.face(0xff8c32,gate(-19.1,7.05,z),gate(19.1,7.05,z),gate(19.1,18.55,z),gate(-19.1,18.55,z),1,1,1,1,[.012,.012,.124,.124])
  }
 }
}

// A hinged steel ramp meets the actual ground at the toe. The centre
// section slopes continuously through the two nonslip crawler tracks.
function ramp(b:Barge,u:number,close:boolean){
 const {s}=b,[x,,z]=b.p(u,0,62)
 const toe=(s.ground(x,z)+.24)/b.k
 const h=(v:number)=>6.92+(toe-6.92)*(v-24)/38
 const slab=(color:number,x:number,w:number,a:number,d:number,lo:number,hi:number)=>{
  b.beam(color,u+x,w,[[d,h(d)+lo],[d,h(d)+hi],[a,h(a)+hi],[a,h(a)+lo]])
 }
 slab(0x46525b,0,36.6,24,62,-1.23,0)
 b.box(night,u,6.52,22.64,36.17,.45,2.77)
 for(const side of [-1,1]){
  const rail=side*17.42
  slab(night,rail,1.22,23.91,61.73,.02,.72)
  slab(grey,rail,.73,25.41,59.42,.66,.91)
  slab(slate,side*10,8.52,26,60,-.12,.18)
  b.rod(grey,[u+side*18,16.9,22.3],[u+rail,h(47),47],.23,.12)
  b.rod(slate,[u+side*18,16.9,22.3],[u+rail,h(37)+3,37],.47,.31)
  if(close)for(let i=0;i<17;i++)slab(night,side*10,8.24,26.8+i*1.93,27.23+i*1.93,.16,.29)
  for(const d of [29,41,55])b.light(amber,u+rail,h(d)+.94,d,.83,.15,1.77,1.39)
 }
 // An amber footprint tapers into the wet iron in front of each bay.
 for(let i=0;i<6;i++){
  const a=-16.6+i*5.5,d=a+5.51
  const p=(x:number,v:number)=>b.p(u+x,h(v)+.37,v)
  const hot=.14+.25*Math.sin(i*Math.PI/6)
  s.shade.face(0xff8731,p(a,56),p(d,56),p(d,24),p(a,24),.4,.4,.86,.86,[0,0,hot,hot])
 }
 for(let i=0;i<4;i++){
  const d=63.32+i*4.08,half=12.4-i*1.62
  const ground=(x:number,v:number):P=>{
   const [a,,c]=b.p(u+x,0,v)
   return [a,s.ground(a,c)+.21,c]
  }
  const fade=.13*(1-i*.25),f=.13*(1-(i+1)*.25)
  s.shade.face(0xc87833,ground(-half,d),ground(half,d),ground(half-1.6,d+4.08),ground(-half+1.6,d+4.08),1,1,.6,.6,[fade,fade,f,f])
 }
}

// Ice-dark carrier hulls hover over the water. Scale, heading and lane
// height separate the flagship from the smaller transports. Two instanced
// batches share the same matrix palette for the metal and the lights.
function flotilla(s:Site){
 const metal=new Forms(),glow=new Forms()
 const b=new Barge(s,0,0,0,1,metal,glow)
 b.beam(0x45535b,0,184,[[28,3],[28,20],[23,28],[-22,28],[-32,17],[-31,5],[-23,-2],[18,-2]])
 b.beam(slate,11,127,[[19,27],[11,35],[-13,35],[-20,27]])
 b.beam(night,-5,172,[[20,-6],[27,1],[-29,1],[-21,-6]])
 b.box(slate,-16,34,-1,56,5.5,20,44,12,4)
 b.light(0xffcf7a,27,20,28.23,55,.86,.61,1.82)
 for(const sign of [-1,1]){
  b.beam(slate,sign*100,16,[[24,3],[22,22],[16,26],[-16,26],[-29,18],[-28,4],[-20,0],[17,0]])
  b.beam(0x21292f,sign*109,4,[[19,4],[19,19],[15,22],[-13,22],[-21,16],[-20,5]])
  b.box(night,sign*66,25,-5,21,6,36,13,35)
  b.box(slate,sign*73,-11,0,26,11,44,31,43)
  b.light(white,sign*72,-11.4,22,12,1,2.01,2.8)
  b.light(amber,sign*103,19,22.5,4,1.15,1.91)
 }
 for(let i=0;i<9;i++){
  const x=i*16-64
  b.box(slate,x,6.1,28,14.4,12.7,2.92,12.3,4.7)
  b.box(night,x,12,29.52,12.1,3.8,1.51)
  b.light(white,x,-6.49,-3,11,.84,30,1.71)
 }
 // [east, elevation, shore normal, yaw, scale]
 const ships=[
  [513,132,-1210,-.87,2.22],
  [-110,117,-1884,-.23,1.18],[1302,215,-1664,.74,2.53],
  [-1614,120,-1006,.91,1.39],[941,66,-1061,.8,.86],
  [-132,321,-2874,-.43,1.42],[1168,315,-2842,-.33,2.53],
  [1271,176,1507,1.74,2.06],[-1536,111,962,1.35,1.73],
  [-410,78,-1101,1.43,.93],[-1010,211,-1732,-.72,.72],
  [-1577,219,-2475,.76,1.07],[274,182,-2186,.23,.81]
 ]
 const hulls=new T.InstancedMesh(metal.geometry(17),s.materials.alloy,ships.length)
 const lights=new T.InstancedMesh(glow.geometry(1),s.materials.lamps,ships.length)
 for(const mesh of [hulls,lights]){
  mesh.name=mesh===hulls?'Enfeil offshore transports':'Offshore deck lights'
  mesh.frustumCulled=false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  s.group.add(mesh)
 }
 const pose=new T.Object3D()
 const update=(time:number,_eye:T.Vector3,low:boolean)=>{
  const t=s.reduced?.matches?0:time
  hulls.count=lights.count=low?9:ships.length
  for(let i=0;i<hulls.count;i++){
   const [x,y,z,yaw,k]=ships[i]
   const phase=2.71*i+t*(.031+i*.0013)
   pose.position.set(x+84*Math.sin(phase),y+9*Math.sin(phase*1.47),z+44*Math.cos(phase))
   pose.rotation.set(.032*Math.cos(phase),yaw+.08*Math.sin(phase*.94),-.05+.04*Math.sin(phase),'YXZ')
   pose.scale.setScalar(k);pose.updateMatrix()
   hulls.setMatrixAt(i,pose.matrix);lights.setMatrixAt(i,pose.matrix)
  }
  hulls.instanceMatrix.needsUpdate=lights.instanceMatrix.needsUpdate=true
 }
 update(0,pose.position,false)
 s.animate.push(update)
}

// A station-keeping carrier hangs above the rain line. The broad annular
// shell frames recessed floodlight grids visible only from below.
function carrier(s:Site){
 const metal=new Forms(),lit=new Forms(),frame=new T.Group()
 frame.name='Enfeil deployment carrier'
 metal.turn(0x26343e,0,0,0,[[-117,0],[-117,362],[-103,419],[-77,486],
  [-46,544],[-25,580],[-14,592],[-3,595],[14,582],[52,526],
  [89,439],[126,274],[143,144],[143,0]],80,.79)
 metal.turn(night,0,0,0,[[-18,586],[-14,598],[-5,601],[7,599],[11,579]],80,.79)
 metal.turn(slate,0,0,0,[[105,337],[120,350],[138,309],[153,194],[153,0]],68,.79)
 metal.turn(night,0,0,0,[[-147,0],[-147,88],[-132,121],[-114,132]],40,.91)
 for(let i=0;i<32;i++){
  const t=tau*i/32
  const p=(u:number,h:number,r:number):P=>[Math.sin(t+u)*r,h,Math.cos(t+u)*r*.79]
  for(const [a,d] of [[-.092,-.005],[.003,.091]]){
   const tone=i%5?0x374651:0x303d48
   metal.face(tone,p(a,-118,365),p(d,-118,365),p(d,-86,483),p(a,-86,483),.42,.51,.74,.66)
   metal.face(tone,p(a,-86,483),p(d,-86,483),p(d,-49,547),p(a,-49,547),.67,.75,.98,1)
  }
  metal.rod(slate,p(.096,-116,367),p(.096,-45,552),5.41,3.8,5)
  if(i%4===0)lit.rod(amber,p(.04,-46,550),p(.08,-46,550),1.87,1.87,5)
 }
 for(const sign of [-1,1]){
  const x=sign*216
  metal.block(night,x,-133,0,142,19,282,149,291)
  for(const z of [-71,71]){
   metal.block(slate,x,-137,z,132,9,132,133,132)
   lit.block(0x85a4aa,x,-137.5,z,120,1.9,120)
   for(let j=0;j<=4;j++){
    const d=j*30-60
    lit.block(white,x+d,-141,z,2.7,3,121,undefined,undefined,0,0,0,2.6)
    lit.block(white,x,-141.4,z+d,121,2.36,2.9,undefined,undefined,0,0,0,2.6)
   }
  }
  metal.block(slate,sign*412,42,-7,122,51,180,118,121,-54*sign)
 }
 s.mount(metal,s.materials.alloy,'Carrier shell',frame,65)
 s.mount(lit,s.materials.lamps,'Carrier light wells',frame)
 s.group.add(frame)
 const move=(time:number)=>{
  const t=s.reduced?.matches?0:time
  frame.position.set(-479-53*Math.sin(t*.012),429+6*Math.cos(t*.041),-1500+30*Math.cos(t*.01))
  frame.rotation.set(.012,-.25-.03*Math.cos(t*.016),-.073,'YXZ')
 }
 move(0)
 s.animate.push(move)
}
