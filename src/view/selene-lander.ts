import * as T from 'three'
import {clamp,mix,seeded,smooth,TAU,v} from '../sim/math'
import type {Flight} from '../sim/flight'
import {Parts,standard,type P} from './model'
import {SurfaceBatch,fullShell,plate,shell} from './asterion-geometry'

const pale=0xc9cbc5, cream=0xd6d0be, nickel=0x9ca5a3, smoke=0x667474
const seal=0x495358, charcoal=0x242f36, oxblood=0x973b34
const metal=standard(0xffffff,.64,.41,{vertexColors:true})
const graphite=standard(0x314047,.31,.59)
const forged=standard(0xa7a59a,.66,.35)
const piston=standard(0xb7c7c7,.72,.24)
const bronze=standard(0x987245,.64,.44)
const sole=standard(0x555753,.29,.77)
const light=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false})
const axis=v(0,0,1)

export const seleneContactZ=9.8
export const seleneFootRadius=6.7

function cloth(){
 const size=256,pixels=new Uint8Array(size*size*4),rand=seeded(70015)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=(y*size+x)*4
  const brushing=5*Math.cos(y/size*TAU*4)+3*Math.sin(x/size*TAU*7)+4*Math.cos((x-2*y)/size*TAU*5)
  const defect=rand()<.026?16+29*rand():0
  const value=226+10*rand()+brushing-defect
  pixels[i]=value;pixels[i+1]=value;pixels[i+2]=value;pixels[i+3]=255
 }
 const map=new T.DataTexture(pixels,size,size)
 map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping
 map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
 map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true
 return map
}

const body=shell([
 [-9.69,0,0,.081,.081],[-9.55,0,0,.64,.64],[-9.21,0,0,1.02,1.02],
 [-8.35,0,0,1.31,1.31],[-7.43,0,0,1.57,1.57],[-6.06,0,0,1.96,1.96],
 [-4.47,0,0,2.50,2.50],[-2.65,0,0,3.04,3.04],[-.65,0,0,3.63,3.63],
 [1.32,0,0,4.17,4.17],[2.65,0,0,4.58,4.58],[3.57,0,0,4.66,4.66],
 [4.57,0,0,4.58,4.58],[5.18,0,0,4.26,4.26],[5.55,0,0,3.57,3.57],
],.95)

function cabinDecal(){
 if(typeof document==='undefined')return
 const canvas=document.createElement('canvas')
 canvas.width=1024;canvas.height=256
 const g=canvas.getContext('2d')
 if(!g)return
 g.textAlign='left'
 g.fillStyle='#414343';g.font='800 152px "Arial",sans-serif';g.fillText('SELENE',38,170)
 g.font='700 36px "Courier New",monospace';g.fillText('PL-01   /   LUNAR OPERATIONS',45,229)
 g.fillStyle='#86433e';g.fillRect(45,33,656,16);g.fillRect(780,58,150,12)
 for(let i=0;i<5;i++){
  const x=787+i*25
  g.beginPath();g.moveTo(x,102);g.lineTo(x+13,102);g.lineTo(x-9,205);g.lineTo(x-22,205);g.fill()
 }
 const rng=seeded(7159)
 g.globalCompositeOperation='destination-out'
 for(let i=0;i<895;i++){
  g.globalAlpha=.33+rng()*.58
  g.fillRect(rng()*1024,rng()*256,.5+rng()*6,.5+rng()*2.2)
 }
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return new T.MeshStandardMaterial({map,metalness:.1,roughness:.72,transparent:true,side:T.DoubleSide,depthWrite:false})
}

function cabin(group:T.Group,parts:Parts){
 const surface=new SurfaceBatch(),hardware=new SurfaceBatch(),window=new SurfaceBatch()
 const skin=standard(0xffffff,.31,.53,{vertexColors:true,map:cloth()})
 skin.bumpMap=skin.map;skin.bumpScale=.011
 fullShell(surface,body,-9.69,5.55,seal,115,72)
 const rand=seeded(5124)
 const colors=[pale,cream,0xbbc5c6,0xc0c1b6,0xd3cfc6,0xb5b9b5,0xcad3cf]
 const station=[-9.48,-8.60,-7.42,-6.02,-4.57,-3.02,-1.62,-.09,1.3,2.62,3.63,4.59,5.43]
 for(let j=0;j<station.length-1;j++){
  const from=station[j]+.019,to=station[j+1]-.016
  const count=j<2?8:j<5?12:16
  const shift=j%2*.5
  for(let i=0;i<count;i++){
   const a=(i+shift)/count*TAU,b=(i+1+shift)/count*TAU
   const color=j>=10?colors[(i+2*j)%colors.length]:colors[Math.floor(rand()*colors.length)]
   plate(surface,body,a+.006,b-.006,from,to,.025,color,.09,j<4?7:9,7)
   if(j===0)continue
   for(const z of [from+.087,to-.093]){
    for(const angle of [a+.042,b-.042]){
     hardware.rod(body(angle,z,.025),body(angle,z,.051),.052,.049,j%3===0?smoke:nickel)
    }
   }
  }
 }
 for(const [z0,z1] of [[-8.06,-7.99],[-8.23,-8.17],[-1.385,-1.34],[1.573,1.646],[1.72,1.751],[2.834,2.886]]){
  surface.surface((u,w)=>body(u*TAU,mix(z0,z1,w),.038),85,4,oxblood,
   (u,w)=>[u*TAU*9,mix(z0,z1,w)])
 }
 for(let k=0;k<8;k++){
  const angle=(k+.5)*TAU/8,step=TAU/92
  plate(surface,body,angle-step,angle+step,-1.32,1.54,.037,k%2===0?0x8c4a46:nickel,.09,7,18)
  plate(surface,body,angle-3.5*step,angle+3.5*step,2.94,3.68,.041,0xa8b5b3,.14,9,10)
  const trim=(z:number,a=angle,r=.083)=>body(a,z,r)
  for(let i=0;i<5;i++){
   const z=3.12+i*.103
   hardware.rod(trim(z,angle-2.9*step),trim(z,angle+2.9*step),.032,.021,charcoal)
  }
  for(const z of [3.84,4.50]){
   hardware.rod(trim(z-.09,angle-.10),trim(z+.09,angle-.1),.065,.047,nickel)
   hardware.rod(trim(z-.09,angle+.10),trim(z+.09,angle+.1),.065,.047,nickel)
  }
 }
 // The glazed pilot level uses dark flush ceramic jambs beneath the glass.
 for(const a of [-Math.PI*.52,-Math.PI*.35,Math.PI*.35,Math.PI*.52]){
  plate(surface,body,a-.157,a+.157,-6.26,-4.74,.048,charcoal,.19,11,13)
  plate(window,body,a-.126,a+.126,-6.15,-4.87,.065,0x263e4d,.18,12,16)
  plate(surface,body,a-.133,a+.133,-4.93,-4.82,.076,nickel,.10,12,5)
  for(const a0 of [a-.132,a+.132])hardware.rod(body(a0,-6.05,.072),body(a0,-5.78,.07),.033,.034,0x969b94)
 }
 const glazing=standard(0xffffff,.53,.19,{vertexColors:true,emissive:0x091824})
 group.add(surface.mesh(skin,'Selene · paneled pressure hull'),hardware.mesh(metal,'Selene · fasteners and avionics vents'),
  window.mesh(glazing,'Selene · recessed cabin windows'))
 const lamps=[light(0xff9a78),light(0x88e9c2),light(0xe5f4ed)]
 for(let i=0;i<4;i++){
  const a=i*TAU*.25
  const flash=body(a,2.32,.11)
  const port=body(a,2.32,.18)
  parts.tube(body(a,2.32,.018),flash,.142,graphite,14,.118)
  parts.tube(flash,port,.090,lamps[i%3],14,.077)
  const z=-3.61
  const p1=body(a-.084,z-.42,.08),p2=body(a+.084,z-.42,.08),p3=body(a+.084,z+.46,.08),p4=body(a-.084,z+.46,.08)
  parts.face([p1,p2,p3,p4],graphite,v(Math.cos(a),Math.sin(a)))
  parts.tube(p1,p2,.041,forged,10)
  parts.tube(p3,p4,.041,forged,10)
  parts.tube(p1,p4,.030,forged,10)
  parts.tube(p2,p3,.030,forged,10)
  for(const s of [-1,1])parts.tube(body(a+s*.112,z-.24,.08),body(a+s*.112,z+.30,.13),.04,bronze,10)
 }
 const badge=cabinDecal()
 if(badge){
  const marks=new SurfaceBatch()
  for(const a of [Math.PI*.47,Math.PI*1.52]){
   marks.surface((u,w)=>body(a+mix(-.46,.46,u),mix(-.42,-1.29,w),.058),23,9,0xffffff,(u,w)=>[1-u,w])
  }
  group.add(marks.mesh(badge,'Selene mission stencil',false))
 }
 for(const a of [.22,Math.PI-.22]){
  parts.tube(body(a,-8.52,.045),body(a,-8.59,.18),.063,graphite,12,.051)
  parts.tube(body(a,-8.59,.18),body(a,-8.91,.54),.019,forged,8,.014)
  parts.ball(body(a,-8.91,.54),.036,bronze)
 }
}

function engineBell(p:Parts,mesh:SurfaceBatch,x:number,y:number,glow:T.Material){
 const lip=6.74
 const at=(d:number,r:number,a=0):P=>[x+Math.cos(a)*r,y+Math.sin(a)*r,lip+d]
 const profile=[
  [.81,-1.81],[.80,-1.66],[.60,-1.49],[.68,-1.21],[.83,-.88],
  [.94,-.46],[1.015,-.069],[1.012,-.006],[.965,0],[.917,-.021],
  [.87,-.37],[.73,-.84],[.58,-1.25],[.43,-1.45],[.36,-1.55],
 ]
 const tints=[0x383e41,0x73645d,0x7d7462,0x897365,0x927c6a,0x826957,0x596069,
  0x7f7d73,0x7f796a,0x494c4d,0x4a4b4d,0x493a33,0x392d2a,0x292a2b]
 for(let j=1;j<profile.length;j++){
  const [a,d0]=profile[j-1], [b,d1]=profile[j]
  mesh.surface((u,w)=>at(mix(d0,d1,w),mix(a,b,w),u*TAU),62,3,tints[j-1])
 }
 for(let i=0;i<32;i++){
  const a=i*TAU/32
  mesh.rod(at(-1.29,.657,a),at(-.079,1.012,a),.055,.052,
   i%4===0?0x968871:i%2===0?0x5d5a53:0x746659)
  if(i%2===0)mesh.rod(at(-.029,.909,a),at(-.92,.723,a),.019,.025,0x5e4d45)
 }
 for(const [z,r,w] of [[-1.42,.64,.037],[-.71,.872,.037],[-.28,.982,.032],[-.073,.999,.030]]){
  p.rim(at(z,0),r,w,z<-1?forged:z<-.45?graphite:bronze,undefined,46)
 }
 p.tube(at(-1.57,0),at(-1.54,0),.391,graphite,36)
 p.tube(at(-1.529,0),at(-1.52,0),.28,glow,36)
 p.rim(at(-1.49,0),.342,.015,glow,undefined,36)
}

function skirt(group:T.Group,parts:Parts,glow:T.Material){
 const liner=new SurfaceBatch()
 // Individually quilted, bevelled multilayer insulation blankets.
 const blanket=shell([[4.72,0,0,4.47,4.47],[5.04,0,0,4.32,4.32],[5.35,0,0,3.99,3.99],
  [5.67,0,0,3.64,3.64],[5.75,0,0,3.52,3.52]],.93)
 fullShell(liner,blanket,4.72,5.75,0x55544b,26,60)
 for(let i=0;i<24;i++){
  const a=i*TAU/24,b=(i+1)*TAU/24
  for(let j=0;j<4;j++){
   const z0=4.75+j*.24,z1=z0+.223
   const tint=[0xa69062,0x8b7b56,0x928359,0xb59f6e,0x676650][(i*7+j*3)%5]
   plate(liner,blanket,a+.003,b-.004,z0,z1,.048,tint,.18,6,6)
  }
 }
 for(let i=0;i<4;i++){
  const a=(i+.5)*TAU/4
  engineBell(parts,liner,2.20*Math.cos(a),2.20*Math.sin(a),glow)
  const point=(r:number,z:number,angle=a):P=>[r*Math.cos(angle),r*Math.sin(angle),z]
  parts.tube(point(.86,5.53),point(1.34,6.12),.099,graphite,14)
  parts.tube(point(1.33,6.12),point(2.84,5.96),.112,forged,14)
  parts.tube(point(2.84,5.96),point(3.43,5.38),.091,bronze,14)
  for(let j=0;j<5;j++)parts.tube(point(2.84+j*.11,5.96-j*.116,a-.035),point(2.84+j*.11,5.96-j*.116,a+.035),.05,graphite,10)
 }
 group.add(liner.mesh(metal,'Selene · engine bells and thermal blankets'))
}

function foot(p:Parts){
 // z grows downward in the lander frame. The sole's bottom is therefore
 // the highest z coordinate and coincides with the flight contact plane.
 p.tube([0,0,-.335],[0,0,-.240],.506,forged,24,.677)
 p.tube([0,0,-.240],[0,0,-.093],.702,bronze,32,.824)
 p.tube([0,0,-.093],[0,0,0],.824,sole,36,.803)
 p.rim([0,0,-.126],.788,.034,forged,undefined,44)
 p.rim([0,0,-.260],.625,.021,bronze,undefined,36)
 p.tube([0,0,-.423],[0,0,-.321],.266,graphite,20,.341)
 p.ball([0,0,-.40],.195,piston)
 for(let n=0;n<16;n++){
  const a=n*TAU/16,c=Math.cos(a),s=Math.sin(a)
  p.tube([c*.349,s*.349,-.329],[c*.671,s*.671,-.183],.037,n%4===0?forged:graphite,6,.032)
  p.tube([c*.677,s*.677,-.207],[c*.717,s*.717,-.183],.026,forged,8,.024)
 }
}

type Link={group:T.Group,axis:T.Vector3}
function makeLink(radius:number,finish:T.Material,secondary:T.Material){
 const group=new T.Group(),parts=new Parts()
 parts.tube([0,0,0],[0,0,.95],radius,finish,14,radius*.92)
 parts.tube([0,0,.045],[0,0,.125],radius*1.22,secondary,14)
 parts.tube([0,0,.73],[0,0,.83],radius*1.10,secondary,14)
 parts.tube([0,0,.89],[0,0,1],radius*.66,secondary,14)
 parts.finish(group)
 return {group,axis:v()}
}
function attach(link:Link,a:P,b:P){
 const dir=link.axis.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
 link.group.position.set(...a)
 link.group.scale.z=dir.length()
 link.group.quaternion.setFromUnitVectors(axis,dir.normalize())
}

class SeleneGear{
 private legs:{
  knee:T.Group,foot:T.Group,jacket:Link,shaft:Link,braceA:Link,braceB:Link,feed:Link
 }[]=[]
 private last=-1
 constructor(parent:T.Group){
  const mount=new Parts(),pad=new Parts(),joint=new Parts()
  foot(pad)
  joint.tube([0,-.263,0],[0,.263,0],.291,graphite,16)
  joint.tube([0,-.213,0],[0,.213,0],.324,forged,16)
  joint.tube([0,-.282,0],[0,.282,0],.160,bronze,16)
  const clonedPad=new T.Group(),clonedJoint=new T.Group()
  pad.finish(clonedPad);joint.finish(clonedJoint)
  const upper=makeLink(.176,forged,graphite),lower=makeLink(.134,piston,bronze)
  const brace=makeLink(.094,graphite,forged),feed=makeLink(.052,bronze,graphite)
  const clone=(link:Link):Link=>({group:link.group.clone(),axis:v()})
  for(let i=0;i<4;i++){
   const a=(i+1)*TAU*.25,cos=Math.cos(a),sin=Math.sin(a)
   const at=(r:number,w:number,z:number):P=>[cos*r-sin*w,sin*r+cos*w,z]
   const root=new T.Group();root.rotation.z=a
   root.name='Selene gear '+(i+1)
   const knee=clonedJoint.clone(),shoe=clonedPad.clone(),jacket=clone(upper),shaft=clone(lower)
   if(i===0)shoe.name='Selene near footpad'
   const braceA=clone(brace),braceB=clone(brace),line=clone(feed)
   root.add(knee,shoe,jacket.group,shaft.group,braceA.group,braceB.group,line.group)
   parent.add(root)
   mount.box([.49,.62,1.38],at(4.44,0,3.79),graphite,.151,[0,0,a])
   mount.box([.51,.41,.945],at(4.57,0,3.70),forged,.119,[0,0,a])
   mount.tube(at(4.62,-.357,4.13),at(4.62,.357,4.13),.276,graphite,16)
   mount.tube(at(4.62,-.403,4.13),at(4.62,.403,4.13),.158,bronze,16)
   for(const s of [-1,1]){
    mount.tube(at(4.38,s*.37,3.53),at(4.8,s*.22,4.11),.072,forged,10)
    mount.tube(at(4.32,s*.459,4.31),at(4.48,s*.604,4.63),.089,graphite,10)
   }
   this.legs.push({knee,foot:shoe,jacket,shaft,braceA,braceB,feed:line})
  }
  mount.finish(parent)
  this.update(0)
 }
 update(deploy:number){
  const u=smooth(deploy,.03,.95)
  if(u===this.last)return
  this.last=u
  const joint:P=[mix(4.58,5.85,u),0,mix(4.98,7.40,u)]
  const pad:P=[mix(4.37,seleneFootRadius,u),0,mix(6.11,seleneContactZ,u)]
  const heel:P=[pad[0]-.028,0,pad[2]-.42]
  for(const {knee,foot,jacket,shaft,braceA,braceB,feed} of this.legs){
   knee.position.set(...joint)
   foot.position.set(...pad);foot.rotation.y=mix(-.83,0,u)
   attach(jacket,[4.62,0,4.13],joint)
   attach(shaft,joint,heel)
   const linkEnd:P=[mix(joint[0],heel[0],.33),0,mix(joint[2],heel[2],.33)]
   attach(braceA,[4.48,.604,4.63],linkEnd)
   attach(braceB,[4.48,-.604,4.63],linkEnd)
   attach(feed,[4.71,.22,4.17],[joint[0]+.079,.163,joint[2]-.10])
  }
 }
}

function flare(){
 const profile=[
  [.69,0],[.81,.026],[.95,.067],[.99,.127],[.86,.19],[.62,.26],
  [.58,.333],[.67,.411],[.60,.55],[.454,.67],[.338,.82],[.02,1],
 ].map(([x,y])=>new T.Vector2(x,y))
 const geometry=new T.LatheGeometry(profile,26)
 const uv=geometry.attributes.uv
 for(let i=0;i<uv.count;i++)uv.setY(i,geometry.attributes.position.getY(i))
 geometry.rotateX(Math.PI*.5)
 const width=72,height=144,pixels=new Uint8Array(width*height*4)
 const rand=seeded(61200)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const t=y/(height-1),a=x/width*TAU
  const core=Math.exp(-10*t),veins=.86+.14*Math.cos(a*12+t*7)+.08*(rand()-.5)
  const i=(y*width+x)*4
  pixels[i]=255;pixels[i+1]=116+137*core;pixels[i+2]=25+227*core
  pixels[i+3]=255*(1-t)**3.29*veins*(.83+.17*Math.cos(t*86)**2)
 }
 const map=new T.DataTexture(pixels,width,height)
 map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping
 map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true
 const material=new T.MeshBasicMaterial({map,toneMapped:false,fog:false,transparent:true,opacity:.31,
  depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide})
 material.forceSinglePass=true
 const mesh=new T.InstancedMesh(geometry,material,8)
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false
 mesh.count=0;mesh.visible=false;mesh.name='Selene gold engine flares'
 return mesh
}

function exhaustGeometry(core:boolean){
 const profile=core?[
  [.40,0],[.57,.048],[.64,.144],[.67,.253],[.59,.39],
  [.43,.52],[.42,.635],[.35,.76],[.23,.89],[.014,1],
 ]:[
  [.76,0],[.92,.037],[1.04,.101],[1.12,.19],[1.09,.29],
  [.9,.41],[.76,.52],[.72,.66],[.57,.79],[.36,.91],[.023,1],
 ]
 const geometry=new T.LatheGeometry(profile.map(([r,z])=>new T.Vector2(r,z)),34)
 geometry.rotateX(Math.PI*.5)
 const pos=geometry.attributes.position,colors=new Float32Array(pos.count*4)
 for(let i=0;i<pos.count;i++){
  const t=clamp(pos.getZ(i)),cool=Math.exp(-6.2*t)
  const angle=Math.atan2(pos.getY(i),pos.getX(i))
  const wave=.85+.15*Math.cos(angle*11+23*t)**2
  const impulse=core?1:.64*(1-t)**2.1*wave
  const end=core?1-.6*smooth(t,.72,1):1
  colors.set([
   (1.1+2.7*cool)*end,
   (.22+3.25*cool)*end,
   (.031+3.49*cool)*end,
   impulse,
  ],4*i)
 }
 geometry.setAttribute('color',new T.BufferAttribute(colors,4))
 return geometry
}

function impactGeometry(){
 const geometry=new T.RingGeometry(0,1,36,8)
 const pos=geometry.attributes.position,colors=new Float32Array(pos.count*4)
 for(let i=0;i<pos.count;i++){
  const r=Math.hypot(pos.getX(i),pos.getY(i)),power=(1-r)**2.85
  colors.set([1.62, .35+.97*power, .066+.76*power, .78*power],4*i)
 }
 geometry.setAttribute('color',new T.BufferAttribute(colors,4))
 return geometry
}

function exhaustParts(){
 const coreGeometry=exhaustGeometry(true),sheathGeometry=exhaustGeometry(false),washGeometry=impactGeometry()
 const hot=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,fog:false,side:T.DoubleSide})
 const gas=new T.MeshBasicMaterial({
  vertexColors:true,toneMapped:false,fog:false,side:T.DoubleSide,transparent:true,
  blending:T.AdditiveBlending,depthWrite:false,forceSinglePass:true,
 })
 const wash=gas.clone();wash.opacity=.50
 return Array.from({length:4},(_,i)=>{
  const a=(i+.5)*TAU/4
  const origin=v(2.20*Math.cos(a),2.20*Math.sin(a),6.743)
  const core=new T.Mesh(coreGeometry,hot)
  const sheath=new T.Mesh(sheathGeometry,gas)
  const footprint=new T.Mesh(washGeometry,wash)
  core.name='Selene incandescent exhaust '+(i+1)
  sheath.name='Selene amber exhaust '+(i+1)
  footprint.name='Selene impingement light '+(i+1)
  core.visible=sheath.visible=footprint.visible=false
  core.position.copy(origin);sheath.position.copy(origin)
  return {origin,core,sheath,footprint}
 })
}

export class SeleneLander{
 readonly group=new T.Group()
 private readonly gear:SeleneGear
 private readonly plume=flare()
 private readonly exhausts=exhaustParts()
 private readonly core=light(0x3e392e)
 private readonly engineLight=new T.PointLight(0xffac57,0,18,2)
 private readonly matrix=new T.Matrix4()
 private readonly normal=v()
 private readonly scale=v()
 private readonly orientation=new T.Quaternion()
 private readonly groundFrame=new T.Quaternion()
 constructor(){
  this.group.name='Selene lunar lander'
  const parts=new Parts()
  cabin(this.group,parts)
  skirt(this.group,parts,this.core)
  parts.finish(this.group)
  this.gear=new SeleneGear(this.group)
  this.engineLight.position.z=8.05;this.engineLight.visible=false
  this.group.add(this.plume,this.engineLight)
  for(const {core,sheath,footprint} of this.exhausts)this.group.add(core,sheath,footprint)
 }
 update(f:Flight){
  const {s,clock}=f
  this.gear.update(s.onGround?1:clamp(s.gear))
  const burn=s.destroyed||s.onGround?0:clamp(s.burn)
  const throttle=Math.sqrt(burn),firing=burn>.003
  this.core.color.setRGB(.043+throttle*4.12,.028+throttle*3.48,.012+throttle*2.83)
  this.engineLight.visible=this.plume.visible=firing
  this.engineLight.intensity=1020*throttle
  this.plume.count=firing?8:0
  if(!firing){
   for(const {core,sheath,footprint} of this.exhausts)core.visible=sheath.visible=footprint.visible=false
   return
  }
  const lunar=f.d?.id==='moon'
  if(lunar)this.normal.copy(f.d.n).applyQuaternion(this.groundFrame.copy(s.q).invert())
  for(const [i,{origin,core,sheath,footprint}] of this.exhausts.entries()){
   const pulse=1+.040*Math.sin(71*clock+i*1.65)+.027*Math.sin(121*clock+i*2.2)
   const unbounded=(1.68+throttle*11.4)*pulse
   const impact=lunar&&this.normal.z<-.45?
    (-(f.d.height+f.d.contact)-origin.dot(this.normal))/this.normal.z:Infinity
   const length=Math.max(0,Math.min(unbounded,impact-.065))
   const radius=(.78+.29*throttle)*pulse
   core.visible=sheath.visible=length>.05
   if(core.visible){
    core.scale.set(radius,radius,Math.min(length,(.91+throttle*4.8)*pulse))
    sheath.scale.set(radius*1.12,radius*1.12,length)
   }
   this.plume.setMatrixAt(i*2,this.matrix.compose(origin,this.orientation,this.scale.set(radius,radius,length)))
   this.plume.setMatrixAt(i*2+1,this.matrix.compose(origin,this.orientation,this.scale.set(radius*.48,radius*.48,length*.65)))
   const spill=impact>0?1-smooth(impact/unbounded,.68,1.10):0
   footprint.visible=spill>.02
   if(footprint.visible){
    footprint.position.copy(origin).addScaledVector(axis,impact).addScaledVector(this.normal,.078)
    footprint.quaternion.setFromUnitVectors(axis,this.normal)
    footprint.scale.setScalar((.54+impact*.22)*Math.sqrt(spill))
   }
  }
  this.plume.instanceMatrix.needsUpdate=true
 }
}
