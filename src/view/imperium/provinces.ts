import {Forms,polar,tau,type P} from './forms'
import {crag,cypress,forest} from './landscape'
import {lighter,skiffs} from './movement'
import {plumes} from './weather'
import {grove} from './groves'
import type {Site} from './site'

function gallery(s:Site,x:number,z:number,r:number,h:number,stone:number){
 // A spiral of detached screens leaves a walled court open to the sky.
 const segments=16+Math.floor(s.random()*18),start=s.random()*tau
 for(let j=0;j<segments;j++){
  const t=start+tau*j/segments
  const p=polar(t,r,0,x,z)
  const width=5.1*r/segments
  const elevation=h*(.68+.21*Math.sin(t*2)+j/segments*.23)
  s.stone.block(stone,p[0],-18,p[2],width,elevation+18,r*.44,width*.91,r*.26,t)
  s.alloy.block(0x584f43,p[0],elevation-6,p[2],width+1,2,r*.33,width,r*.33,t)
  const q=polar(t,r*1.14,elevation*.73,x,z)
  s.lamps.block(s.lamp,q[0],q[1],q[2],width*.45,1.3,1.7,width*.45,1.7,t)
 }
 s.stone.turn(0x403e39,x,0,z,[[-23,r],[h*.52,r],[h*.52,0]],43)
 s.shadow(x,z,1.7*r,1.5*r,.73)
}

function arboretum(s:Site,x:number,z:number,h:number){
 const garden=s.world.biome==='garden',wild=s.world.biome==='forest'
 if(s.world.id==='ecaz'||s.world.id==='rossak'||s.world.id==='chusuk'||wild&&s.grain%2===0){
  grove(s,x,z,h)
  return
 }
 const leaf=s.world.id==='rossak'?0xb79cb4:0x70834a
 const roof=s.pick([0x745a3f,0x59645f,0xb9975a])
 const terraces=wild?2:garden?5:3
 const stone=garden?0xd4c9a7:0xa29378
 s.landmark.set(x,h*.87,z)
 for(let j=0;j<terraces;j++){
  const y=22+j*h/terraces,r=267-j*134/terraces,u=x+54*Math.cos(j*.72)
  s.stone.turn(stone,u,0,z,[[-31,r],[y,r],[y+5,r-5],[y+5,0]],61,.73,false,0,tau,.74)
  s.stone.turn(leaf,u,0,z,[[y+5,r-12],[y+6,r-12],[y+6,0]],62,.73,false,0,tau,.74)
  s.alloy.turn(roof,u,0,z,[[y-6,r+2],[y-3,r+2],[y,r]],62,.73,false,0,tau,.74)
  for(let i=0;i<27;i++){
   const a=tau*i/27,px=u+Math.sin(a)*(r-19),pz=z+.73*Math.cos(a)*(r-19)
   cypress(s,px,y+3,pz,16+s.random()*32,wild||i%4===0)
  }
 }
 gallery(s,x,z,113,h+78,stone)
 for(let j=0;j<11;j++){
  const t=j*tau/11,p=polar(t,92,0,x,z)
  const y=h+38+31*Math.cos(t*2)
  s.stone.block(stone,p[0],24,p[2],24,y,44,12,16,t)
  s.alloy.rod(roof,[p[0],y,p[2]],[x,h+88,z],3.7,1.5)
 }
 for(const sign of [-1,1]){
  const count=wild?793:garden?337:236
  forest(s,sign*560,z+239,313,515,count)
  forest(s,sign*814,z-447,526,415,count*.67)
  if(garden||s.world.id==='chapterhouse'){
   for(let j=0;j<6;j++){
    const u=sign*(168+j*31)
    s.stone.block(0x746e4f,u,-15,-301,27,25,222,21,221)
    for(let i=0;i<7;i++)cypress(s,u,10,-387+30*i,18+s.random()*8,true)
   }
  }else if(!wild){
   for(let i=0;i<5;i++){
    const u=sign*(182+i*71)
    const dz=z+243+44*Math.sin(i)
    s.stone.block(stone,u,-33,dz,63,74,98)
    s.alloy.block(roof,u,41,dz,71,16,108,31,96)
   }
  }
 }
 if(wild)plumes(s,[[-336,16,-265],[228,24,-419],[660,19,-572]],0xbecaba,191,73,230)
 skiffs(s,wild?1:2)
}

function harbour(s:Site,x:number,z:number,h:number){
 const ice=s.world.biome==='ice',steel=ice?0x61717a:0x705e49
 const stone=ice?0x82a8b6:0x5d645e
 const cap=ice?0xdee7df:0x79935b
 s.landmark.set(x,h,z)
 for(let i=0;i<22;i++){
  const u=x-1375+i*125
  crag(s,u,z-161-s.random()*452,197,347,120+s.random()*311,stone,cap)
 }
 for(let i=0;i<43;i++){
  const side=s.random()>.5?1:-1
  const u=side*(359+s.random()*519)
  crag(s,u,-275-s.random()*863,67,81,18+s.random()*73,stone,cap)
 }
 if(s.world.id==='lankiveil'){
  // A whalebone arcade, open at both ends, leads to the frozen harbour.
  for(let i=0;i<17;i++){
   const r=51+32*Math.sin((i+3)*.17)
   for(const side of [-1,1]){
    const p=z+273+i*11
    s.stone.turn(0xbeb39b,x,-9,p,[[-3,r],[1,r],[3,r-4],[-3,r-6]],14,1.24,true,side===1?Math.PI*.52:Math.PI*1.05,Math.PI*.43)
   }
  }
  s.stone.block(0x625e55,x,74,z+361,7,8,194,5,183)
 }else if(s.world.id==='ginaz'){
  for(const sign of [-1,1]){
   const u=x+sign*181
   s.stone.block(0xbdb6a4,u,-33,z+172,34,237,43,9,24,0,-38*sign)
   s.alloy.block(0x765844,u,92,z+172,78,8,37)
  }
 }
 const length=3+Math.floor(s.random()*5)
 for(let i=0;i<length;i++){
  const p=x+(i-(length-1)*.5)*82,d=i%3===0?452:297
  const y=i===0?h:38+s.random()*67
  s.stone.block(steel,p,-22,z+d*.33,71,39,d,71,d)
  s.stone.block(0x6a6d6c,p,17,z,68,y,151,66,119)
  s.alloy.turn(steel,p,17+y,z,[[0,38],[12,32],[17,0]],17,2)
  for(let q=0;q<7;q++)s.stone.block(0x32383b,p-27+q*9,19,z+76,5,y*.7,6,6,3,0,0,-12)
  for(const side of [-1,1]){
   const u=p+side*32
   for(let j=0;j<9;j++)s.lamps.block(s.lamp,u,17.4,z+104+j*17,1.4,.8,4)
  }
 }
 // The signal projects from the end of the outer quay.
 const u=x+159
 s.alloy.turn(0x9b8163,u,0,z,[[-32,51],[h,28],[h+8,33],[h+28,31],[h+44,0]],28)
 s.lamps.turn(s.lamp,u,0,z,[[h+14,32,3],[h+24,32,3]],29)
 s.landmark.set(u,h+19,z)
 plumes(s,[[x-249,19,z+285],[x+132,9,z+242]],0xc3d1d2,142,58,313)
 lighter(s,x+102,134,-211,19)
}

function yard(s:Site,x:number,z:number,h:number){
 const steel=s.pick([0x594e47,0x4c575c,0x706752]),oxide=s.pick([0x95784f,0x94593d,0x675455])
 const air=s.world.pressure>0
 const span=(s.world.id==='junction'?339:133+s.random()*92)
 s.landmark.set(x,h,z)
 const smoke:P[]=[]
 for(const sign of [-1,1]){
  const p=x+sign*span
  for(let j=0;j<7;j++){
   const q=z-j*59,w=h*(j===0?1:1-.23*s.random())
   s.stone.block(steel,p,-29,q,114,w+29,41,57,38,0,sign*8)
   s.alloy.block(oxide,p-sign*31,w-28,q,76,37,44,89,44)
   for(let m=0;m<8;m++)s.lamps.block(s.lamp,p-sign*63,38+m*15,q+21,1.2,3,1)
  }
  for(let i=0;i<9;i++){
   const u=p+sign*(126+i*91),v=z-56+s.random()*147,y=69+s.random()**2*317
   s.alloy.turn(steel,u,0,v,[[-30,51],[49,47],[56,36],[y,29],[y+8,33],[y+11,26],[y+11,21],[y+5,20,.17],[y+5,0,.1]],15)
   s.alloy.turn(oxide,u,0,v,[[y-15,32],[y-8,32],[y-8,0]],18)
   if(air&&i%3===0)smoke.push([u,y+11,v])
  }
 }
 for(const d of [0,-162,-351]){
  s.alloy.block(steel,x,h-1,z+d,span*2,8,36)
  s.alloy.block(oxide,x,h+22,z+d,span*2,5,21)
  for(let i=-5;i<5;i++){
   const p=x+span*i*.2
   s.alloy.rod(steel,[p,h+5,z+d],[p+span*.2,h+23,z+d],3,3,4)
   s.alloy.rod(steel,[p,h+23,z+d],[p+span*.2,h+5,z+d],3,3,4)
  }
 }
 s.stone.block(0x363839,x,-23,z-171,span*2+59,49,578)
 s.shadow(x,z,span*2,436)
 if(smoke.length)plumes(s,smoke,0xadada5,94,152,214)
 lighter(s,x,106,z-163,s.world.id==='junction'?74:39,1,true)
}

function badlands(s:Site,x:number,z:number,h:number){
 const desert=s.world.biome==='desert',hot=s.world.biome==='volcanic'
 const stone=hot?0x594a44:desert?0x9d7151:s.pick([0x755c56,0x797471,0x7d6a5a])
 const marble=hot?0x8e695c:desert?0xc39560:0xb4a690
 const veins=hot?0xff5d1b:s.world.id==='hagal'?0x74ffcb:s.lamp
 const starts:P[]=[]
 if(s.world.id==='hagal'||s.world.artifact.toLowerCase().includes('quartz')){
  for(let i=0;i<57;i++){
   const t=i*2.4,r=125+136*s.random()
   const origin=polar(t,r,-6,x,z)
   const peak=polar(t+.17,r*1.34,h*(.39+.72*s.random()),x,z)
   const w=9+s.random()*32
   const color=s.pick([0x4f786e,0x729585,0xb4ccc4,0x81a8a0])
   s.alloy.rod(color,origin,peak,w,w*.81,6)
   s.alloy.rod(color,peak,[peak[0]+w*.34,peak[1]+w,peak[2]],w*.81,.39,6)
  }
 }
 const count=10+Math.floor(s.random()*16)
 for(let i=0;i<count;i++){
  const u=x+(i-count*.5)*130,d=z-(Math.abs(u-x)<312?486:262)+s.random()*306,w=73+s.random()*166
  crag(s,u,d,w,w*1.3,h*(.78+s.random()),stone,hot?stone:marble)
 }
 for(let i=0;i<55;i++){
  const u=(s.random()>.5?1:-1)*(212+s.random()*738),d=-523+s.random()*368
  crag(s,u,d,16+s.random()*57,51,13+s.random()*45,stone)
  if(hot&&i%9===0){
   s.lamps.turn(veins,u,0,d,[[-8,36,3],[19,27,2],[24,3,4]],10)
   starts.push([u,23,d])
  }
 }
 s.landmark.set(x,h*.28,z+76)
 if(desert){
  const n=4+s.grain%4
  s.landmark.set(x+(n%2?0:25.5),h*.61,z+77)
  for(let i=0;i<n;i++){
   const u=x+(i-(n-1)/2)*51
   const y=h*(.71+s.random()*.42)
   s.stone.block(marble,u,-20,z+102,48,y+20,156,24,52,0,0,-32)
   s.stone.block(stone,u,17,z+182,19,y*.7,15,12,16,0,0,-61)
  }
  for(let i=0;i<12;i++)s.stone.block(marble,x,i*3,z+228-i*9,341-i*4,5,34)
  plumes(s,[[x,23,z+211]],0xe5bd8d,131,46,418)
 }else{
  gallery(s,x,z+76,127,h*.61,marble)
  for(let i=0;i<11;i++){
   const t=i*tau/11,r=184+s.random()*91
   const p=polar(t,r,0,x,z+76)
   const top=polar(t,r*.79,h*.28+s.random()*h*.4,x,z+76)
   s.alloy.rod(stone,[p[0],-21,p[2]],top,14,9,5)
   s.lamps.rod(veins,[top[0],top[1]+2,top[2]],top,8.5,9,5)
  }
  if(hot)plumes(s,starts,0x7a6155,94,138,121)
 }
 lighter(s,x-98,h*.77,-211,18)
}

function weatherStation(s:Site,x:number,z:number,h:number){
 s.landmark.set(x,h,z)
 const air=s.world.gasGiant
 for(let i=0;i<8;i++){
  const px=i===0?x:x+(i%2?1:-1)*(i*107+183),pz=z-24*i
  const y=i===0?h:h*(.47+.31*s.random())
  const r=i===0?98:67
  const col=s.pick([0x494848,0x4d515b,0x5f6662])
  s.alloy.turn(col,px,0,pz,[[-107,r*.29],[-48,r*.8],[9,r],[24,r*.74],[44,r*.45],[y-37,r*.2],[y-25,r*.78],[y-7,r*.83],[y,r*.52],[y,0]],26)
  s.lamps.turn(s.lamp,px,0,pz,[[y-21,r*.79,2],[y-16,r*.82,3]],26)
  for(let j=0;j<9;j++){
   const t=tau*j/9
   s.alloy.rod(0x817263,polar(t,r*.64,18,px,pz),polar(t,r*.31,y-27,px,pz),3,2,6)
  }
  if(!air)s.shadow(px,pz,r*2,r*1.6)
 }
 const vane=new Forms()
 for(let i=0;i<3;i++){
  const t=tau*i/3
  vane.rod(0x5a5a54,[0,0,0],polar(t,72,9),3,1.8,7)
  const [u,,v]=polar(t,72,9)
  vane.turn(0x8c8272,u,0,v,[[3,12],[23,9],[26,0]],14)
 }
 const sensor=s.mount(vane,s.materials.alloy,'Anemometer',s.group,15)
 sensor.position.set(x,h+12,z)
 s.animate.push(time=>{sensor.rotation.y=time*.43})
 s.alloy.rod(0x514b44,[x,h-7,z],[x,h+19,z],4,2)
 if(air)s.alloy.turn(0x57524b,0,0,0,[[-81,38],[-66,77],[-42,86],[-24,81],[-9,109],[-4,110]],65)
 lighter(s,x+146,119,-223,23)
}

export function province(s:Site){
 // The seed varies the silhouette, layout, handedness and local material
 // palette even for two successive landings in the same kind of climate.
 const x=s.random()*272-136,z=-601-185*s.random(),h=196+118*s.random()
 switch(s.world.biome){
  case 'forest':case 'garden':case 'temperate':arboretum(s,x,z,h*.69);break
  case 'ice':case 'ocean':harbour(s,x,z,h*.68);break
  case 'industrial':yard(s,x,z,h);break
  case 'storm':weatherStation(s,x,z,h);break
  case 'volcanic':case 'desert':case 'rock':badlands(s,x,z,h);break
 }
}
