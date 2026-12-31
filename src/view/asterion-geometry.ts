import * as T from 'three'
import {mix,TAU} from '../sim/math'

export type P = [x:number,y:number,z:number]
export type Section = [z:number,x:number,y:number,halfBeam:number,halfHeight:number]
export type Ring = (angle:number,radial:number,axial:number)=>P
type Surface = (u:number,v:number)=>P

const a=new T.Vector3(), b=new T.Vector3(), normal=new T.Vector3()

/** Keep each finish in a single draw per mechanical assembly. */
export class SurfaceBatch {
 private positions:number[]=[]
 private normals:number[]=[]
 private colors:number[]=[]
 private uv:number[]=[]
 private indices:number[]=[]

 surface(point:Surface,nu:number,nv:number,tint:number,texcoord?:(u:number,v:number)=>[number,number]){
  const index=this.positions.length/3, color=new T.Color(tint)
  const e=.0001
  for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
   const u=i/nu,v=j/nv,p=point(u,v)
   a.fromArray(point(u+e,v)).sub(b.fromArray(point(u-e,v)))
   normal.fromArray(point(u,v+e)).sub(b.fromArray(point(u,v-e))).crossVectors(a,normal).normalize()
   this.positions.push(...p)
   this.normals.push(normal.x,normal.y,normal.z)
   this.colors.push(color.r,color.g,color.b)
   this.uv.push(...(texcoord?.(u,v)??[u,v]))
   if(i<nu&&j<nv){
    const first=index+j*(nu+1)+i,next=first+nu+1
    this.indices.push(first,first+1,next+1,first,next+1,next)
   }
  }
 }

 cap(points:P[],tint:number){
  const origin=this.positions.length/3,color=new T.Color(tint),p=points[0]
  normal.fromArray(points[1]).sub(a.fromArray(p))
  b.fromArray(points[2]).sub(a)
  normal.cross(b).normalize()
  for(let i=0;i<points.length;i++){
   this.positions.push(...points[i])
   this.normals.push(normal.x,normal.y,normal.z)
   this.colors.push(color.r,color.g,color.b)
   this.uv.push(points[i][0],points[i][1])
   if(i>=2)this.indices.push(origin,origin+i-1,origin+i)
  }
 }

 /** A closed bevel profile swept around an angular interval. */
 band(point:Ring,start:number,end:number,section:[radial:number,depth:number][],steps:number,tint:number){
  const segments=Math.min(steps,Math.ceil((end-start)/.045))
  for(let i=0;i<section.length;i++){
   const [r0,z0]=section[i],[r1,z1]=section[(i+1)%section.length]
   this.surface((u,v)=>point(mix(start,end,u),mix(r0,r1,v),mix(z0,z1,v)),segments,1,tint,
    (u,v)=>[50*mix(start,end,u),v*Math.hypot(r1-r0,z1-z0)])
  }
  if(end-start<TAU-.0001){
   this.cap(section.map(([r,z])=>point(start,r,z)),tint)
   this.cap(section.map(([r,z])=>point(end,r,z)).reverse(),tint)
  }
 }

 /** Straight piece of hardware with eased bevels and no separate end faces. */
 rod(start:P,end:P,width:number,height:number,tint:number){
  const tangent=new T.Vector3().fromArray(end).sub(new T.Vector3().fromArray(start)).normalize()
  const across=new T.Vector3().crossVectors(tangent,Math.abs(tangent.y)>.9?new T.Vector3(1,0,0):new T.Vector3(0,1,0)).normalize()
  const up=new T.Vector3().crossVectors(tangent,across)
  const loop=(p:P)=>bevel(0,0,width/2,height/2,.27).map(([x,y]):P=>[
   p[0]+x*across.x+y*up.x,p[1]+x*across.y+y*up.y,p[2]+x*across.z+y*up.z,
  ])
  this.loft([loop(start),loop(end)],tint)
 }

 loft(sections:P[][],tint:number){
  const first=sections[0],last=sections.at(-1)!
  this.cap([...first].reverse(),tint)
  this.cap(last,tint)
  for(let j=1;j<sections.length;j++)for(let k=0;k<first.length;k++){
   const l=(k+1)%first.length
   this.cap([sections[j-1][k],sections[j-1][l],sections[j][l],sections[j][k]],tint)
  }
 }

 get empty(){return this.positions.length===0}

 mesh(material:T.Material,name:string,shadow=true){
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
  geometry.setIndex(this.indices)
  geometry.computeBoundingSphere()
  const mesh=new T.Mesh(geometry,material)
  mesh.name=name
  mesh.castShadow=mesh.receiveShadow=shadow
  return mesh
 }
}

export function bevel(radial:number,depth:number,w:number,h:number,chamfer=.28):[number,number][]{
 const a=w*chamfer,b=h*chamfer
 return [[radial-w+a,depth-h],[radial+w-a,depth-h],[radial+w,depth-h+b],[radial+w,depth+h-b],
  [radial+w-a,depth+h],[radial-w+a,depth+h],[radial-w,depth+h-b],[radial-w,depth-h+b]]
}

// A shape-preserving cubic interpolant keeps every radius within the profile.
export function profile(sections:Section[]){
 const slopes=sections.map((s,i)=>s.slice(1).map((_,k)=>{
  const left=sections[Math.max(0,i-1)],right=sections[Math.min(sections.length-1,i+1)],j=k+1
  const d0=(s[j]-left[j])/Math.max(1e-8,s[0]-left[0]),d1=(right[j]-s[j])/Math.max(1e-8,right[0]-s[0])
  if(i===0)return d1
  if(i===sections.length-1)return d0
  return d0*d1>0?2*d0*d1/(d0+d1):0
 }))
 return (z:number):Section=>{
  let i=1
  while(i<sections.length-1&&sections[i][0]<z)i++
  const left=sections[i-1],right=sections[i],d=right[0]-left[0],t=(z-left[0])/d
  const f=(j:number)=>left[j]+t*(d*slopes[i-1][j-1]+t*(3*(right[j]-left[j])-d*(2*slopes[i-1][j-1]+slopes[i][j-1])+
   t*(2*(left[j]-right[j])+d*(slopes[i-1][j-1]+slopes[i][j-1]))))
  return [z,f(1),f(2),f(3),f(4)]
 }
}

export function shell(sections:Section[],p=1){
 const at=profile(sections)
 return (angle:number,z:number,raise=0):P=>{
  const [,x,y,w,h]=at(z),c=Math.cos(angle),s=Math.sin(angle)
  return [x+(w+raise)*Math.sign(c)*Math.abs(c)**p,y+(h+raise)*Math.sign(s)*Math.abs(s)**p,z]
 }
}
export type Shell = ReturnType<typeof shell>

export function fullShell(batch:SurfaceBatch,at:Shell,start:number,end:number,tint:number,steps=40,round=32){
 batch.surface((u,v)=>at(u*TAU,mix(start,end,v)),round,steps,tint,(u,v)=>[u*TAU*10,mix(start,end,v)])
 const rim=(z:number)=>Array.from({length:round},(_,i)=>at(i*TAU/round,z))
 batch.cap(rim(start).reverse(),tint)
 batch.cap(rim(end),tint)
}

/** A raised ceramic plate with a dark perimeter and a bevel recessed into the shell. */
export function plate(batch:SurfaceBatch,at:Shell,a0:number,a1:number,z0:number,z1:number,raise:number,tint:number,
 chamfer=.11,across=5,along=8){
 const angle=mix(a0,a1,.5),station=mix(z0,z1,.5),span=(a1-a0)*.5,length=(z1-z0)*.5
 const e=chamfer
 const edge=[[-1+e,-1],[-1,-1+e],[-1,1-e],[-1+e,1],[1-e,1],[1,1-e],[1,-1+e],[1-e,-1]]
 // Stable UV coordinates in metres, including on the mitered ends.
 const point=(u:number,v:number,bevel=0)=>at(angle+(1-bevel)*u*span,station+(1-bevel)*v*length,raise*(1-2*bevel))
 const shape=(u:number,v:number)=>{
  const row=1/along
  const z=v<row?mix(-1,-1+e,v/row):v>1-row?mix(1-e,1,(v-1+row)/row):mix(-1+e,1-e,(v-row)/(1-2*row))
  const w=1-Math.max(0,e-Math.min(1-z,1+z))
  return point((u*2-1)*w,z)
 }
 batch.surface(shape,across,along,tint,(u,v)=>[mix(a0,a1,u)*10,mix(z0,z1,v)])
 for(let i=0;i<edge.length;i++){
  const [u0,v0]=edge[i],[u1,v1]=edge[(i+1)%edge.length]
  batch.surface((u,v)=>point(mix(u0,u1,u)*(1+.018*v),mix(v0,v1,u)*(1+.024*v),v*.56),i%4===0||i%4===2?2:i%4===1?along:across,1,tint)
 }
}
