import * as T from 'three'

export type P = readonly [number, number, number]
export type Section = readonly [height: number, radius: number, light?: number]
export const tau = Math.PI * 2
export const polar = (a: number, r: number, y: number, x=0, z=0):P => [x+r*Math.sin(a),y,z+r*Math.cos(a)]

export function randomSequence(seed: number) {
 return () => {
  seed = (Math.imul(seed,1664525)+1013904223)|0
  return (seed>>>0)/4294967296
 }
}

const tint = new T.Color()
let lastTint=NaN
function setTint(hex:number){
 // Consecutive stone courses and whole crag surfaces share a swatch.
 if(lastTint===hex)return
 tint.setHex(hex)
 lastTint=hex
}
const tangent = new T.Vector3(), normal = new T.Vector3(), axis = new T.Vector3()

// One indexed mesh per surface finish. Projection is in metres, so the courses
// in the stone line up across adjacent faces and never stretch on the slopes.
export class Forms {
 private vertices:number[]=[]
 private indices:number[]=[]
 private dyes:number[]=[]
 private tex:number[]=[]
 private joins:number[]=[]

 get empty(){return this.vertices.length===0}

 face(color:number,a:P,b:P,c:P,d?:P,la=1,lb=la,lc=lb,ld=lc,alpha?:P|readonly [number,number,number,number]){
  const i=this.vertices.length/3
  normal.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).cross(tangent.set(c[0]-a[0],c[1]-a[1],c[2]-a[2]))
  const x=Math.abs(normal.x),y=Math.abs(normal.y),z=Math.abs(normal.z)
  const u=x>z&&x>y?2:0,v=y>=x&&y>=z?2:1
  setTint(color)
  const add=(p:P,f:number,w=1)=>{
   this.vertices.push(p[0],p[1],p[2])
   this.tex.push(p[u],p[v])
   this.dyes.push(tint.r*f,tint.g*f,tint.b*f,w)
  }
  add(a,la,alpha?.[0]);add(b,lb,alpha?.[1]);add(c,lc,alpha?.[2])
  this.indices.push(i,i+1,i+2)
  if(d){add(d,ld,alpha?.[3]);this.indices.push(i,i+2,i+3)}
 }

 // A battered wall with an optional setback and offset of its crown.
 block(color:number,x:number,y:number,z:number,w:number,h:number,d:number,
       topW=w,topD=d,yaw=0,dx=0,dz=0,light=1){
  const co=Math.cos(yaw)*.5,si=Math.sin(yaw)*.5
  const corner=(u:number,v:number,upper:boolean):P=>{
   const a=(upper?topW:w)*u,b=(upper?topD:d)*v
   return [x+a*co+b*si+(upper?dx:0),y+(upper?h:0),z+b*co-a*si+(upper?dz:0)]
  }
  const a=corner(-1,1,false),b=corner(1,1,false),c=corner(1,-1,false),d0=corner(-1,-1,false)
  const e=corner(-1,1,true),f=corner(1,1,true),g=corner(1,-1,true),j=corner(-1,-1,true)
  const lo=light*(h>20?.42:.65),hi=light*1.03
  this.face(color,a,b,f,e,lo,lo,hi,hi)
  this.face(color,b,c,g,f,lo,lo,hi,hi)
  this.face(color,c,d0,j,g,lo,lo,hi,hi)
  this.face(color,d0,a,e,j,lo,lo,hi,hi)
  this.face(color,e,f,g,j,light)
  this.face(color,d0,c,b,a,.39*light)
 }

 // Lathe a section about Y or Z. Each profile may include recessed strips
 // or return along the inside of a hollow vessel, without a second surface.
 turn(color:number,x:number,y:number,z:number,section:readonly Section[],n=32,
      stretch=1,front=false,start=0,arc=tau,shape=1){
  const ring=(angle:number)=>{
   const power=(v:number)=>Math.sign(v)*Math.pow(Math.abs(v),shape)
   const u=power(Math.sin(angle)),v=power(Math.cos(angle))*stretch
   return section.map(([h,r]):P=>front?[x+u*r,y-v*r,z+h]:[x+u*r,y+h,z+v*r])
  }
  if(n>7){
   // Share normals around the circumference, keeping each lip or return
   // sharp in the height direction. Flat annuli project onto their plane.
   setTint(color)
   let length=0
   for(let i=0;i<=n;i++){
    const points=ring(start+arc*i/n)
    if(i>0)length+=arc/n
    for(let j=1;j<section.length;j++){
     const [lo,r0,f=1]=section[j-1],[hi,r1,g=1]=section[j]
     const a=points[j-1],b=points[j]
     const index=this.vertices.length/3,step=(section.length-1)*2
     this.vertices.push(a[0],a[1],a[2],b[0],b[1],b[2])
     this.dyes.push(tint.r*f,tint.g*f,tint.b*f,1,tint.r*g,tint.g*g,tint.b*g,1)
     if(Math.abs(r0-r1)>Math.abs(hi-lo)){
      const u=front?1:2
      this.tex.push(a[0],a[u],b[0],b[u])
     }else{
      const u=length*(r0+r1)*.5
      this.tex.push(u,lo,u,hi)
     }
     if(i>0){
      if(r0)this.indices.push(index-step,index,index+1)
      if(r1)this.indices.push(index-step,index+1,index-step+1)
     }
     if(i===n&&arc===tau)this.joins.push(index,index-n*step,index+1,index-n*step+1)
    }
   }
   return
  }
  let prev=ring(start)
  for(let i=1;i<=n;i++){
   const next=ring(start+arc*i/n)
   for(let j=1;j<section.length;j++){
    const [ ,r0,lo=1]=section[j-1],[ ,r1,hi=1]=section[j]
    if(!r0)this.face(color,prev[j-1],next[j],prev[j],undefined,lo,hi,hi)
    else if(!r1)this.face(color,prev[j-1],next[j-1],next[j],undefined,lo,lo,hi)
    else this.face(color,prev[j-1],next[j-1],next[j],prev[j],lo,lo,hi,hi)
   }
   prev=next
  }
 }

 rod(color:number,a:P,b:P,radius:number,end=radius,n=5){
  axis.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize()
  normal.set(0,0,1)
  if(Math.abs(axis.z)>.94)normal.set(1,0,0)
  tangent.crossVectors(axis,normal).normalize()
  normal.crossVectors(tangent,axis)
  const offset=(p:P,r:number,angle:number):P=>{
   const m=Math.cos(angle)*r,q=Math.sin(angle)*r
   return [p[0]+m*normal.x+q*tangent.x,p[1]+m*normal.y+q*tangent.y,p[2]+m*normal.z+q*tangent.z]
  }
  // face() also uses scratch vectors, so calculate the entire section first.
  const lo:P[]=[],hi:P[]=[]
  for(let i=0;i<n;i++){lo.push(offset(a,radius,i*tau/n));hi.push(offset(b,end,i*tau/n))}
  for(let i=0;i<n;i++){
   const j=(i+1)%n
   this.face(color,lo[i],lo[j],hi[j],hi[i],.67,.67,1,1)
  }
 }

 // Shared vertices across the rock grid retain a continuous normal field.
 // Each point in a row follows the same geological fault on successive ledges.
 surface(points:P[],colors:number[],values:number[],columns:number,foliage=false,cliffs=false){
  const first=this.vertices.length/3
  let run=0
  for(let i=0;i<points.length;i++){
   const j=i%columns,p=points[i],v=values[i]
   if(cliffs&&j===0&&i>=columns){
    // Preserve the contour of the bedding while paying out texture
    // coordinates over shelves and sloping scree. An elevation-only
    // projection smears a whole horizontal terrace into one pixel.
    let advance=0
    for(let k=i;k<i+columns-1;k++){
     const a=points[k],b=points[k-columns]
     const climb=a[1]-b[1]
     const lateral=Math.hypot(a[0]-b[0],a[2]-b[2])
     advance+=Math.max(0,lateral-Math.abs(climb)*.78)
    }
    run+=.79*advance/(columns-1)
   }
   setTint(colors[i])
   this.vertices.push(...p)
   this.dyes.push(tint.r*v,tint.g*v,tint.b*v,1)
   const anchor=Math.floor(points.length/columns*.42)*columns+j
   const ref=points[anchor],prev=points[anchor-1]
   if(foliage)this.tex.push(j,Math.floor(i/columns))
   else this.tex.push(j?this.tex[this.tex.length-2]+Math.hypot(ref[0]-prev[0],ref[2]-prev[2]):0,p[1]+run)
   if(!foliage&&j===columns-1){
    const p0=points[i-j]
    if(Math.hypot(p0[0]-p[0],p0[1]-p[1],p0[2]-p[2])<.0005)this.joins.push(first+i-j,first+i)
   }
   if(!j||i<columns)continue
   const k=i+first
   this.indices.push(k-columns-1,k-columns,k,k,k-1,k-columns-1)
  }
 }

 geometry(scale:number){
  const g=new T.BufferGeometry()
  g.setIndex(this.indices)
  g.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3))
  g.setAttribute('color',new T.Float32BufferAttribute(this.dyes,4))
  g.setAttribute('uv',new T.Float32BufferAttribute(this.tex,2))
  if(scale!==1){
   const uv=g.getAttribute('uv')
   for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/scale,uv.getY(i)/scale)
  }
  g.computeVertexNormals()
  const normals=g.getAttribute('normal')
  for(let i=0;i<this.joins.length;i+=2){
   const a=this.joins[i],b=this.joins[i+1]
   normal.set(normals.getX(a)+normals.getX(b),normals.getY(a)+normals.getY(b),normals.getZ(a)+normals.getZ(b)).normalize()
   normals.setXYZ(a,normal.x,normal.y,normal.z)
   normals.setXYZ(b,normal.x,normal.y,normal.z)
  }
  this.joins=[]
  g.computeBoundingSphere()
  this.vertices=[];this.indices=[];this.tex=[];this.dyes=[]
  return g
 }
}
