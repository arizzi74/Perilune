import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {MeshBVH,SAH} from 'three-mesh-bvh'
import {writeFileSync} from 'node:fs'
import {Shuttle} from '../src/view/shuttle'
import {v,cross,tangent,TAU} from '../src/sim/math'

// The material factory only uses canvases to paint decals. They do not cast
// shadows so this offline pass needs geometry only.
const context=new Proxy({}, {get:()=>()=>({addColorStop:()=>{}})})
Object.assign(globalThis,{document:{createElement:()=>({getContext:()=>context})}})
const ship=new Shuttle()
const parts=ship.main.children.map(o=>(o as T.Mesh).geometry).filter(g=>g.attributes.color)
const combined=mergeGeometries(parts,false)
console.log('baking',combined.attributes.position.count/3,'triangles')
const tree=new MeshBVH(combined,{strategy:SAH,maxLeafSize:8})
const ray=new T.Ray(),n=v()
const points=new Map<string,number>(),pixels=[]
const samples=+(process.env.RAYS||256)
const dirs=Array.from({length:samples},(_,i)=>{
 const z=(i+.5)/samples,theta=TAU*i*.61803398875
 return v(Math.sqrt(1-z)*Math.cos(theta),Math.sqrt(1-z)*Math.sin(theta),Math.sqrt(z))
})
for(const part of parts){
 const attr=part.attributes
 for(let i=0;i<attr.position.count;i++){
  ray.origin.fromBufferAttribute(attr.position,i)
  n.fromBufferAttribute(attr.normal,i)
  const key=[...ray.origin.toArray(),...n.toArray()].map(k=>Math.round(k*2000)).join()
  const cached=points.get(key)
  if(cached!==undefined){pixels.push(cached);continue}
  ray.origin.addScaledVector(n,.013)
  const x=tangent(Math.abs(n.y)<.96?v(0,1):v(0,0,1),n),y=cross(n,x)
  let ambient=0
  for(const d of dirs){
   ray.direction.copy(n).multiplyScalar(d.z).addScaledVector(x,d.x).addScaledVector(y,d.y)
   const hit=tree.raycastFirst(ray,T.DoubleSide,.001,4.2)
   ambient+=hit?1/(1+(hit.distance/1.16)**1.43):0
  }
  const ao=Math.round(255*(.102+.898*(1-ambient/samples)**1.34))
  points.set(key,ao);pixels.push(ao)
 }
}
console.log('probes',points.size,'total rays',points.size*samples,'bytes',pixels.length)
writeFileSync('public/maps/pl01.ao',new Uint8Array(pixels))
