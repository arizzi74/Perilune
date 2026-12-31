import * as T from 'three'
import {districts} from '../../imperium/districts'
import {groundHeight} from '../../imperium/terrain'
import type {ImperiumWorld} from '../../imperium/worlds'

export type ReliefTile={ix:number,iz:number,positions:Float32Array,normals:Float32Array,indices:Uint16Array}
export function buildRelief(w:ImperiumWorld,low:boolean){
  const grid:ReliefTile[]=[]
  const half=low?133:229,rows=2*half+1
  const r=w.radiusKm*1000
  const zs=new Float32Array(rows)
  for(let i=0;i<rows;i++){
   const t=(i-half)/half
   zs[i]=t*(1170+5190*Math.abs(t)+32000*t**14)
  }
  const span=Array.from(zs)
  if(w.id==='arrakis'){
   const steps=low?51:83
   for(const pad of districts)if(pad.x)for(let i=-steps;i<=steps;i++){
    const t=i/steps
    span.push(pad.x+t*(620+2510*Math.abs(t)))
   }
   span.sort((a,b)=>a-b)
  }
  const xs=Float32Array.from(span.filter((x,i)=>i===0||x-span[i-1]>.6)),cols=xs.length
  const heights=new Float32Array(cols*rows)
  for(let j=0;j<rows;j++){
   const z=zs[j]
   for(let i=0;i<cols;i++){
    const x=xs[i]
    heights[i+cols*j]=groundHeight(x,z,w)-(x*x+z*z)*.5/r
   }
  }
  // Prefer 16-bit indices on mobile. Splitting along the chart axes
  // lets us reject off-screen ridges before either renderer sees them.
  const nx=w.id==='arrakis'?(low?7:10):6,nz=low?4:6
  const edge=(x:number,n:number,m:number)=>Math.round(x*(m-1)/n)
  for(let iz=0;iz<nz;iz++)for(let ix=0;ix<nx;ix++){
   const x0=edge(ix,nx,cols),x1=edge(ix+1,nx,cols)
   const z0=edge(iz,nz,rows),z1=edge(iz+1,nz,rows)
   const width=x1-x0+1,height=z1-z0+1
   const positions=new Float32Array(width*height*3)
   const normals=new Float32Array(positions.length)
   const indices=new Uint16Array(6*(width-1)*(height-1))
   let a=0,b=0
   for(let j=z0;j<=z1;j++){
    const front=Math.max(0,j-1),back=Math.min(rows-1,j+1)
    for(let i=x0;i<=x1;i++){
     const l=Math.max(0,i-1),rt=Math.min(cols-1,i+1)
     const dx=(heights[l+j*cols]-heights[rt+j*cols])/(xs[rt]-xs[l])
     const dz=(heights[i+front*cols]-heights[i+back*cols])/(zs[back]-zs[front])
     const scale=1/Math.sqrt(1+dx*dx+dz*dz)
     positions[a]=xs[i];positions[a+1]=heights[i+j*cols];positions[a+2]=zs[j]
     normals[a]=dx*scale;normals[a+1]=scale;normals[a+2]=dz*scale
     if(i<x1&&j<z1){
      const k=a/3
      indices[b++]=k;indices[b++]=k+width;indices[b++]=k+1
      indices[b++]=k+1;indices[b++]=k+width;indices[b++]=k+width+1
     }
     a+=3
    }
   }
   grid.push({ix,iz,positions,normals,indices})
  }
  return grid
}

// Vertices are shared conceptually across all tiles, including identical
// normals along every edge. The deck ends at 110 m and sits 1.3 m above
// its foundation, so the first approaching shadows only touch one surface.
export class PortTerrain{
 readonly group=new T.Group()
 readonly tiles:T.Mesh<T.BufferGeometry,T.ShaderMaterial>[]=[]
 readonly frustum=new T.Frustum()
 private readonly matrix=new T.Matrix4()
 constructor(w:ImperiumWorld,low:boolean,readonly material:T.ShaderMaterial,grid=buildRelief(w,low)){
  for(const {ix,iz,positions,normals,indices} of grid){
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.BufferAttribute(positions,3))
   g.setAttribute('normal',new T.BufferAttribute(normals,3))
   g.setIndex(new T.BufferAttribute(indices,1))
   g.computeBoundingBox();g.computeBoundingSphere()
   const tile=new T.Mesh(g,material)
   tile.renderOrder=-5
   tile.frustumCulled=false
   tile.name='Port terrain '+ix+' / '+iz
   this.group.add(tile);this.tiles.push(tile)
  }
 }
 update(camera:T.PerspectiveCamera){
  this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  this.frustum.setFromProjectionMatrix(this.matrix)
  for(const tile of this.tiles)tile.visible=this.frustum.intersectsBox(tile.geometry.boundingBox!)
 }
 dispose(){
  for(const tile of this.tiles)tile.geometry.dispose()
  this.group.clear();this.tiles.length=0
  this.material.dispose()
 }
}
