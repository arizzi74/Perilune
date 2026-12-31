import * as T from 'three'
import {clamp,seeded,smooth,TAU} from '../sim/math'
import {noise} from '../sim/terrain'
import type {Field,Height} from '../expedition/surface/field'
import {LUNAR_SITE} from './lunar-site'

// Recessed vesicles, pale glassy flecks and fused layers in the basalt.
// The same microrelief modulates albedo and the normal at grazing incidence.
function basalt(){
 const n=128,rand=seeded(9012),p=new Uint8Array(n*n*4)
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){
  const u=i*.085,v=j*.085
  const line=Math.sin((v+.24*u+.38*noise(u,v,3))*7.43)
  const glass=.59*noise(u*.52,v,1)+.26*noise(3*u,4*v,2)+.15*noise(8*u,9*v,5)
  const albedo=.19+.63*glass+.25*rand()**3+.24*Math.max(0,line)**8
  const k=4*(i+n*j)
  p[k]=p[k+1]=p[k+2]=255*clamp(albedo);p[k+3]=255
 }
 const t=new T.DataTexture(p,n,n)
 t.name='Impact glass · breccia'
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipMapLinearFilter
 t.generateMipmaps=true;t.wrapS=t.wrapT=T.RepeatWrapping;t.needsUpdate=true
 return t
}

function splinter(detail:number){
 const geo=new T.IcosahedronGeometry(1,detail),{position}=geo.attributes
 const color=new Float32Array(position.count*3)
 for(let i=0;i<position.count;i++){
  const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
  const f=.84+.26*noise(3*x,4*y,5*z)
  // Two sheared fracture planes cut the top. Equal input vertices receive
  // the same displacement so no light leaks between triangular facets.
  const top=Math.min(y,.73+.27*x-.12*z,.82-.65*x-.21*z)
  position.setXYZ(i,x*f+.28*top,top*f,z*f-.11*top)
  const c=.34+.66*smooth(top,-.45,.38)
  color[3*i]=c;color[3*i+1]=c;color[3*i+2]=c
 }
 geo.setAttribute('color',new T.BufferAttribute(color,3))
 geo.computeVertexNormals()
 return geo
}

type Pebble={x:number,z:number,y:number,r:number,duration:number,phase:number}
export class LunarRegolith{
 readonly group=new T.Group()
 private readonly matrix=new T.Object3D()
 private readonly rocks:T.InstancedMesh<T.IcosahedronGeometry,T.MeshStandardMaterial>
 private readonly chips:T.InstancedMesh<T.IcosahedronGeometry,T.MeshStandardMaterial>
 private readonly grains:Pebble[]=[]
 constructor(small:boolean){
  const map=basalt()
  this.rocks=new T.InstancedMesh(splinter(1),new T.MeshStandardMaterial({
   color:0xaca6a3,map,bumpMap:map,bumpScale:.062,vertexColors:true,roughness:.88,metalness:.043
  }),small?94:169)
  this.chips=new T.InstancedMesh(splinter(0),new T.MeshStandardMaterial({
   color:0x726865,vertexColors:true,roughness:.47,metalness:.23,emissive:0xffbd79
  }),small?86:211)
  this.rocks.name='Concentric shock breccia'
  this.chips.name='Suspended impact glass'
  this.rocks.castShadow=this.rocks.receiveShadow=true
  this.chips.receiveShadow=true
  this.chips.instanceMatrix.setUsage(T.DynamicDrawUsage)
  this.chips.boundingSphere=new T.Sphere(new T.Vector3(0,13,0),43)
  this.group.add(this.rocks,this.chips)
  const rand=seeded(8742)
  for(let i=0;i<this.chips.count;i++){
   const side=rand()<.5?-1:1
   this.grains.push({x:(rand()-.5)*29,z:side*(3.25+7.8*rand()**2),y:0,
    r:.026+.148*rand()**4,duration:.34+.66*rand(),phase:rand()*TAU})
  }
 }

 // All offsets are in the monument frame. A landing a kilometre away,
 // or a terrain recenter, samples the same field of rocks on the new mesh.
 ground(x:number,y:number,z:number,yaw:number,sample:Height,field?:Field){
  const c=Math.cos(yaw),s=Math.sin(yaw),m=this.matrix
  const rand=seeded(29671),color=new T.Color()
  let count=0
  for(let i=0;i<this.rocks.instanceMatrix.count;i++){
   const outcrop=i<31
   const az=rand()*TAU,side=rand()<.5?-1:1
   const radius=outcrop?1.86+rand()**2*5.58:.12+1.08*rand()**3
   const distance=outcrop?18+rand()*36:1.04+rand()**2*16
   // A pair of broken ridges frame the silhouette without crossing
   // the approach corridor or the astronaut's survey point.
   const dx=outcrop?side*(18+.69*distance):Math.cos(az)*(LUNAR_SITE.width*.5+distance)
   const dz=outcrop?Math.sin(az)*31-24:Math.sin(az)*(LUNAR_SITE.depth*.5+distance)
   const rise=radius*(outcrop?.69+.97*rand():.38+.96*rand())
   const stretch=radius*(.54+.81*rand())
   const tilt=(rand()-.5)*.81,spin=az+.55*rand(),lean=(rand()-.5)*.67
   const tint=.4+.86*rand(),u=x+dx*c+dz*s,w=z+dz*c-dx*s
   if(Math.hypot(u,w)<radius+11)continue
   if(!outcrop&&Math.abs(dx)<LUNAR_SITE.width*.5+radius&&Math.abs(dz)<LUNAR_SITE.depth*.5+radius)continue
   if(dz>0&&Math.abs(dx-.39*dz)<4+radius)continue
   m.position.set(dx,sample(u,w)-y+.074*rise,dz)
   m.scale.set(radius,rise,stretch)
   m.rotation.set(tilt,spin,lean);m.updateMatrix()
   this.rocks.setMatrixAt(count,m.matrix)
   this.rocks.setColorAt(count++,color.setScalar(tint))
   if(field&&rise>.41)field.block(u,w,Math.max(radius,stretch)*.88)
  }
  this.rocks.count=count
  this.rocks.instanceMatrix.needsUpdate=true
  if(this.rocks.instanceColor)this.rocks.instanceColor.needsUpdate=true
  this.rocks.computeBoundingSphere()
  for(const p of this.grains)p.y=sample(x+p.x*c+p.z*s,z+p.z*c-p.x*s)-y
 }

 update(t:number,still:boolean){
  this.chips.visible=t>.42&&t<15.71&&!still
  if(!this.chips.visible)return
  const m=this.matrix
  const release=smooth(t,10.6,14.4),light=smooth(t,1.1,5.4)*(1-smooth(t,11,15.71))
  this.chips.material.emissiveIntensity=.093*light+.18*release
  for(let i=0;i<this.grains.length;i++){
   const {x,y,z,phase,duration,r}=this.grains[i]
   // During release each fragment falls on its own arc in lunar gravity.
   const start=.42+.41*phase
   const rise=smooth(t,start,start+4.57)
   const top=.81+11.46*duration**3
   const drop=.81*Math.max(0,t-10.74-.13*phase)**2
   const lift=Math.max(0,top*rise-drop)
   const wobble=smooth(lift,0,1.1),a=phase+.37*t
   m.position.set(x+wobble*.82*Math.sin(a),y+lift+.18*wobble*Math.cos(a*1.72),z+wobble*.5*Math.cos(a))
   const size=r*smooth(lift,0,.24)
   // A singular instance matrix would poison the normal transform.
   m.scale.set(Math.max(.0001,size),Math.max(.0001,size*.64),Math.max(.0001,size*.81))
   m.rotation.set(a*1.3,a,phase+t*.22);m.updateMatrix()
   this.chips.setMatrixAt(i,m.matrix)
  }
  this.chips.instanceMatrix.needsUpdate=true
 }
}
