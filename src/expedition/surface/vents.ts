import * as T from 'three'
import {seeded} from '../../sim/math'
import type {Jet} from './batch'
import type {Lighting} from './material'

export function sprites(){
 const geometry=new T.InstancedBufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
 geometry.setIndex([0,1,2,0,2,3])
 return geometry
}

// The visible ice plume thins as the jet expands. Fast vapour and
// small grains leave the local scene before reaching their apex.
// Low-speed ejecta and Io's fire fountains instead follow full arcs.
const vertex=`
 attribute vec4 outlet;
 attribute vec4 phase;
 attribute vec4 plume;
 uniform float grTime,grDay,grFade,accel;
 uniform vec4 grWeather;
 uniform bool icy;
 varying vec2 uvIce;
 varying vec4 emission;
 varying float mist;
 varying vec2 eddy;
 void main(){
  float v=phase.x;
  eddy=phase.yz;
  float fraction=phase.y;
  float surge=.42+grWeather.w*.83;
  float cycle=.86+.14*sin(grTime*.86+plume.w);
  float limit=plume.x*surge;
  float a=6.283185*phase.z;
  vec2 heading=vec2(cos(a),sin(a));
  vec3 start=outlet.xyz;
  start.xz+=outlet.w*heading*(.2+.67*phase.y);
  float h0=limit*(.31+.82*v);
  mist=phase.w;
  float speed=icy?(mist>.5?63.+193.*v:5.+28.*v):sqrt(2.*accel*h0);
  float duration=icy?min(1.95*speed/accel,limit/max(1.,speed)):2.*speed/accel;
  float age=fract(grTime/max(.14,duration)+plume.z);
  float t=duration*age;
  float band=fraction*fraction;
  float d=t*speed*plume.y*(icy?.15+.83*band:.11+.43*band);
  float h=(speed*t-.5*accel*t*t)*cycle;
  vec3 p=start;
  p.y+=h;
  p.xz+=d*heading;
  if(icy)p.xz+=h*vec2(sin(plume.w),cos(plume.w))*.061;
  vec4 cam=modelViewMatrix*vec4(p,1.);
  float s=outlet.w*(icy?.038:.041)+.0023*h;
  float alpha=grFade*smoothstep(.0,.046,age)*(1.-smoothstep(.59,1.,age));
  vec3 c;
  if(icy){
   c=mix(vec3(.47,.67,.91),vec3(.88,.96,1.),v)*(.37+.85*grDay);
   if(mist>.5){
    s=outlet.w*(.51+v*.63)+.093*h;
    alpha*=.123*(.5+.73*grWeather.w)*(1.-.53*age);
   }else{
    s=.019+outlet.w*.047+.00086*h;
    alpha*=.36+.44*grWeather.w;
   }
  }else{
   float heat=(1.-age)*.87+.28*v;
   c=mix(vec3(.58,.062,.007),vec3(1.,.28,.021),smoothstep(.05,.71,heat));
   c=mix(c,vec3(1.,.89,.35),smoothstep(.73,1.14,heat));
   if(mist>.5){
    s=outlet.w*.78+.089*h;
    alpha*=.068*(1.-age);
   }
   alpha*=grWeather.w;
  }
  float radius=max(s,-cam.z*.00098);
  alpha*=min(1.,s/radius);
  vec2 corner=position.xy;
  vec3 velocity=mat3(modelViewMatrix)*vec3(heading.x*speed*plume.y*band,speed-accel*t,heading.y*speed*plume.y*band);
  float extent=length(velocity.xy);
  vec2 axis=extent>.00001?velocity.xy/extent:vec2(0.,1.);
  // A diffuse parcel spans a continuous part of the jet. Project its
  // velocity into the image and conserve light as that streak lengthens.
  float lengthening=1.+min(2.7,(icy?.009:.024)*extent/radius);
  if(mist>.5){
   lengthening=1.+(icy?1.64+2.6*fraction:.61+v)*extent/max(.01,length(velocity));
   alpha/=lengthening;
  }
  cam.xy+=corner.y*radius*lengthening*axis+corner.x*radius*vec2(axis.y,-axis.x);
  emission=vec4(c,alpha);
  uvIce=corner;
  gl_Position=projectionMatrix*cam;
 }`
const fragment=`
 varying vec2 uvIce;
 varying vec4 emission;
 varying float mist;
 varying vec2 eddy;
 uniform sampler2D grNoise;
 void main(){
  float d=dot(uvIce,uvIce);
  if(d>=1.)discard;
  float density=1.-d;
  if(mist>.5){
   vec2 cells=texture2D(grNoise,eddy+uvIce*vec2(.014,.029)).rg;
   density*=density*(.51+.65*cells.x+.31*cells.y);
  }
  gl_FragColor=vec4(emission.rgb,emission.a*density);
 }`

export function vents(u:Lighting,jets:Jet[],icy:boolean,gravity:number,small:boolean){
 const g=sprites(),source:number[]=[],plume:number[]=[],phase:number[]=[]
 const rand=seeded(31783)
 for(const [j,v] of jets.entries()){
  const close=v.width<5
  const n=Math.floor((close?440:174)*(small?.58:1))
  for(let i=0;i<n;i++){
   source.push(v.x,v.y,v.z,v.width)
   phase.push(rand(),rand(),rand(),+(i%5<2))
   plume.push(v.altitude,v.fan,rand(),j*2.11+.28)
  }
 }
 for(const [name,data] of Object.entries({outlet:source,plume,phase})){
  g.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(data),4))
 }
 g.instanceCount=source.length/4
 const m=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
  uniforms:{...u,icy:{value:icy},accel:{value:gravity}},transparent:true,depthWrite:false,
  blending:icy?T.NormalBlending:T.AdditiveBlending})
 const mesh=new T.Mesh(g,m)
 mesh.name=icy?'Ice grains and vapour':'Basalt fire fountains'
 mesh.renderOrder=-3;mesh.frustumCulled=false
 return mesh
}

// Buoyant ash and steam accompany the ballistically moving incandescent
// ejecta on Earth. A moving, expanding cross-section leans with the wind.
// https://science.nasa.gov/earth/earth-observatory/mount-etna-erupts-87097/
export function ash(u:Lighting,jets:Jet[],small:boolean){
 const g=sprites(),source:number[]=[],seed:number[]=[]
 const rand=seeded(2817)
 for(const j of jets){
  const n=small?46:81
  for(let i=0;i<n;i++){
   source.push(j.x,j.y,j.z,j.width)
   seed.push(i/n,rand(),rand(),rand())
  }
 }
 g.setAttribute('vent',new T.InstancedBufferAttribute(new Float32Array(source),4))
 g.setAttribute('seed',new T.InstancedBufferAttribute(new Float32Array(seed),4))
 g.instanceCount=seed.length/4
 const vertexShader=`
  attribute vec4 vent,seed;
  uniform float grTime,grWind,grFade;
  varying vec2 local,puff;
  varying float age,strength;
  void main(){
   float h=vent.w<2.?12.:vent.w<12.?65.:507.;
   float t=grTime*(.27+.11*seed.z);
   age=fract(seed.x+t/(1.+sqrt(h)*.73));
   float width=vent.w*(.76+seed.w*.61)+h*.17*pow(age,.79);
   float lift=h*age*(.91+.18*seed.y);
   vec3 p=vent.xyz;
   p.x+=width*(seed.z-.5)*1.21+lift*age*(.44+grWind*.64);
   p.z+=width*(seed.y-.5)*1.4-lift*age*.31;
   p.y+=lift;
   local=position.xy;
   puff=local*2.7+seed.zw*32.-vec2(.0,.32*grTime);
   strength=grFade*smoothstep(.03,.24,age)*(1.-smoothstep(.42,.91,age));
   vec4 cam=modelViewMatrix*vec4(p,1.);
   cam.xy+=local*width*vec2(1.35,1.05);
   gl_Position=projectionMatrix*cam;
  }`
 const fragmentShader=`
  uniform sampler2D grNoise;
  uniform float grDay;
  varying vec2 local,puff;
  varying float age,strength;
  void main(){
   vec3 n=texture2D(grNoise,puff/256.).rgb;
   float f=texture2D(grNoise,(puff*3.93+n.xy)/256.).r;
   float ash=.49*n.x+.34*n.y+.17*f;
   float d=length(local)-.62*(ash-.5);
   float opacity=(1.-smoothstep(.071,1.,d))*strength;
   if(opacity<.003)discard;
   vec3 c=mix(vec3(.104,.105,.115),vec3(.436,.418,.407),age+.44*(ash-.5));
   c*=.47+.53*grDay;
   c+=vec3(.46,.101,.017)*(1.-smoothstep(.03,.39,age));
   gl_FragColor=vec4(c,opacity*(.13+.14*ash));
  }`
 const mesh=new T.Mesh(g,new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:u,transparent:true,depthWrite:false}))
 mesh.frustumCulled=false;mesh.renderOrder=-4;mesh.name='Volcanic ash'
 return mesh
}
