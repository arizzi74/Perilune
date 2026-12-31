import * as T from 'three'
import {Forms,polar,randomSequence,tau,type P,type Section} from './forms'
import type {Site} from './site'

const iron=0x5e5551,coal=0x211e21,bronze=0x977153,brass=0xc6955c,gold=0xe6b66e
const ash=0x89817b,flint=0x534e49,slate=0x39383a,verdigris=0x476259
const amber=0xff9949,pearl=0xffdeb1,warning=0xff4b17,ice=0xbeeaff

// Every facade has a different crop and a different level of occupancy.
// A single mipmapped texture lets the distant windows merge into a warm
// light without drawing or animating millions of subpixel rectangles.
function workers(){
 const random=randomSequence(6730151),n=512,rgba=new Uint8Array(n*n*4)
 const pen=new T.Color()
 for(let j=0;j<64;j++){
  const service=j%7===0||j%11===5
  const occupancy=service?.15:.37+.47*random()
  let ward=0
  for(let i=0;i<64;i++){
   if(i%4===0)ward=random()
   const hue=random()
   const warm=hue<.13?0xbdd4ef:hue<.54?0xffcb95:hue<.8?0xff9951:0xffe6cc
   const lit=ward<occupancy&&random()<.83
   const shade=lit?.21+.77*random()**1.67:0
   const width=service?7:2+Math.floor(random()*4)
   const blind=service?5:random()<.35?4:2
   pen.setHex(warm)
   for(let v=0;v<8;v++)for(let u=0;u<8;u++){
    const k=4*((j*8+v)*n+i*8+u)
    const pane=u>0&&u<=width&&v>=blind&&v<7
    const stripe=u===0||v===0
    const light=shade*(pane?(v===6?.73:1):.011)
    const base=stripe?1:pane?2:4
    rgba[k]=base+Math.min(250,light*pen.r*245)
    rgba[k+1]=base+Math.min(250,light*pen.g*231)
    rgba[k+2]=base+Math.min(250,light*pen.b*216)
    rgba[k+3]=255
   }
  }
 }
 const map=new T.DataTexture(rgba,n,n)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.magFilter=T.LinearFilter
 map.minFilter=T.LinearMipmapLinearFilter
 map.generateMipmaps=true
 map.needsUpdate=true
 return map
}

class Facades{
 private positions:number[]=[]
 private indices:number[]=[]
 private tex:number[]=[]
 private color:number[]=[]
 private random=randomSequence(1544)

 band(a:P,b:P,c:P,d:P,levels:number,light:number){
  const dx=Math.hypot(b[0]-a[0],b[2]-a[2])
  const u=Math.floor(this.random()*64)/64,v=Math.floor(this.random()*64)/64
  const w=Math.max(1,Math.round(dx*.34))/64,h=levels/64
  const i=this.positions.length/3
  this.positions.push(...a,...b,...c,...d)
  this.indices.push(i,i+1,i+2,i+2,i+3,i)
  this.tex.push(u,v,u+w,v,u+w,v+h,u,v+h)
  for(const t of [.76,.83,1,.92]){
   const f=t*light
   this.color.push(f,f,f)
  }
 }

 apply(s:Site){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(this.color,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(this.tex,2))
  geo.setIndex(this.indices)
  geo.computeBoundingSphere()
  const map=workers()
  const material=new T.MeshBasicMaterial({map,vertexColors:true,side:T.DoubleSide})
  material.addEventListener('dispose',()=>map.dispose())
  const windows=new T.Mesh(geo,material)
  windows.name='Vernii apartment lights'
  s.group.add(windows)
 }
}

function cable(a:Forms,u:P,v:P,sag:number,w:number){
 let p=u
 for(let i=1;i<=9;i++){
  const t=i/9
  const q:P=[u[0]+t*(v[0]-u[0]),u[1]+t*(v[1]-u[1])-sag*4*t*(1-t),u[2]+t*(v[2]-u[2])]
  a.rod(coal,p,q,w,w,4)
  p=q
 }
}

// Each port meets the lift bridges exactly at radius 260. Keep the
// principal loading pier low so the bore is visible from deck level.
function pier(s:Site,glass:Facades,a:number,main:boolean){
 const {alloy,stone,lamps}=s
 const sin=Math.sin(a),cos=Math.cos(a)
 const at=(u:number,y:number,d:number):P=>[u*cos+d*sin,y,d*cos-u*sin]
 const block=(batch:Forms,tint:number,u:number,y:number,d:number,w:number,h:number,l:number,tw=w,tl=l)=>{
  const [x,,z]=at(u,y,d)
  batch.block(tint,x,y,z,w,h,l,tw,tl,a)
 }
 const span=main?277:187
 stone.block(slate,...at(0,-470,420),171,419,231,96,164,a)
 block(alloy,iron,0,-59,417,123,26,223,187,276)
 block(stone,flint,0,-34,405,157,31,264,188,279)
 block(alloy,coal,0,-4,260+span*.5,main?105:79,4,span)
 block(alloy,slate,0,-2.5,260+span*.5,main?129:104,2.52,span)
 // Inlaid brass rails, transverse expansion joints and a bank of vents
 // in the outer face make the last stretch legible from a moving lift.
 block(alloy,iron,0,-14,263,main?123:99,10,6)
 for(let i=-5;i<=5;i++){
  const u=i*(main?10:8)
  block(alloy,coal,u,-12,261,6.6,6,2)
  block(lamps,i===0?pearl:amber,u,-9,260.7,4.2,.51,.81)
  block(alloy,bronze,u-3.41,-15,261.3,.51,11,2.5)
 }
 for(let i=0;i<32;i++){
  block(alloy,coal,0,.03,262+i*(span-6)/32,main?52:34,.02,.15)
 }
 for(const side of [-1,1]){
  const u=side*(main?39:28)
  const w=side*(main?11:7)
  block(alloy,bronze,w,.046,260+span*.5,.34,.15,span)
  block(alloy,ash,w+side*.8,.047,260+span*.5,.36,.15,span)
  for(let i=0;i<18;i++){
   const d=260+(i+.5)*span/18
   block(alloy,iron,u,-.74,d,23,.81,span/18-.67)
   block(lamps,pearl,u-side*9,.081,d,.32,.067,3.8)
   block(lamps,i%3?amber:pearl,w+side*2,.056,d,.24,.046,3.1)
   block(alloy,bronze,u-side*12,.079,d,.54,.11,span/18)
   if(i%3)continue
   const r=u+side*15
   block(alloy,coal,r,.05,d,1,3.48,1)
   block(lamps,amber,r,3.54,d,.84,.42,.81)
  }
  block(alloy,brass,u+side*15,2.97,260+span*.5,.39,.39,span)
  for(let j=0;j<5;j++){
   const v=side*(main?73:62),d=301+j*32,h=15+11*(j%3)
   block(stone,ash,v,-72,d,24,72+h,39,19,29)
   block(alloy,coal,v,h,d,24,4,32)
   block(alloy,bronze,v,h+4,d,21,1,31)
   const p=at(v-9,h-7,d-15.5),q=at(v+9,h-7,d-15.5)
   glass.band(p,q,[q[0],h,q[2]],[p[0],h,p[2]],2,2.3)
   for(let k=0;k<4;k++)block(alloy,iron,v+side*10,-46,d+k*5-9,3,44,2)
   block(alloy,bronze,v,h-7,d-15.5,20,1,1.3)
   for(let k=0;k<3;k++){
    const b=d-9+k*7.9
    block(alloy,slate,v-side*10,-1,b,4,h-7,4)
    if((j+k)%3===0)block(lamps,amber,v-side*12,h-13,b,1,3,1)
   }
  }
  // Machines awaiting inspection, behind the low guardrail.
  for(let i=0;i<6;i++){
   const d=283+21*i,v=u-side*(i%2===0?1:7)
   block(alloy,coal,v,.21,d,4.6,1.14,9.3)
   block(alloy,i%3?verdigris:brass,v,1.35,d,4.8,2.4,8.6,4.4,7.9)
   block(alloy,iron,v,3.76,d,4.9,.26,8.5)
   for(let j=0;j<4;j++)block(alloy,coal,v,1.41,d+j*2-3,4.94,2.67,.16)
   block(lamps,pearl,v,2.58,d-4.37,1.7,.29,.26)
  }
  for(const d of [335,382]){
   block(alloy,coal,u,-5,d,1.6,24,2.7,.67,1.1)
   block(alloy,bronze,u-side*3,19,d,8,.93,2.2)
   block(lamps,pearl,u-side*6,18.3,d,3.6,.68,2)
  }
  if(main){
   for(let i=0;i<3;i++){
    const d=472+i*28
    block(stone,flint,side*117,-470,d,71,495,44,39,23)
    block(alloy,iron,side*117,25,d,29,33,22)
    block(alloy,coal,side*117,58,d,46,5,21)
    for(let j=0;j<6;j++)block(lamps,amber,side*117-11+4*j,52,d-11.1,2.3,4,1)
   }
  }
 }
 if(!main){
  block(stone,slate,0,-71,452,80,163,57,51,43)
  block(alloy,coal,0,0,422,24,28,13,22,10)
  block(alloy,bronze,0,26,416,27,3,7)
  for(const v of [-10,10])block(lamps,amber,v,1,415,1,24,1)
  glass.band(at(-23,43,425),at(23,43,425),at(23,77,425),at(-23,77,425),9,1.54)
  block(alloy,bronze,0,81,427,57,3,15)
  for(let i=-7;i<=7;i++){
   const d=i*3.1
   block(alloy,iron,d,32,423,.47,48,5)
   block(alloy,coal,d,34,425,2,7,5)
  }
 }
}

// Local +Z points out of the open barrel toward the arriving lift.
// Rotate the whole assembly on its cradle. The far end recedes behind
// the port side of the hull and the other side reveals the bare frames.
const rim=(a:number,r:number,z:number):P=>[r*Math.sin(a),-r*Math.cos(a),z]
function vessel(s:Site,parent:T.Group,glass:Facades){
 const hull=new Forms(),lights=new Forms()
 const random=randomSequence(59127)
 const turn=parent.rotation.y,origin=parent.position
 const local=(u:number,v:number,w:number):P=>[
  origin.x+u*Math.cos(turn)+w*Math.sin(turn),origin.y+v,origin.z+w*Math.cos(turn)-u*Math.sin(turn)
 ]
 const cabin=(a:number,r:number,z:number)=>local(...rim(a,r,z))
 // A double hull with a deep clear throat and alternating internal rails.
 hull.turn(coal,0,0,0,[[-1638,209],[-1611,218],[-42,216],[-19,212],[0,203],[3,171],
  [-12,168],[-1500,165],[-1620,144],[-1638,194],[-1638,209]],96,1,true)
 for(let i=0;i<17;i++){
  const z=-81-88*i
  hull.turn(i%3?slate:bronze,0,0,z,[[0,169],[0,161],[-15,159],[-21,170]],52,1,true)
  lights.turn(i%3?0xffaf52:pearl,0,0,z,[[0,159,1.7],[-2,156,3.8],[-9,156,2.6],[-11,159,1.7]],51,1,true)
  lights.turn(0xef8b31,0,0,z,[[-21,163,.85],[-23,163,1.77]],48,1,true)
  if(i<8)hull.turn(iron,0,0,z,[[-11,212],[-9,233],[7,236],[10,214]],64,1,true)
 }
 for(let i=0;i<30;i++){
  const a=i*tau/30
  hull.rod(iron,rim(a,160,-33),rim(a,156,-1509),3.7,4.1)
  lights.rod(i%5?amber:ice,rim(a,157,-73),rim(a,151,-1322),1.51,1.11,4)
  for(let j=0;j<17;j++){
   const z=-24-j*88,b=a+.034,t=a+.176
   const gain=(i%5===0?2.54:4.7)+1.2*Math.sin(i+j*5.87)
   glass.band(cabin(b,161,z),cabin(b,161,z-51),cabin(t,161,z-51),cabin(t,161,z),6,gain)
   if(j<7&&i%3===0){
    hull.turn(brass,0,0,z,[[-54,161],[-51,151],[-49,161]],3,1,true,b,.14)
    lights.turn(pearl,0,0,z,[[-51,150,3],[-49,150,3]],3,1,true,b,.14)
   }
  }
  // Narrow unplated slots expose the keel and its longitudinal stiffeners.
  hull.rod(coal,rim(a,228,-24),rim(a,237,-1530),7,8)
  const start=-16-42*(i%3)
  for(let j=0;j<4;j++){
   const z=start-j*392
   if((i===4||i===5||i===8||i===11)&&j===0)continue
   const tone=i%5===0?0xc68a4d:i%3===0?0xebbc79:0xcfa468
   const r=241+random()*5
   hull.turn(tone,0,0,z,[[-386,r-6],[-381,r],[-14,r],[0,r-9]],5,1,true,a+.009,.191)
   hull.turn(bronze,0,0,z,[[-136,r],[ -129,r+2],[-121,r]],5,1,true,a+.009,.191)
  }
  hull.turn(i%2?brass:gold,0,0,0,[[-49,223],[-10,222],[11,211],[17,188],[7,182],[-9,179]],6,1,true,a+.011,.188)
  const n=4+Math.floor(random()*6)
  for(let j=0;j<n;j++){
   const t=a+.016+j*.018
   hull.rod(iron,rim(t,193,15),rim(t,204,15),1.5,1.02,4)
   if(j%3===0)lights.rod(pearl,rim(t,195,17),rim(t,198,17),.95,.81,4)
  }
 }
 hull.turn(bronze,0,0,0,[[9,183],[15,179],[18,177],[18,173],[7,169],[-12,168]],101,1,true)
 lights.turn(0xffb33e,0,0,0,[[10,170,2.3],[14,168,4.6],[11,164,1.86]],98,1,true)
 lights.turn(0xffc26e,0,0,0,[[16,179,1.4],[18,181,1.24]],93,1,true)
 lights.turn(0xffdda2,0,0,-1530,[[0,0,8],[0,56,4],[0,156,.5]],52,1,true)
 // Two fixed overhead saddles carry the hull while the moving gantry
 // works on its nose. Their vertical ties pair up at the ceiling.
 for(const z of [-301,-1329]){
  hull.turn(coal,0,0,z,[[-32,238],[-30,254],[-21,262],[21,262],[30,254],[32,238]],88,1,true)
  hull.turn(brass,0,0,z,[[-18,263],[-17,266],[-11,266],[-10,263]],88,1,true)
  for(const sign of [-1,1]){
   for(const dz of [-19,19]){
    hull.rod(bronze,[sign*231,95,z+dz],[sign*231,586,z+dz],5.4,8.7,7)
    hull.rod(iron,[sign*166,199,z+dz],[sign*231,478,z+dz],3,6)
   }
   hull.block(slate,sign*231,406,z,44,74,67)
   hull.block(iron,sign*231,478,z,53,119,79,79,97)
   hull.block(bronze,sign*231,597,z,102,15,127)
   for(let j=0;j<5;j++)lights.block(amber,sign*231,429+j*6,z+35,29,1.21,2)
  }
 }
 // A longitudinal roof truss ties the saddles to one another and to
 // the vault. Thin suspension rods alone disappear at steep angles.
 for(const sign of [-1,1]){
  for(const h of [463,551]){
   hull.block(iron,sign*231,h,-813,31,16,1210)
   hull.block(bronze,sign*231,h+16,-813,35,3,1210)
   for(let i=0;i<18;i++){
    const z=-331-58*i
    hull.block(coal,sign*231,h-4,z,38,27,6)
    if(i%2===0)lights.block(pearl,sign*231,h+4,z+19,37,2,21)
    if(h===463){
     hull.rod(iron,[sign*231,478,z],[sign*231,552,z-58],5)
     hull.rod(bronze,[sign*231,478,z-58],[sign*231,552,z],3.7)
    }
   }
  }
  for(let i=0;i<5;i++){
   const z=-312-248*i
   hull.rod(slate,[sign*231,568,z],[sign*231,612,z],9,17,7)
   hull.block(iron,sign*231,582,z,43,30,57,98,114)
  }
 }
 s.mount(hull,s.materials.alloy,'Guild hull under construction',parent,68)
 s.mount(lights,s.materials.lamps,'Keel lights',parent)
}

// Each travelling bridge carries two oppositely mounted welding heads.
// The crown rotates on bearings outside the solid hull, independently
// of the faster inspection carriage just ahead of the open throat.
function carriage(s:Site,parent:T.Group,outer:boolean){
 const steel=new Forms(),glow=new Forms()
 const r=outer?277:228,n=outer?12:7
 const track=new T.Group()
 parent.add(track)
 track.position.z=outer?-87:44
 steel.turn(outer?iron:coal,0,0,0,[[-18,r-5],[-18,r+5],[15,r+5],[19,r+2],[19,r-3],[15,r-5],[-18,r-5]],101,1,true)
 steel.turn(bronze,0,0,0,[[18,r+2],[23,r+1],[23,r-2],[18,r-3]],103,1,true)
 for(let k=0;k<n;k++){
  const a=k*tau/n,arc=tau/n
  const working=k%3===1
  const size=working?.31:.21
  const top=working?r+37:r+27
  steel.turn(outer?bronze:slate,0,0,0,[[-23,r+4],[-14,top],[16,top-5],[31,r+9],[24,r]],7,1,true,a,size)
  steel.turn(coal,0,0,0,[[23,r+2],[27,r],[24,r-15],[16,r-17],[-17,r-16],[-20,r]],7,1,true,a+.016,size-.033)
  glow.turn(amber,0,0,0,[[28,r+5,3],[28,r-1,2.4]],8,1,true,a+.034,size-.05)
  for(let j=0;j<9;j++){
   const t=a+size+(arc-size)*j/9
   steel.rod(iron,rim(t,r+2,9),rim(t+.047,r+14,11),1.46,1.13)
   steel.rod(brass,rim(t+.047,r+14,11),rim(t+.079,r+2,9),1.83,1.26)
   if(j%3===0)glow.rod(pearl,rim(t,r+9,13),rim(t+.016,r+9,13),1.08)
  }
  if(!working)continue
  const t=a+size*.5
  for(const sign of [-1,1]){
   const p=rim(t+sign*.085,top-9,24),q=rim(t+sign*.061,r-5,outer?142:52)
   const tip=rim(t+sign*.026,r-31,outer?153:55)
   steel.rod(coal,p,q,8,7.2,7)
   steel.rod(gold,q,tip,8,4,7)
   steel.rod(bronze,rim(t+sign*.09,r+1,19),tip,4.4,3.8,6)
   glow.rod(ice,tip,rim(t+sign*.023,r-39,outer?147:49),3.24,.61,6)
  }
 }
 s.mount(steel,s.materials.alloy,outer?'Plating gantry':'Inspection track',track,25)
 s.mount(glow,s.materials.lamps,'Assembly tools',track)
 s.animate.push(time=>{
  const t=s.reduced?.matches?0:time
  track.rotation.z=outer?.22+.049*t:-.48-.119*t
 })
}

function dock(s:Site,glass:Facades){
 const group=new T.Group()
 group.position.set(42,88,-936)
 group.rotation.y=.383
 s.group.add(group)
 vessel(s,group,glass)
 carriage(s,group,true)
 carriage(s,group,false)
 const {stone,alloy,lamps}=s
 // Two massive hoists grow out of the substructure. Slung diagonals
 // leave a broad opening to read the depth of the half-built ship.
 for(const side of [-1,1]){
  const x=side*428
  stone.block(flint,x,-470,-884,183,952,253,118,167,0,side*46,-47)
  alloy.block(coal,x+side*22,-288,-733,105,731,98,65,57,0,side*21,-64)
  for(let i=0;i<7;i++){
   const h=-290+113*i
   const u=x+side*(i*6+5),z=-711-i*10
   alloy.block(iron,u,h,z,116,17,113,117,129)
   alloy.block(bronze,u,h+17,z,119,4,134)
   for(let j=0;j<13;j++){
    const v=u+(j-6)*7
    alloy.block(coal,v,h+21,z+31,5,59,25)
    if(j%4!==0)lamps.block(j%3?amber:pearl,v,h+26,z+44,2.6,31,.97)
   }
   alloy.block(coal,u,h+15,z+53,87,9,38)
   alloy.block(bronze,u,h+25,z+55,94,1.63,38)
   glass.band([u-42,h+16,z+73],[u+42,h+16,z+73],[u+42,h+23,z+73],[u-42,h+23,z+73],2,2.6)
   for(const sign of [-1,1]){
    const v=u+sign*53
    alloy.block(verdigris,v,h+19,z+33,12,93,26,6,16,0,side*6,-10)
    alloy.rod(bronze,[v,h+14,z+57],[v+side*6,h+107,z+39],1.28)
    alloy.rod(iron,[v,h+22,z+57],[v-sign*14,h+28,z+65],2.2)
    alloy.rod(coal,[v,h+103,z+28],[v-sign*19,h+90,z+21],4,6)
   }
   for(let j=0;j<6;j++){
    const v=u+side*(64+j*2)
    alloy.rod(j===1?bronze:iron,[v,h+11,z+17-j*16],[v+side*6,h+113,z+7-j*16],1.94)
   }
  }
  // Detail the inward-facing crane cheeks, which are visible throughout
  // the platform descent. Each bay is a separate technical gallery.
  for(let i=0;i<12;i++){
   const y=-325+i*65,u=side*(341+i*6)
   const z=-757-i*6
   alloy.block(iron,u,y,z,52,54,24,49,21,0,side*3,-6)
   alloy.block(coal,u,y+41,z,67,13,39)
   alloy.block(bronze,u,y+54,z,69,2.5,42)
   glass.band([u-28,y+43,z+20],[u+28,y+43,z+20],[u+28,y+51,z+20],[u-28,y+51,z+20],3,2.4)
   for(let j=0;j<9;j++){
    const v=u+j*5.7-23
    alloy.block(i%3?slate:verdigris,v,y+2,z+9,4,36,14,2,11,0,side*3,-4)
    if((i*3+j)%7===0)lamps.block(amber,v,y+5,z+15,1.5,15,2)
   }
  }
  for(const z of [-844,-1019]){
   const pivot:P=[side*455,458,z]
   const elbow:P=[side*271,395,z]
   const brace:P=[side*455,631,z-70]
   alloy.rod(coal,pivot,elbow,28,21,8)
   alloy.rod(bronze,brace,elbow,9,7)
   alloy.rod(iron,brace,pivot,26,23,8)
   alloy.rod(iron,brace,[side*579,661,z-135],26,39,7)
   // Roller bed, traction motor and hanging calibration weight.
   alloy.turn(coal,side*455,458,z,[[-54,18],[-51,41],[45,41],[49,31],[51,0]],28,1,true)
   alloy.turn(brass,side*455,458,z,[[49,29],[53,25],[53,20],[49,18]],24,1,true)
   alloy.block(iron,side*265,369,z,59,45,57,38,61)
   alloy.turn(coal,side*249,408,z,[[-41,0],[-41,22],[38,22],[41,0]],28,1,true)
   for(const dx of [-11,11]){
    const v=side*244+dx
    alloy.rod(coal,[v,403,z],[v,317,z],1.35)
    alloy.rod(iron,[v,348,z],[v,317,z],2.68)
    alloy.block(bronze,v,313,z,11,22,12,7,9)
    lamps.block(amber,v,314,z+7,8,2,1.13)
   }
   for(let j=0;j<7;j++){
    const h=485+j*23
    alloy.turn(j%3?slate:bronze,side*455,h,z-(h-458)*.4,[[-3,34],[1,36],[5,36],[9,27]],16)
    if(j%2===0)lamps.turn(amber,side*455,h,z-(h-458)*.4,[[0,36],[2,37]],18)
   }
   alloy.rod(iron,elbow,[side*235,442,z],18,11,7)
   for(let j=0;j<6;j++){
    alloy.rod(iron,[side*(449-27*j),468-8*j,z],[side*(404-27*j),390,z],3.2)
   }
   alloy.block(iron,side*357,381,z,201,14,23)
   alloy.rod(bronze,[side*267,378,z+13],[side*447,378,z+13],2)
  }
  alloy.block(bronze,side*301,371,-838,78,23,51,83,56)
  for(let j=0;j<8;j++){
   lamps.block(0xffce81,side*301+j*7-23,373,-811,5,12,4,5,4,0,0,0,3.8)
  }
 }
 // The transit gallery above the slip is visible before the lift
 // reveals the entire barrel. Its lower arch mirrors the hull.
 const rail=(t:number,d:number,z:number):P=>[468*t,526-122*t*t+d,z]
 for(let i=0;i<32;i++){
  const u=i/16-1,v=(i+1)/16-1
  for(const z of [-778,-807]){
   for(const h of [0,38]){
    alloy.rod(h?bronze:iron,rail(u,h,z),rail(v,h,z),5.5,5.5,6)
   }
   alloy.rod(slate,rail(u,0,z),rail(v,38,z),3.7)
   alloy.rod(iron,rail(v,0,z),rail(u,38,z),1.71)
  }
  alloy.rod(iron,rail(u,38,-790),[468*u,589,-790],2.1)
  if(i%3===0)lamps.rod(pearl,rail(u,-5,-773),rail(u+.035,-5,-773),1.12)
 }
 alloy.block(slate,0,574,-790,937,24,46)
 alloy.block(iron,0,598,-790,962,6,61)
 for(let i=-16;i<16;i++){
  const x=29*i
  alloy.block(bronze,x,570,-788,3.8,32,55)
  glass.band([x+2,579,-766],[x+27,579,-766],[x+27,595,-766],[x+2,595,-766],4,2.8)
  if(i%4===0){
   alloy.block(iron,x,604,-789,12,96,19,45,29)
   lamps.block(amber,x,578,-760,2,17,.92)
  }
 }
}

type Tower={x:number,z:number,r:number,end:number,hung:boolean,sides:number,a:number,tone:number}
function district(s:Site,glass:Facades,b:Tower,near:boolean){
 const {x,z,r,end,hung,sides,a,tone}=b
 const {stone,alloy,lamps}=s
 const random=randomSequence((x*13+z*79)|0)
 const base=hung?700:-470
 const levels=hung?5:near?9:7
 const elev=(t:number)=>base+(end-base)*t
 const radius=(t:number)=>r*(hung?(1-.23*t-.68*t**3):(1-.23*t-.14*t**4))
 const corner=(i:number,t:number,d=0)=>polar(a+i*tau/sides,radius(t)+d,elev(t),x,z)
 const band=(m:Forms,color:number,y:number,d:number,width:number,h:number)=>{
  m.turn(color,x,y,z,[[0,d],[0,d+width],[h,d+width],[h,d]],sides,1,false,a)
 }
 const section:Section[]=[]
 for(let j=0;j<=levels;j++)section.push([elev(j/levels),radius(j/levels)] as const)
 if(hung)section.reverse()
 if(hung)section.unshift([end,0])
 else section.push([end,0])
 stone.turn(tone,x,0,z,section,sides,1,false,a)
 for(let j=0;j<levels;j++){
  const t=j/levels,k=(j+.83)/levels
  const y=elev(t),d=radius(t)
  if(j>0)band(alloy,j%2?iron:coal,y-4,d-4,j%3?7:13,j%3?6:9)
  if(hung&&j===levels-1)continue
  const span=Math.abs(elev(k)-y),n=Math.max(2,Math.round(span/4))
  const gain=.62+random()*1.34
  for(let i=0;i<sides;i++){
   if((i+j)%7===0||random()<.18)continue
   const l=t+.12/levels
   const p=corner(i,l,2),q=corner(i+1,l,2),u=corner(i+1,k,2),v=corner(i,k,2)
   glass.band(p,q,u,v,n,gain)
   if(near&&i%3===0){
    alloy.rod(coal,p,v,3,2.1,4)
    if(!hung&&i%4===0)lamps.rod(amber,corner(i,l,5.1),corner(i,l+.021,5.1),1.07,1.07,4)
   }
  }
 }
 // The roofs on the inverted wards are narrow crystal points. A metal
 // collar transfers the load of the dwelling to a cluster of ceiling bolts.
 if(hung){
  const high=elev(.063)
  band(alloy,bronze,high,r*.918,r*.14,11)
  const tip=corner(0,1)
  alloy.rod(verdigris,[x,end+17,z],[x,end-32,z],r*.14,.72,6)
  lamps.rod(ice,tip,[x,end-29,z],1.2,.23,4)
  for(let j=0;j<sides;j+=2){
   const p=corner(j,.75,4),anchor=polar(a+j*tau/sides,r*1.41,693,x,z)
   alloy.rod(iron,p,anchor,3,7,5)
   alloy.turn(bronze,anchor[0],0,anchor[2],[[675,7],[692,14],[700,17],[700,0]],8)
   const tip=corner(j,.958,2)
   alloy.rod(bronze,tip,p,1.8,4,5)
   const rib=corner(j,.87,13),strap=corner(j,.955,2.4)
   alloy.rod(verdigris,strap,rib,1.23,r*.051,5)
   if(j%4===0)lamps.rod(pearl,rib,strap,1.21,.38,4)
   const arm=corner(j,.293,22)
   alloy.rod(iron,arm,p,3,2,5)
   alloy.rod(iron,arm,corner(j,.307,-8),7,9,6)
   for(let i=0;i<5;i++){
    const h=elev(.6)-i*8
    const r0=radius(.6+i*8/(base-end))
    const s=a+j*tau/sides
    const u=polar(s,r0+2,h,x,z),v=polar(s+tau/sides,r0+2,h,x,z)
    if(i===2)lamps.rod(amber,u,v,.73,.73,4)
    else alloy.rod(i%2?iron:bronze,u,v,1.44,1.44,4)
   }
  }
  band(alloy,coal,elev(.58),radius(.58)-5,18,8)
  band(alloy,bronze,elev(.58)+8,radius(.58)-4,19,3)
 }else{
  const roof=radius(1)
  alloy.turn(coal,x,end,z,[[-9,roof],[0,roof+4],[8,roof+2],[8,0]],sides,1,false,a)
  alloy.turn(bronze,x,end,z,[[8,roof*.59],[19,roof*.59],[22,roof*.42],[22,0]],sides,1,false,a)
  const needle=17+random()*66
  alloy.rod(iron,[x,end+19,z],[x,end+needle+21,z],2.7,.58,5)
  lamps.rod(warning,[x,end+needle+21,z],[x,end+needle+25,z],1.09,.73)
  if(near)for(let i=0;i<5;i++){
   const [u,,v]=polar(i*tau/5+a,r*.42,0,x,z)
   const h=14+random()*29
   alloy.block(verdigris,u,end+7,v,r*.19,h,r*.23,r*.16,r*.16,a)
   alloy.block(bronze,u,end+h+6,v,r*.19,2,r*.18,undefined,undefined,a)
   const q=a+tau*i/5
   for(let j=0;j<3;j++){
    const h=.19+.27*j
    const u=corner(i,h,5),v=corner(i,h+.144,5)
    alloy.rod(j%2?bronze:iron,u,v,4.7,3.8,5)
    alloy.block(verdigris,...u,17,14,18,14,13,q)
    alloy.block(coal,u[0],u[1]+13,u[2],19,3,21,undefined,undefined,q)
   }
  }
 }
}

// Enclosed, suspended galleries. Only the upper transit level is lit.
function skyway(s:Site,glass:Facades,u:Tower,v:Tower,y:number){
 const {alloy,lamps}=s
 const dx=v.x-u.x,dz=v.z-u.z
 const span=Math.hypot(dx,dz),a=Math.atan2(-dz,dx)
 const x=(u.x+v.x)*.5,z=(u.z+v.z)*.5
 const cross=(t:number,h:number,r:number):P=>[u.x+dx*t-r*dz/span,h,u.z+dz*t+r*dx/span]
 alloy.block(slate,x,y-11,z,span,19,18,span,16,a)
 alloy.block(iron,x,y+8,z,span,3,22,undefined,undefined,a)
 for(const side of [-1,1]){
  const d=9.35*side
  glass.band(cross(0,y,d),cross(1,y,d),cross(1,y+7,d),cross(0,y+7,d),2,2.1)
  cable(alloy,cross(0,y+31,d),cross(1,y+31,d),16,.85)
  for(let j=1;j<10;j++){
   const t=j/10
   alloy.rod(coal,cross(t,y+31-64*t*(1-t),d),cross(t,y-11,d),1.09,.98,4)
   if(j%2)lamps.rod(amber,cross(t,y-10,d),cross(t+.018,y-10,d),.93)
  }
 }
}

function city(s:Site,glass:Facades){
 const random=randomSequence(30752)
 for(let ring=0;ring<5;ring++){
  const n=[14,21,29,39,48][ring],distance=[671,1091,1619,2195,2780][ring]
  const near=ring<2
  let prev:Tower|undefined
  for(let i=0;i<n;i++){
   const a=tau*(i+.58+.17*ring)/n
   const d=distance+(random()-.5)*(near?88:196)
   const r=(near?82:122)+random()*(near?49:68)
   const x=d*Math.sin(a),z=d*Math.cos(a)
   // Reserve the entire length of the tilted dry dock. The flanking
   // cranes rise in separate bays, parallel to the visible hull.
   const bay=x*.927-z*.374-389
   if(z< -428&&Math.abs(bay)<r+347||z< -85&&Math.abs(x)<439&&ring<2||
      Math.abs(Math.abs(x)-428)<203&&z< -576&&z> -1184){prev=undefined;continue}
   const end=near?-27+219*random():56+388*random()
   const b:Tower={x,z,r,end,hung:false,sides:i%3===0?6:8,a,tone:i%2?flint:slate}
   district(s,glass,b,near)
   if(prev&&i%4!==1)skyway(s,glass,b,prev,Math.min(end,prev.end)-61)
   prev=b
  }
 }
 // Four hanging neighbourhoods divide the atrium. The towers descend
 // towards one another and meet on bridges above the trading floors.
 for(const side of [-1,1]){
  for(const z of [-243,897]){
   const ward:Tower[]=[]
   for(let j=0;j<6;j++){
    const a=j*tau/6
    const x=side*(z<0?747:474)+Math.sin(a)*249,w=z+Math.cos(a)*249
    const end=218+115*random()+31*Math.cos(a)
    const b:Tower={x,z:w,r:97+random()*29,end,hung:true,sides:j%2?5:7,a,tone:j%2?ash:verdigris}
    district(s,glass,b,true)
    ward.push(b)
   }
   for(let j=0;j<6;j++)skyway(s,glass,ward[j],ward[(j+1)%6],477+62*(j%3))
   const centre:Tower={x:side*(z<0?747:474),z,r:131,end:163,hung:true,sides:7,a:.38,tone:flint}
   district(s,glass,centre,true)
   for(let j=0;j<3;j++)skyway(s,glass,centre,ward[j*2],506)
  }
  const corner:Tower={x:side*520,z:-505,r:84,end:352,hung:true,sides:7,a:.22,tone:ash}
  district(s,glass,corner,true)
  const yoke:P=[side*455,606,-556]
  s.alloy.rod(bronze,[side*512,676,-521],yoke,27,19,7)
  s.lamps.rod(pearl,yoke,[side*447,594,-554],17,15,9)
 }
 // Two counterweighted cable spans lead into the residential canyon
 // across the lake. Leave the gap below the inhabited bridge open.
 for(const [z,y] of [[648,408],[1146,513]]){
  const left:Tower={x:-474,z,r:106,end:212,hung:true,sides:7,a:.38,tone:flint}
  const right={...left,x:474}
  skyway(s,glass,left,right,y)
  for(let i=-5;i<=5;i++){
   const x=i*74
   s.alloy.rod(iron,[x,y+11,z],[x*.86,693,z+83],1.6,3.2)
   s.alloy.block(coal,x,y-22,z,28,21,46)
   s.lamps.block(amber,x,y-19,z-24,16,2,2)
  }
 }
}

export function vernii(s:Site){
 const glass=new Facades()
 s.landmark.set(42,88,-936)
 for(let i=0;i<4;i++)pier(s,glass,i*tau/4,i===2)
 city(s,glass)
 dock(s,glass)
 glass.apply(s)
}
