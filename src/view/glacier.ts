import * as T from 'three'
import {standard} from './model'
import {seeded,smooth} from '../sim/math'
import glacier from './glacier.frag?raw'
import {patchGlacierShader} from './terrain-shaders.js'
import {registerTerrain} from '../webgpu/terrain-binding'

type Shared=Record<string,T.IUniform>

// A tangent-space relief tile for contact shadows beyond the main shadow
// camera. Square-root spacing gives sub-metre detail near the touchdown
// site while covering more than 3 km with a 512 × 512 two-channel map.
export class IceContact{
 private readonly size=512
 private readonly blocks:{x:number,z:number,r:number,top:number}[]=[]
 private readonly data=new Uint8Array(this.size*this.size*2)
 private readonly axis=Array.from({length:this.size},(_,i)=>{
  const u=((i+.5)/this.size-.5)*74
  return u*(6+Math.abs(u))
 })
 readonly tile=new T.DataTexture(this.data,this.size,this.size,T.RGFormat)
 constructor(){
  this.tile.magFilter=this.tile.minFilter=T.LinearFilter
  this.tile.needsUpdate=true
 }
 clear(){this.blocks.length=0;this.data.fill(0);this.tile.needsUpdate=true}
 // Intersect the horizontal camera boom with the columns, then solve
 // for a lens height that sees over every intervening cap. The extra
 // margin eases the view back down as the pilot pans past a ridge.
 clearance(origin:T.Vector3,boom:T.Vector3){
  const spanSq=boom.x*boom.x+boom.z*boom.z
  if(spanSq<1)return 0
  let rise=0
  for(const {x,z,r,top} of this.blocks){
   const dx=x-origin.x,dz=z-origin.z
   const t=(dx*boom.x+dz*boom.z)/spanSq
   if(t<=0)continue
   const k=Math.min(1,t)
   const distanceSq=(dx-k*boom.x)**2+(dz-k*boom.z)**2
   const outer=r*1.37+3
   if(distanceSq>=outer*outer)continue
   const reach=Math.sqrt(Math.max(0,r*r-distanceSq)/spanSq)
   const along=Math.max(.045,Math.min(1,k+(top>origin.y?-reach:reach)))
   const lift=(top-origin.y)/along-boom.y
   rise=Math.max(rise,lift*(1-smooth(Math.sqrt(distanceSq),r,outer)))
  }
  return rise
 }
 private coord(x:number){
  return Math.floor((.5+Math.sign(x)*(Math.sqrt(Math.abs(x)+9)-3)/74)*this.size)
 }
 stamp(x:number,y:number,z:number,h:number){
  if(h>.65)this.blocks.push({x,z,r:h*1.17+1.2,top:y+1.32*h+1.45})
  const radius=Math.max(.56,h*1.52)
  const x0=Math.max(0,this.coord(x-radius)),x1=Math.min(this.size-1,this.coord(x+radius))
  const z0=Math.max(0,this.coord(z-radius)),z1=Math.min(this.size-1,this.coord(z+radius))
  for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
   const q=1-((this.axis[i]-x)**2+(this.axis[j]-z)**2)/(radius*radius)
   if(q<=0)continue
   const k=2*(j*this.size+i)
   this.data[k]=Math.max(this.data[k],Math.min(h*5.31*q*q,255))
   this.data[k+1]=Math.max(this.data[k+1],q*q*255)
  }
 }
}

// Use a separate program so only Mann compiles and runs the ice shader.
// The ground and fractured ice share coordinates, lighting, haze and clock.
export function glacialMaterial(shared:Shared,contact?:IceContact){
 const {rocks,patchOffset,direction,sunVec,tClock,fade,iceHeight,iceSun,iceEast,iceCover}=shared
 const mat=standard(0xffffff,.012,.74,{transparent:true})
 // Three exposes USE_INSTANCING to its vertex stage only. The slab
 // fragment path samples ice layers, never the ground shadow texture.
 if(!contact)mat.defines={...mat.defines,ICE_SLAB:1}
 mat.shadowSide=T.BackSide
 const uniforms:Shared={rocks,patchOffset,direction,sunVec,tClock,fade,iceHeight,iceSun,iceEast,iceCover}
 if(contact)uniforms.iceShade={value:contact.tile}
 registerTerrain(mat,contact?'glacier':'slab',uniforms)
 mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms)
  patchGlacierShader(shader,glacier)
 }
 return mat
}

// Each pressure block has a submerged root, two belts of broken faces and
// a snow-polished cap. Non-indexed faces keep the shear planes distinct.
function pressureBlock(variant:number){
 const rand=seeded(2387+variant*421)
 const outline=[[-1,-.66],[-.65,-1],[.82,-.84],[1,.15],[.7,1],[-.47,.9],[-1,.44]]
 const faces:number[]=[]
 const roof=.31+rand()*.44,tip=rand()-.5
 const rings=[-.89,.17,.76,1].map((h,i)=>outline.map(([a,b])=>{
  const scale=(1+rand()*.17)*[1.13,1.,.79,.58][i]
  const y=h+(rand()-.5)*.11+Math.max(0,h)*(roof*a+tip*b)*.39
  const x=a*scale+(variant===2?.23:-.28)*h+rand()*.19
  return [x,y,b*scale+(rand()-.5)*.26]
 }))
 for(let i=0;i<outline.length;i++){
  const j=(i+1)%outline.length
  for(let k=0;k<3;k++){
   const base=rings[k],cap=rings[k+1]
   faces.push(...base[i],...cap[i],...base[j],...base[j],...cap[i],...cap[j])
  }
  faces.push(...rings[3][i],0,1.08,0,...rings[3][j])
 }
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(faces,3))
 geometry.computeVertexNormals()
 return geometry
}

// Seed in the rotating surface texture coordinates, independent of the
// current tessellation. Adjacent slabs share a thrust direction and tilt.
// The low approach and touchdown envelope remain clear of protrusions.
export function pressureIce(group:T.Group,shared:Shared,height:(x:number,z:number)=>number,compact:boolean,level:number,contact:IceContact){
 const offset=shared.patchOffset.value as T.Vector2
 const pose=new T.Object3D(),color=new T.Color()
 const heights=[32,11,.83],sizes=[238,81,18]
 for(let layer=0;layer<3;layer++){
  const cell=sizes[layer],extent=[1450,450,96][layer]
  const radius=Math.ceil(extent/cell)
  const matrices:T.Matrix4[]=[],tones:number[]=[]
  const ix=Math.floor(offset.x/cell),iz=Math.floor(offset.y/cell)
  for(let i=ix-radius;i<=ix+radius;i++)for(let j=iz-radius;j<=iz+radius;j++){
   const rand=seeded(Math.imul(i,315147333)^Math.imul(j,3432918353)^Math.imul(layer+1,15873813))
   if(rand()>.59)continue
   const x0=cell*(i+rand())-offset.x,z0=cell*(j+rand())-offset.y
   const yaw=.42+rand()*1.16,tip=rand()-.54
   const high=heights[layer]*(.43+rand()*.72)
   const count=layer===2?10:12,spacing=cell/count*.77
   for(let k=0;k<count;k++){
    const t=k/(count-1)-.5
    const along=(t*count+rand()-.5)*spacing
    const width=spacing*(layer===2?5.:1.38)*(rand()-.5)
    const x=x0+Math.cos(yaw)*along-Math.sin(yaw)*width
    const z=z0+Math.sin(yaw)*along+Math.cos(yaw)*width
    const r=Math.hypot(x,z)
    const size=high*(.27+.85*rand())*(1.-2.2*t*t)
    const lean=tip*.7+.4*(rand()-.5),twist=yaw+(rand()-.5)*.86
    const shade=.83+.36*rand()
    if(r>extent||r<[152,59,15][layer]||compact&&k%3===2&&r>cell*1.3)continue
    const h=size*smooth(r,[152,59,15][layer],[266,96,23][layer])*(1-smooth(r,extent*.76,extent))
    if(h<.08)continue
    pose.position.set(x,height(x,z)-.057*h,z)
    pose.rotation.set(lean*.53,-twist,lean,'YXZ')
    pose.scale.set(h*(layer===2?.94:.49),h,h*(layer===0?.85:.68))
    pose.updateMatrix()
    contact.stamp(x,pose.position.y,z,h)
    matrices.push(pose.matrix.clone());tones.push(shade)
   }
  }
  if(!matrices.length)continue
  const ledges=new T.InstancedMesh(pressureBlock(layer),glacialMaterial(shared),matrices.length)
  for(let i=0;i<matrices.length;i++){
   ledges.setMatrixAt(i,matrices[i])
   ledges.setColorAt(i,color.setScalar(tones[i]))
  }
  ledges.castShadow=layer>0&&level===0
  ledges.receiveShadow=true
  group.add(ledges)
 }
}
