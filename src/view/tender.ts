import * as T from 'three'
import {smooth,v,TAU,type V} from '../sim/math'
import {hullAttitude,type Craft} from '../sim/ship'
import type {Tender} from '../sim/tender'
import {Parts} from './model'
import {buildTender,tugMaterials,type TugMaterials} from './tender-model'

const X=v(1),Y=v(0,1)
function sleeve(m:TugMaterials){
 const group=new T.Group(),p=new Parts()
 p.tube([-.21,0,0],[.26,0,0],.49,m.silver,20)
 p.tube([-.16,0,0],[.09,0,0],.521,m.safety,20)
 p.tube([.29,0,0],[.7,0,0],.39,m.black,18,.29)
 p.rim([.29,0,0],.42,.054,m.flow,[0,Math.PI/2,0])
 for(let i=0;i<6;i++){
  const a=i*TAU/6
  p.box([.54,.12,.13],[0,.49*Math.cos(a),.49*Math.sin(a)],m.gunmetal,0,[a,0,0])
 }
 p.finish(group)
 return group
}

function tubes(parent:T.Group,n:number,material:T.Material){
 // Parts assigns vertex colours to its own geometry. The instanced
 // hose uses unpainted stock cylinders instead.
 const finish=material.vertexColors?material.clone():material
 finish.vertexColors=false
 const mesh=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,10),finish,n)
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
 mesh.frustumCulled=false
 parent.add(mesh)
 return mesh
}

// A pair of insulated hoses share a lightly bowed, restrained jacket.
// The illuminated collars show the flow from the tender to the receiver.
// Constant instance counts avoid allocating geometry as the reel unwinds.
class Umbilical{
 readonly group=new T.Group()
 private readonly jacket:T.InstancedMesh
 private readonly ribs:T.InstancedMesh
 private readonly pilot:T.InstancedMesh
 private readonly pulses:T.InstancedMesh
 private readonly clamp:T.Group
 private readonly part=new T.Object3D()
 private readonly a=v()
 private readonly b=v()
 private readonly axis=v()
 private readonly out=v()
 private readonly toward=v()
 private readonly bend=v()
 private readonly tmp=v()
 private readonly dir=v()
 constructor(m:TugMaterials){
  this.jacket=tubes(this.group,24,m.gunmetal)
  this.ribs=tubes(this.group,23,m.safety)
  this.pilot=tubes(this.group,24,m.silver)
  this.pulses=tubes(this.group,5,m.flow)
  this.clamp=sleeve(m)
  this.group.add(this.clamp)
 }
 private section(mesh:T.InstancedMesh,index:number,r:number,length:number){
  this.part.scale.set(r,length,r)
  this.part.updateMatrix()
  mesh.setMatrixAt(index,this.part.matrix)
 }
 private segment(u:number,point:V){
  const k=Math.min(1,u*1.52)
  return point.copy(this.out).lerp(this.toward,u).addScaledVector(this.bend,Math.sin(k*Math.PI)**2)
 }
 update(t:Tender,port:V,underWing:boolean){
  const extension=t.coupling
  this.group.visible=extension>0
  if(!this.group.visible)return
  const k=t.scale
  this.out.copy(t.intake)
  this.toward.copy(this.out).lerp(port,extension)
  const span=this.toward.distanceTo(this.out)
  this.axis.copy(this.out).sub(port).normalize()
  this.clamp.position.copy(this.toward)
  this.clamp.quaternion.setFromUnitVectors(X,this.axis)
  this.clamp.scale.setScalar(k)
  const hose=span>k*.46
  this.jacket.visible=this.ribs.visible=this.pilot.visible=hose
  this.pulses.visible=t.phase==='Refuelling'
  if(!hose)return
  this.bend.set(0,underWing?-1.57:1.55,.18).multiplyScalar(Math.min(k,span*.175))
  const {part,a,b}=this
  for(let i=0;i<24;i++){
   this.segment(i/24,a);this.segment((i+1)/24,b)
   const gap=a.distanceTo(b)
   this.dir.copy(b).sub(a).normalize()
   part.position.copy(a).lerp(b,.5)
   part.quaternion.setFromUnitVectors(Y,this.dir)
   this.section(this.jacket,i,.225*k,gap*1.06)
   part.position.z+=k*.236
   this.section(this.pilot,i,.093*k,gap*1.06)
   if(i<23){
    part.position.copy(b)
    this.section(this.ribs,i,.257*k,Math.min(.112*k,gap*.38))
   }
  }
  if(this.pulses.visible){
   for(let i=0;i<5;i++){
    const u=((t.elapsed-50)*.094+i*.2)%1
    this.segment(u,part.position)
    this.segment(u+.001,this.tmp)
    this.dir.copy(this.tmp).sub(part.position).normalize()
    part.quaternion.setFromUnitVectors(Y,this.dir)
    this.section(this.pulses,i,.279*k,.41*k)
   }
   this.pulses.instanceMatrix.needsUpdate=true
  }
  this.jacket.instanceMatrix.needsUpdate=this.ribs.instanceMatrix.needsUpdate=this.pilot.instanceMatrix.needsUpdate=true
 }
}

// Resolve the service collar against the displayed receiving hull once,
// excluding exhaust, additive effects, labels and interior equipment.
export function collarPoint(t:Tender,receiver:T.Group,attitude:T.Quaternion,aboveWing=0,fore=0){
 const origin=t.intake.clone().applyQuaternion(attitude)
 const target=v()
 const inv=attitude.clone().invert()
 receiver.updateWorldMatrix(true,true)
 const ray=new T.Raycaster()
 const meshes:T.Mesh[]=[]
 receiver.traverse(node=>{
  if(!(node instanceof T.Mesh)||!node.visible)return
  const material=node.material
  if(material instanceof T.MeshStandardMaterial&&!material.transparent)meshes.push(node)
 })
 for(const dz of [0,.82,-1.34,2.1,-3.3]){
  target.set(0,aboveWing,fore+dz*t.scale).applyQuaternion(attitude)
  ray.set(origin,target.sub(origin).normalize())
  const hit=ray.intersectObjects(meshes,false).find(i=>i.distance>t.scale&&i.distance<origin.length()+t.scale)
  if(hit)return hit.point.applyQuaternion(inv)
 }
 return t.port.clone()
}

export class TenderView{
 readonly group=new T.Group()
 readonly materials=tugMaterials()
 readonly craft=buildTender(this.materials)
 readonly hose=new Umbilical(this.materials)
 private service?:Tender
 private contact=v()
 constructor(){
  this.group.name='Supply rendezvous'
  this.group.add(this.craft,this.hose.group)
 }
 update(t:Tender,s:Craft,receiver:T.Group){
  const {materials:m,group,craft}=this,k=t.scale
  group.visible=true
  group.quaternion.copy(hullAttitude(s))
  craft.position.copy(t.position)
  craft.scale.setScalar(k)
  const time=t.elapsed
  const drive=.83*(1-smooth(time,4,36))+smooth(time,121,133)
  const strobe=(.5+.5*Math.cos(time*.59))**7
  m.running.color.setRGB(.22+strobe,.26+strobe,.28+strobe)
  m.flow.color.setRGB(.026,.34+.61*t.coupling,.42+.58*t.coupling)
  m.plume.color.setRGB(.023+drive*.44,.041+drive*.81,.067+drive*1.2)
  if(t.coupling>0&&this.service!==t){
   this.service=t
   // Clear the PL-01's swept wing and seat the clamp on its outboard
   // tank. Route below the Kite's extended, stationary flight surfaces.
   const height=s.vehicle==='pl01'?1.32:s.vehicle==='shuttle'?1.52:0
   // Eagle has an open seam between its two stages. The Ixian
   // collector has a split between two stationary outer fairings.
   const fore=s.vehicle==='ixian'?3.45:s.vehicle==='eagle'&&!s.descent ? .82 : 0
   this.contact.copy(collarPoint(t,receiver,group.quaternion,height,fore))
  }
  this.hose.update(t,this.contact,s.vehicle==='ornithopter')
 }
}
