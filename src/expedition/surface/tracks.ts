import * as T from 'three'
import {clamp,mix,smooth,v,type V} from '../../sim/math'
import type {RideMotion} from './mobility'
import type {Surface} from '../../view/surface'
import {BowSpray} from './spray'

type Trace={x:number,z:number,angle:number,d:number,t:number,velocity:number}
const capacity=120
const vertex=`
 attribute vec4 marks;
 varying vec4 imprint;
 void main(){
  imprint=marks;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`
const fragment=`
 varying vec4 imprint;
 uniform bool sea;
 uniform bool methane;
 uniform float clock;
 float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
 }
 float noise(vec2 p){
  vec2 i=floor(p),u=fract(p);
  u=u*u*(3.-2.*u);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);
 }
 void main(){
  float x=imprint.x,z=imprint.y;
  float edge=1.-smoothstep(.72,1.,abs(x));
  float alpha=imprint.z;
  if(sea){
   vec2 p=vec2(2.4*x,1.9*z-clock*.84);
   float curls=noise(p+vec2(0.,noise(p*.49)));
   float foam=.49*curls+.29*noise(p*5.7)+.22*noise(p*18.);
   float peak=smoothstep(.22,.72,foam);
   float foamEdge=.45+.55*sin(6.7*x-1.6*clock+13.*curls);
   alpha*=edge*peak*(.36+.84*foamEdge);
   gl_FragColor=vec4(methane?vec3(.94,.71,.42):vec3(.895,.97,1.),alpha);
  }else if(imprint.w>.5){
   // Raised horizontal bars leave darker grooves in fine soil. A narrow
   // ridge around the edge catches light from the displaced material.
   float grit=noise(vec2(12.*x,28.*z))-.5;
   float arch=1.-smoothstep(.0,.32,abs(z+.18));
   vec2 sole=abs(vec2(x,2.*z))-vec2(.445+.05*z-.105*arch,1.37);
   float shape=length(max(sole,vec2(0.)))+min(max(sole.x,sole.y),0.)
    -.31-.064*smoothstep(.5,.8,z)+.071*grit;
   float bar=smoothstep(.096,.23,abs(fract(z*4.54+.022*grit)-.5));
   bar=mix(bar,.59,smoothstep(.51,1.32,fwidth(z)*4.54));
   float dust=1.-smoothstep(-.05,.08,shape);
   float rim=1.-smoothstep(.0,.17,abs(shape));
   alpha=exp(-max(0.,clock-imprint.z))*(.27+.33*bar+.165*rim+.17*grit)*max(dust,rim*.67);
   gl_FragColor=vec4(mix(vec3(.041,.032,.025),vec3(.74,.67,.59),rim*.71),alpha);
  }else{
   float tread=z/.117+abs(x)*.39;
   float wear=(.5+.5*cos(tread*6.283))*(1.-smoothstep(.36,1.,fwidth(tread)));
   float groove=1.-smoothstep(.65,.94,abs(x));
   float grit=noise(vec2(7.*x,23.*z));
   alpha=.67*exp(-max(0.,clock-imprint.z))*edge*(.16+.42*wear+.21*grit+.18*groove);
   gl_FragColor=vec4(.039,.032,.029,alpha);
  }
 }`

// Keep short, distance-spaced strips behind the propellers.
// The wake drifts outwards from the actual turns previously made, with its
// height resampled from the moving water each frame.
export class Wake{
 readonly mesh:T.Mesh
 private readonly spray:BowSpray
 private readonly points:Trace[]=[]
 private readonly position=new T.BufferAttribute(new Float32Array(4*capacity*3),3)
 private readonly marks=new T.BufferAttribute(new Float32Array(4*capacity*4),4)
 private readonly clock={value:0}
 constructor(state:RideMotion){
  const g=new T.BufferGeometry(),indices:number[]=[]
  for(let i=1;i<capacity;i++)for(let lane=0;lane<2;lane++){
   const j=4*i+lane*2
   indices.push(j-4,j-3,j,j-3,j+1,j)
  }
  g.setIndex(indices);g.setDrawRange(0,0)
  g.setAttribute('position',this.position.setUsage(T.DynamicDrawUsage))
  g.setAttribute('marks',this.marks.setUsage(T.DynamicDrawUsage))
  const m=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
   transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,
   polygonOffsetUnits:-1,forceSinglePass:true,
   uniforms:{clock:this.clock,sea:{value:true},methane:{value:state.site.terrain.body==='titan'}}})
  this.mesh=new T.Mesh(g,m)
  this.mesh.frustumCulled=false
  this.mesh.renderOrder=-2
  this.mesh.name='Twin wakes'
  this.spray=new BowSpray(state)
  this.mesh.add(this.spray.points)
  this.update(state)
 }
 reset(){this.points.length=0}
 update(state:RideMotion){
  const {p,travel,heading,speed,elapsed,site}=state
  this.spray.update(state)
  const {terrain}=site
  const path=this.points
  const last=path.at(-1),d=travel-(last?.d??0)
  if(!last||Math.abs(d)>.31){
   if(path.length===capacity)path.shift()
   path.push({x:p.x,z:p.z,angle:heading,d:travel,t:elapsed,velocity:speed})
  }
  this.clock.value=elapsed
  const n=path.length
  for(let j=0;j<n;j++){
   const sample=path[j],age=elapsed-sample.t
   const c=Math.cos(sample.angle),s=Math.sin(sample.angle)
   const velocity=Math.abs(sample.velocity)
   const strength=smooth(velocity,.1,3.8)
   const behind=sample.velocity<0?-2.67:2.05
   const spread=Math.min(3.8,age*(.73+.119*velocity))
   const width=.58+spread*.71
   const erase=1-smooth(age,1.05,5.75)
   const alpha=strength*erase*clamp(j/4)
   for(let i=0;i<4;i++){
    const u=i%2?1:-1
    const lane=i<2?-1:1
    const offset=lane*(1.14+spread+u*width)
    const x=sample.x+c*offset+s*behind,z=sample.z-s*offset+c*behind
    const y=terrain.surfaceHeight(x,z)+.055
    const visible=terrain.liquidAt(x,z)
    this.position.setXYZ(j*4+i,x,y,z)
    this.marks.setXYZW(j*4+i,u,sample.d,visible?alpha:0,age)
   }
  }
  this.position.needsUpdate=this.marks.needsUpdate=true
  this.mesh.geometry.setDrawRange(0,Math.max(0,n-1)*12)
 }
}

// A bounded terrain-owned history survives dismounts and airlock visits.
// Only occupied sections of the ring buffer are drawn and only the newly
// written vertices are uploaded. Erosion integrates storm exposure, so
// footsteps on the Moon will stay until the landing patch is replaced.
type Ground=Pick<Surface,'observer'|'liquidAt'|'surfaceHeight'|'body'>
export class Imprints{
 readonly group=new T.Group()
 private erosion={value:0}
 private written=0
 private used=0
 private lastTime=0
 private lastFlight=-1
 private walking=false
 private foot=1
 private last=v()
 private tire?:Trace
 private position?:T.BufferAttribute
 private marks?:T.BufferAttribute
 private patch?:T.BufferGeometry
 constructor(private readonly g:Ground,private readonly size=4608){}
 get count(){return this.used}
 pause(hidden:boolean){
  this.tire=undefined
  this.walking=false
  this.group.visible=!hidden&&this.used>0
 }
 clear(){
  this.used=this.written=this.erosion.value=0
  this.lastTime=0;this.walking=false;this.tire=undefined
  this.patch?.setDrawRange(0,0)
  this.position?.clearUpdateRanges()
  this.marks?.clearUpdateRanges()
  this.group.visible=false
 }
 private allocate(){
  const geometry=this.patch=new T.BufferGeometry()
  const indices:number[]=[]
  const n=this.size*4
  for(let i=0;i<n;i+=4)indices.push(i,i+1,i+2,i+1,i+2,i+3)
  geometry.setIndex(indices)
  this.position=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage)
  this.marks=new T.BufferAttribute(new Float32Array(n*4),4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',this.position)
  geometry.setAttribute('marks',this.marks)
  const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
   uniforms:{clock:this.erosion,sea:{value:false},methane:{value:false}},
   transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
   polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
  const mesh=new T.Mesh(geometry,material)
  mesh.frustumCulled=false;mesh.renderOrder=-2;mesh.name='Tracks in the surface'
  this.group.add(mesh)
 }
 private vertex(i:number,x:number,z:number,u:number,w:number,foot:boolean){
  if(!this.position)this.allocate()
  const k=this.written*4+i
  this.position!.setXYZ(k,x,this.g.surfaceHeight(x,z)+.012,z)
  this.marks!.setXYZW(k,u,w,this.erosion.value,+foot)
 }
 private next(){
  this.position!.addUpdateRange(this.written*12,12)
  this.marks!.addUpdateRange(this.written*16,16)
  this.position!.needsUpdate=this.marks!.needsUpdate=true
  this.written=(this.written+1)%this.size
  this.used=Math.min(this.used+1,this.size)
  this.patch!.setDrawRange(0,this.used*6)
  this.group.visible=true
 }
 private step(p:V){
  if(!this.walking){this.walking=true;this.last.copy(p);return}
  let dx=p.x-this.last.x,dz=p.z-this.last.z,d=Math.hypot(dx,dz)
  if(d<.682)return
  if(d>3){this.last.copy(p);return}
  dx/=d;dz/=d
  while(d>=.682){
   this.last.x+=dx*.682;this.last.z+=dz*.682;d-=.682
   const x=this.last.x-dz*this.foot*.118,z=this.last.z+dx*this.foot*.118
   const toe=this.foot*.022
   this.foot*=-1
   for(let j=0;j<4;j++){
    const u=j%2?1:-1,w=j<2?-1:1
    const side=u*.1+w*toe
    this.vertex(j,x-dz*side+dx*w*.211,z+dx*side+dz*w*.211,u,w,true)
   }
   this.next()
  }
 }
 private tireStrip(a:Trace,b:Trace,offset:number){
  const axle=b.velocity<0?-1.26:1.32
  for(let i=0;i<4;i++){
   const k=i<2?a:b,c=Math.cos(k.angle),s=Math.sin(k.angle)
   const u=i%2?1:-1,t=offset+u*.216
   this.vertex(i,k.x+c*t+s*axle,k.z-s*t+c*axle,u,k.d,false)
  }
  this.next()
 }
 private tread(motion:RideMotion){
  const {p,travel:d,heading:angle,elapsed:t,speed:velocity}=motion
  const prev=this.tire
  if(!prev){this.tire={x:p.x,z:p.z,d,angle,t,velocity};return}
  const arc=Math.hypot(p.x-prev.x,p.z-prev.z)+Math.abs(angle-prev.angle)
  if(arc<.195)return
  if(arc>20){this.tire=undefined;return}
  const steps=Math.ceil(arc/.31)
  let a=prev
  for(let i=1;i<=steps;i++){
   const u=i/steps
   const b={x:mix(prev.x,p.x,u),z:mix(prev.z,p.z,u),d:mix(prev.d,d,u),angle:mix(prev.angle,angle,u),velocity,t}
   this.tireStrip(a,b,-1.04)
   this.tireStrip(a,b,1.04)
   a=b
  }
  this.tire=a
 }
 update(time:number,flight:number,grounded:boolean,rain:number,storm:number,driving?:RideMotion){
  if(this.lastFlight!==flight||this.lastTime>time)this.clear()
  const dt=this.lastTime?Math.max(0,time-this.lastTime):0
  this.lastTime=time;this.lastFlight=flight
  const {g}=this,p=g.observer
  this.erosion.value+=dt*(rain*.041+(g.body==='mars'?storm**2*.015:0))
  if(grounded&&driving?.kind==='rover')this.tread(driving)
  else this.tire=undefined
  if(!grounded||driving||!p||g.liquidAt(p.x,p.z)||Math.abs(p.y-g.surfaceHeight(p.x,p.z)-1.67)>.08){
   this.walking=false
   return
  }
  this.step(p)
 }
}
