import * as T from 'three'
import type {Flight} from '../sim/flight'
import {seeded,smooth,TAU} from '../sim/math'

type Height=(x:number,z:number)=>number

// Slender, elliptic volumes follow the actual terrain triangles. Their cross
// section is stretched downwind, with a deeper wake above the lee slope.
function streamers(height:Height,offset:T.Vector2,compact:boolean){
 const position:number[]=[],profile:number[]=[],flow:number[]=[],index:number[]=[]
 const sides=6,steps=compact?9:12
 for(let band=0;band<3;band++){
  const cell=[19,82,264][band],depth=[.87,3.27,11.3][band],frequency=[.125,.0625,.03125][band]
  const ix=Math.floor(offset.x/cell),iz=Math.floor(offset.y/cell)
  for(let j=iz-5;j<=iz+5;j++)for(let i=ix-5;i<=ix+5;i++){
   const rand=seeded(Math.imul(i,563962021)^Math.imul(j,1656679013)^Math.imul(band+1,43024977))
   if(rand()>(compact?.54:.64))continue
   const x0=cell*(i+rand())-offset.x,z0=cell*(j+rand())-offset.y
   const angle=.314+(rand()-.5)*.49,dx=Math.cos(angle),dz=Math.sin(angle)
   const phase=rand()*TAU,length=cell*(1.49+rand()*1.23)
   const width=cell*(.078+.091*rand()),thickness=depth*(.63+.69*rand())
   const along=Math.max(Math.abs(x0*dx+z0*dz)-length*.5,0)
   if(Math.hypot(along,z0*dx-x0*dz)>4.35*cell+.67*width)continue
   const fadeIn=[5,36,140][band],full=[12,66,280][band]
   const across=(u:number)=>Math.sin(phase+u*5.5)*width*.67
   let prior=0
   for(let k=0;k<=steps;k++){
    const u=k/steps,s=(u-.5)*length
    const x=x0+dx*s-dz*across(u),z=z0+dz*s+dx*across(u)
    const y=height(x,z),r=Math.hypot(x,z)
    const lee=k?Math.min(.46,Math.max(-.24,(prior-y)*steps/length)):0
    prior=y
    const weight=smooth(r,fadeIn,full)*(1-smooth(r,cell*2.9,cell*4.35))
    const envelope=Math.sin(u*Math.PI)
    const h=thickness*(.21+.79*envelope)*(1+lee)
    const first=position.length/3
    for(let n=0;n<sides;n++){
     const a=TAU*n/sides,lateral=Math.cos(a),up=Math.sin(a)
     const w=lateral*width*(.32+.68*envelope)
     const px=x-w*dz,pz=z+w*dx
     position.push(px,height(px,pz)+h*(.76+up),pz)
     profile.push(s*frequency,lateral,up,phase*18.)
     flow.push(-dz,dx,frequency,weight*envelope)
     if(k<steps){
      const a=first+n,b=first+(n+1)%sides
      index.push(a,a+sides,b,b,a+sides,b+sides)
     }
    }
   }
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(position,3))
 geo.setAttribute('profile',new T.Float32BufferAttribute(profile,4))
 geo.setAttribute('flow',new T.Float32BufferAttribute(flow,4))
 geo.setIndex(index)
 return geo
}

const ribbonVertex=`
 attribute vec4 profile;
 attribute vec4 flow;
 uniform float travel;
 varying vec3 sampleAt;
 varying float alpha;
 void main(){
  sampleAt=vec3(profile.x-travel*flow.z,profile.y,profile.z);
  sampleAt.xy+=vec2(profile.w,profile.w*.76);
  // Lift only the top of the plume as each gust passes through it.
  float gust=.5+.5*sin(1.57079633*sampleAt.x);
  vec3 local=position;
  local.y+=.028*gust*(profile.z+.86)/flow.z;
  vec4 world=modelMatrix*vec4(local,1.);
  vec3 towards=cameraPosition-world.xyz;
  vec3 eye=normalize(towards)*mat3(modelMatrix);
  // Project a line of sight onto the transverse ellipse. The chord
  // approaches zero continuously at its visible edge from any viewpoint.
  vec2 slice=vec2(dot(eye.xz,flow.xy),eye.y*3.4);
  float chord=max(0.,dot(slice,profile.yz)/max(.29,length(slice)));
  float range=length(towards);
  alpha=(.53+.47*gust)*flow.w*chord*chord*smoothstep(4.,14.,range)*(1.-smoothstep(740.,1250.,range));
  gl_Position=projectionMatrix*viewMatrix*world;
 }`
const ribbonFragment=`
 uniform sampler2D powder;
 uniform vec3 lightColor;
 uniform float opacity;
 uniform float fine;
 varying vec3 sampleAt;
 varying float alpha;
 void main(){
  vec2 p=sampleAt.xy+vec2(.13,.55)*sampleAt.z;
  vec2 billow=texture2D(powder,p*vec2(.5,.71)/256.).rg-.5;
  vec2 wisp=texture2D(powder,(p*vec2(1.,3.1)+billow*.78)/256.).ba-.5;
  float strand=texture2D(powder,(p*vec2(3.,10.)+1.24*billow+.89*wisp)/256.).g-.5;
  float cloud=.458+.73*billow.x+.49*wisp.x+.31*strand*fine-.27*sampleAt.z;
  float density=smoothstep(.19,.71,cloud);
  gl_FragColor=vec4(lightColor*(.98+.23*wisp.y+.24*billow.x),opacity*density*alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`

const grainVertex=`
 attribute vec3 crystal;
 uniform vec3 localSun;
 uniform float phase;
 uniform float fine;
 varying float alpha;
 void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  vec3 V=normalize(-p.xyz)*mat3(modelViewMatrix);
  float range=length(p.xyz);
  // Each falling grain has a different tumbling facet. Resolve its
  // glint only for the corresponding half-vector, never random flashes.
  float a=phase+crystal.x;
  vec3 axis=normalize(vec3(cos(a),.24+.66*crystal.y,sin(a)));
  vec3 halfVector=localSun+V;
  float gloss=abs(dot(axis,halfVector))/max(.001,length(halfVector));
  float glint=pow(min(1.,gloss),15.);
  float fade=smoothstep(4.,12.,range)*(1.-smoothstep(36.,68.,range));
  float size=clamp(35./max(range,1.),1.3,3.8);
  size*=.82+.45*crystal.y;
  alpha=fade*crystal.z*fine*(.23+.59*glint);
  gl_PointSize=size;
  gl_Position=projectionMatrix*p;
 }`
const grainFragment=`
 uniform vec3 lightColor;
 varying float alpha;
 void main(){
  vec2 d=gl_PointCoord*2.-1.;
  gl_FragColor=vec4(lightColor*1.58,alpha*(1.-smoothstep(.05,1.,dot(d,d))));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`

export class Spindrift extends T.Group{
 private field?:Height
 private uniform={
  powder:{value:new T.Texture()},localSun:{value:new T.Vector3()},
  travel:{value:0},phase:{value:0},opacity:{value:0},fine:{value:0},lightColor:{value:new T.Color()}
 }
 private veil=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({
  uniforms:this.uniform,vertexShader:ribbonVertex,fragmentShader:ribbonFragment,transparent:true,depthWrite:false
 }))
 private grains=new T.Points(new T.BufferGeometry(),new T.ShaderMaterial({
  uniforms:this.uniform,vertexShader:grainVertex,fragmentShader:grainFragment,transparent:true,depthWrite:false
 }))
 private seeds:Float32Array
 private previous=0
 private shear=0
 constructor(noise:T.Texture,private compact:boolean){
  super()
  this.uniform.powder.value=noise
  const n=compact?490:810,random=seeded(56609)
  this.seeds=Float32Array.from({length:5*n},random)
  for(const name of ['position','crystal']){
   const attr=new T.BufferAttribute(new Float32Array(3*n),3)
   attr.setUsage(T.DynamicDrawUsage)
   this.grains.geometry.setAttribute(name,attr)
  }
  this.veil.renderOrder=4;this.grains.renderOrder=5
  this.veil.frustumCulled=this.grains.frustumCulled=false
  this.add(this.veil,this.grains)
 }
 update(f:Flight,height:Height,offset:T.Vector2,localSun:T.Vector3){
  const u=this.uniform,t=f.time,d=f.d
  const dt=t-this.previous
  this.previous=t
  if(dt<0||dt>45)this.shear=0
  // Sub-grid gusts persist at ground level, where the model resolves
  // no mean wind. Superpose the measured flow relative to the terrain.
  else this.shear+=(d.rel.dot(d.east)-d.flow.dot(d.east))*dt
  const travel=4.3*t+1.42*Math.sin(.69*t)+2.19*Math.sin(.207*t)+this.shear
  const speed=Math.max(f.actualRate,d.horizontal)
  const density=(1-smooth(d.height,36,188))*(1-smooth(speed,8,68))
  this.visible=density>.002
  if(!this.visible)return
  const changed=height!==this.field
  if(changed){
   this.veil.geometry.dispose()
   this.veil.geometry=streamers(height,offset,this.compact)
   this.field=height
  }
  u.travel.value=travel%16384
  u.phase.value=(1.61*t)%TAU
  u.localSun.value.copy(localSun)
  const day=.054+.96*smooth(localSun.y,-.18,.27)
  u.lightColor.value.setRGB(1.47,1.69,1.89).multiplyScalar(day)
  u.opacity.value=density*.63
  u.fine.value=(1-smooth(speed,2,14))*(1-smooth(d.height,7,48))
  this.grains.visible=u.fine.value>.001
  if(!this.grains.visible||!changed&&dt===0)return
  const {position,crystal}=this.grains.geometry.attributes
  const wrap=(v:number)=>v-152*Math.round(v/152)
  const a=this.seeds
  for(let i=0,k=0;k<a.length;i++,k+=5){
   const b=travel*(.86+.25*a[k+4])
   const age=b/59+a[k+3]-Math.floor(b/59+a[k+3])
   const x=wrap(152*a[k]+.95*b-offset.x)
   const z=wrap(152*a[k+1]+.31*b-offset.y+Math.sin(b*.22+12*a[k+2])*.63)
   const h=.28+(1.46+6.32*a[k+2]**2)*Math.sin(Math.PI*age)+.27*Math.sin(b*.63)
   const weight=smooth(age,0,.17)*(1-smooth(age,.63,1))*(1-smooth(Math.hypot(x,z),58,75))
   position.setXYZ(i,x,height(x,z)+h,z)
   crystal.setXYZ(i,TAU*a[k+3],a[k+2],weight)
  }
  position.needsUpdate=crystal.needsUpdate=true
 }
}
