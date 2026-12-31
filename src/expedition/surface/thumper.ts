import * as T from 'three'
import {smooth,TAU,type V} from '../../sim/math'
import {randomSequence} from '../../view/imperium/forms'

// Fine dry sand dislodged from the test bed. Each little cloud has a
// ragged edge and a denser flank, rotated separately on each impact.
function powder(){
 const n=48,data=new Uint8Array(n*n*4),random=randomSequence(8127)
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=(i+.5)*2/n-1,y=(j+.5)*2/n-1
  const billow=.047*Math.sin(13*y+7*x)+.081*Math.cos(17*x-5*y)+.037*Math.sin(25*x+9*y)
  const k=4*(i+n*j)
  data[k]=data[k+1]=data[k+2]=255
  data[k+3]=255*smooth(.74-x*x-y*y+billow,0,.72)*(.32+.68*random())
 }
 const map=new T.DataTexture(data,n,n)
 map.magFilter=T.LinearFilter
 map.minFilter=T.LinearMipmapLinearFilter
 map.generateMipmaps=true
 map.needsUpdate=true
 return map
}

// Wear and the plated head come from the original three-dimensional find.
// The additional shaft slides inside it, parallel to the angled case.
export function actuator(cabinet:T.Group,base:T.Mesh,head:T.Mesh,body:T.Object3D){
 const motion=body.matrixWorld
 const shaft=new T.CylinderGeometry(.13,.15,.61,16).translate(0,.91,0).applyMatrix4(motion)
 const rod=new T.Mesh(shaft,new T.MeshStandardMaterial({color:0xb18a5f,metalness:.76,roughness:.27}))
 const axis=new T.Vector3(0,1,0).applyMatrix3(new T.Matrix3().setFromMatrix4(motion))
 head.name='Thumper counterweight'
 head.scale.setScalar(1)
 base.add(rod,head)

 const map=powder()
 const mist=new T.MeshBasicMaterial({map,color:0xedba74,transparent:true,depthWrite:false,
  forceSinglePass:true,side:T.DoubleSide})
 mist.addEventListener('dispose',()=>map.dispose())
 const plume=new T.InstancedMesh(new T.PlaneGeometry(1,1),mist,32)
 plume.position.set(base.position.x,1.12,base.position.z)
 plume.name='Thumper dust'
 plume.visible=false
 plume.boundingSphere=new T.Sphere(new T.Vector3(),1.85)
 plume.instanceMatrix.setUsage(T.DynamicDrawUsage)
 cabinet.add(plume)
 const random=randomSequence(2426)
 const grains=Array.from({length:plume.count},(_,i)=>({
  bearing:TAU*i/plume.count+.17*random(),speed:.46+random()*.91,
  rise:.46+random()*1.08,size:.17+random()*.29,delay:.14*random()
 }))
 const facing=new T.Vector3(),centre=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3()
 const matrix=new T.Matrix4(),prior=new T.Vector3(),zenith=new T.Vector3(0,1,0)
 let last=NaN
 return (age:number,eye:V,reduced:boolean)=>{
  if(age<0||reduced){
   head.position.setScalar(0)
   plume.visible=false;last=NaN
   return
  }
  if(age===last&&eye.equals(prior))return
  prior.copy(eye);last=age
  const period=1.2,beat=Math.floor(age/period),t=age-beat*period
  // Slow spring rewind, a short release and a damped rebound on impact.
  const cocked=smooth(t,.14,.95)*(1-smooth(t,1.061,period))
  const rebound=Math.sin(t*35)**2*Math.exp(-t*18)
  head.position.copy(axis).multiplyScalar(.425*cocked+.072*rebound)
  mist.opacity=.49*(1-smooth(t,.23,.96))
  plume.visible=mist.opacity>.008&&eye.distanceToSquared(plume.position)<54**2
  if(!plume.visible)return
  for(let i=0;i<grains.length;i++){
   const {bearing,speed,rise,size,delay}=grains[i]
   const a=Math.max(0,t-delay)
   const angle=bearing+beat*2.39
   const radius=.12+speed*(1-Math.exp(-a*3.1))
   centre.set(radius*Math.cos(angle)+a*a*.31,rise*a*(1-a*.57),radius*Math.sin(angle))
   const w=.001+size*smooth(a,0,.12)*(.47+1.36*a)
   facing.copy(eye).sub(plume.position).sub(centre).normalize()
   right.crossVectors(zenith,facing).normalize()
   up.crossVectors(facing,right)
   matrix.makeBasis(right.multiplyScalar(w),up.multiplyScalar(.82*w),facing).setPosition(centre)
   plume.setMatrixAt(i,matrix)
  }
  plume.instanceMatrix.needsUpdate=true
 }
}
