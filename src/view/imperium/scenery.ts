import * as T from 'three'
import {Forms} from './forms'

// Only immutable scenery crosses a worker boundary. Moving craft, rain,
// steam, reactive lighting and site-specific interactions stay local.
export const finishes=['stone','alloy','rock','trees','lamps','shade'] as const
export type Finish=typeof finishes[number]
type StaticMesh={
 index:Uint16Array|Uint32Array,position:Float32Array,normal:Float32Array,
 color:Float32Array,uv:Float32Array,bounds:[number,number,number,number]
}
export type City={parts:Partial<Record<Finish,StaticMesh>>,sunDepth:Uint8Array,roof:Float32Array}

// Builders must still visit the same seeded sequence to place animated
// parts. The six architectural batches already exist as transfer buffers.
class BuiltForms extends Forms {
 override block(){}
 override turn(){}
 override face(){}
 override surface(){}
 override rod(){}
}
export const builtForms=new BuiltForms()

export function cityBuffers(group:T.Group,sunDepth:Uint8Array,roof:Float32Array):City{
 const parts:City['parts']={}
 for(const name of finishes){
  const mesh=group.children.find(m=>m.name===name)
  if(!(mesh instanceof T.Mesh))continue
  const g=mesh.geometry as T.BufferGeometry
  const {center:c,radius:r}=g.boundingSphere!
  const attribute=(key:string)=>g.getAttribute(key).array as Float32Array
  parts[name]={index:g.index!.array as Uint16Array|Uint32Array,
   position:attribute('position'),normal:attribute('normal'),color:attribute('color'),uv:attribute('uv'),
   bounds:[c.x,c.y,c.z,r]}
 }
 return {parts,sunDepth,roof}
}
export function geometryFrom(part:StaticMesh){
 const g=new T.BufferGeometry()
 g.setIndex(new T.BufferAttribute(part.index,1))
 g.setAttribute('position',new T.BufferAttribute(part.position,3))
 g.setAttribute('normal',new T.BufferAttribute(part.normal,3))
 g.setAttribute('color',new T.BufferAttribute(part.color,4))
 g.setAttribute('uv',new T.BufferAttribute(part.uv,2))
 const [x,y,z,r]=part.bounds
 g.boundingSphere=new T.Sphere(new T.Vector3(x,y,z),r)
 return g
}
