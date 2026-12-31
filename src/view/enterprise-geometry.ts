import * as T from 'three'
import {clamp,TAU} from '../sim/math'
import type {P} from './model'

export type Surface=(u:number,v:number)=>P
export const pearl=0xc6d2d9,pale=0xd4dce0,gray=0xa9bbc7,steel=0x748e9f
export const blueGray=0x526d7d,graphite=0x2a414f,black=0x101c27
export const gold=0xb39c68,rust=0xa45653,navy=0x3e657f
export const ice=0xb7e6ff,white=0xf5f2d9,amber=0xfbd29a
export const sides=[-1,1]
const epsilon=.00002

export function tint(base:number,amount:number){
 return new T.Color(base).multiplyScalar(amount).getHex()
}

/** Points on the same parametric skin share a normal, including across panel boundaries. */
export class Skin{
 private readonly positions:number[]=[]
 private readonly normals:number[]=[]
 private readonly colors:number[]=[]
 private readonly indices:number[]=[]
 private readonly color=new T.Color()
 private readonly normal=new T.Vector3()
 private readonly tangent=new T.Vector3()
 grid(p:Surface,u0:number,u1:number,v0:number,v1:number,nu:number,nv:number,tint:number,reverse=false,lift=0){
  const uStep=(u1-u0)/nu,vStep=(v1-v0)/nv,first=this.positions.length/3,sign=reverse?-1:1
  this.color.setHex(tint)
  for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
   const u=i===nu?u1:u0+uStep*i,v=j===nv?v1:v0+vStep*j
   const q=p(u,v)
   // At a disk's center its angular tangent is taken just away from the pole.
   let a=p(u-epsilon,v),b=p(u+epsilon,v)
   if(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])<1e-10){
    const probe=v===v1?v-epsilon:v+epsilon
    a=p(u-epsilon,probe);b=p(u+epsilon,probe)
   }
   const c=p(u,v-epsilon),d=p(u,v+epsilon)
   this.normal.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    .cross(this.tangent.set(d[0]-c[0],d[1]-c[1],d[2]-c[2])).normalize().multiplyScalar(sign)
   this.positions.push(q[0]+this.normal.x*lift,q[1]+this.normal.y*lift,q[2]+this.normal.z*lift)
   this.normals.push(...this.normal)
   this.colors.push(this.color.r,this.color.g,this.color.b)
  }
  const triangle=(a:number,b:number,c:number)=>{
   const p=this.positions
   const distinct=(i:number,j:number)=>Math.hypot(p[3*i]-p[3*j],p[3*i+1]-p[3*j+1],p[3*i+2]-p[3*j+2])>1e-7
   if(distinct(a,b)&&distinct(b,c)&&distinct(c,a))this.indices.push(a,reverse?c:b,reverse?b:c)
  }
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
   const a=first+j*(nu+1)+i,b=a+1,c=a+nu+1,d=c+1
   triangle(a,b,c);triangle(b,d,c)
  }
 }
 mesh(material:T.Material,name:string,shadow=false){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3))
  g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
  g.setIndex(this.indices);g.computeBoundingSphere()
  const mesh=new T.Mesh(g,material)
  mesh.name=name;mesh.castShadow=mesh.receiveShadow=shadow
  return mesh
 }
}

export function paint(p:Surface,skin:Skin,u0:number,u1:number,v0:number,v1:number,tint:number,reverse=false,lift=.12){
 skin.grid(p,u0,u1,v0,v1,Math.ceil(Math.abs(u1-u0)/.038),Math.ceil(Math.abs(v1-v0)/3.2),tint,reverse,lift)
}

/** A smooth monotone section spline. The radius follows its stations without overshoot. */
export function profile(stations:readonly (readonly number[])[]){
 return (x:number)=>{
  let i=1
  while(i<stations.length-1&&x>stations[i][0])i++
  const a=stations[i-1],b=stations[i],dx=b[0]-a[0],t=clamp((x-a[0])/dx),t2=t*t,t3=t2*t
  const p=stations[i-2],q=stations[i+1]
  function slope(first:number,second:number){
   return first*second>0?2*first*second/(first+second):0
  }
  return a.slice(1).map((lo,j)=>{
   const k=j+1,hi=b[k],m=(hi-lo)/dx
   const lower=p?slope((lo-p[k])/(a[0]-p[0]),m):m
   const upper=q?slope(m,(q[k]-hi)/(q[0]-b[0])):m
   return (2*t3-3*t2+1)*lo+(t3-2*t2+t)*dx*lower+(-2*t3+3*t2)*hi+(t3-t2)*dx*upper
  })
 }
}

export function loft(stations:readonly (readonly number[])[],x=0):Surface{
 const section=profile(stations)
 return (a,z)=>{
  const [y,w,h]=section(z)
  return [x+w*Math.cos(a),y+h*Math.sin(a),z]
 }
}

/** Enamel typography is sampled on the parent surface, just outside the hull. */
const glyphs:Record<string,string[]>={
 A:['01110','11011','11011','11111','11011','11011','11011'],
 C:['01111','11000','11000','11000','11000','11000','01111'],
 D:['11110','11011','11001','11001','11001','11011','11110'],
 E:['11111','11000','11000','11110','11000','11000','11111'],
 I:['111','010','010','010','010','010','111'],
 N:['11001','11001','11101','11101','11011','11011','11001'],
 P:['11110','11011','11011','11110','11000','11000','11000'],
 R:['11110','11011','11011','11110','11100','11010','11011'],
 S:['01111','11000','11000','01110','00011','00011','11110'],
 T:['11111','01110','01110','01110','01110','01110','01110'],
 U:['11011','11011','11011','11011','11011','11011','01110'],
 '0':['01110','11011','11011','11011','11011','11011','01110'],
 '1':['011','111','011','011','011','011','011'],
 '7':['11111','00011','00110','00110','01100','01100','01100'],
 '.':['0','0','0','0','0','0','1'],
 '-':['000','000','000','111','000','000','000'],
 ' ':['00','00','00','00','00','00','00'],
}
export function decal(skin:Skin,surface:Surface,label:string,u:number,v:number,width:number,height:number,color:number,reverse=false){
 const letters=[...label].map(ch=>glyphs[ch])
 const length=letters.reduce((n,rows)=>n+rows[0].length+1,-1)
 const step=width/length,row=height/7
 let left=u-width/2
 for(const rows of letters){
  rows.forEach((bits,j)=>{
   for(const run of bits.matchAll(/1+/g)){
    const x=left+run.index*step,y=v-height/2+j*row
    skin.grid(surface,x,x+run[0].length*step,y,y+row,Math.max(1,run[0].length),1,color,reverse,.22)
   }
  })
  left+=(rows[0].length+1)*step
 }
}

export function bands(skin:Skin,surface:Surface,stations:readonly (readonly [number,number])[],count:number,reverse=false){
 for(let i=1;i<stations.length;i++){
  const [a]=stations[i-1],[b,shade]=stations[i]
  skin.grid(surface,0,TAU,a,b,count,Math.max(1,Math.ceil((b-a)/3.5)),shade,reverse)
 }
}
