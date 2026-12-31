import * as T from 'three'
import type {LaunchPhysics} from './physics'
import {ParcelEmitter,type LaunchRecorder} from './recorder'
import {turbulence} from './stack-skin'

// Leave the cold portion of the exhaust behind in *rotating* coastal
// coordinates. Integration supplies positions even when a rendered frame
// spans several seconds. The particle density is an artistic approximation
// to the water plume, strongest in the moist marine boundary layer.
const capacity=2048
const vertex=`
attribute vec4 parcel;
uniform float time;
varying vec3 seed;
varying float fog;
void main(){
 float age=time-parcel.w;
 float h=parcel.y;
 float cold=smoothstep(2100.,7800.,h)*(1.-smoothstep(9600.,17400.,h));
 float life=mix(13.,37.,cold);
 float root=sqrt(max(0.,age));
 float size=(15.+26.*smoothstep(0.,23000.,h))*(1.+.88*root);
 vec3 at=parcel.xyz;
 float rnd=fract(float(gl_InstanceID)*.618034);
 float wave=sin(parcel.w*6.41)+.55*cos(parcel.w*15.3);
 vec2 breeze=vec2(2.7+.00037*h,1.9*sin(h*.00092));
 at.xz+=age*breeze;
 at.y+=1.2*age;
 at.xz+=(.085*size)*vec2(wave,cos(parcel.w*8.46));
 vec4 center=modelViewMatrix*vec4(at,1.);
 vec2 uv=position.xy;
 vec2 p=uv*size;
 float ang=rnd*6.283185+root*.26;
 center.xy+=mat2(cos(ang),sin(ang),-sin(ang),cos(ang))*p;
 fog=(.23+.46*cold)*smoothstep(12.,82.,h)*(1.-smoothstep(12500.,28200.,h));
 fog*=smoothstep(.0,.28,age)*(1.-smoothstep(life*.22,life,age));
 fog*=smoothstep(size*.67,size*1.65,-center.z);
 seed=vec3(uv,rnd+age*.0013);
 gl_Position=projectionMatrix*center;
}`
const fragment=`
uniform sampler2D field;
uniform vec3 tint;
varying vec3 seed;
varying float fog;
void main(){
 if(fog<.002)discard;
 vec2 p=seed.xy;
 vec4 weather=texture2D(field,p*.105+seed.z*vec2(3.2,1.47));
 float n=dot(weather,vec4(.48,.27,.15,.1))-.5;
 float cloud=1.-smoothstep(.012,.9,dot(p,p)+.78*n);
 vec3 color=tint*(1.+.32*n+.19*p.y);
 gl_FragColor=vec4(color,cloud*fog*clamp(.65+n*1.46,0.,1.));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
export class ExhaustTrail{
 private g=new T.InstancedBufferGeometry()
 private buffer=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage)
 private tex=turbulence()
 private material=new T.ShaderMaterial({uniforms:{time:{value:0},tint:{value:new T.Color()},field:{value:this.tex}},
  transparent:true,depthWrite:false,vertexShader:vertex,fragmentShader:fragment})
 readonly mesh=new T.Mesh(this.g,this.material)
 private emitter=new ParcelEmitter()
 private write=0
 private dirty=false
 private source?:LaunchPhysics
 constructor(){
  this.g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
  this.g.setIndex([0,1,2,2,1,3])
  this.g.setAttribute('parcel',this.buffer)
  this.g.instanceCount=0
  this.mesh.frustumCulled=false;this.mesh.visible=false
  this.mesh.name='Condensing exhaust';this.mesh.renderOrder=2
 }
 private append=(time:number,east:number,height:number,south:number)=>{
  this.buffer.setXYZW(this.write,east,height,south,time)
  this.write=(this.write+1)%capacity
  this.g.instanceCount=Math.min(capacity,this.g.instanceCount+1)
  this.dirty=true
 }
 private record=(s:LaunchPhysics)=>this.emitter.record(s,this.append)
 restore(log:LaunchRecorder,index:number){
  this.write=this.g.instanceCount=0
  log.trail(index,this.append)
  log.seedEmitter(index,this.emitter)
 }
 bind(s:LaunchPhysics){
  if(this.source?.onTrail===this.record)this.source.onTrail=undefined
  this.source=s;s.onTrail=this.record
  this.write=this.g.instanceCount=0;this.emitter.reset()
  this.mesh.visible=false
 }
 update(s:LaunchPhysics,pad:T.Group,day:number,sunset:number){
  const u=this.material.uniforms
  u.time.value=s.time
  if(this.dirty){this.buffer.needsUpdate=true;this.dirty=false}
  this.mesh.visible=!!this.g.instanceCount&&s.alt<55000&&!s.separated
  this.mesh.position.copy(pad.position);this.mesh.quaternion.copy(pad.quaternion)
  u.tint.value.setRGB(.846,.871-.26*sunset,.916-.44*sunset).multiplyScalar(.065+.925*day)
 }
 dispose(){
  if(this.source?.onTrail===this.record)this.source.onTrail=undefined
  this.g.dispose();this.material.dispose();this.tex.dispose()
 }
}
