import * as T from 'three'
import {TAU,v} from '../../sim/math'

export type Pt=[number,number,number]
const cube=new T.BoxGeometry()
const rounds=new Map<string,T.BufferGeometry>()
function cylinder(n:number,top:number,open=false){
 const key=n+'/'+top+'/'+open
 if(!rounds.has(key))rounds.set(key,new T.CylinderGeometry(top,1,1,n,1,open))
 return rounds.get(key)!
}
function ball(n:number){
 const key='sphere'+n
 if(!rounds.has(key))rounds.set(key,new T.SphereGeometry(1,n,Math.max(4,n/2)))
 return rounds.get(key)!
}

// Each rigid assembly is a single indexed mesh. A separate position
// attribute is unnecessary for close hardware, which uses triplanar wear.
export class Kit{
 private p:number[]=[]
 private n:number[]=[]
 private c:number[]=[]
 private light:number[]=[]
 private faces:number[]=[]
 private tint=new T.Color()
 private axis=v()
 private rot=new T.Quaternion()
 private mat=new T.Matrix4()
 private normal=new T.Matrix3()
 private readonly y=v(0,1,0)
 private put(model:T.BufferGeometry,x:number,y:number,z:number,w:number,h:number,d:number,hex:number,glow=0){
  const {position,normal}=model.attributes,idx=model.index!
  const first=this.p.length/3,paint=this.tint.setHex(hex)
  const m=this.mat.makeRotationFromQuaternion(this.rot).scale(this.axis.set(w,h,d))
  const a=m.elements,b=this.normal.getNormalMatrix(m).elements
  for(let i=0;i<position.count;i++){
   const u=position.getX(i),v=position.getY(i),t=position.getZ(i)
   this.p.push(x+a[0]*u+a[4]*v+a[8]*t,y+a[1]*u+a[5]*v+a[9]*t,z+a[2]*u+a[6]*v+a[10]*t)
   const e=normal.getX(i),f=normal.getY(i),g=normal.getZ(i)
   const r=b[0]*e+b[3]*f+b[6]*g,s=b[1]*e+b[4]*f+b[7]*g,k=b[2]*e+b[5]*f+b[8]*g
   const len=1/Math.hypot(r,s,k)
   this.n.push(r*len,s*len,k*len)
   const shade=glow?1:.91+.09*s*len
   this.c.push(paint.r*shade,paint.g*shade,paint.b*shade)
   this.light.push(glow)
  }
  for(let i=0;i<idx.count;i++)this.faces.push(first+idx.getX(i))
 }
 box(x:number,y:number,z:number,w:number,h:number,d:number,color:number,yaw=0,glow=0){
  this.rot.setFromAxisAngle(this.y,yaw)
  this.put(cube,x,y,z,w,h,d,color,glow)
 }
 post(x:number,y:number,z:number,r:number,h:number,color:number,n=12,top=r,glow=0){
  this.rot.identity()
  this.put(cylinder(n,top/r),x,y,z,r,h,r,color,glow)
 }
 bulb(x:number,y:number,z:number,rx:number,ry:number,rz:number,color:number,n=12,glow=0){
  this.rot.identity()
  this.put(ball(n),x,y,z,rx,ry,rz,color,glow)
 }
 span(a:Pt,b:Pt,w:number,d:number,hex:number){
  const axis=this.axis.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]),h=axis.length()
  if(h<.0001)return
  this.rot.setFromUnitVectors(this.y,axis.normalize())
  this.put(cube,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,w,h,d,hex)
 }
 rod(a:Pt,b:Pt,r:number,hex:number,n=6,open=false){
  const axis=this.axis.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]),h=axis.length()
  if(h<.0001)return
  this.rot.setFromUnitVectors(this.y,axis.normalize())
  this.put(cylinder(n,1,open),(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,r,h,r,hex)
 }
 pipe(path:Pt[],radius:number,color:number,n=8){
  for(let i=1;i<path.length;i++)this.rod(path[i-1],path[i],radius,color,n)
 }
 // Solid annulus with distinct inside, outside and flange faces.
 ring(x:number,y:number,z:number,r:number,bore:number,h:number,hex:number,n=32){
  const key='ring/'+n+'/'+bore/r
  if(!rounds.has(key)){
   const u=bore/r,p:number[]=[],normals:number[]=[],idx:number[]=[]
   for(const [a,b,c,d,radial,vertical] of [[u,-.5,1,-.5,0,-1],[1,-.5,1,.5,1,0],[1,.5,u,.5,0,1],[u,.5,u,-.5,-1,0]]){
    const first=p.length/3
    for(let i=0;i<n;i++){
     const s=Math.sin(TAU*i/n),t=Math.cos(TAU*i/n)
     p.push(a*s,b,a*t,c*s,d,c*t)
     for(let k=0;k<2;k++)normals.push(radial*s,vertical,radial*t)
     const j=first+i*2,l=first+((i+1)%n)*2
     idx.push(j,l,l+1,j,l+1,j+1)
    }
   }
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(p,3))
   g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
   g.setIndex(idx)
   rounds.set(key,g)
  }
  this.rot.identity()
  this.put(rounds.get(key)!,x,y,z,r,h,r,hex)
 }
 mesh(material:T.Material,name:string,shadow=true){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3))
  g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
  g.setAttribute('luminous',new T.Float32BufferAttribute(this.light,1))
  g.setIndex(this.faces)
  g.computeBoundingSphere()
  const m=new T.Mesh(g,material)
  m.name=name;m.castShadow=shadow;m.receiveShadow=true
  return m
 }
}
