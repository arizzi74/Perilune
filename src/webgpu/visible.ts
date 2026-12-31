import * as T from 'three'
import type {GeometryObject} from './abi'

type Segment={start:number,count:number,materialIndex?:number}
export interface DrawItem{
 object:GeometryObject
 material:T.Material
 group?:Segment
 side:T.Side
 visible:boolean
 shadow:boolean
 order:number
 depth:number
}
const projection=new T.Matrix4(),frustum=new T.Frustum(),center=new T.Vector3()
const sortCenter=new T.Vector4()
const shadowFrustum=new T.Frustum()
const compare=(a:DrawItem,b:DrawItem)=>a.order-b.order||a.object.renderOrder-b.object.renderOrder||
 (a.material.transparent?b.depth-a.depth:a.material.id-b.material.id||a.depth-b.depth)||a.object.id-b.object.id

function transparentDepth(object:T.Mesh|T.Line|T.Points|T.Sprite,camera:T.Camera){
 if(object instanceof T.Sprite)sortCenter.setFromMatrixPosition(object.matrixWorld)
 else{
  const bounds=object instanceof T.InstancedMesh||object instanceof T.SkinnedMesh||object instanceof T.BatchedMesh?object:object.geometry
  // Share Three's bounds with culling. Animated geometry can invalidate them
  // when its footprint changes, without rescanning vertex data each draw.
  if(bounds.boundingSphere===null)bounds.computeBoundingSphere()
  const p=bounds.boundingSphere!.center
  sortCenter.set(p.x,p.y,p.z,1).applyMatrix4(object.matrixWorld)
 }
 const depth=sortCenter.applyMatrix4(projection).z
 return camera.reversedDepth?-depth:depth
}

export function lightSource(scene:T.Scene){
 let key:T.DirectionalLight|undefined
 scene.traverseVisible(o=>{if(o instanceof T.DirectionalLight&&o.castShadow&&o.intensity>0&&!key)key=o})
 if(key){
  key.target.updateWorldMatrix(true,false)
  key.shadow.updateMatrices(key)
  shadowFrustum.setFromProjectionMatrix(projection.multiplyMatrices(key.shadow.camera.projectionMatrix,key.shadow.camera.matrixWorldInverse))
 }
 return key
}

// Match transparent object ordering and opaque depth testing in the two
// independent astronomical and local coordinate frames. Off-camera objects
// can still cast a shadow across the part of the hull visible to the pilot.
export function drawList(scene:T.Scene,camera:T.Camera,shadows:boolean){
 const opaque:DrawItem[]=[],alpha:DrawItem[]=[]
 projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
 frustum.setFromProjectionMatrix(projection)
 const visit=(node:T.Object3D,order:number)=>{
  if(!node.visible)return
  if(node.layers.test(camera.layers)){
   if(node instanceof T.Group)order=node.renderOrder
   if(node instanceof T.Mesh||node instanceof T.Sprite||node instanceof T.Points||node instanceof T.Line){
    const object=node as GeometryObject
    const render=!object.frustumCulled||(node instanceof T.Sprite?frustum.intersectsSprite(node):frustum.intersectsObject(node))
    const shadow=shadows&&object.castShadow&&node instanceof T.Mesh&&(!object.frustumCulled||shadowFrustum.intersectsObject(node))
    if(render||shadow){
     center.setFromMatrixPosition(object.matrixWorld).applyMatrix4(projection)
     const depth=center.z
     let alphaDepth:number|undefined
     const push=(mat:T.Material,group?:Segment)=>{
      if(!mat?.visible)return
      const cast=shadow&&!(mat instanceof T.ShaderMaterial)
      if(!render&&!cast)return
      const sortDepth=mat.transparent&&render?(alphaDepth??=transparentDepth(node,camera)):depth
      const item={object,material:mat,order,depth:sortDepth,group,side:mat.side,visible:render,shadow:cast}
      if(mat.transparent){
       if(mat.side===T.DoubleSide&&!mat.forceSinglePass){
        alpha.push({...item,side:T.BackSide,shadow:false});item.side=T.FrontSide
       }
       alpha.push(item)
      }else opaque.push(item)
     }
     if(Array.isArray(object.material)){
      for(const group of object.geometry.groups)push(object.material[group.materialIndex??0],group)
     }else push(object.material)
    }
   }
  }
  for(const child of node.children)visit(child,order)
 }
 visit(scene,0)
 return opaque.sort(compare).concat(alpha.sort(compare))
}
