import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {clamp,mix,seeded,smooth,TAU,v} from '../sim/math'
import type {Flight} from '../sim/flight'
import {standard,type P} from './model'

const opal=0xd5e1e4,pearl=0xb9cbd3,slate=0x51666f,graphite=0x22343e
const black=0x101f2a,teal=0x296f79,brass=0xb88948,copper=0xa46432
const ice=0xaaedff,white=0xf9fffb,amber=0xffc478
const sides=[-1,1]
const segments=16
type Hull=[z:number,x:number,y:number,width:number,height:number]
type PointAt=(angle:number,radius:number,depth:number)=>P
const color=new T.Color()
const yAxis=v(0,1)

function panelUV(g:T.BufferGeometry){
 const pos=g.attributes.position,norm=g.attributes.normal
 const uv=new Float32Array(pos.count*2)
 for(let i=0;i<pos.count;i+=3){
  const y=Math.abs(norm.getY(i)),z=Math.abs(norm.getZ(i)),x=Math.abs(norm.getX(i))
  const axis=x>y&&x>=z?'y':'x',depth=z>y&&z>x?'y':'z'
  for(let k=i;k<i+3;k++){
   uv[2*k]=(axis==='x'?pos.getX(k):pos.getY(k))*.037
   uv[2*k+1]=(depth==='z'?pos.getZ(k):pos.getY(k))*.037
  }
 }
 g.setAttribute('uv',new T.BufferAttribute(uv,2))
}

function armorFinish(){
 const size=256,pixels=new Uint8Array(size*size*4),random=seeded(1098)
 const shades=Array.from({length:16},()=>random()*8)
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const row=Math.floor(j/64),u=(i+32*(row%2))%64,w=j%64
  const edge=Math.min(u,w,63-u,63-w),width=Math.floor(((i+32*(row%2))%256)/64)
  const seam=edge<1?22:edge<2?5:0
  const fastener=(u===4||u===59)&&(w===4||w===59)?22:0
  const grain=222+shades[row*4+width]+10*random()-.05*w-seam-fastener
  const k=(j*size+i)*4
  pixels[k]=grain;pixels[k+1]=grain+3;pixels[k+2]=grain+4;pixels[k+3]=255
 }
 const texture=new T.DataTexture(pixels,size,size,T.RGBAFormat)
 texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping
 texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter
 texture.needsUpdate=true
 return texture
}

export class Yard {
 private points:number[]=[]
 private colors:number[]=[]
 private hardware:T.BufferGeometry[]=[]
 face(corners:P[],tint:number){
  color.setHex(tint)
  for(let i=1;i<corners.length-1;i++)for(const p of [corners[0],corners[i],corners[i+1]]){
   this.points.push(...p);this.colors.push(color.r,color.g,color.b)
  }
 }
 box(at:P,size:P,tint:number,rotation?:P){
  const g=new T.BoxGeometry(...size).toNonIndexed()
  if(rotation)g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rotation)))
  this.record(g.translate(...at),tint)
 }
 rod(a:P,b:P,w:number,h:number,tint:number){
  const first=v(...a),last=v(...b)
  const g=new T.BoxGeometry(w,first.distanceTo(last),h).toNonIndexed()
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(yAxis,last.clone().sub(first).normalize()))
  this.record(g.translate(...first.lerp(last,.5).toArray()),tint)
 }
 private record(g:T.BufferGeometry,tint:number){
  g.deleteAttribute('uv')
  color.setHex(tint)
  const colors=new Float32Array(g.attributes.position.count*3)
  for(let i=0;i<colors.length;i+=3)color.toArray(colors,i)
  g.setAttribute('color',new T.BufferAttribute(colors,3))
  this.hardware.push(g)
 }
 loft(rings:Hull[],palette:number[],n=segments){
  const sections=rings.map(r=>Array.from({length:n},(_,i)=>hullPoint(r,i*TAU/n)))
  this.face([...sections[0]].reverse(),palette[0])
  for(let k=1;k<rings.length;k++)for(let i=0;i<n;i++){
   const j=(i+1)%n,a=sections[k-1],b=sections[k]
   const tint=palette[i%palette.length]
   this.face([a[i],a[j],b[j],b[i]],tint)
  }
  this.face(sections.at(-1)!,palette[0])
 }
 skin(rings:Hull[],z0:number,z1:number,a0:number,a1:number,raise:number,tint:number){
  const start=interpolate(rings,z0),end=interpolate(rings,z1)
  this.face([hullPoint(start,a0,raise),hullPoint(start,a1,raise),hullPoint(end,a1,raise),hullPoint(end,a0,raise)],tint)
 }
 band(point:PointAt,a:number,b:number,radius:number,thick:number,lo:number,hi:number,tint:number,count=36){
  for(let i=0;i<count;i++){
   const u=mix(a,b,i/count),w=mix(a,b,(i+1)/count)
   const p=(angle:number,r:number,z:number)=>point(angle,r,z)
   const r=radius-thick
   this.face([p(u,r,lo),p(w,r,lo),p(w,radius,lo),p(u,radius,lo)],tint)
   this.face([p(w,r,hi),p(u,r,hi),p(u,radius,hi),p(w,radius,hi)],tint)
   this.face([p(u,radius,lo),p(w,radius,lo),p(w,radius,hi),p(u,radius,hi)],tint)
   this.face([p(w,r,lo),p(u,r,lo),p(u,r,hi),p(w,r,hi)],tint)
  }
  if(b-a<TAU-.001)for(const d of [a,b]){
   const p=(r:number,z:number)=>point(d,r,z)
   const f=[p(radius-thick,lo),p(radius,lo),p(radius,hi),p(radius-thick,hi)]
   this.face(d===a?f:f.reverse(),tint)
  }
 }
 mesh(material:T.Material,name:string,shadow=false){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.points,3))
  g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
  g.computeVertexNormals()
  const combined=mergeGeometries(this.points.length?[g,...this.hardware]:this.hardware)!
  if(material instanceof T.MeshStandardMaterial)panelUV(combined)
  g.dispose()
  for(const part of this.hardware)part.dispose()
  const mesh=new T.Mesh(combined,material)
  mesh.name=name;mesh.castShadow=mesh.receiveShadow=shadow
  return mesh
 }
}

function hullPoint([z,x,y,w,h]:Hull,a:number,raise=0):P{
 return [x+(w+raise)*Math.cos(a),y+(h+raise)*Math.sin(a),z]
}
function interpolate(rings:Hull[],z:number):Hull{
 const n=Math.max(1,rings.findIndex(r=>r[0]>=z)),a=rings[n-1],b=rings[n],t=(z-a[0])/(b[0]-a[0])
 return [z,mix(a[1],b[1],t),mix(a[2],b[2],t),mix(a[3],b[3],t),mix(a[4],b[4],t)]
}
const fuselage:Hull[]=[
 [-210,0,1,7,3],[-199,0,1,20,7],[-181,0,2,38,12],[-156,0,3,53,17],
 [-127,0,3,57,20],[-95,0,1,48,20],[-63,0,0,34,17],[-31,0,0,30,16],
 [13,0,0,29,17],[58,0,-1,35,19],[109,0,-4,45,20],[147,0,-6,50,21],
 [183,0,-8,44,21],[199,0,-10,36,19]
]
const bridge:Hull[]=[
 [-179,0,13,9,3],[-168,0,18,19,7],[-154,0,22,25,9],[-135,0,25,29,9],
 [-109,0,22,26,10],[-78,0,14,12,8]
]
const colors=[teal,pearl,opal,opal,opal,opal,pearl,teal,teal,slate,graphite,graphite,graphite,graphite,slate,teal]

function hull(armor:Yard,lights:Yard){
 armor.loft(fuselage,colors)
 const collar:PointAt=(a,r,d)=>[r*Math.cos(a),r*Math.sin(a),-210+d]
 armor.band(collar,0,TAU,2.52,1.08,-.28,1.92,graphite,18)
 lights.band(collar,0,TAU,2.22,.28,-.38,-.27,ice,18)
 armor.loft(bridge,[graphite,opal,pearl,opal,opal,pearl,teal,graphite])
 armor.loft([[-162,0,-12,13,5],[-136,0,-21,25,9],[-106,0,-23,27,9],[-50,0,-18,19,7],[-10,0,-15,11,4]],[slate,graphite,teal])
 armor.loft([[-99,0,16,5,4],[-60,0,19,8,7],[-6,0,16,10,7],[59,0,14,11,6],[133,0,13,8,8],[177,0,11,6,5]],[opal,pearl,slate,graphite,teal])
 // Layer narrow plates on the shell. Their dark reveals follow both
 // the silhouette and the transverse seams in the structural sections.
 for(let k=1;k<fuselage.length;k++){
  const a=fuselage[k-1][0],b=fuselage[k][0]
  for(let j=0;j<segments;j++){
   const arc=TAU/segments,angle=j*arc
   const outer=j===0||j===7||j===8||j===15
   const plate=colors[j]
   const shade=color.setHex(plate).multiplyScalar(k%3===0?.89:1.04).getHex()
   armor.skin(fuselage,a+.82,b-.52,angle+.016,angle+arc-.016,.58,shade)
   if(!outer)continue
   armor.skin(fuselage,a+.75,b-.3,angle+.042,angle+.067,.85,k%4===0?brass:slate)
   for(let i=0;i<5;i++){
    const z=mix(a,b,(i+.5)/5)
    const iAngle=j>8?angle+.19:angle+.08
    lights.skin(fuselage,z-1,z+1,iAngle,iAngle+.045,1.08,(i+k+j)%4?ice:amber)
   }
  }
  if(a<20||a>161)continue
  for(const s of sides){
   const angle=s>0?.49:2.60
   for(let deck=0;deck<2;deck++){
    const theta=angle+.173*deck
    armor.skin(fuselage,a+1.35,b-1.6,theta-.035,theta+.088,1.24,graphite)
    for(let i=0;i<9;i++){
     if((i+deck+k)%8===0)continue
     const z=mix(a,b,(i+.72)/10),width=(b-a)*.029
     lights.skin(fuselage,z-width,z+width,theta,theta+.048,1.45,(i+2*deck+k)%5===0?amber:ice)
    }
   }
  }
 }
 // Two illuminated decks on the faceted observatory canopy.
 for(let k=1;k<bridge.length;k++){
  const a=bridge[k-1][0],b=bridge[k][0]
  for(const s of sides)for(let row=0;row<2;row++){
   const a0=(s>0?row===0?.34:.12:row===0?2.64:2.86)
   armor.skin(bridge,a+.7,b-.7,a0,a0+.15,1.42,black)
   for(let i=0;i<3;i++){
    const z=mix(a,b,(i+.5)/3),w=(b-a)*.125
    lights.skin(bridge,z-w,z+w,a0+.022,a0+.117,1.59,row===0?(i===1?white:ice):amber)
   }
  }
 }
 for(const s of sides){
  const ribbon:Hull[]=[[-199,s*14,2,2.1,1.1],[-181,s*34,3,3.8,1.6],[-155,s*51,3,4.7,2],[-127,s*56,2,4.8,2],[-95,s*48,1,4,1.9],[-58,s*33,0,2.2,1.8]]
  armor.loft(ribbon,[black,slate,pearl,teal,graphite,brass],8)
  for(let i=1;i<ribbon.length;i++){
   const a=ribbon[i-1],b=ribbon[i]
   armor.rod([a[1]+s*2,a[2]+2,a[0]],[b[1]+s*2,b[2]+2,b[0]],.43,.88,brass)
  }
  const lab:Hull[]=[[-101,s*34,-4,8,4],[-71,s*47,-5,14,9],[-42,s*53,-6,16,10],[-6,s*51,-6,13,9],[39,s*45,-6,9,6],[57,s*36,-6,4,4]]
  armor.loft(lab,[opal,pearl,slate,teal,opal,pearl,graphite,teal],12)
  for(let k=1;k<lab.length;k++){
   const a=lab[k-1][0],b=lab[k][0],a0=s>0?-.18:2.94
   armor.skin(lab,a+1,b-1,a0,a0+.27,.48,black)
   for(let i=0;i<7;i++){
    const z=mix(a,b,(i+.5)/7),width=(b-a)*.043
    lights.skin(lab,z-width,z+width,a0+.07,a0+.19,.68,i%4?ice:amber)
   }
  }
  for(const z of [-75,-26,14]){
   const r=interpolate(lab,z)
   armor.skin(lab,z-1.6,z+1.6,.02,Math.PI-.02,1.12,slate)
   armor.box([r[1],r[2]+r[4]-.25,z],[r[3]*.71,1.85,8],graphite)
  }
  // Starboard PL-01 doors, docking corridor and reflective approach bars.
  if(s>0){
   armor.box([68.4,-8,-39],[3,12,25],graphite)
   armor.box([70.08,-8,-39],[.7,8,20],black)
   for(let i=0;i<5;i++)armor.box([70.45,-8,-47+i*4],[.36,7.2,.36],slate)
   for(const z of [-51,-27])lights.box([70,-8,z],[.76,5.4,.74],ice)
   armor.box([66,-10,-15],[3.9,5.4,16],pearl)
  }
  const spar:Hull[]=[[28,s*27,1,7,9],[61,s*47,-1,13,10],[89,s*74,-4,20,10],[117,s*92,-8,20,10],[153,s*93,-10,17,8],[180,s*79,-10,12,7]]
  armor.loft(spar,[opal,teal,pearl,opal,slate,graphite,teal],12)
  for(const z of [67,82,99,115,131,148,164]){
   for(let i=0;i<3;i++){
    const r=interpolate(spar,z),x=r[1]+s*(i-1)*r[3]*.26
    const y=r[2]+r[4]*(i===1?.99:.92)
    armor.box([x,y,z],[r[3]*.19,1.7,7.4],i===0?brass:graphite)
   }
  }
  for(const z of [-62,-32,-3,31,66,103,143]){
   const [,,y,w,h]=interpolate(fuselage,z)
   const x=s*w*.33
   const deck=y+h*.96
   armor.box([x,deck-.4,z],[w*.36,2.9,11],graphite)
   for(let i=0;i<3;i++)armor.box([x,deck+1.28,z+(i-1)*2.5],[w*.27,1,1.3],i===0?teal:pearl)
   lights.box([x+s*w*.16,deck+1.24,z-3.1],[1.54,.72,2.83],z>60?amber:ice)
  }
  armor.rod([s*7,29,-107],[s*7,17,157],1.2,1.4,brass)
  // Sensor rake and a white navigation beacon at the end of each cruciform mast.
  armor.rod([s*26,13,-125],[s*36,30,-126],1.6,2.4,slate)
  armor.rod([s*36,30,-126],[s*36,37,-143],1.05,1.1,brass)
  lights.box([s*36,37,-143],[1.6,1.6,2.4],white)
 }
 inscription(armor)
}

const letters:Record<string,[number,number][][]> = {
 A:[
  [[-.6,.5],[-.08,-.5],[.08,-.5],[.6,.5],[.43,.5],[.25,.16],[-.25,.16],[-.43,.5]],
  [[-.21,.08],[.21,.08],[0,-.34]]
 ],
 U:[
  [[-.56,-.5],[-.56,.31],[-.34,.5],[.34,.5],[.56,.31],[.56,-.5],[.4,-.5],[.4,.28],[.29,.42],[-.29,.42],[-.4,.28],[-.4,-.5]]
 ],
 R:[
  [[-.56,.5],[-.56,-.5],[.35,-.5],[.56,-.34],[.56,-.1],[.35,.08],[.19,.08],[.58,.5],[.38,.5],[-.01,.08],[-.4,.08],[-.4,.5]],
  [[-.4,-.42],[.28,-.42],[.4,-.31],[.4,-.12],[.28,0],[-.4,0]]
 ],
 O:[
  [[-.34,-.5],[.34,-.5],[.56,-.32],[.56,.32],[.34,.5],[-.34,.5],[-.56,.32],[-.56,-.32]],
  [[-.28,-.42],[.28,-.42],[.4,-.29],[.4,.29],[.28,.42],[-.28,.42],[-.4,.29],[-.4,-.29]]
 ]
}
function inscription(armor:Yard){
 armor.box([0,33.9,-127],[34,1.15,12],pearl)
 for(const [i,l] of [...'AURORA'].entries()){
  const x=(i-2.5)*4.65
  const [outline,...holes]=letters[l].map(loop=>loop.map(([u,w])=>new T.Vector2(u,w)))
  const faces=T.ShapeUtils.triangulateShape(outline,holes)
  const points=[...outline,...holes.flat()].map(({x:u,y:w}):P=>[x+u*3.1,34.51,-127+w*6.25])
  for(const [a,b,c] of faces)armor.face([points[a],points[c],points[b]],graphite)
 }
 for(const s of sides){
  armor.rod([s*15.3,34.6,-131.6],[s*15.3,34.6,-122.4],.65,.65,brass)
  armor.rod([s*16.8,34.55,-130.0],[s*16.8,34.55,-124.0],.45,.45,teal)
 }
}

function coil(side:number,armorMat:T.Material,coilMat:T.MeshBasicMaterial,haloMat:T.MeshBasicMaterial){
 const group=new T.Group(),armor=new Yard(),core=new Yard(),rest=new Yard(),halo=new Yard()
 const p:PointAt=(a,r,d)=>[side*r*Math.cos(a),r*Math.sin(a),d]
 const point:PointAt=side>0?p:(a,r,d)=>p(-a,r,d)
 const from=-1.24,to=1.24
 for(const [r,w,a,b,c,inset] of [[68,7,-4.8,4.8,pearl,0],[61.5,5.2,-4.95,4.95,graphite,.008],[56,3,-4.2,4.2,teal,.016],[69.65,1.5,-2.8,2.8,brass,.012]]){
  armor.band(point,from+inset,to-inset,r,w,a,b,c,44)
 }
 for(let i=0;i<16;i++){
  const a=mix(from,to,i/16)+.022,b=mix(from,to,(i+1)/16)-.022
  armor.band(point,a,b,70.3,8.5,-6.7,6.7,i%4===0?opal:i%4===2?slate:pearl,3)
  core.band(point,a+.017,b-.017,60.9,2.75,-6.1,6.1,i%4===0?white:ice,3)
  rest.band(point,a+.009,b-.009,66.1,1.2,-6.92,-6.43,i%4===1?amber:brass,3)
  rest.band(point,a+.009,b-.009,66.1,1.2,6.43,6.92,i%4===1?amber:brass,3)
  if(i%3===0)halo.band(point,a-.012,b+.012,64,7.7,-8.1,8.1,ice,3)
 }
 for(const a of [from,to]){
  const cap=point(a,63,0)
  armor.box(cap,[13,12,16],graphite,[0,0,side*a])
  rest.box(point(a,68.7,2),[2.2,8,3],amber,[0,0,side*a])
 }
 for(const a of [-.84,-.3,.3,.84]){
  armor.rod(point(a,63,0),[0,side*a*18,0],4.7,5.8,slate)
  armor.rod(point(a,61,3.1),[0,side*a*14,4.2],.72,1.4,brass)
 }
 armor.box([0,0,0],[22,32,31],graphite)
 armor.box([0,0,-15.6],[26,22,4],opal)
 armor.box([0,0,15.6],[26,22,4],opal)
 rest.box([side*8,0,18],[3.1,15,1.2],amber)
 group.name=side>0?'Starboard fold coil':'Port fold coil'
 group.add(armor.mesh(armorMat,'Fold yoke and ceramic shielding',true),core.mesh(coilMat,'Superconducting fold rails'),
  rest.mesh(new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),'Coil locator lamps'),halo.mesh(haloMat,'Energized coil spill'))
 return group
}

function radiator(side:number,armorMat:T.Material,heat:T.MeshBasicMaterial,lightsMat:T.Material){
 const group=new T.Group(),armor=new Yard(),fins=new Yard(),lights=new Yard()
 const p=(x:number,y:number,z:number):P=>[side*x,y,z]
 // A swept lattice of distinct carbon-carbon panels leaves gaps to space.
 armor.rod(p(0,0,-29),p(0,0,74),7,8,graphite)
 for(let i=0;i<7;i++){
  const z=-25+i*14.75,length=[38,54,67,77,74,63,48][i]
  const leading=(x:number)=>z+(x-3)*.365
  const trailing=(x:number)=>leading(x)+mix(11.1,7,(x-4)/(length-7))
  const deck=[p(3,0,z),p(length,0,leading(length)),p(length-3,0,trailing(length-3)),p(4,0,trailing(4))]
  const top=side>0?[...deck].reverse():deck
  armor.face(top,graphite)
  const underside=([x,,z]:P):P=>[x,-1.1,z]
  armor.face([...top].reverse().map(underside),black)
  for(let edge=0;edge<4;edge++){
   const a=top[edge],b=top[(edge+1)%4]
   armor.face([a,underside(a),underside(b),b],graphite)
  }
  for(let edge=0;edge<4;edge++){
   const a=deck[edge],b=deck[(edge+1)%4]
   armor.rod(a,b,1.14,1.13,edge===0?brass:slate)
  }
  const railStart=p(4,.59,leading(4)+.16),railEnd=p(length-.3,.59,leading(length-.3)+.21)
  lights.rod(railStart,railEnd,.31,.34,i%3===0?ice:0xbe9d65)
  lights.rod(p(length-.3,.56,leading(length-.3)+.33),p(length-3.2,.56,trailing(length-3.2)-.16),.48,.57,i%3===0?white:ice)
  for(let j=0;j<10;j++){
   const x=mix(4,length-3,(j+.66)/10.25)
   fins.rod(p(x,.19,leading(x)+.67),p(x,.19,trailing(x)-.56),1.35,.49,j%3===0?amber:0x9b5636)
  }
  lights.box(p(length-2,.44,leading(length-2)+2.7),[1.2,1.1,2.2],i===3?(side>0?0x64ffb9:0xff6a59):white)
 }
 group.name=side>0?'Starboard radiator array':'Port radiator array'
 group.add(armor.mesh(armorMat,'Carbon-carbon radiators',true),fins.mesh(heat,'Heat pipe lattice'),lights.mesh(lightsMat,'Radiator position beacons'))
 return group
}

const nozzles=[{at:[-63,-3,200] as P,r:13.6},{at:[63,-3,200] as P,r:13.6},{at:[0,-10,210] as P,r:18}]
const nozzleSegments=30
type NozzleStep=[depth:number,radius:number,tint:number]
const nozzleRim:NozzleStep[]=[
 [-17,1.13,graphite],[-8,1.13,graphite],[-8,1.09,slate],[-2,1.09,slate],
 [-2,1.07,pearl],[0,1.07,pearl],[0,.92,pearl],[-2,.92,pearl],
 [-2,.97,slate],[-8,.97,slate],[-8,.99,graphite],[-17,.99,graphite]
]
const nozzleThroat:NozzleStep[]=[
 [-16,.63,black],[-13,.63,graphite],[-13,.76,graphite],[-5,.76,graphite],
 [-5,.63,graphite],[-10.9,.63,black],[-10.9,.45,black],[-16,.45,black]
]
function nozzleProfile(armor:Yard,point:PointAt,size:number,profile:NozzleStep[]){
 // Join the stepped collars as one surface so their mating faces share an edge.
 for(let i=0;i<profile.length;i++){
  const [z0,r0,tint]=profile[i],[z1,r1]=profile[(i+1)%profile.length]
  for(let j=0;j<nozzleSegments;j++){
   const a=j*TAU/nozzleSegments,b=(j+1)*TAU/nozzleSegments
   armor.face([point(a,r0*size,z0),point(b,r0*size,z0),point(b,r1*size,z1),point(a,r1*size,z1)],tint)
  }
 }
}
function engines(armor:Yard,lights:Yard,hot:Yard){
 for(const {at:[x,y,z],r} of nozzles){
  armor.loft([[z-66,x*.78,y,r*.84,r*.9],[z-45,x,y,r*1.12,r*.92],[z-19,x,y,r*1.2,r*.91],[z-7,x,y,r*1.14,r*.93]],
   [opal,pearl,slate,teal,opal,graphite,slate],14)
  const ring:PointAt=(a,radius,d)=>[x+radius*Math.cos(a),y+.86*radius*Math.sin(a),z+d]
  nozzleProfile(armor,ring,r,nozzleRim)
  nozzleProfile(armor,ring,r,nozzleThroat)
  armor.band(ring,0,TAU,r*.91,r*.115,-6,-2,black,nozzleSegments)
  for(let i=0;i<20;i++){
   const a=i/20*TAU
   armor.rod(ring(a,r*.69,-13),ring(a,r*.965,-2.7),r*.072,r*.09,i%4===0?brass:slate)
   lights.rod(ring(a,r*.93,-2.16),ring(a+.17,r*.93,-2.16),r*.025,r*.038,i%4===0?amber:ice)
  }
  hot.band(ring,0,TAU,r*.86,r*.07,-6.9,-5.7,ice,nozzleSegments)
  hot.face(Array.from({length:nozzleSegments},(_,i)=>ring(i*TAU/nozzleSegments,r*.58,-10.3)),0x81d0ff)
  for(let j=-1;j<=1;j++){
   armor.box([x+j*r*.25,y+r*.885,z-26],[r*.19,2.4,5],j===0?copper:graphite)
  }
  for(const side of sides){
   const edge=(u:number,d:number):P=>ring(side*.63+Math.PI*.5,r*u,d)
   armor.rod(edge(1.02,-31),edge(1.03,-6),.61,1.11,brass)
   lights.rod(edge(1.046,-19),edge(1.067,-4),.38,.67,ice)
  }
 }
}

export function glowTexture(plume:boolean){
 const w=96,h=plume?256:96,bytes=new Uint8Array(w*h*4)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const x=(i+.5)/w*2-1,y=(j+.5)/h,z=1-y
  const pulsed=.93+.07*Math.sin(y*43)
  const spread=.41+.28*smooth(y,0,.66)
  const center=plume?x/spread:x
  const d=plume?center*center:(2*y-1)**2+x*x
  const inner=Math.exp(-d*(plume?8:26))*(plume?z**3:1)
  const outer=Math.exp(-d*(plume?2.55:6))*(plume?z**1.67:1)
  const edge=(1-smooth(Math.abs(x),.83,1))*(plume?smooth(y,0,.023):1-smooth(Math.abs(2*y-1),.83,1))
  const k=(j*w+i)*4
  bytes[k]=Math.round(76+179*inner)
  bytes[k+1]=Math.round(172+83*inner)
  bytes[k+2]=255
  bytes[k+3]=Math.round(255*edge*(plume?.86:.64)*clamp((outer*.53+inner*.63)*pulsed))
 }
 const texture=new T.DataTexture(bytes,w,h,T.RGBAFormat)
 texture.colorSpace=T.SRGBColorSpace;texture.needsUpdate=true
 texture.minFilter=T.LinearFilter;texture.magFilter=T.LinearFilter
 return texture
}

function exhaust(at:P,r:number,map:T.Texture){
 const material=new T.MeshBasicMaterial({map,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide,
  blending:T.AdditiveBlending,toneMapped:false,forceSinglePass:true})
 const group=new T.Group(),geometry=new T.PlaneGeometry(1,1)
 geometry.rotateX(Math.PI*.5);geometry.translate(0,0,.5)
 group.position.set(at[0],at[1],at[2]-2)
 for(let i=0;i<3;i++){
  const cone=new T.Mesh(geometry,material)
  cone.rotation.z=i*Math.PI/3
  cone.renderOrder=5
  cone.frustumCulled=false
  group.add(cone)
 }
 group.name='Magnetically collimated hydrogen exhaust'
 return {group,material,r}
}

export class Aurora{
 readonly group=new T.Group()
 private readonly coils:T.Group[]=[]
 private readonly fins:T.Group[]=[]
 private readonly jets:ReturnType<typeof exhaust>[]
 private readonly engineLights=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
 private readonly coilLights=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
 private readonly coilGlow=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,transparent:true,opacity:0,
  side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending})
 private readonly heatLights=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
 private readonly flareMat:T.SpriteMaterial
 private readonly flares:T.Sprite[]=[]
 private readonly reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
 constructor(){
  const armorMat=standard(0xffffff,.47,.42,{vertexColors:true,side:T.DoubleSide,map:armorFinish()})
  armorMat.name='Aurora · pressure shell'
  const lightsMat=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  const armor=new Yard(),lights=new Yard(),hot=new Yard()
  this.group.name='Aurora · deep survey flagship'
  hull(armor,lights);engines(armor,lights,hot)
  this.group.add(armor.mesh(armorMat,'Opal ceramic pressure hull and thrust frame',true),
   lights.mesh(lightsMat,'Bridge, laboratory and navigation lights'),
   hot.mesh(this.engineLights,'Fusion torch chamber lights'))
  const map=glowTexture(true)
  this.flareMat=new T.SpriteMaterial({map:glowTexture(false),transparent:true,depthWrite:false,
   opacity:.18,toneMapped:false,blending:T.AdditiveBlending,fog:false})
  this.jets=nozzles.map(({at,r})=>{
   const jet=exhaust(at,r,map),flare=new T.Sprite(this.flareMat)
   flare.position.set(...at);flare.scale.setScalar(r*3.1);flare.renderOrder=6
   this.flares.push(flare)
   this.group.add(jet.group,flare)
   return jet
  })
  for(const s of sides){
   const ring=coil(s,armorMat,this.coilLights,this.coilGlow),array=radiator(s,armorMat,this.heatLights,lightsMat)
   ring.position.set(s*43,5,15)
   array.position.set(s*40,-11,67)
   this.coils.push(ring);this.fins.push(array);this.group.add(ring,array)
   const lamp=new T.Sprite(new T.SpriteMaterial({map:this.flareMat.map,color:s>0?0x7affcf:0xff5d46,
    transparent:true,depthWrite:false,opacity:.32,blending:T.AdditiveBlending,toneMapped:false}))
   lamp.position.set(s*57,4,-125);lamp.scale.setScalar(10)
   this.group.add(lamp)
  }
 }
 update(f:Pick<Flight,'s'|'clock'|'jump'>,testCoil=0){
  const power=Math.sqrt(clamp(f.s.burn)),heat=f.s.driveHeat,phase=f.jump?.fraction??0
  const opening=Math.max(testCoil,smooth(phase,.035,.43)*(1-smooth(phase,.65,.995)))
  const charge=Math.max(testCoil*.83,(f.jump?.intensity??0)*opening)
  const time=this.reduced?.matches?0:f.clock
  for(const [i,s] of sides.entries()){
   this.coils[i].rotation.set(mix(.035,-.19,opening),s*mix(.98,.06,opening),s*mix(-.21,.015,opening))
   const extension=Math.max(.26*Math.sqrt(heat),.16*power,opening)
   this.fins[i].rotation.set(0,0,s*mix(.92,-.17,extension))
  }
  this.coilLights.color.setScalar(.23+2.7*charge)
  this.coilGlow.opacity=charge*.26
  this.heatLights.color.setScalar(.11+1.2*heat+.17*power)
  this.engineLights.color.setScalar(.38+2.4*power)
  this.flareMat.opacity=.075+.51*power
  for(const [i,jet] of this.jets.entries()){
   const pulse=1+.031*Math.sin(time*(9+i)+i*2.7)
   jet.group.visible=power>.003
   jet.group.scale.set(jet.r*(2.15+1.15*power),jet.r*(2.15+1.15*power),jet.r*(3.25+9.85*power)*pulse)
   jet.material.opacity=power*(.81+.16*pulse)
   this.flares[i].scale.setScalar(jet.r*(2.15+2.2*power))
  }
 }
}
