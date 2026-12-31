import * as T from 'three'
import {Parts,Palette,P,standard} from './model'
import {clamp,seeded,TAU} from '../sim/math'

// The textile gores are curved between radial carbon ribs. The light hitting
// the sheltered side is much weaker than the exterior stagnation heating.
function fabric(front:boolean){
 const canvas=document.createElement('canvas')
 canvas.width=256;canvas.height=1024
 const g=canvas.getContext('2d')!,rnd=seeded(9128)
 const fade=g.createLinearGradient(0,0,0,1024)
 const profile=front?[.76,.49,.62,.94,1]:[.89,.23,.087,.19,.035]
 for(const [i,t] of [0,.064,.49,.826,1].entries()){
  const b=Math.floor(profile[i]*255)
  fade.addColorStop(t,'rgb('+[b,b,b].join(',')+')')
 }
 g.fillStyle=fade;g.fillRect(0,0,256,1024)
 for(let i=0;i<2000;i++){
  const a=rnd()
  g.fillStyle='rgba(0,0,0,'+a*.26+')'
  g.fillRect(rnd()*256,rnd()*1024,rnd()*2,3+rnd()*72)
 }
 for(let y=0;y<1024;y+=6){
  g.fillStyle='rgba(0,0,0,.2)';g.fillRect(0,y,256,1)
  g.fillStyle='rgba(255,255,255,.078)';g.fillRect(0,y+1,256,1)
 }
 for(const y of [12,84,301,554,798,981]){
  g.fillStyle='#0606089e';g.fillRect(0,y,256,7)
  g.fillStyle='#e7e1d545';g.fillRect(0,y+7,256,2)
  for(let i=3;i<256;i+=9)g.fillRect(i,y+2,4,2)
 }
 for(const x of [0,248]){
  g.fillStyle='#0a0a0bc0';g.fillRect(x,0,8,1024)
  g.fillStyle='#b1aca52f';g.fillRect(x+6,0,2,1024)
 }
 const tex=new T.CanvasTexture(canvas)
 tex.anisotropy=4
 return tex
}

export class Aeroshell{
 group=new T.Group()
 private face=standard(0x514b46,.15,.86,{emissiveMap:fabric(true)})
 private back=standard(0x756d62,.22,.71,{emissiveMap:fabric(false)})
 private edge=standard(0x494442,.16,.71)
 constructor(p:Parts,m:Palette){
  const n=24,r=9.18,arc=TAU/n
  const depth=(h:number)=>-10.54+2.01*(h*h*.51+h*.49)
  const pt=(a:number,h:number,bias=0):P=>[Math.cos(a)*h*r,Math.sin(a)*h*r,depth(h)+bias]
  const panel=(start:number,front:boolean)=>{
   const geo=new T.PlaneGeometry(1,1,7,10)
   const {position,uv}=geo.attributes
   for(let i=0;i<position.count;i++){
    const u=uv.getX(i),t=uv.getY(i),w=.154+t*.846
    const a=start+arc*(front?u:1-u)
    const sag=(.09+.09*w)*Math.sin(u*Math.PI)
    position.setXYZ(i,...pt(a,w,sag+(front?0:.054)))
   }
   geo.computeVertexNormals()
   p.record(geo,front?this.face:this.back)
  }
  p.tube([0,0,-10.65],[0,0,-10.30],1.113,this.face,48,1.59)
  p.tube([0,0,-10.36],[0,0,-9.17],1.56,m.heat,32,1.30)
  p.tube([0,0,-9.4],[0,0,-7.77],1.35,m.dark,32,.74)
  p.rim([0,0,-9.22],1.38,.098,m.steel)
  p.rim([0,0,-7.78],.76,.07,m.copper)
  for(let i=0;i<n;i++){
   const a=i*arc
   panel(a,true);panel(a,false)
   const end=pt(a,1,.082)
   p.tube(pt(a,.155,.13),pt(a,.59,.117),.081,m.shadow,8,.073)
   p.tube(pt(a,.59,.117),end,.073,m.dark,8,.046)
   p.tube(pt(a,.155,1.15),pt(a,.59,.109),.066,m.steel,8,.044)
   p.tube(pt(a,.449,.50),pt(a,.59,.117),.064,m.gold,8,.046)
   p.ball(pt(a,.59,.12),.11,m.shadow)
   p.ball(end,.083,m.metal)
   p.tube(pt(a,.97,.16),end,.074,m.steel,8)
   p.tube(pt(a,.73,.147),pt(a+arc,.73,.147),.026,m.metal,6)
  }
  p.rim([0,0,-8.51],r,.162,this.edge,undefined,96)
  p.rim([0,0,-8.35],r-.11,.048,m.shadow,undefined,96)
  p.finish(this.group)
  this.group.rotation.y=Math.PI
 }
 update(open:number,skin:number){
  this.group.visible=open>.01
  this.group.scale.set(open,open,1)
  if(!this.group.visible)return
  const hot=clamp((skin-635)/1740),intensity=hot**1.72
  for(const [mat,amount] of [[this.face,3.8],[this.back,1.45],[this.edge,2.1]] as const){
   mat.emissive.setRGB(1.,.04+.21*hot,.043*hot*hot)
   mat.emissiveIntensity=intensity*amount
  }
 }
}
