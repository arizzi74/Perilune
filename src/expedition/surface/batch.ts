import * as T from 'three'
import {TAU,v} from '../../sim/math'
import type {Key} from '../../sim/world'
import type {Field,Height} from './field'

export type P=[number,number,number]
export type Rnd=()=>number
export type Point={x:number,z:number}
export type Jet={x:number,y:number,z:number,width:number,altitude:number,fan:number}
export type Landmark='plain'|'city'|'alps'|'volcano'|'olympus'|'canyon'
export type Layout={
 id:Key
 level:number
 small:boolean
 water:boolean
 field:Field
 height:Height
 rand:Rnd
 x:number
 z:number
 bearing:number
 latitude:number
 radius:number
 jets:Jet[]
 rock:Batch
 landmark?:Landmark
}
export function local(land:Layout,forward:number,side:number,heading=land.bearing):Point{
 const a=Math.cos(heading),b=Math.sin(heading)
 return {x:land.x+a*forward+b*side,z:land.z-b*forward+a*side}
}
export function site(l:Layout,id:string,label:string,p:Point,r:number){
 const {x,z}=p
 if(Math.hypot(x,z)+r>Math.min(l.radius*.535,256))return
 l.field.mark(id,label,x,l.height(x,z),z,r)
}
export const kind={
 rock:0,ice:1,metal:2,window:3,beacon:4,cell:5,lava:6,leaf:7,grass:8,water:9,volcanic:10,ember:11,canvas:12,sprig:13,
 summit:14,layer:15,road:16,screen:17
} as const

// Every outcrop, structure and distant building at a site shares one
// vertex-colour draw. Surface codes select only the relevant BRDF details.
export class Batch{
 private readonly positions:number[]=[]
 private readonly marks:number[]=[]
 private readonly colors:number[]=[]
 private readonly crowns:{start:number,end:number,center:P,aspect:number}[]=[]
 private readonly smoothRanges:{start:number,end:number}[]=[]
 private readonly color=new T.Color()
 private paint=0
 tint(hex:number,light=1,material:number=kind.rock){
  this.color.setHex(hex).multiplyScalar(light)
  this.paint=material
  return this
 }
 get empty(){return this.positions.length===0}
 get count(){return this.positions.length/3}
 crown(start:number,center:P,aspect:number){this.crowns.push({start,end:this.count,center,aspect})}
 smoothSince(start:number){this.smoothRanges.push({start,end:this.count})}
 private vertex(p:P,u:number,w:number){
  this.positions.push(p[0],p[1],p[2])
  this.marks.push(this.paint,u,w)
  this.colors.push(this.color.r,this.color.g,this.color.b)
 }
 tri(a:P,b:P,c:P){
  this.vertex(a,0,0);this.vertex(b,1,0);this.vertex(c,.5,1)
 }
 quad(a:P,b:P,c:P,d:P,u=1,w=1,start=0){
  this.vertex(a,0,start);this.vertex(b,u,start);this.vertex(c,u,w)
  this.vertex(a,0,start);this.vertex(c,u,w);this.vertex(d,0,w)
 }
 box(x:number,y:number,z:number,w:number,h:number,d:number,angle=0){
  const co=Math.cos(angle),si=Math.sin(angle)
  const point=(i:number,j:number,k:number):P=>[x+(co*w*i+si*d*k)*.5,y+h*j*.5,z+(co*d*k-si*w*i)*.5]
  const a=point(-1,-1,1),b=point(1,-1,1),c=point(1,-1,-1),e=point(-1,-1,-1)
  const f=point(-1,1,1),g=point(1,1,1),j=point(1,1,-1),k=point(-1,1,-1)
  this.quad(a,b,g,f,w,h);this.quad(b,c,j,g,d,h);this.quad(c,e,k,j,w,h);this.quad(e,a,f,k,d,h)
  this.quad(f,g,j,k,w,d);this.quad(e,c,b,a,w,d)
 }
 tube(a:P,b:P,r0:number,r1=r0,n=7,caps=true){
  const along=v(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize()
  const e=v().crossVectors(along,Math.abs(along.y)>.9?v(0,0,1):v(0,1,0)).normalize()
  const s=v().crossVectors(along,e)
  const ring=(p:P,r:number,i:number):P=>{
   const dx=Math.cos(i*TAU/n)*r,dz=Math.sin(i*TAU/n)*r
   return [p[0]+e.x*dx+s.x*dz,p[1]+e.y*dx+s.y*dz,p[2]+e.z*dx+s.z*dz]
  }
  let u=ring(a,r0,0),w=ring(b,r1,0)
  for(let i=1;i<=n;i++){
   const j=ring(a,r0,i),k=ring(b,r1,i)
   this.quad(u,j,k,w)
   if(caps){this.tri(a,j,u);this.tri(b,w,k)}
   u=j;w=k
  }
 }
 join(a:P[],b:P[]){
  for(let i=0;i<a.length;i++){
   const j=(i+1)%a.length
   this.quad(a[i],b[i],b[j],a[j])
  }
 }
 geometry(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
  g.setAttribute('marks',new T.Float32BufferAttribute(this.marks,3))
  g.computeVertexNormals();g.computeBoundingSphere()
  // Shared positions on the broad continuous mountain slopes receive
  // area-independent averaged normals. Preserve hard edges on structures.
  for(const {start,end} of this.smoothRanges){
   const keys=new Int32Array(end-start),normals=new Map<number,ReturnType<typeof v>>()
   const attributes=g.attributes.normal
   for(let i=start;i<end;i++){
    const p=i*3,key=Math.imul(Math.round(this.positions[p]*100),1271337)^
     Math.imul(Math.round(this.positions[p+1]*100),259743)^Math.round(this.positions[p+2]*100)
    keys[i-start]=key
    let n=normals.get(key)
    if(!n){n=v();normals.set(key,n)}
    n.x+=attributes.getX(i);n.y+=attributes.getY(i);n.z+=attributes.getZ(i)
   }
   for(const n of normals.values())n.normalize()
   for(let i=start;i<end;i++){
    const n=normals.get(keys[i-start])!
    attributes.setXYZ(i,n.x,n.y,n.z)
   }
  }
  // Lighting normals follow the crown instead of the individual leaves.
  const normal=v()
  for(const {start,end,center,aspect} of this.crowns){
   for(let i=start;i<end;i++){
    const p=3*i
    normal.set(this.positions[p]-center[0],(this.positions[p+1]-center[1])*aspect+.31,
     this.positions[p+2]-center[2]).normalize()
    g.attributes.normal.setXYZ(i,normal.x,normal.y,normal.z)
   }
  }
  return g
 }
}
