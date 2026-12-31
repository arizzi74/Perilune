import * as T from 'three'
import {clamp,smooth,v} from '../../sim/math'
import type {Flight} from '../../sim/flight'
import type {Fleet} from '../../view/fleet'
import {breakUp} from './tide'
import vertexShader from './fragments.vert?raw'
import fragmentShader from './fragments.frag?raw'

// Bake a temporary non-indexed copy in hull coordinates. Group assignment
// is per face, so no triangle bridges the widening gap between two pieces.
// Original hardware and all source buffers remain available for the replay.
export function separate(root:T.Object3D,rotation:T.Quaternion,length:number){
 const parts:{geo:T.BufferGeometry,mat:T.Material,m:T.Matrix4,count:number}[]=[]
 const inverse=new T.Matrix4().makeRotationFromQuaternion(rotation.clone().invert())
 root.updateWorldMatrix(true,true)
 let total=0
 root.traverseVisible(obj=>{
  if(!(obj instanceof T.Mesh)||!obj.geometry.attributes.position||obj.material instanceof T.ShaderMaterial)return
  const mat=Array.isArray(obj.material)?obj.material[0]:obj.material
  if(!mat||!mat.visible||mat.opacity<.65||mat.blending===T.AdditiveBlending)return
  const geo=obj.geometry,n=geo.index?.count??geo.attributes.position.count,count=Math.floor(n/3)*3
  const matrix=inverse.clone().multiply(obj.matrixWorld)
  if(obj instanceof T.InstancedMesh){
   for(let i=0;i<obj.count&&i<512;i++){
    const m=new T.Matrix4()
    obj.getMatrixAt(i,m);m.premultiply(matrix)
    parts.push({geo,mat,m,count});total+=count
   }
  }else {parts.push({geo,mat,m:matrix,count});total+=count}
 })
 // Bound the temporary vertex storage on memory-constrained phones.
 const stride=Math.max(1,Math.ceil(total/1_250_000))
 const size=parts.reduce((sum,p)=>sum+Math.ceil(p.count/(stride*3))*9,0)
 const positions=new Float32Array(size),clusters=new Float32Array(size)
 const normals=new Int16Array(size),color=new Uint8Array(size)
 const normalMatrix=new T.Matrix3(),p=v(),n=v(),centroid=v(),tint=new T.Color()
 let at=0
 for(const {geo,mat,m,count} of parts){
  const {position,normal,color:ao}=geo.attributes
  normalMatrix.getNormalMatrix(m)
  const base=(mat as T.MeshStandardMaterial).color
  const flip=m.determinant()<0
  for(let i=0;i<count;i+=3*stride){
   centroid.setScalar(0)
   for(let j=0;j<3;j++){
    const raw=flip?i+2-j:i+j,index=geo.index?.getX(raw)??raw
    p.fromBufferAttribute(position,index).applyMatrix4(m)
    if(normal)n.fromBufferAttribute(normal,index).applyNormalMatrix(normalMatrix)
    else n.set(0,1,0)
    centroid.add(p)
    if(ao)tint.setRGB(ao.getX(index),ao.getY(index),ao.getZ(index))
    else tint.setRGB(1,1,1)
    if(base)tint.multiply(base)
    p.toArray(positions,at)
    normals[at]=Math.round(32767*n.x);normals[at+1]=Math.round(32767*n.y);normals[at+2]=Math.round(32767*n.z)
    color[at]=255*clamp(tint.r);color[at+1]=255*clamp(tint.g);color[at+2]=255*clamp(tint.b)
    at+=3
   }
   const cell=length/13
   centroid.divideScalar(3*cell).floor().addScalar(.5).multiplyScalar(cell)
   for(let j=0;j<3;j++)centroid.toArray(clusters,at-9+3*j)
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(positions,3))
 geo.setAttribute('cell',new T.BufferAttribute(clusters,3))
 geo.setAttribute('normal',new T.BufferAttribute(normals,3,true))
 geo.setAttribute('shade',new T.BufferAttribute(color,3,true))
 return geo
}
export class FragmentCloud{
 private shader=new T.ShaderMaterial({vertexShader,fragmentShader,side:T.DoubleSide,uniforms:{
  sunlight:{value:v()},span:{value:1},strain:{value:new T.Vector4()},elapsed:{value:0},fade:{value:1}
 }})
 private object?:T.Mesh
 private source?:T.Object3D
 private deformed=false
 constructor(private fleet:Fleet,private scene:T.Scene){}
 clear(){
  const g=this.fleet.group
  if(this.deformed){g.matrix.identity();g.matrixAutoUpdate=true;g.visible=true;g.matrixWorldNeedsUpdate=true;this.deformed=false}
  if(this.object){
   this.scene.remove(this.object);this.object.geometry.dispose();this.object=undefined
   this.source=undefined
  }
 }
 reset(){
  const g=this.fleet.group
  if(this.deformed){g.matrix.identity();g.matrixAutoUpdate=true;g.visible=true;g.matrixWorldNeedsUpdate=true;this.deformed=false}
  if(this.object)this.object.visible=false
 }
 update(f:Flight,sun:T.Vector3){
  const {s,falling:fall}=f
  const group=this.fleet.group
  if(!fall){this.clear();return}
  const {radial,lateral,spin,flex,visibility,phase}=breakUp(fall.tideMS2)
  if(visibility<=0){this.clear();return}
  if(!fall.hullLost){
   // A small reversible deformation in the instantaneous radial frame.
   if(flex>.00002){
    group.matrixAutoUpdate=false;this.deformed=true
    const basis=new T.Matrix4().makeRotationFromQuaternion(s.q)
    group.matrix.copy(basis).scale(v(1-flex*.5,1-flex*.5,1+flex)).multiply(basis.transpose())
    group.matrixWorldNeedsUpdate=true
   }
   return
  }
  const model=this.fleet.model(s.vehicle).group
  if(!this.object||this.source!==model){
   this.clear()
   this.source=model
   const geometry=separate(model,s.q,s.spec.length)
   this.object=new T.Mesh(geometry,this.shader)
   this.object.frustumCulled=false
   this.scene.add(this.object)
  }
  const u=this.shader.uniforms
  u.span.value=s.spec.length
  u.sunlight.value.copy(sun)
  u.strain.value.set(radial,lateral,spin,flex)
  u.elapsed.value=phase;u.fade.value=visibility*(1-smooth(fall.age,fall.duration-.72,fall.duration))
  this.object.visible=true;this.object.quaternion.copy(s.q)
  model.visible=false
 }
}
