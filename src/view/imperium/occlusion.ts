import type * as T from 'three'

// Orthographic visibility from the prevailing sun, baked when a site loads.
// The near-field shadow camera can then follow the moving vessel without
// losing the shadows in a distant city's galleries. A second tilted projection
// accounts for sky occlusion in narrow alleys and dims the foot of the cliffs.
export function bakeOcclusion(solids:T.Mesh[],sunDepth:Uint8Array,slope={x:1.84,y:-1.84},sunlight=1,depth:Float32Array=new Float32Array(1024*1024)){
 const n=1024,scale=n/4096
 const collision=depth.length>0
 if(!collision)depth=new Float32Array(n*n)
 // Reuse the same scratch coordinates across sun, sky and vertical passes.
 const projected=solids.map(mesh=>{
  const g=mesh.geometry,position=g.getAttribute('position')
  const u=new Float32Array(position.count),v=new Float32Array(position.count),y=new Float32Array(position.count)
  for(let i=0;i<position.count;i++)y[i]=position.getY(i)
  return {g,position,u,v,y,canopy:mesh.name==='trees'}
 })
 function bake(dx:number,dz:number,attenuation:number){
  depth.fill(-Infinity)
  const ox=attenuation?n*.45:n*.5,oz=attenuation?n*.72:n*.625
  for(const {g,position,u,v,y,canopy} of projected){
   for(let i=0;i<position.count;i++){
    u[i]=(position.getX(i)+dx*y[i])*scale+ox
    v[i]=(position.getZ(i)+dz*y[i])*scale+oz
   }
   // The deck radar has four-metre cells. A narrow, tall rib can fall
   // between every pixel centre even when it projects a long way across
   // the roof. Include its perimeter in the vertical clearance pass only.
   // Keep the solar and sky passes at full subpixel precision for shading.
   const edge=(a:number,b:number)=>{
    const x0=u[a],z0=v[a],y0=y[a],dx=u[b]-x0,dz=v[b]-z0,dy=y[b]-y0
    const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))))
    for(let i=0;i<steps;i++){
     const t=i/steps,x=Math.round(x0+t*dx),z=Math.round(z0+t*dz)
     if(x<0||x>=n||z<0||z>=n)continue
     const k=z*n+x,h=y0+t*dy
     if(h>depth[k])depth[k]=h
    }
   }
   const index=g.index!.array
   for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2]
    const x0=u[a],z0=v[a],x1=u[b],z1=v[b],x2=u[c],z2=v[c]
    if(!attenuation&&canopy){
     // Upright foliage can project to a line with zero area from
     // directly overhead. Keep the canopy in the ceiling map even
     // when the triangle misses every depth sample.
     const left=Math.max(0,Math.round(Math.min(x0,x1,x2))),right=Math.min(n-1,Math.round(Math.max(x0,x1,x2)))
     const top=Math.max(0,Math.round(Math.min(z0,z1,z2))),bottom=Math.min(n-1,Math.round(Math.max(z0,z1,z2)))
     const high=Math.max(y[a],y[b],y[c])
     for(let j=top;j<=bottom;j++)for(let k=j*n+left;k<=j*n+right;k++)if(high>depth[k])depth[k]=high
     continue
    }
    if(!attenuation){
     const area=Math.abs((x1-x0)*(z2-z0)-(x2-x0)*(z1-z0))
     const span=Math.max(Math.abs(x0-x1),Math.abs(x0-x2),Math.abs(x1-x2),Math.abs(z0-z1),Math.abs(z0-z2),Math.abs(z1-z2))
     if(area<=1.5*span){edge(a,b);edge(b,c);edge(c,a)}
    }
    const left=Math.max(0,Math.ceil(Math.min(x0,x1,x2))),right=Math.min(n-1,Math.floor(Math.max(x0,x1,x2)))
    const top=Math.max(0,Math.ceil(Math.min(z0,z1,z2))),bottom=Math.min(n-1,Math.floor(Math.max(z0,z1,z2)))
    if(left>right||top>bottom)continue
    const det=(x1-x0)*(z2-z0)-(x2-x0)*(z1-z0)
    if(Math.abs(det)<.001)continue
    const gx=((z2-z0)*(y[b]-y[a])+(z0-z1)*(y[c]-y[a]))/det
    const gz=((x0-x2)*(y[b]-y[a])+(x1-x0)*(y[c]-y[a]))/det
    const min0=Math.min(z0,z1),max0=Math.max(z0,z1)
    const min1=Math.min(z1,z2),max1=Math.max(z1,z2)
    const min2=Math.min(z2,z0),max2=Math.max(z2,z0)
    const f0=(x1-x0)/(z1-z0),f1=(x2-x1)/(z2-z1),f2=(x0-x2)/(z0-z2)
    for(let z=top;z<=bottom;z++){
     let l=n,r=-1
     if(z>=min0&&z<max0)l=r=x0+(z-z0)*f0
     if(z>=min1&&z<max1){
      const x=x1+(z-z1)*f1
      l=Math.min(l,x);r=Math.max(r,x)
     }
     if(z>=min2&&z<max2){
      const x=x2+(z-z2)*f2
      l=Math.min(l,x);r=Math.max(r,x)
     }
     const start=Math.max(left,Math.ceil(l)),end=Math.min(right,Math.floor(r))
     let h=y[a]+(start-x0)*gx+(z-z0)*gz
     for(let x=start;x<=end;x++,h+=gx){
      const k=z*n+x
      depth[k]=Math.max(depth[k],h)
     }
    }
   }
  }
  if(!attenuation)return
  for(const {g,u,v,y} of projected){
   const color=g.getAttribute('color')
   for(let i=0;i<u.length;i++){
    const a=Math.round(u[i]),b=Math.round(v[i])
    if(a<1||b<1||a>=n-1||b>=n-1)continue
    const k=b*n+a,high=y[i]+2.5
    let visible=0
    for(let j=-n;j<=n;j+=n)for(let l=-1;l<=1;l++)if(depth[k+j+l]<=high)visible++
    const f=1-attenuation*(1-visible/9)
    color.setXYZ(i,color.getX(i)*f,color.getY(i)*f,color.getZ(i)*f)
   }
  }
 }
 if(sunlight>0){
  bake(slope.x,slope.y,.77*sunlight)
  // Share this projection with the terrain material. A byte is four metres
  // and a zero denotes an unobstructed ray through the local sky.
  for(let i=0;i<sunDepth.length;i++)sunDepth[i]=Math.min(255,Math.max(0,Math.round(depth[i]*.25)))
 }else sunDepth.fill(0)
 bake(-.37,.19,.52)
 if(!collision)return ()=>-Infinity
 // The final vertical projection doubles as a conservative collision map.
 // It excludes airborne traffic, steam, lamps, and the flat landing surface.
 bake(0,0,0)
 projected.length=0
 return heightSampler(depth)
}
export function heightSampler(depth:Float32Array){
 const n=1024,scale=n/4096
 return (x:number,z:number)=>{
  if(Math.abs(x)<220&&z>=0||x*x+z*z<142*142)return -Infinity
  const i=Math.round(n*.5+x*scale),j=Math.round(n*.625+z*scale)
  if(i<1||j<1||i>=n-1||j>=n-1)return -Infinity
  let highest=-Infinity
  for(let row=j-1;row<=j+1;row++){
   const k=i+n*row
   highest=Math.max(highest,depth[k-1],depth[k],depth[k+1])
  }
  return highest
 }
}
