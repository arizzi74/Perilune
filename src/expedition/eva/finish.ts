import * as T from 'three'
import {Parts,standard,type P} from '../../view/model'
import type {Flight} from '../../sim/flight'
import {seeded,TAU} from '../../sim/math'

const flat=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false})
const ink='#84ecfa',warning='#ffba68',off='#416174'
const mono='"IBM Plex Mono",monospace'
function canvas(width:number,height:number){
 const c=document.createElement('canvas');c.width=width;c.height=height
 const g=c.getContext('2d')!
 const texture=new T.CanvasTexture(c)
 texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4
 return {g,texture}
}
function nameplate(text:string,color:string){
 const {g,texture}=canvas(768,96)
 g.fillStyle=color;g.textAlign='center';g.textBaseline='middle'
 g.font='bold 73px Space,Arial,sans-serif'
 g.translate(384,52);g.scale(Math.min(3,742/g.measureText(text).width),1)
 g.fillText(text,0,0)
 return new T.MeshBasicMaterial({map:texture,alphaTest:.32,toneMapped:false})
}
function glow(wide:boolean){
 const {g,texture}=canvas(192,192),colors=g.createRadialGradient(96,96,0,96,96,96)
 colors.addColorStop(0,'#fff')
 colors.addColorStop(.21,wide?'#ffffffb0':'#ffffff65')
 colors.addColorStop(.52,wide?'#ffffff70':'#ffffff1a')
 colors.addColorStop(1,'#ffffff00')
 g.fillStyle=colors;g.fillRect(0,0,192,192)
 return texture
}
function plate(floor:boolean){
 // Tileable steel panels. Groove wear and fasteners are part of the material
 // so they remain resolved even a few centimetres from the observer.
 const size=768,{g,texture}=canvas(size,size)
 const rand=seeded(floor?7852:8821)
 g.fillStyle='#24282c';g.fillRect(0,0,size,size)
 const rows=floor?3:2
 for(let j=0;j<rows;j++)for(let i=0;i<3;i++){
  const w=size/3,h=size/rows,x=i*w,y=j*h
  const base=165+rand()*43
  g.fillStyle='rgb('+base+','+(base+4)+','+(base+7)+')';g.fillRect(x+2,y+2,w-4,h-4)
  g.fillStyle='#ffffff63';g.fillRect(x+2,y+2,w-4,2)
  g.strokeStyle='#373c4052';g.lineWidth=1.6;g.strokeRect(x+11,y+11,w-22,h-22)
  for(const a of [x+17,x+w-17])for(const b of [y+17,y+h-17]){
   g.fillStyle='#474c50';g.beginPath();g.arc(a,b,3.8,0,TAU);g.fill()
   g.fillStyle='#9ca0a0';g.fillRect(a-3,b-.9,6,1.8)
  }
  g.fillStyle='#18252c8c'
  if(floor){
   for(let q=0;q<15;q++)g.fillRect(x+32+q*13,y+20,7,5)
   for(let k=0;k<7;k++)g.fillRect(x+25,y+h-38+k*2,36+rand()*32,.75)
  }else{
   g.fillRect(x+22,y+35,w-44,3);g.fillRect(x+47,y+24,w-94,5)
   for(let k=0;k<10;k++)g.fillRect(x+30,y+55+k*5,83,3)
   g.strokeStyle='#34374086';g.strokeRect(x+34,y+h*.34,w-68,h*.49)
   g.fillRect(x+w*.5-22,y+h*.77,44,7)
  }
  const shade=g.createLinearGradient(0,y,0,y+h)
  shade.addColorStop(0,'#12151845');shade.addColorStop(.15,'#15222d00');shade.addColorStop(.93,'#15222d00');shade.addColorStop(1,'#1215184f')
  g.fillStyle=shade;g.fillRect(x,y,w,h)
 }
 for(let k=0;k<23000;k++){
  g.fillStyle='rgba(15,18,21,'+rand()*.16+')';g.fillRect(rand()*size,rand()*size,rand()*4+1,rand()*1.7+.3)
 }
 for(let k=0;k<1600;k++){
  g.fillStyle='rgba(240,248,255,'+rand()*.34+')';g.fillRect(rand()*size,rand()*size,rand()*86+1,rand()*.69)
 }
 texture.wrapS=texture.wrapT=T.RepeatWrapping
 return texture
}
export class Instrument{
 private panel=canvas(768,448)
 private last=-10
 readonly face=new T.MeshBasicMaterial({map:this.panel.texture,toneMapped:false})
 draw(f:Flight,pressure:number){
  const now=performance.now()
  if(now-this.last<150)return
  this.last=now
  const {g,texture}=this.panel
  const {d,s}=f
  g.fillStyle='#05111b';g.fillRect(0,0,768,448)
  const line=(x:number,y:number,a:number,b:number,color:string,w=1)=>{
   g.strokeStyle=color;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(a,b);g.stroke()
  }
  const label=(x:number,y:number,txt:string,size=18,color=ink)=>{
   g.fillStyle=color;g.font='500 '+size+'px '+mono;g.fillText(txt,x,y)
  }
  for(let i=22;i<750;i+=31)line(i,58,i,389,'#123148')
  for(let j=65;j<385;j+=31)line(22,j,746,j,'#123148')
  label(23,39,'PERILUNE     /     '+d.b.name.toUpperCase(),24)
  label(583,39,'LINK  NOMINAL',18,warning)
  line(21,51,746,51,off,2);line(21,399,746,399,off,2)
  label(23,428,'POD    01    •    CABIN    '+(101*pressure).toFixed(0)+' kPa',19)
  label(545,428,'T + '+Math.floor(f.elapsed)+' s',19,'#fff4d9')
  // Wireframe ground track, ship bearing and altitude are tied to the live flight.
  const x=197,y=227,r=101
  const ellipse=(rx:number,ry:number,tilt:number,color:string,width=1.5)=>{
   g.lineWidth=width;g.strokeStyle=color;g.beginPath();g.ellipse(x,y,rx,ry,tilt,0,TAU);g.stroke()
  }
  ellipse(r,r,0,ink,3)
  for(let i=1;i<4;i++){ellipse(r*i*.25,r,.32,off);ellipse(r,r*i*.25,.32,off)}
  ellipse(163,73,-.42,ink,2.4)
  const angle=Math.atan2(s.p.z,s.p.x)
  g.fillStyle=warning;g.beginPath()
  g.arc(x+149*Math.cos(angle)+30*Math.sin(angle),y-66*Math.cos(angle)+67*Math.sin(angle),9,0,TAU);g.fill()
  const fuel=Math.round(100*s.prop/s.spec.propellant)
  for(const [i,[k,value]] of [
   ['ALTITUDE', (d.alt/1000).toFixed(1)+' km'],['VELOCITY',(d.speed/1000).toFixed(3)+' km/s'],['PROPELLANT',fuel+' %']
  ].entries()){
   const top=103+i*100
   label(401,top,k,18)
   label(401,top+42,value,33,'#e0f6ff')
   const frac=i===2?fuel/100:i===1?Math.min(1,d.speed/12000):.62
   for(let j=0;j<44;j++){g.fillStyle=j/44<frac?i===2?warning:ink:off;g.fillRect(402+j*7.4,top+57,5,5)}
  }
  texture.needsUpdate=true
 }
}

// Shared finishes keep identical ribs, controls and conduits in a few batches.
export class Finishes{
 metal=standard(0x728190,.63,.252)
 alloy=standard(0xa6b1b8,.45,.39)
 dark=standard(0x27323b,.45,.46)
 black=standard(0x141b23,.24,.63)
 rubber=standard(0x0d1520,.08,.75)
 paint=standard(0xcdc5b6,.21,.56)
 yellow=standard(0xfaa446,.33,.41)
 red=standard(0x912f23,.36,.38)
 copper=standard(0xad714b,.66,.28)
 seat=standard(0x442f27,.08,.54)
 plates=standard(0x6a7885,.41,.42,{map:plate(false)})
 deck=standard(0x596875,.48,.235,{map:plate(true)})
 constructor(){
  this.deck.name='EVA • deck panels'
  this.plates.name='EVA • wall plates'
  for(const mat of [this.deck,this.plates]){
   mat.bumpMap=mat.map;mat.bumpScale=mat===this.deck?.048:.032
   // The deck seams, wall footings and recessed ribs receive less indirect
   // illumination. Bake the contact falloff in deck coordinates so identical
   // crowd geometry does not require per-lamp shadow maps.
   mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vDeck;\n'+shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\nvDeck=position;')
    shader.fragmentShader='varying vec3 vDeck;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
     vec3 at=vDeck;
     float corridor=step(5.35,at.z)*(1.-step(17.,at.z));
     float width=at.z<5.35?6.14:at.z<17.?1.48:at.z<44.?12.47:1.55;
     float wall=abs(abs(at.x)-width);
     float edge=abs(at.y)>.03?abs(at.y):wall;
     float rail=abs(abs(at.x)-width*.85);
     float slot=abs(fract((at.z-5.50)/1.424+.5)-.5);
     float interiorAO=.37+.63*smoothstep(.01,.63,edge);
     float bounce=exp(-rail*4.)*(.60+.40*cos(at.z*2.7));
     outgoingLight*=interiorAO;
     outgoingLight+=vec3(.014,.028,.052)*bounce;
     outgoingLight+=vec3(.024,.045,.07)*corridor*exp(-slot*6.)*smoothstep(.08,.38,wall);
     #include <opaque_fragment>
    `)
   }
  }
 }
 white=flat(0xfff2d9)
 ice=flat(0xacf2ff)
 amber=flat(0xffac55)
 blue=flat(0x508fa8)
 green=flat(0x69ffd3)
 alert=flat(0xff512d)
 readonly instrument=new Instrument()
 readonly shadow=new T.MeshBasicMaterial({map:glow(true),color:0x03070b,transparent:true,opacity:.87,depthWrite:false})
 private aura=glow(false)
 private signs=new Map<string,T.Material>()
 private lamps=new Map<string,T.MeshBasicMaterial>()
 stamp(p:Parts,text:string,at:P,w:number,h:number,rot:P=[0,0,0],color='#e7e9dd'){
  const key=text+color
  let material=this.signs.get(key)
  if(!material){material=nameplate(text,color);this.signs.set(key,material)}
  p.plane(w,h,at,material,rot)
 }
 halo(p:Parts,at:P,w:number,h:number,rot:P=[0,0,0],warm=false){
  const key=warm?'gold':'blue'
  let m=this.lamps.get(key)
  if(!m){
   m=new T.MeshBasicMaterial({map:this.aura,color:warm?0xff963a:0x75caff,blending:T.AdditiveBlending,transparent:true,depthWrite:false,opacity:.35,toneMapped:false})
   this.lamps.set(key,m)
  }
  p.plane(w,h,at,m,rot)
 }
 tile(p:Parts,x:number,z:number,w:number,d:number,y=0){
  const g=new T.PlaneGeometry(w,d)
  const uv=g.getAttribute('uv')
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w*.36,uv.getY(i)*d*.36)
  p.record(g,this.deck,[x,y,z],[-Math.PI/2,0,0])
 }
 shade(p:Parts,x:number,z:number,w:number,d:number,y=.014){
  p.plane(w,d,[x,y,z],this.shadow,[-Math.PI/2,0,0])
 }
}
