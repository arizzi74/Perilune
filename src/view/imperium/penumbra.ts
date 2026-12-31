import * as T from 'three'
import {clamp,smooth} from '../../sim/math'
import type {Flight} from '../../sim/flight'
import {isDuneVehicle} from '../../sim/vehicles'
import {nearestDistrict} from '../../imperium/districts'
import {padRadius} from '../../imperium/terrain'
import {foilShadows} from './kite-foil'

// The vessel and the scenery are drawn in two depth ranges. Project the
// actual articulated hull once so both the landing deck and curved terrain
// can sample the same silhouette, in either renderer.
function simplify(g:T.BufferGeometry,resolution:number){
 const xyz=g.getAttribute('position'),index=g.index
 const unique=new Map<number,number>()
 const positions:number[]=[],triangles:number[]=[]
 const remap=new Uint32Array(xyz.count)
 for(let i=0;i<xyz.count;i++){
  const x=xyz.getX(i),y=xyz.getY(i),z=xyz.getZ(i)
  // Weld facets at a fraction of a shadow texel in model space.
  const key=Math.round(x*resolution)*16777216+Math.round(y*resolution)*4096+Math.round(z*resolution)
  let k=unique.get(key)
  if(k===undefined){
   k=positions.length/3
   unique.set(key,k)
   positions.push(x,y,z)
  }
  remap[i]=k
 }
 const size=index?index.count:xyz.count
 for(let i=0;i<size;i+=3){
  const a=remap[index?index.getX(i):i],b=remap[index?index.getX(i+1):i+1],c=remap[index?index.getX(i+2):i+2]
  if(a!==b&&b!==c&&a!==c)triangles.push(a,b,c)
 }
 return {points:new Float32Array(positions),tri:new Uint32Array(triangles)}
}
type Shape={points:Float32Array,tri:Uint32Array,weight?:number}
type Part={mesh:T.Mesh,shape:Shape,x:Float32Array,y:Float32Array}
const shapes=new WeakMap<T.BufferGeometry,Part['shape']>()

function cover(part:Part,image:Uint8Array,n:number,weight:number){
 const {x,y,shape:{tri}}=part
 const length=Math.min(tri.length,part.mesh.geometry.drawRange.count)
 for(let i=0;i<length;i+=3){
  let a=tri[i],b=tri[i+1],c=tri[i+2]
  if(y[a]>y[b]){const k=a;a=b;b=k}
  if(y[b]>y[c]){const k=b;b=c;c=k}
  if(y[a]>y[b]){const k=a;a=b;b=k}
  const start=Math.max(0,Math.ceil(y[a])),end=Math.min(n,Math.ceil(y[c]))
  if(start>=end)continue
  const spine=(x[c]-x[a])/(y[c]-y[a])
  const slopeA=y[b]===y[a]?0:(x[b]-x[a])/(y[b]-y[a])
  const slopeB=y[c]===y[b]?0:(x[c]-x[b])/(y[c]-y[b])
  for(let row=start;row<end;row++){
   const from=x[a]+(row-y[a])*spine
   const to=row<y[b]?x[a]+(row-y[a])*slopeA:x[b]+(row-y[b])*slopeB
   const left=Math.max(0,Math.ceil(Math.min(from,to)))
   const right=Math.min(n-1,Math.floor(Math.max(from,to)))
   if(left>right)continue
   if(weight===255)image.fill(255,row*n+left,row*n+right+1)
   else for(let j=row*n+left;j<=row*n+right;j++)image[j]=Math.min(255,image[j]+weight)
  }
 }
}

// Two separable box passes approximate the finite angular diameter of
// the sun. Accumulating each row once keeps a broad penumbra inexpensive.
function soften(a:Uint8Array,b:Uint8Array,n:number,r:number){
 const norm=1/(2*r+1)
 for(let row=0;row<n;row++){
  const k=row*n
  let sum=0
  for(let i=-r;i<n;i++){
   if(i+r<n)sum+=a[k+i+r]
   if(i>r)sum-=a[k+i-r-1]
   if(i>=0)b[n*i+row]=sum*norm+.5
  }
 }
}

export class Penumbra{
 readonly deck=new T.Mesh(new T.CircleGeometry(padRadius-.5,112),new T.MeshBasicMaterial({
  transparent:true,depthWrite:false,color:0x070b12,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
 }))
 readonly uniform=new T.Vector4()
 readonly texture:T.DataTexture
 private readonly n:number
 private readonly pixels:Uint8Array
 private readonly work:Uint8Array
 private readonly rgba:Uint8Array
 private parts:Part[]=[]
 private group?:T.Object3D
 private readonly base=new T.Matrix4()
 private readonly transform=new T.Matrix4()
 private readonly previous=new T.Quaternion()
 private readonly previousLight=new T.Vector3()
 private when=-Infinity
 private width=0
 private blur=0
 private gear=-1
 constructor(readonly low=false){
  const n=this.n=low?128:256
  this.pixels=new Uint8Array(n*n)
  this.work=new Uint8Array(n*n)
  this.rgba=new Uint8Array(n*n*4).fill(255)
  for(let i=3;i<this.rgba.length;i+=4)this.rgba[i]=0
  const t=this.texture=new T.DataTexture(this.rgba,n,n)
  t.magFilter=t.minFilter=T.LinearFilter;t.needsUpdate=true
  this.deck.name='Vessel shadow on landing deck'
  this.deck.material.map=t
  this.deck.visible=false
  this.deck.renderOrder=-2
  this.deck.geometry.rotateX(-Math.PI/2)
  const uv=this.deck.geometry.getAttribute('uv')
  if(uv instanceof T.BufferAttribute)uv.setUsage(T.DynamicDrawUsage)
 }
 private bind(model:T.Group,length:number){
  this.parts.length=0
  model.traverse(o=>{
   if(!(o instanceof T.Mesh)||!o.geometry.attributes.position)return
   const foil=foilShadows.get(o)
   if(!o.castShadow&&!foil)return
   let shape=foil??shapes.get(o.geometry)
   if(!shape){
    shape=simplify(o.geometry,228/length)
    shapes.set(o.geometry,shape)
   }
   const size=shape.points.length/3
   this.parts.push({mesh:o,shape,x:new Float32Array(size),y:new Float32Array(size)})
  })
  this.group=model;this.width=0
 }
 private paint(frame:T.Quaternion,sun:T.Vector3,span:number,blur:number){
  const {n,parts,pixels,work,base,transform,rgba}=this
  const zoom=n/span,mid=(n-1)*.5
  const dx=-sun.x/Math.max(.065,sun.y),dz=-sun.z/Math.max(.065,sun.y)
  this.group!.updateWorldMatrix(true,true)
  base.makeRotationFromQuaternion(frame).transpose()
  pixels.fill(0)
  for(const part of parts){
   if(!part.mesh.visible)continue
   // Integrate all exposed wing poses in the mask. Only the crisp
   // geometry contributes while parked or gliding without blur.
   const weight=part.shape.weight??255
   if(!weight)continue
   const e=transform.multiplyMatrices(base,part.mesh.matrixWorld).elements
   const {x,y,shape:{points}}=part
   const x0=zoom*(e[0]+e[1]*dx),x1=zoom*(e[4]+e[5]*dx),x2=zoom*(e[8]+e[9]*dx),x3=mid+zoom*(e[12]+e[13]*dx)
   const z0=-zoom*(e[2]+e[1]*dz),z1=-zoom*(e[6]+e[5]*dz),z2=-zoom*(e[10]+e[9]*dz),z3=mid-zoom*(e[14]+e[13]*dz)
   for(let i=0,j=0;i<points.length;i+=3,j++){
    const a=points[i],b=points[i+1],c=points[i+2]
    x[j]=x0*a+x1*b+x2*c+x3
    y[j]=z0*a+z1*b+z2*c+z3
   }
   cover(part,pixels,n,weight)
  }
  for(let i=0;i<2;i++){
   soften(pixels,work,n,blur)
   soften(work,pixels,n,blur)
  }
  for(let i=0;i<pixels.length;i++)rgba[i*4+3]=pixels[i]
  this.texture.needsUpdate=true
 }
 update(f:Flight,model:T.Group,sun:T.Vector3,frame:T.Quaternion,p:T.Vector3,cover:number,hidden=false){
  const {s,d}=f,id=s.vehicle
  const clearance=Math.max(0,d.height)
  this.deck.visible=false;this.uniform.w=0
  if(hidden||!isDuneVehicle(id)||s.destroyed||sun.y<=0||clearance>=365)return
  const strength=.81*smooth(sun.y,.01,.115)*(1-smooth(clearance,22,365))*(1-.79*cover)
  if(strength<.009)return
  const {spec}=s
  if(model!==this.group)this.bind(model,spec.length)
  if(!this.parts.length)return
  const height=Math.max(.065,sun.y)
  const span=Math.max(spec.length*1.41,spec.beam*1.27)+spec.gearHeight*2.15*Math.hypot(sun.x,sun.z)/height+clearance*.086
  const spread=id==='ornithopter'?.008:.006
  const blur=clamp(Math.round(this.n*(clearance+spec.gearHeight)*spread/span),1,this.n/16)
  const change=this.previous.angleTo(model.quaternion)>.002||sun.distanceToSquared(this.previousLight)>1e-6||
   this.gear!==s.gear||Math.abs(span-this.width)>.004*span||blur!==this.blur
  // Only articulated parts move at hover. Parked vessels can keep a
  // silhouette for as long as their angle to the light stays unchanged.
  const due=f.clock-this.when>=(this.low?.042:.015)||f.clock<this.when
  const refresh=s.onGround?this.when!==-1||change:
   this.when===-1||due&&(change||id==='ornithopter'||id==='ixian')
  if(!this.width||refresh){
   this.width=span;this.blur=blur;this.gear=s.gear
   this.paint(frame,sun,span,blur)
   this.previous.copy(model.quaternion);this.previousLight.copy(sun)
   this.when=s.onGround?-1:f.clock
  }
  const x=p.x-sun.x*p.y/height,z=p.z-sun.z*p.y/height
  const offset=nearestDistrict(s.primary,p.x).x
  this.uniform.set(x,z,1/this.width,strength)
  if(Math.hypot(x-offset,z)>padRadius+.72*this.width)return
  const {deck}=this,uv=deck.geometry.getAttribute('uv'),pos=deck.geometry.getAttribute('position')
  deck.visible=true
  deck.position.set(offset,.111-offset*offset/(2*d.base),0)
  deck.rotation.z=-offset/d.base
  deck.material.opacity=strength
  for(let i=0;i<uv.count;i++){
   uv.setXY(i,.5+(pos.getX(i)+offset-x)/this.width,.5-(pos.getZ(i)-z)/this.width)
  }
  uv.needsUpdate=true
 }
 dispose(){
  this.parts.length=0;this.group=undefined
  this.deck.geometry.dispose();this.deck.material.dispose();this.texture.dispose()
 }
}
