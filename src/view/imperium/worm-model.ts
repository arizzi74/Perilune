import * as T from 'three'
import {clamp,smooth} from '../../sim/math'
import {wormMaterials} from './worm-hide'
import {wormLength,wormRings,type Detail} from './worm-rings'

// Each sample holds a centre, two transported radial basis vectors and
// the local opening of the throat. Subdivide the trajectory to make the
// bends as smooth as the finer pitch of the plates and pharyngeal folds.
const steps=192,stride=10
type Layer=ReturnType<typeof wormRings>&{mesh:T.Mesh}
class Spine{
 readonly samples=new Float32Array((steps+1)*stride)
 private first=new T.Vector3()
 private axis=new T.Vector3()
 private t=new T.Vector3()
 private prior=new T.Vector3()
 private u=new T.Vector3()
 private v=new T.Vector3()
 private turn=new T.Quaternion()
 private m0=new T.Vector3()
 private m1=new T.Vector3()
 private point=new T.Vector3()

 pose(points:readonly T.Vector3[],r:number,agape:number,time:number,swallow:number){
  const {samples,point,m0,m1,t,prior,u,v,turn}=this,last=points.length-1
  for(let i=0,k=0;i<=steps;i++,k+=stride){
   const at=i*last/steps,a=Math.min(last-1,Math.floor(at)),b=a+1
   const start=points[a],end=points[b],w=at-a,w2=w*w,w3=w2*w
   m0.subVectors(end,points[Math.max(0,a-1)]).multiplyScalar(a===0?1:.5)
   m1.subVectors(points[Math.min(last,b+1)],start).multiplyScalar(b===last?1:.5)
   point.copy(start).lerp(end,3*w2-2*w3).addScaledVector(m0,w3-2*w2+w).addScaledVector(m1,w3-w2)
   t.subVectors(end,start).multiplyScalar(6*w-6*w2).addScaledVector(m0,3*w2-4*w+1).addScaledVector(m1,3*w2-2*w)
   if(t.lengthSq()<1e-10){
    if(i)t.copy(prior)
    else t.set(0,0,1)
   }
   t.normalize()
   // Parallel transport in time as well as along the spine. The animal
   // can pitch straight up under the ship without flipping its top side.
   if(i===0){
    if(this.first.lengthSq()>0)u.copy(this.axis).applyQuaternion(turn.setFromUnitVectors(this.first,t))
    else if(Math.abs(t.y)<.98)u.set(t.z,0,-t.x).normalize()
    else u.set(0,-t.z,t.y).normalize()
    this.first.copy(t)
    this.axis.copy(u)
   }else u.applyQuaternion(turn.setFromUnitVectors(prior,t))
   prior.copy(t)
   v.crossVectors(t,u).normalize()
   u.crossVectors(v,t)
   const z=i*wormLength/steps
   const wave=2.65*z-2.96*time
   const flex=Math.sin(wave)
   const twist=.032*Math.sin(1.46*z-1.91*time)+.014*flex
   const scale=r*(1+(.011+.007*smooth(z,1,2.4))*flex)
   const c=scale*Math.cos(twist),s=scale*Math.sin(twist)
   samples[k]=point.x;samples[k+1]=point.y;samples[k+2]=point.z
   samples[k+3]=u.x*c+v.x*s;samples[k+4]=u.y*c+v.y*s;samples[k+5]=u.z*c+v.z*s
   samples[k+6]=v.x*c-u.x*s;samples[k+7]=v.y*c-u.y*s;samples[k+8]=v.z*c-u.z*s
   samples[k+9]=agape*(1-smooth(swallow,.18*z,.18*z+.43))
  }
 }
}

// Sum area-weighted normals from the deformed triangles. Weld the
// lighting across each UV seam while leaving its texture coordinates
// independent. Reuse all buffers, including those uploaded to WebGPU.
function normals(p:Float32Array,n:Float32Array,index:Uint16Array|Uint32Array,seams:Uint16Array){
 n.fill(0)
 for(let i=0;i<index.length;i+=3){
  const a=3*index[i],b=3*index[i+1],c=3*index[i+2]
  const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
  const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
  const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
  n[a]+=nx;n[a+1]+=ny;n[a+2]+=nz
  n[b]+=nx;n[b+1]+=ny;n[b+2]+=nz
  n[c]+=nx;n[c+1]+=ny;n[c+2]+=nz
 }
 for(let i=0;i<seams.length;i+=2){
  const a=3*seams[i],b=3*seams[i+1]
  n[b]=n[a]+=n[b];n[b+1]=n[a+1]+=n[b+1];n[b+2]=n[a+2]+=n[b+2]
 }
 for(let i=0;i<n.length;i+=3){
  const x=n[i],y=n[i+1],z=n[i+2],k=1/Math.sqrt(x*x+y*y+z*z+1e-30)
  n[i]=x*k;n[i+1]=y*k;n[i+2]=z*k
 }
}

export class DesertWorm{
 readonly group=new T.Group()
 private readonly spine=new Spine()
 private readonly layers=new Map<Detail,Layer>()
 private materials?:ReturnType<typeof wormMaterials>
 constructor(readonly diameter=85,readonly seed=1,readonly low=false){
  this.group.name='Arrakis · burrowing filter feeder'
 }

 // Coordinates are local to group. The first point is the lip, the
 // remaining points trace the neck and tail, normally 48 × 0.13 D.
 // At agape=1 the first 0.8 D of a straight neck admits a 0.61 D bore.
 // To swallow, keep agape=1 and drive swallow from zero to one.
 pose(points:readonly T.Vector3[],agape:number,time:number,far=false,swallow=0){
  const detail:Detail=far?'far':this.low?'medium':'near'
  for(const [kind,layer] of this.layers)layer.mesh.visible=kind===detail&&points.length>=3
  if(points.length<3)return
  let layer=this.layers.get(detail)
  if(!layer){
   const body=wormRings(this.seed,detail)
   const mesh=new T.Mesh(body.geometry,this.materials??=wormMaterials())
   mesh.name='Scutes, throat and filtering combs · '+detail
   mesh.receiveShadow=true
   this.group.add(mesh)
   layer={mesh,...body}
   this.layers.set(detail,layer)
  }
  const {geometry:g,skin,seams}=layer
  const position=g.getAttribute('position'),normal=g.getAttribute('normal')
  const p=position.array as Float32Array,n=normal.array as Float32Array
  const radius=.5*this.diameter,f=this.spine.samples
  this.spine.pose(points,radius,clamp(agape),time,clamp(swallow))
  for(let j=0,i=0;j<skin.length;j+=6){
   const a=skin[j]*steps/wormLength
   const lo=clamp(Math.floor(a),0,steps-1),k=lo*stride,q=k+stride
   const w=a-lo,t=1-w,flare=clamp(t*f[k+9]+w*f[q+9])
   const open=flare*(1-.82*skin[j+5]*(1-flare))
   const x=skin[j+1]*open+skin[j+3]*(1-open),y=skin[j+2]*open+skin[j+4]*(1-open)
   p[i++]=t*(f[k]+f[k+3]*x+f[k+6]*y)+w*(f[q]+f[q+3]*x+f[q+6]*y)
   p[i++]=t*(f[k+1]+f[k+4]*x+f[k+7]*y)+w*(f[q+1]+f[q+4]*x+f[q+7]*y)
   p[i++]=t*(f[k+2]+f[k+5]*x+f[k+8]*y)+w*(f[q+2]+f[q+5]*x+f[q+8]*y)
  }
  normals(p,n,g.index!.array as Uint16Array|Uint32Array,seams)
  position.needsUpdate=normal.needsUpdate=true
  const bounds=g.boundingBox!.makeEmpty()
  for(const pt of points)bounds.expandByPoint(pt)
  bounds.expandByScalar(radius*1.12).getBoundingSphere(g.boundingSphere!)
 }
 dispose(){
  for(const {geometry} of this.layers.values())geometry.dispose()
  this.layers.clear()
  if(this.materials)for(const m of this.materials)m.dispose()
  this.materials=undefined
  this.group.clear()
 }
}
