import * as T from 'three'
import {seeded,v,type V,TAU} from '../../sim/math'
import {components,inAxes,type Traverse} from './traverse'
import type {Footprint} from './path'
import type {Field,Height} from './field'

// Seed a thin shell of fixed Cartesian cells in planet coordinates. A
// landmark is generated from the same cell on either side of a pole or
// tangent change, even after a new landing. Only the local cells are live.
const cell=58,span=152
export class Scatter{
 readonly mesh:T.InstancedMesh<T.IcosahedronGeometry,T.MeshStandardMaterial>
 private readonly matrix=new T.Object3D()
 private readonly color=new T.Color()
 private readonly last=v(Infinity,0,0)
 private readonly perCell:number
 private tile?:Field
 private seed=0
 constructor(private frame:Traverse,small:boolean){
  for(const c of frame.body.id)this.seed=Math.imul(this.seed,31)+c.charCodeAt(0)
  this.perCell=small?11:21
  const g=new T.IcosahedronGeometry(1,0),attr=g.getAttribute('position')
  for(let i=0;i<attr.count;i++){
   const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i)
   const f=.89+.16*Math.cos(8*x+7*y+3*z)
   attr.setXYZ(i,x*f+.16*y,y*f,z*f)
  }
  g.computeVertexNormals()
  const material=new T.MeshStandardMaterial({roughness:.89,metalness:.015})
  this.mesh=new T.InstancedMesh(g,material,this.perCell*43)
  this.mesh.name='Local outcrops'
  this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  this.mesh.castShadow=this.mesh.receiveShadow=true
  this.mesh.count=0
 }
 reset(){
  this.last.x=Infinity
  this.tile?.local([])
  this.tile=undefined
  this.mesh.visible=false
 }
 update(p:V,field:Field,height:Height,blocked:(x:number,z:number)=>boolean){
  if(this.last.distanceToSquared(p)<38**2&&this.tile===field)return
  const {mesh,matrix:m,color,frame}=this,{body,axes}=frame
  this.tile=field
  this.last.copy(p)
  const origin=inAxes(frame.direction(p),frame.home).multiplyScalar(body.r)
  const a=Math.floor(origin.x/cell),b=Math.floor(origin.y/cell),c=Math.floor(origin.z/cell)
  const obstacles:Footprint[]=[]
  const ice=body.id==='europa'||body.id==='enceladus'||body.id==='triton'
  let placed=0
  const sample=v()
  for(let i=a-3;i<=a+3;i++)for(let j=b-3;j<=b+3;j++)for(let k=c-3;k<=c+3;k++){
   const centre=Math.hypot((i+.5)*cell,(j+.5)*cell,(k+.5)*cell)
   if(Math.abs(centre-body.r)>cell*1.38)continue
   const rand=seeded(this.seed^Math.imul(i,73856093)^Math.imul(j,19349663)^Math.imul(k,83492791))
   for(let n=0;n<this.perCell;n++){
    sample.set((i+rand())*cell,(j+rand())*cell,(k+rand())*cell)
    const size=.07+1.6*rand()**5,relief=(.32+.54*rand())*size
    const yaw=TAU*rand(),width=.53+.56*rand(),tilt=rand()-.5,tone=.28+.64*rand()
    if(placed>=mesh.instanceMatrix.count||Math.abs(sample.length()-body.r)>cell*.5||sample.distanceToSquared(origin)>span**2)continue
    const dir=components(sample,axes)
    const dx=dir.x/dir.y,dz=dir.z/dir.y
    let x=dx*(frame.base+p.y),z=dz*(frame.base+p.y)
    // Refine against the same plane of contact as a walker on a slope.
    for(let iter=0;iter<2;iter++){
     const radius=frame.base+height(x,z)
     x=dx*radius;z=dz*radius
    }
    if(blocked(x,z))continue
    const y=height(x,z)
    if(!Number.isFinite(y))continue
    m.position.set(x,y-relief*.105,z)
    m.scale.set(size,relief,size*width)
    m.rotation.set(tilt*.43,yaw,tilt*.22)
    m.updateMatrix()
    mesh.setMatrixAt(placed,m.matrix)
    color.set(ice?0xccdeec:body.id==='earth'?0x77705e:body.id==='moon'?0x9d9792:body.color)
    mesh.setColorAt(placed++,color.multiplyScalar(tone))
    if(relief>.4)obstacles.push({x,z,r:size*.81})
   }
  }
  mesh.count=placed
  mesh.visible=placed>0
  mesh.instanceMatrix.needsUpdate=true
  if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  mesh.computeBoundingSphere()
  field.local(obstacles)
 }
 dispose(){
  this.reset()
  this.mesh.removeFromParent()
  this.mesh.geometry.dispose()
  this.mesh.material.dispose()
  this.mesh.dispose()
 }
}
