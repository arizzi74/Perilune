import * as T from 'three'
import {clamp,smooth,v,type V} from '../sim/math'
import {LUNAR_SITE} from './lunar-site'

// The directional map follows the camera and craft. A polar shadow can
// reach hundreds of metres beyond that map. Project the box parallel to
// the actual sunlight onto the very same terrain triangles. Moving rocks
// and other solids still receive shadows from the normal sun pass.
const half=17,w=112,h=640
const a=LUNAR_SITE.width*.5,b=LUNAR_SITE.depth*.5
function profile(tex:T.DataTexture,dx:number,dz:number,reach:number,day:number){
 const src=tex.image.data as Uint8Array
 const side=a*Math.abs(dz)+b*Math.abs(dx),mid=reach*.5
 for(let j=0;j<h;j++){
  const y=(j+.5)/h*(reach+2*half)-half
  const penumbra=.2+.00465*Math.max(0,y)
  for(let i=0;i<w;i++){
   const u=((i+.5)/w*2-1)*half,x=dx*y+dz*u,z=dz*y-dx*u
   // The convex hull of two projected rectangles has at most six sides.
   const distance=Math.min(side-Math.abs(u),a+Math.abs(dx)*mid-Math.abs(x-dx*mid),
    b+Math.abs(dz)*mid-Math.abs(z-dz*mid))
   const cast=.52*day*smooth(distance,-penumbra,penumbra)
   const gap=Math.hypot(Math.max(0,Math.abs(x)-a),Math.max(0,Math.abs(z)-b))
   const contact=.59*Math.exp(-gap*.91)+.15*Math.exp(-gap*.43)
   const k=4*(i+w*j)
   src[k]=1;src[k+1]=1;src[k+2]=2
   src[k+3]=255*clamp(contact+cast*(1-contact))
  }
 }
 tex.needsUpdate=true
}

export class LunarShadow{
 private readonly texture=new T.DataTexture(new Uint8Array(w*h*4),w,h)
 private readonly last=v()
 readonly mesh=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({
  map:this.texture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
 }))
 constructor(){
  this.texture.magFilter=this.texture.minFilter=T.LinearFilter
  this.mesh.renderOrder=-4
  this.mesh.name='Polar shadow · regolith contact'
 }
 reset(){this.last.setScalar(0);this.mesh.visible=false}
 update(grid:T.BufferGeometry,center:V,yaw:number,sun:V){
  if(!(grid instanceof T.PlaneGeometry)||this.last.distanceToSquared(sun)<.000003)return
  this.last.copy(sun)
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const horizontal=Math.hypot(sun.x,sun.z)
  const u=horizontal>.0001?-sun.x/horizontal:0,w=horizontal>.0001?-sun.z/horizontal:1
  const slope=sun.y>0?Math.min(11,horizontal/sun.y):0
  const reach=slope*LUNAR_SITE.height
  profile(this.texture,c*u-s*w,s*u+c*w,reach,smooth(sun.y,0,.041))
  const {widthSegments:n,heightSegments:m}=grid.parameters
  const pos=grid.attributes.position,row=n+1
  const positions:number[]=[],uv:number[]=[],indices:number[]=[]
  const loX=Math.min(0,u*reach)-32,hiX=Math.max(0,u*reach)+32
  const loZ=Math.min(0,w*reach)-32,hiZ=Math.max(0,w*reach)+32
  let first=0,last=n
  while(first<n&&pos.getX(first+1)-center.x<loX)first++
  while(last>first&&pos.getX(last-1)-center.x>hiX)last--
  const stride=last-first+1
  for(let j=0;j<=m;j++){
   if(j<m&&pos.getZ((j+1)*row)-center.z<loZ||j>0&&pos.getZ((j-1)*row)-center.z>hiZ)continue
   for(let i=first;i<=last;i++){
    const k=j*row+i,x=pos.getX(k)-center.x,y=pos.getY(k)-center.y,z=pos.getZ(k)-center.z
    const edge=positions.length/3
    positions.push(c*x-s*z,y,s*x+c*z)
    uv.push(.5+(x*w-z*u)/(2*half),(x*u+z*w+y*slope+half)/(reach+2*half))
    if(i>first&&edge>=stride){
     const a=edge-stride-1,b=edge-1,d=edge-stride
     indices.push(a,b,d,b,edge,d)
    }
   }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  this.mesh.geometry.dispose()
  this.mesh.geometry=g
  this.mesh.visible=indices.length>0
 }
}
