import * as T from 'three'
import {Forms,randomSequence,tau,type P} from './forms'
import type {Site} from './site'
import {inkBursts} from './ink-bursts'

// Local metres. The near rim is deliberately low toward the landing circle.
// All solid parts fit between the eastern beacon line and the Harko works.
const x=739,z=49,aspect=.707,segments=112
const black=0x141414,graphite=0x292929,iron=0x424242,steel=0x5d5d5d,white=0xe5e5e5
const point=(a:number,r:number,y:number):P=>[x+Math.sin(a)*r,y,z+Math.cos(a)*r*aspect]
const level=(a:number,bank:number)=>43+bank*(16+22.5*(1-Math.cos(a+.79)))
const outer=(a:number)=>level(a,3)
const da=tau/segments

// Thirty-two independent silhouettes per tile, in the same infrared tones
// as the stone. Mipmaps resolve the distant rows into a dark, broken mass.
function spectators(){
 const w=512,h=64,pixels=new Uint8Array(w*h*4),random=randomSequence(5795)
 function oval(cx:number,cy:number,rx:number,ry:number,luminance:number){
  for(let j=Math.max(0,Math.floor(cy-ry));j<=Math.min(h-1,cy+ry);j++){
   const dx=rx*Math.sqrt(Math.max(0,1-((j-cy)/ry)**2))
   for(let i=Math.ceil(cx-dx);i<=cx+dx;i++){
    const k=4*(j*w+(i+w)%w)
    pixels[k]=pixels[k+1]=pixels[k+2]=luminance
    pixels[k+3]=255
   }
  }
 }
 for(let i=0;i<32;i++){
  const u=i*16+6+random()*4,v=39+random()*17,tone=12+random()**3*39
  oval(u,v*.25,6,v*.46,tone*.63)
  oval(u,v*.69,7,9,tone)
  oval(u,v*.84,2.4,6,tone*.83)
  oval(u,v,4.12,5.62,71+random()*89)
  oval(u+.27,v-2.6,3.69,4.77,tone*1.8)
  if(random()<.18)oval(u+6,v*.92,1.14,10,tone)
 }
 const map=new T.DataTexture(pixels,w,h)
 map.wrapS=T.RepeatWrapping
 map.magFilter=T.LinearFilter
 map.minFilter=T.LinearMipmapLinearFilter
 map.generateMipmaps=true
 map.needsUpdate=true
 return map
}

// Continuous sightlines along the ellipse and clear aisles between blocks.
// Each upper row is a thin strip tilted away from the floor. The entire
// grandstand shares one cutout draw, with no CPU updates to the texture.
function seating(s:Site){
 const metal=s.alloy,random=randomSequence(12035)
 const positions:number[]=[],uv:number[]=[],indices:number[]=[]
 const rings=(r:number,j:number)=>Array.from({length:segments+1},(_,i)=>point(i*da,r,level(i*da,j)))
 const strip=(a:P[],b:P[],color:number,lo:number,hi:number)=>{
  const points=[...a,...b]
  metal.surface(points,points.map(()=>color),points.map((_,i)=>i<=segments?lo:hi),segments+1)
 }
 const rows=16,run=3
 for(let b=0;b<3;b++){
  const start=142+58*b
  for(let k=0;k<rows;k++){
   const j=b+k/rows,r=start+k*run
   const rear=rings(r+run,j),front=rings(r,j)
   strip(rear,front,k%4?graphite:iron,.45,1.15)
   strip(rings(r+run,j+1/rows),rear,black,1.05,.47)
   const shift=random()
   for(let i=0;i<segments;i++){
    const a=da*(i+(i%7===0?.19:0)),end=da*(i+1-(i%7===6?.19:0))
    const index=positions.length/3,scale=.122+b*.039
    for(const angle of [a,end]){
     const y=level(angle,j)
     positions.push(...point(angle,r+.67,y-.14),...point(angle,r+1.74,y+2.64))
     const u=shift+angle/da*scale
     uv.push(u,0,u,1)
    }
    indices.push(index,index+2,index+3,index,index+3,index+1)
   }
  }
  const r=start+48,j=b+1
  strip(rings(r+10,j),rings(r,j),steel,.42,.8)
  const rail=rings(r,j).map<P>(([x,y,z])=>[x,y+1.43,z])
  strip(rail,rings(r,j),steel,1.51,.49)
  for(let i=0;i<segments;i+=7){
   const t=i*da
   const front=point(t,r,level(t,j)+1.4)
   const back=point(t,start,level(t,b)+1.4)
   metal.rod(steel,back,front,.57,.6,5)
   for(let k=0;k<4;k++){
    const u=level(t,j-k/4),ri=r-k*12
    metal.rod(iron,point(t,ri,u),point(t,ri,u+1.9),.61,.39,5)
   }
  }
 }
 const shape=new T.BufferGeometry()
 shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 shape.setIndex(indices)
 const map=spectators()
 const mat=new T.MeshBasicMaterial({map,alphaTest:.32,side:T.DoubleSide})
 mat.addEventListener('dispose',()=>map.dispose())
 const stand=new T.Mesh(shape,mat)
 stand.name='Crowds in the terraces'
 s.group.add(stand)
 s.animate.push((_,eye,low)=>{
  stand.visible=(eye.x-x)**2+(eye.z-z)**2+eye.y**2<(low?1280:2670)**2
 })
}

// On a close pass the silhouettes in the first gallery break the rim.
// A single instanced mesh supplies a solid profile from above as well.
function frontRow(s:Site){
 const visitor=new Forms(),random=randomSequence(804)
 visitor.turn(0x282828,0,0,0,[[0,.27,.25],[1.42,.45],[1.59,.18]],5)
 visitor.turn(0x858585,0,0,0,[[1.54,.12,.08],[1.79,.21,.23],[2,.14],[2.04,0]],5)
 const ranks=new T.InstancedMesh(visitor.geometry(1),s.materials.lamps,16*32)
 ranks.name='Lower gallery'
 const matrix=new T.Matrix4()
 for(let i=0;i<ranks.count;i++){
  const a=(Math.floor(i/32)+.064+.86*(i%32+random()*.48)/32)*tau/16
  const p=point(a,135.7+random()*1.23,42.87)
  matrix.makeScale(.9+random()*.24,.91+random()*.21,.98)
  ranks.setMatrixAt(i,matrix.setPosition(...p))
 }
 s.group.add(ranks)
 s.animate.push((_,eye,low)=>{
  ranks.visible=!low&&s.day>.1&&(eye.x-x)**2+(eye.z-z)**2+eye.y**2<740**2
 })
}

// The outer skin curls back across the rim. Three galleries tuck under
// broad projecting eaves, ascending toward the suspended observation boxes.
function galleries(s:Site){
 const base=s.stone,metal=s.alloy
 const shell=(color:number,course:readonly [number,number,number,number?][])=>{
  const vertices:P[]=[],tones:number[]=[],factors:number[]=[]
  for(const [r,f,dy,shade=1] of course)for(let i=0;i<=segments;i++){
   const a=da*i
   vertices.push(point(a,r,f*outer(a)+dy))
   tones.push(color);factors.push(shade)
  }
  metal.surface(vertices,tones,factors,segments+1)
 }
 base.turn(black,x,0,z,[[-13,365],[12,360],[15,357],[16,333],[16,320]],segments,aspect)
 shell(black,[[337,0,13,.4],[326,1,6,.83],[316,1,6],[316,1,0]])
 for(let b=0;b<3;b++){
  const t=b/3
  shell(iron,[
   [331,t,14,.32],[343,t,12,.49],[350,t,14,.82],
   [353,t,20],[351,t+1/3,-3],[347,t+1/3,1],[336,t+1/3,3],[327,t+1/3,2,.56]
  ])
 }
 shell(iron,[[326,1,2,.4],[348,1,6],[351,1,9],[349,1,12],[344,1,14],[318,1,14],[312,1,11],[312,1,5],[316,1,2,.34]])
 for(let i=0;i<segments;i+=2){
  const a=i*da,ht=outer(a)
  metal.rod(iron,point(a,355,12),point(a,351,ht+6),i%7===0?5.9:2.1,1.87,6)
  if(i%7)continue
  for(const sign of [-1,1]){
   const t=a+sign*.063
   metal.rod(graphite,point(t,368,5),point(a,354,ht*.71),4.3,2.9,6)
  }
  s.lamps.rod(white,point(a,353,ht-2),point(a,353,ht+4),.84,.84)
 }
}

function pit(s:Site){
 const a=s.alloy
 // Pale sand contrasts with the blocks along the sunken perimeter.
 s.stone.turn(0xb9b9b9,x,0,z,[[1,143],[21.5,141],[21.5,0]],segments,aspect)
 a.turn(black,x,0,z,[[43,142],[43,132],[41,129],[21,129]],segments,aspect)
 for(let i=0;i<segments;i++){
  const start=i*da
  a.turn(i%7?iron:graphite,x,0,z,
   [[42.5,134],[44,132],[43,127],[40,125],[28,125],[26,126],[25,125],[21,125]],2,aspect,false,start,.934*da)
 }
 for(const r of [36,93,116]){
  a.turn(0x696969,x,22,z,[[0,r],[0,r-.82]],segments,aspect)
 }
 for(let i=0;i<16;i++){
  const t=i*tau/16
  a.turn(graphite,x,22.17,z,[[0,120],[0,107]],1,aspect,false,t,.012)
  if(i%4===0){
   a.turn(black,x,0,z,[[36,132],[36,119],[23,119],[22,104],[22,97]],8,aspect,false,t-.095,.19)
   a.turn(steel,x,0,z,[[22.5,112],[22.5,100]],4,aspect,false,t-.071,.142)
  }
 }
}

// Twin cantilevers and a recessed, continuous viewing slit. Each span
// follows the local tangent so the pods always face the floor of the arena.
function gantry(s:Site,a:number,width:number,offset:number){
 const h=outer(a)+offset,metal=s.alloy
 const yaw=Math.atan2(Math.sin(a),Math.cos(a)*aspect)
 const at=(r:number,q:number,y:number):P=>{
  const p=point(a,r,y)
  return [p[0]+q*Math.cos(yaw),y,p[2]-q*Math.sin(yaw)]
 }
 for(const sign of [-1,1]){
  const q=sign*width*.33
  const root=at(358,q,18),tip=at(223,q,h+7)
  metal.rod(graphite,root,at(352,q,h+31),9,7,9)
  metal.rod(iron,at(352,q,h+31),tip,5.7,3.2,8)
  metal.rod(graphite,at(354,q,h-23),tip,10.8,7.2,9)
  metal.rod(steel,at(352,q,h+30),at(280,q,h-6),1.6,1.6,5)
  s.lamps.rod(white,at(352,q,h+32),at(352,q,h+37),1.27,1.27)
 }
 const [u,,v]=at(223,0,h)
 metal.block(black,u,h-17,v,width,33,56,width,54,yaw)
 for(const j of [0,1]){
  const y=h-19+j*21
  metal.block(iron,u,y,v,width+7,15,67,width+11,71,yaw)
  for(const sign of [-1,1]){
   const [cx,,cz]=at(223,sign*width*.5,h)
   metal.turn(graphite,cx,y,cz,[[-.6,25],[5,30],[11,29],[15.9,24],[16.4,0]],18)
  }
 }
 for(let i=-5;i<=5;i++){
  metal.rod(steel,at(190,i*width*.065,h-6),at(190,i*width*.065,h+3),.84,.84)
 }
 s.lamps.rod(white,at(187,-width*.36,h-2),at(187,width*.36,h-2),.48,.48,6)
}

// Layered shell around the public entrance. Each returning arch steps
// inward to expose the dark vault and the two leaves of the shutter.
function portal(s:Site){
 const t=-Math.PI*.25,[x0,,z0]=point(t,351,0)
 const yaw=Math.atan2(Math.sin(t),Math.cos(t)/aspect)
 const c=Math.cos(yaw),d=Math.sin(yaw)
 const at=(u:number,y:number,v:number):P=>[x0+c*u+d*v,y,z0-d*u+c*v]
 const arch=(i:number,r:number,v:number):P=>{
  const a=Math.PI*(i/24-.5)
  return at(r*Math.sin(a),10+r*.86*Math.cos(a),v)
 }
 const path=[
  [71,-24,graphite],[69,18,iron],[64,29,graphite],[56,36,steel],
  [50,37,iron],[48,34,black],[46,28,graphite],[43,32,iron],[39,32,graphite],
  [38,15,black]
 ]
 for(let i=0;i<24;i++){
  for(let j=1;j<path.length;j++){
   const [r,a,color]=path[j-1],[u,b]=path[j]
   s.alloy.face(color,arch(i,r,a),arch(i,u,b),arch(i+1,u,b),arch(i+1,r,a))
  }
  s.alloy.face(black,at(0,10,15),arch(i+1,38,15),arch(i,38,15))
 }
 for(let i=-6;i<=6;i++){
  const h=32*Math.sqrt(1-(i/6.6)**2)
  s.alloy.rod(graphite,at(i*5.4,9,16),at(i*5.4,9+h,16),2.49,2.1,6)
 }
 for(const sign of [-1,1]){
  s.lamps.rod(white,at(sign*12,32,19),at(sign*12,36,19),.54,.56)
  const [u,,v]=at(sign*55,0,18)
  s.stone.block(graphite,u,-8,v,33,19.5,46,29,43,yaw)
 }
 for(let i=0;i<9;i++){
  const [u,,v]=at(0,0,26+4.3*i)
  s.stone.block(i%2?graphite:iron,u,-5,v,91+i*1.5,15-i*.64,5.5,91+i*1.5,5.5,yaw)
 }
}

export function arena(s:Site){
 s.shadow(x,z,426,301,.72)
 pit(s);seating(s);frontRow(s);galleries(s);portal(s)
 gantry(s,2.39,127,48)
 gantry(s,1.04,69,42)
 gantry(s,3.97,84,38)
 inkBursts(s)
}
