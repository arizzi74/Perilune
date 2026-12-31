import * as T from 'three'
import {groundHeight} from '../../view/ground-height'
import {patchSampler} from '../../view/ground-profile'
import {terrainNormals} from './normals'
import type {Traverse} from './traverse'

// Follow the observer, with a square of evenly spaced contact samples
// inside concentric horizon rings. Reuse position, index and normal buffers
// through the whole outing, including on repeated crossings of the seam.
export class RangeTerrain {
 readonly mesh:T.Mesh<T.PlaneGeometry,T.MeshStandardMaterial>
 private sample?:ReturnType<typeof groundHeight>
 private level?:ReturnType<typeof groundHeight>
 readonly extent:number
 constructor(radius:number,small:boolean,material:T.MeshStandardMaterial,
  swell?:(x:number,z:number,base:number,datum:number)=>number){
  this.extent=Math.min(55000,radius*.48)
  const n=small?96:120,half=n/2
  const grid=new T.PlaneGeometry(1,1,n,n)
  grid.rotateX(-Math.PI/2)
  const pos=grid.getAttribute('position')
  const core=32
  const axis=(i:number)=>{
   const u=i-half,t=Math.max(0,(Math.abs(u)-core)/(half-core))
   return 4*u+Math.sign(u)*((this.extent-4*half)*(.039*t*t+.961*t**5))
  }
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++)pos.setXYZ(i+j*(n+1),axis(i),0,axis(j))
  grid.setAttribute('terrainDatum',new T.BufferAttribute(new Float32Array(pos.count),1))
  this.mesh=new T.Mesh(grid,material)
  this.mesh.name='Roving terrain'
  this.mesh.renderOrder=-5
  this.mesh.receiveShadow=this.mesh.castShadow=true
  const datum=grid.getAttribute('terrainDatum')
  this.sample=groundHeight(grid,undefined,swell?(x,z,y,i)=>swell(x,z,y,datum.getX(i)):undefined)
  this.level=groundHeight(grid,'terrainDatum')
 }
 rebuild(frame:Traverse){
  const grid=this.mesh.geometry
  const p=grid.getAttribute('position'),d=grid.getAttribute('terrainDatum')
  const sample=patchSampler(frame.body.id,frame.axes)
  for(let i=0;i<p.count;i++){
   const h=sample(p.getX(i),p.getZ(i))
   p.setY(i,h.height);d.setX(i,h.datum)
  }
  p.needsUpdate=d.needsUpdate=true
  terrainNormals(grid)
  grid.computeBoundingSphere()
 }
 height(x:number,z:number){return this.sample!(x,z)}
 datum(x:number,z:number){return this.level!(x,z)}
 dispose(){this.mesh.removeFromParent();this.mesh.geometry.dispose()}
}
