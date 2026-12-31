import * as T from 'three'
import {seeded,TAU} from '../../sim/math'
import {standard} from '../../view/model'
import type {Yard} from './yard'

type Strip=[number,number,number,number]
type Paint=CanvasRenderingContext2D
// One continuous lathe per skin. The horizontal texture coordinate follows
// the azimuth, the vertical coordinate follows actual distance down the hull.
// This keeps decals and hatch outlines in contact across changes of taper.
export function skin(p:Yard,profile:number[][],material:T.Material,
 strip:Strip=[0,0,1024,512],arc=TAU,segments=40,inside=false){
 const g=new T.LatheGeometry(profile.map(([z,r])=>new T.Vector2(r,z)),segments,(TAU-arc)/2,arc)
 g.rotateX(Math.PI/2)
 const [x,y,w,h]=strip,{uv,normal}=g.attributes
 const axial=profile.map(([z])=>z),front=Math.min(...axial),length=Math.max(...axial)-front
 for(let i=0;i<uv.count;i++){
  const z=axial[i%profile.length],t=length?(z-front)/length:0
  uv.setXY(i,(x+(1-uv.getX(i))*w)/1024,1-(y+h*t)/512)
 }
 if(inside){
  const indices=g.index!
  for(let i=0;i<indices.count;i+=3){
   const b=indices.getX(i)
   indices.setX(i,indices.getX(i+1));indices.setX(i+1,b)
  }
  for(let i=0;i<normal.count;i++)normal.setXYZ(i,-normal.getX(i),-normal.getY(i),-normal.getZ(i))
 }
 p.record(g,material)
}
function painted(draw:(g:Paint)=>void,metalness:number,roughness:number,bumpScale:number){
 const c=document.createElement('canvas')
 c.width=1024;c.height=512
 draw(c.getContext('2d')!)
 const map=new T.CanvasTexture(c)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return standard(0xffffff,metalness,roughness,{map,bumpMap:map,bumpScale})
}
function hatch(g:Paint,x:number,y:number,w:number,h:number,r:number,fill:string,seal:string){
 g.lineWidth=1.5;g.strokeStyle=seal;g.fillStyle=fill
 g.beginPath();g.roundRect(x,y,w,h,r);g.fill();g.stroke()
 g.lineWidth=.85;g.strokeStyle='#ffffffad'
 g.beginPath();g.roundRect(x+1.6,y+1.6,w-3.2,h-3.2,r*.81);g.stroke()
 g.fillStyle=seal
 for(const a of [x+r,x+w*.5,x+w-r])for(const b of [y+4,y+h-5])g.fillRect(a,b,1.4,1.4)
}
function label(g:Paint,x:number,y:number,w:number,text:string){
 g.save();g.translate(x,y)
 g.scale(w/100,w/100)
 g.font='800 23px Arial,sans-serif';g.textAlign='center'
 g.fillStyle='#213141';g.fillText(text,0,0,94)
 g.fillStyle='#778697';g.fillRect(-47,5,94,1)
 g.fillStyle='#263a4d';g.font='600 5px monospace';g.fillText('P E R I L U N E     •     O R B I T A L',0,13,91)
 g.restore()
}
let lacquer:T.MeshStandardMaterial|undefined
export function dragonSkin(){
 return lacquer??=painted(g=>{
  const random=seeded(71)
  // Heat-resistant shell, removable backshell panels and side access hatch.
  g.fillStyle='#f6f5f2';g.fillRect(0,0,1024,256)
  for(const [a,b,n] of [[0,47,24],[47,143,12],[143,226,16],[226,256,32]]){
   for(let j=0;j<n;j++){
    const x=j*1024/n,w=1024/n
    const l=231+Math.floor(random()*15)
    g.fillStyle='rgb('+l+','+l+','+(l-3)+')';g.fillRect(x,a,w,b-a)
    g.strokeStyle='#676d764e';g.lineWidth=.8;g.strokeRect(x,a,w,b-a)
    g.fillStyle='#61696e8e'
    for(const s of [x+4,x+w-5])for(const t of [a+4,b-6])g.fillRect(s,t,1.3,1.3)
    if(j%3===2&&b>160){
     g.fillStyle='#59616a';g.fillRect(x+6,b-11,9,1.5)
     g.fillStyle='#aa4c31';g.fillRect(x+6,b-14,4,2)
    }
   }
  }
  for(const x of [256,768]){
   hatch(g,x-57,83,114,126,30,'#a6acaf','#404953')
   hatch(g,x-52,88,104,116,26,'#e1e4e6','#505b64')
   hatch(g,x-43,97,86,98,20,'#edece8','#8e9193')
   g.fillStyle='#4a5661';g.fillRect(x+29,143,8,17)
   g.fillStyle='#c35332';g.fillRect(x+31,146,4,9)
   for(const y of [114,168]){
    g.fillStyle='#515960';g.fillRect(x-61,y,15,12)
    g.fillStyle='#ccd2d6';g.fillRect(x-60,y+2,12,8)
   }
  }
  for(const x of [15,440,554,972]){
   hatch(g,x,152,34,41,7,'#dedfdd','#838984')
   g.fillStyle='#292f38';g.fillRect(x+6,161,22,10)
   g.fillStyle='#faac5c';g.fillRect(x+8,163,6,6)
  }
  label(g,512,191,109,'DRAGON')
  g.fillStyle='#505963';g.fillRect(0,243,1024,2)
  g.fillStyle='#323b43';g.fillRect(0,247,1024,9)
  // White radiator panels on the sun-shielded half of the trunk.
  g.fillStyle='#586572';g.fillRect(0,256,512,256)
  for(let i=0;i<8;i++){
   const x=i*64
   for(const [a,b] of [[259,321],[325,504]]){
    const l=206+Math.floor(random()*29),fade=g.createLinearGradient(x,0,x+64,0)
    fade.addColorStop(0,'#939ea7');fade.addColorStop(.045,'#f1f0eb')
    fade.addColorStop(.42,'rgb('+l+','+(l+1)+','+(l+2)+')');fade.addColorStop(.96,'#e4e1dc')
    fade.addColorStop(1,'#919aa0')
    g.fillStyle=fade;g.fillRect(x+1,a,62,b-a)
    for(let k=0;k<8;k++){
     g.fillStyle='#625f6329';g.fillRect(x+4+k*7,a+9,.91,b-a-18)
     g.fillStyle='#ffffff87';g.fillRect(x+5+k*7,a+9,.91,b-a-18)
    }
    for(const c of [x+6,x+55])for(const d of [a+3,b-6]){
     g.fillStyle='#53616d';g.fillRect(c,d,2.4,2.5)
    }
   }
   if(i%2!==0){
    hatch(g,x+17,452,31,34,4,'#c7cace','#8d9198')
    g.fillStyle='#626769';g.fillRect(x+24,461,15,3)
    g.fillStyle='#ad531b';g.fillRect(x+24,467,6,3)
   }
   g.fillStyle='#435160';g.fillRect(x+12,333,10,3);g.fillRect(x+12,338,18,1)
  }
  // Inside the open trunk, light falls toward the heat shield and the
  // attachment rails break up the reflection. No axial engine on Dragon.
  g.fillStyle='#1f262f';g.fillRect(512,256,512,256)
  for(let i=0;i<16;i++){
   const x=512+i*32
   const c=g.createLinearGradient(0,259,0,508)
   c.addColorStop(0,'#141920');c.addColorStop(.32,'#303a46');c.addColorStop(.89,'#65707b');c.addColorStop(1,'#364554')
   g.fillStyle=c;g.fillRect(x+1,258,30,251)
   for(let j=0;j<5;j++){
    const y=266+47*j
    g.fillStyle='#0f12162e';g.fillRect(x+3,y,26,44)
    g.fillStyle='#d2dee945';g.fillRect(x+2,y,27,1);g.fillRect(x+2,y,1,44)
    for(const a of [x+5,x+25])g.fillRect(a,y+2,2,2)
   }
  }
 },.18,.36,.003)
}

let wraps:T.MeshStandardMaterial|undefined
export function soyuzSkin(){
 return wraps??=painted(g=>{
  const random=seeded(27574)
  // Two fitted sets of multilayer insulation. Each dart pulls small
  // creases into the cloth, and the folds perturb the surface normals.
  for(const [a,b,n,c] of [[0,212,16,75],[212,374,12,56]]){
   const green=!a
   g.fillStyle=green?'#384842':'#1f2529';g.fillRect(0,a,1024,b-a)
   for(let j=0;j<n;j++){
    const x=j*1024/n,w=1024/n
    const l=c+Math.floor(random()*14)
    const rgb=green?[l-7,l+9,l+1]:[l-9,l-2,l+5]
    const paint=g.createLinearGradient(x,0,x+w,0)
    for(const [s,k] of [[0,.76],[.09,1.08],[.36,1.02],[.72,.92],[.95,1],[1,.68]])
     paint.addColorStop(s,'rgb('+rgb.map(t=>t*k).join(',')+')')
    g.fillStyle=paint;g.fillRect(x+1,a,w-1,b-a)
    for(let i=0;i<100;i++){
     const px=x+random()*w,y=a+random()*(b-a),d=4+random()*22
     g.fillStyle=random()>.4?'#020a1121':'#d5e1e920'
     g.beginPath();g.moveTo(px,y);g.lineTo(px+random()*6,y+random()*6)
     g.lineTo(px+(random()-.5)*d,y+(random()-.5)*d*2);g.fill()
    }
    for(let y=a+9;y<b;y+=18){
     g.fillStyle='#19262499';g.fillRect(x-1,y,6,3)
     g.fillStyle='#c1cecc91';g.fillRect(x,y,5,1.3)
    }
   }
   for(const y of [a+7,(a+b)*.5,b-11]){
    g.fillStyle='#0c191f66';g.fillRect(0,y,1024,3)
    g.fillStyle='#d3e2d991';g.fillRect(0,y+3,1024,1.4)
   }
  }
  for(const x of [88,344,608,822]){
   hatch(g,x,61,72,48,8,'#465450','#30353c')
   hatch(g,x,285,69,55,7,'#313b43','#191e26')
   g.fillStyle='#bd714b';g.fillRect(x+42,292,16,6)
  }
  // Instrument module and radiator. Separate standoffs interrupt the
  // long rows of cooling tubes. Put lettering on the wrap itself.
  g.fillStyle='#687580';g.fillRect(0,374,1024,138)
  for(let i=0;i<24;i++){
   const x=i*1024/24,w=1024/24
   const l=183+Math.floor(random()*47)
   g.fillStyle='rgb('+l+','+(l+5)+','+(l+7)+')';g.fillRect(x+1,376,w-2,130)
   for(let j=0;j<5;j++){
    g.fillStyle='#7a8995ac';g.fillRect(x+j*8+5,388,1.6,112)
    g.fillStyle='#ffffffd0';g.fillRect(x+j*8+7,388,1.6,112)
   }
   g.fillStyle='#4b595e';g.fillRect(x+7,380,8,2);g.fillRect(x+22,502,15,2)
  }
  hatch(g,427,419,170,59,3,'#edeae1','#949ba0')
  label(g,512,455,139,'SOYUZ')
 },.21,.64,.017)
}

let modules:{command:T.MeshStandardMaterial,service:T.MeshStandardMaterial}|undefined
export function apolloSkin(){
 if(modules)return modules
 const service=painted(g=>{
  const random=seeded(901)
  // Narrow, overlapping strips follow the cone of the command module.
  g.fillStyle='#74808c';g.fillRect(0,0,1024,512)
  for(let i=0;i<64;i++){
   const x=i*16,l=190+Math.floor(random()*33)
   g.fillStyle='rgb('+l+','+(l+4)+','+(l+8)+')';g.fillRect(x+.4,0,15.4,195)
   g.fillStyle='#52616e66';g.fillRect(x+1,174,14,1)
   g.fillStyle='#edf9feaa';g.fillRect(x+1,0,1.3,192)
   if(i%4===0){
    g.fillStyle='#303c4e';g.fillRect(x+1,0,2,195)
    g.fillStyle='#58677a';g.fillRect(x+4,170,7,4)
   }
  }
  hatch(g,445,44,134,113,22,'#acbac7','#2f343b')
  hatch(g,452,50,120,99,19,'#c7cfd5','#657380')
  for(const x of [459,547]){
   g.fillStyle='#49505a';g.fillRect(x,63,18,8);g.fillRect(x,119,18,8)
   g.fillStyle='#e3ecef';g.fillRect(x+3,64,13,4);g.fillRect(x+3,120,13,4)
  }
  for(const x of [175,326,622,771])hatch(g,x,128,64,32,9,'#a5afb8','#4b535d')
  // Alternating electrical-plant radiators and fairing panels above
  // six broad service-module sectors. Lower radiators are separate meshes.
  for(let i=0;i<16;i++){
   const x=i*64
   g.fillStyle=i%2?'#bcc0be':'#e9ebea';g.fillRect(x+1,195,62,47)
   if(i%2!==0)for(let j=0;j<9;j++){
    g.fillStyle='#727d87';g.fillRect(x+j*6+5,200,2,38)
    g.fillStyle='#fffef4';g.fillRect(x+j*6+7,200,2,38)
   }
  }
  const w=1024/6
  for(let i=0;i<6;i++){
   const x=i*w,l=219+Math.floor(random()*25)
   g.fillStyle='rgb('+l+','+l+','+(l-3)+')';g.fillRect(x+1,244,w-2,266)
   g.fillStyle='#ffffffaa';g.fillRect(x+4,244,2,266)
   g.fillStyle='#24314291'
   for(let j=0;j<24;j++)for(const a of [x+6,x+w-8])g.fillRect(a,249+j*11,1.7,1.7)
   g.fillRect(x,409,w,1.1);g.fillRect(x,498,w,1.6)
   hatch(g,x+26,270,119,28,5,'#b8bdbd','#849199')
   g.fillStyle='#676d74'
   for(let j=0;j<19;j++)g.fillRect(x+34+j*5.7,275,2.1,17)
   for(const a of [x+22,x+w-55]){
    hatch(g,a,370,33,26,4,'#d7d9d7','#9ba0a2')
    g.fillStyle='#54606a';g.fillRect(a+7,378,18,4)
   }
  }
  for(const x of [256,768]){
   g.fillStyle='#dae0e1';g.fillRect(x-79,313,158,50)
   label(g,x,343,132,'APOLLO')
  }
 },.22,.42,.004)
 const command=service.clone()
 command.metalness=.8;command.roughness=.235
 return modules={command,service}
}
