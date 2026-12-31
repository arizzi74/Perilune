import * as T from 'three'
import {seeded,v,type V} from '../../sim/math'
import {Parts,type P,standard} from '../model'
import type {DuneVehicle} from '../../sim/vehicles'

// A single, tiled sheet of sand-scoured plating shared by all three vessels.
// The wear follows the seams and fasteners so large uninterrupted surfaces
// still have fine structure at the inspection camera's closest setting.
let armour:T.Texture|undefined
function plating(){
 if(armour||typeof document==='undefined')return armour
 const c=document.createElement('canvas'),s=1024,random=seeded(43681)
 c.width=c.height=s
 const g=c.getContext('2d')!
 const rect=(color:string,x:number,y:number,w:number,h:number)=>{
  g.fillStyle=color;g.fillRect(x,y,w,h)
 }
 rect('#5b5248',0,0,s,s)
 for(let row=0;row<8;row++){
  const y=row*128
  for(let col=0;col<8;){
   const cells=Math.min(8-col,random()<.42?1:random()<.86?2:3),x=col*128,w=128*cells
   col+=cells
   const a=195+46*random()
   rect('rgb('+a+','+(a-3)+','+(a-8)+')',x+1,y+1,w-2,126)
   rect('#fff7dc93',x+2,y+2,w-4,2)
   rect('#fff5ed85',x+2,y+3,1,122)
   rect('#433e353a',x+w-6,y+3,4,123)
   rect('#453b3254',x+2,y+122,w-4,3)
   const dirt=g.createLinearGradient(x,y,x+12,y+128)
   for(const [h,color] of [[0,'#805c4138'],[.11,'#aa785300'],[.78,'#ac6e4009'],[1,'#30292258']] as const)dirt.addColorStop(h,color)
   g.fillStyle=dirt;g.fillRect(x+2,y+2,w-4,124)
   for(const u of [x+8,x+w-10])for(const v of [y+8,y+116]){
    rect('#463832c0',u,v,3,3);rect('#fcf4da',u,v+3,3,1)
   }
   if(random()<.35){
    rect('#665341e7',x+17,y+14,58,27)
    rect('#d6d3c5',x+18,y+15,56,25)
    for(let i=0;i<6;i++)rect('#221a1886',x+22+8*i,y+19,3,17)
   }
   if(random()<.23){
    rect('#4b4239bd',x+w-54,y+33,38,51)
    rect('#dbd5c9',x+w-52,y+34,34,48)
    rect('#814a29',x+w-52,y+51,5,9)
   }
   if(random()<.48){
    rect('#544338c9',x+20,y+111,32,4)
    rect('#544338aa',x+20,y+106,23,2)
    rect('#bf6736df',x+53,y+105,9,10)
   }
  }
 }
 for(let i=0;i<5600;i++){
  const x=random()*s,y=random()*s,w=.6+random()*5,h=random()**3*107
  g.globalAlpha=random()*.077
  rect(i%3?'#44392e':'#ffecd3',x,y,w,h)
  if(y+h>s)rect('#44392e',x,0,w,h+y-s)
 }
 g.globalAlpha=1
 const pixels=g.getImageData(0,0,s,s),data=pixels.data
 for(let i=0;i<data.length;i+=4){
  const n=(random()+random()-1)*31-(random()<.008?92:0)
  for(let j=0;j<3;j++)data[i+j]+=n
 }
 g.putImageData(pixels,0,0)
 const map=new T.CanvasTexture(c)
 map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4
 return armour=map
}

export function finishes(id:DuneVehicle){
 const ix=id==='ixian',cargo=id==='lighter',kite=id==='ornithopter',map=plating()
 const skin=(color:number,metal=.38,rough=.58)=>standard(color,metal,rough,map?{map,bumpMap:map,bumpScale:cargo?.14:.022}:{})
 const lamp=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false})
 const trim=ix?0xecbe78:cargo?0xdf8848:0xe9a14b
 const m={
  shell:skin(ix?0x597878:cargo?0xd4b68f:0x7d7462,ix?.64:kite?.3:.43,ix?.34:kite?.77:.53),
  pale:skin(ix?0xa9b8a8:cargo?0xf0dbb3:0xa49982,kite?.32:.41,kite?.68:.42),
  flank:skin(ix?0x415150:cargo?0x887663:0x524e45,kite?.3:.43,kite?.76:.48),
  ash:skin(ix?0x2a3236:cargo?0x4c4946:0x343432,kite?.37:.45,kite?.67:.54),
  edge:standard(ix?0x9ca7a1:0xaba091,.77,kite?.52:.31),
  brass:standard(kite?0xc48546:trim,.68,kite?.49:.32),
  iron:standard(0x4b4842,.69,kite?.61:.44),
  dark:standard(0x181a1b,.52,.56),
  black:standard(0x0b0c0c,.23,.78),
  glass:standard(ix?0x032222:0x172125,.57,.115,{emissive:ix?0x0b3135:0x16262d,envMapIntensity:1.82}),
  foil:standard(0x8c522e,.58,.47),
  ivory:lamp(0xffedc4),amber:lamp(ix?0x9dfff1:0xff9e4c),red:lamp(0xfd5031),green:lamp(0x81d8bb)
 }
 for(const [name,material] of Object.entries(m))material.name=id+' · '+name
 return m
}
export type Finish=ReturnType<typeof finishes>

// Convex, hard-edged hulls. Project the texture along the dominant normal
// at constant physical size, so the adjoining plates line up across ribs.
type Section=[z:number,halfBeam:number,top:number,bottom:number,chine?:number,x?:number]
export class Yard extends Parts{
 constructor(private repeat:number){super()}
 face(points:P[],mat:T.Material,external?:V){
  const pos:number[]=[],uv:number[]=[],a=v(...points[0]),b=v(...points[1]),c=v(...points[2])
  const normal=b.sub(a).cross(c.sub(a)).normalize()
  const backwards=external&&normal.dot(external)<0
  const top=Math.abs(normal.y)>Math.max(Math.abs(normal.x),Math.abs(normal.z)),side=Math.abs(normal.x)>Math.abs(normal.z)
  const append=([x,y,z]:P)=>{
   pos.push(x,y,z)
   uv.push((!top&&side?z:x)/this.repeat+.483,(top?z:y)/this.repeat+.216)
  }
  for(let i=1;i<points.length-1;i++){
   append(points[0]);append(points[backwards?i+1:i]);append(points[backwards?i:i+1])
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.computeVertexNormals()
  this.record(geo,mat)
 }
 loft(sections:Section[],roof:T.Material,wall:T.Material,keel:T.Material,ridge=roof,ends=wall){
  const rings=sections.map(([z,w,t,b,ch=.63,x=0])=>{
   const high=t-(t-b)*.33,low=b+(t-b)*.22
   return [[-ch*w,t],[ch*w,t],[w,high],[w,low],[.69*w,b],[-.69*w,b],[-w,low],[-w,high]].map(([u,y])=>[x+u,y,z] as P)
  })
  const paints=[roof,ridge,wall,keel,keel,keel,wall,ridge]
  const normals=[v(0,1),v(1,1),v(1),v(1,-1),v(0,-1),v(-1,-1),v(-1),v(-1,1)]
  for(let i=1;i<rings.length;i++)for(let j=0;j<8;j++){
   const k=(j+1)%8,a=rings[i-1],b=rings[i]
   this.face([a[j],a[k],b[k],b[j]],paints[j],normals[j])
  }
  this.face(rings[0],ends,v(0,0,-1))
  this.face(rings.at(-1)!,ends,v(0,0,1))
  return rings
 }
}
