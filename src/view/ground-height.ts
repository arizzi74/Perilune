import type {PlaneGeometry} from 'three'

// Return the exact triangle height on a stretched PlaneGeometry rotated
// onto XZ. The vertex positions in each row/column must increase monotonically.
// Contact with the rendered mesh matters when the relief varies faster than
// the terrain grid. The flight dynamics keep their higher resolution radar.
export function groundHeight(grid:PlaneGeometry,attribute?:string,
 displaced?:(x:number,z:number,y:number,index:number)=>number){
 const pos=grid.getAttribute('position')
 const value=attribute?grid.getAttribute(attribute):undefined
 const at=value?(i:number)=>value.getX(i):displaced?
  (i:number)=>displaced(pos.getX(i),pos.getZ(i),pos.getY(i),i):(i:number)=>pos.getY(i)
 const {widthSegments:n,heightSegments:m}=grid.parameters
 const row=n+1
 const xs=Array.from({length:row},(_,i)=>pos.getX(i))
 const zs=Array.from({length:m+1},(_,i)=>pos.getZ(i*row))
 function leftOf(edges:number[],x:number){
  let a=0,b=edges.length-1
  while(b-a>1){
   const mid=(a+b)>>1
   if(x<edges[mid])b=mid
   else a=mid
  }
  return a
 }
 return (x:number,z:number)=>{
  const i=leftOf(xs,x),j=leftOf(zs,z)
  const u=(x-xs[i])/(xs[i+1]-xs[i]),w=(z-zs[j])/(zs[j+1]-zs[j])
  const p=j*row+i,b=at(p+row),d=at(p+1)
  if(u+w<=1)return (1-u-w)*at(p)+w*b+u*d
  return (1-u)*b+(u+w-1)*at(p+row+1)+(1-w)*d
 }
}
