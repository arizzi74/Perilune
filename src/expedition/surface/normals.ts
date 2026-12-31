import type {PlaneGeometry} from 'three'

// The patch is densely tessellated near the ship along each axis.
// Near a distant cardinal bearing, that can produce triangles hundreds of
// times longer than they are wide. Averaging the raw face normals there
// draws four dark lines across the horizon. Estimate both derivatives
// over comparable distances, leaving the collision surface unchanged.
export function terrainNormals(grid:PlaneGeometry){
 const n=grid.parameters.widthSegments+1
 const p=grid.getAttribute('position'),normal=grid.getAttribute('normal')
 const axis=new Float32Array(n),width=new Float32Array(n)
 for(let i=0;i<n;++i)axis[i]=p.getX(i)
 for(let i=0;i<n;++i){
  const lo=Math.max(0,i-1),hi=Math.min(n-1,i+1)
  width[i]=(axis[hi]-axis[lo])/(hi-lo)
 }
 // Both grid axes have the same coordinates. Search out only along
 // the fine axis and blend into the normal finite-difference stencil.
 const gradient=(base:number,step:number,i:number,target:number)=>{
  let a=Math.max(0,i-1),b=Math.min(n-1,i+1)
  if(width[i]<target){
   const lo=axis[i]-target,hi=axis[i]+target
   while(a>0&&axis[a]>lo)--a
   while(b<n-1&&axis[b]<hi)++b
  }
  return (p.getY(base+b*step)-p.getY(base+a*step))/(axis[b]-axis[a])
 }
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){
  const i=z*n+x
  const support=.81*Math.max(width[x],width[z])
  const dx=gradient(z*n,1,x,support)
  const dz=gradient(x,n,z,support)
  const inv=1/Math.sqrt(1+dx*dx+dz*dz)
  normal.setXYZ(i,-dx*inv,inv,-dz*inv)
 }
 normal.needsUpdate=true
}
