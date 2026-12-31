import * as T from 'three'
import {clamp,seeded,smooth} from '../../sim/math'
import {radial} from './stack-hardware'
import type {StackFrame} from './contract'

// Small puffs start at the fill and vent ports. The first stretch of
// each stream is driven by pressure, then the cold gas spills downward.
// Age is derived from launch time so pause and replay remain deterministic.
const ventVertex=`
 uniform float clock,lift,steam;
 varying vec2 q,offset;
 varying vec3 colour;
 varying float opacity;
 void main(){
  vec3 start=instanceMatrix[3].xyz;
  vec4 path=vec4(normalize(start.xy),instanceMatrix[0].xy);
  vec4 phase=vec4(instanceMatrix[0].z,instanceMatrix[1].xyz);
  vec4 turb=vec4(instanceMatrix[2].xyz,fract(phase.z*11.));
  float t=fract(clock*phase.x+phase.y);
  float age=t*t;
  float speed=path.z;
  float reach=(1.-exp(-3.3*t))*speed*1.275;
  vec3 pos=start;
  pos.xy+=path.xy*reach+vec2(.73,-.84)*age*speed;
  pos.xy+=vec2(turb.x*sin(8.*t+phase.y),turb.y*cos(9.*t+phase.z))*(.32*t+1.6*age);
  pos.z+=t*phase.w+age*(speed*(2.46+lift*6.)+turb.z*3.);
  vec4 center=modelViewMatrix*vec4(pos,1.);
  float radius=path.w*(.19+speed*(.38*t+.884*age))*(1.+lift*age*1.14);
  float fade=smoothstep(radius*.64,radius*2.7,-center.z);
  q=position.xy*2.;
  center.xy+=q*radius;
  opacity=steam*fade*(1.-smoothstep(.24,1.,t))*smoothstep(0.,.09,t);
  colour=mix(vec3(.32,.43,.58),vec3(.99,1.,1.),.54+.32*turb.w);
  offset=phase.yz+turb.xy*t*.1;
  gl_Position=projectionMatrix*center;
 }`
const ventFragment=`
 uniform sampler2D field;
 uniform float daylight,fire;
 varying vec2 q,offset;
 varying vec3 colour;
 varying float opacity;
 void main(){
  vec4 cell=texture2D(field,q*.176+offset);
  float n=dot(cell,vec4(.42,.27,.19,.12))-.5;
  float fog=1.-smoothstep(.0,.91,dot(q,q)+.53*n);
  fog*=clamp(.65+n*1.6,.0,1.);
  vec3 tint=colour*(daylight+.088+fire*vec3(1.,.51,.27))*(1.04+.22*cell.w+.22*q.y);
  gl_FragColor=vec4(tint,opacity*fog*.58);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`

function vents(group:T.Group,field:T.Texture,mobile:boolean,upper:boolean){
 const u={clock:{value:0},lift:{value:0},steam:{value:0},field:{value:field},daylight:{value:1},fire:{value:0}}
 const cloud=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,vertexShader:ventVertex,fragmentShader:ventFragment})
 const outlets=upper?[[.827,23.72,3.54],[-.377,3.8,2.44],[2.412,21.5,2.968]]:
  [[-.008,-28.8,4.87],[Math.PI-.266,-6.62,5.31],[-.008,-6.62,3.886],[Math.PI-.266,29.75,6.17]]
 const count=mobile?18:32
 const gas=new T.InstancedMesh(new T.PlaneGeometry(),cloud,outlets.length*count)
 gas.name='Propellant conditioning';gas.frustumCulled=false;gas.renderOrder=5
 const random=seeded(upper?212:341)
 const m=new T.Matrix4()
 for(const [j,[a,z,strength]] of outlets.entries()){
  const [x,y]=radial(a,4.63,z)
  for(let i=0;i<count;i++){
   // Per-puff velocity and eddy coefficients share the instance buffer.
   m.set(strength*(.76+random()*.39),i/count+random()*.02,random()*2-1,x,
         .776+random()*.591,random(),random()*2-1,y,
         .22+random()*.103,random()-.29,random()-.5,z,
         0,0,0,1)
   gas.setMatrixAt(j*count+i,m)
  }
 }
 gas.visible=false;gas.count=0
 group.add(gas)
 return (time:number,day:number,fire:number,now=time)=>{
  gas.visible=time<5.7
  gas.count=gas.visible?count*outlets.length:0
  if(!gas.visible)return
  u.clock.value=now;u.lift.value=smooth(time,-.4,6)
  u.steam.value=(1-smooth(time,-1.12,5.7))*(mobile?1.34:1)
  u.daylight.value=day;u.fire.value=upper?0:.19*fire
 }
}

// Ignition fills the shielded plenum and drives a radial expansion
// through the ring. After release the fan collapses as the gap opens.
const deflectVertex=`
 uniform float clock,rush,age;
 varying vec2 q;
 varying float w,layer;
 void main(){
  float a=uv.x*6.2831853,r=uv.y;
  vec2 dir=vec2(sin(a),cos(a));
  float split=float(gl_InstanceID)-1.;
  float t=r*r;
  float scatter=sin(11.*a+clock*.82)*.032+cos(6.*a-.34)*.074;
  float roll=sin(5.*a-9.*t+clock*3.86)*.56+sin(a*16.+t*9.-clock*4.)*.31;
  float span=(16.+rush*20.+age*15.)*(1.+scatter);
  float radius=3.63+t*span;
  float depth=.42+(.16+age*.07)*t*span;
  vec3 p=vec3(dir*radius,-34.54+(split+roll*t)*depth+t*t*span*.142);
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mv;
  q=vec2(uv.x,t);
  layer=split;
  w=smoothstep(.22,2.7,-mv.z);
 }`
const deflectFragment=`
 uniform sampler2D field;
 uniform float clock,rush;
 varying vec2 q;
 varying float w,layer;
 void main(){
  float x=q.x,t=q.y;
  vec4 eddy=texture2D(field,vec2(x*3.,t*.38-clock*.38));
  float n=dot(eddy,vec4(.44,.34,.15,.07))-.5;
  float strake=pow(max(0.,sin(x*452.38934+3.46*n*t)),2.);
  float scallop=.825+.175*cos(37.699*x);
  float rim=exp(-19.*t);
  float intensity=clamp(.83+n*1.31+strake*.24,0.,1.4);
  float gaseous=pow(1.-t,2.43)*intensity*scallop;
  float core=(.39+.29*rim)*exp(-9.*t);
  float alpha=rush*w*(core+gaseous*.345)*(1.-.27*abs(layer));
  vec3 tint=mix(vec3(.87,.487,.397),vec3(1.,.84,.64),rim+.23*gaseous);
  tint=mix(tint,vec3(.29,.44,.84),smoothstep(.09,.84,t));
  gl_FragColor=vec4(tint,alpha);
 }`
function deflector(parent:T.Group,field:T.Texture,mobile:boolean){
 const u={clock:{value:0},rush:{value:0},age:{value:0},field:{value:field}}
 const material=new T.ShaderMaterial({uniforms:u,vertexShader:deflectVertex,fragmentShader:deflectFragment,
  blending:T.AdditiveBlending,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false})
 material.forceSinglePass=true
 const plume=new T.InstancedMesh(new T.PlaneGeometry(1,1,mobile?64:96,12),material,3)
 plume.name='Hot staging • shield deflection';plume.frustumCulled=false;plume.renderOrder=5
 const metal=new T.MeshBasicMaterial({color:0xffe1ad,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})
 const glow=new T.Mesh(new T.CylinderGeometry(4.215,4.215,1.63,64,1,true).rotateX(Math.PI*.5),metal)
 glow.position.z=-34.52;glow.renderOrder=4
 plume.visible=glow.visible=false
 parent.add(plume,glow)
 return (f:StackFrame,gap:number)=>{
  const released=f.separated&&Number.isFinite(f.separationTime)
  const age=released?smooth(f.time-f.separationTime,0,2.88):0
  const fire=Math.sqrt(clamp(f.throttle))*(1-smooth(gap,3.5,31))*(1-age)
  plume.visible=glow.visible=fire>.0001
  if(!plume.visible)return
  u.clock.value=f.time;u.rush.value=fire;u.age.value=age
  metal.opacity=fire
 }
}

// Transonic condensation collars form in a local pressure drop in moist
// air (NASA/TM–2011–216455). Assume a humid ascent. The Mach and dynamic
// pressure windows here are artistic, not predictions of relative humidity.
function collar(group:T.Group,field:T.Texture,mobile:boolean){
 const u={clock:{value:0},field:{value:field},intensity:{value:0},day:{value:0},mach:{value:1}}
 const mat=new T.ShaderMaterial({uniforms:u,transparent:true,side:T.DoubleSide,depthWrite:false,
  vertexShader:`
   uniform float intensity,clock,mach;
   varying vec2 q;
   varying float opacity;
   void main(){
    float a=uv.x*6.2831853,t=uv.y;
    float layer=float(gl_InstanceID%3)*.5;
    float aft=float(gl_InstanceID/3);
    vec2 dir=vec2(sin(a),cos(a));
    float billow=.083*sin(a*7.+clock*2.7)+.043*sin(a*21.-clock*4.85+t*8.);
    float shock=1.+.133*cos(2.*a)+billow;
    float radius=4.2+t*(9.+aft*7.)*(.56+.44*intensity)*shock;
    float z=mix(-14.,19.,aft)+(mach-1.)*19.+t*(8.+aft*3.)+t*t*3.+layer*2.91+billow*t*6.;
    vec4 mv=modelViewMatrix*vec4(dir*radius,z,1.);
    q=uv;
    // Inside the shell, keep the near face soft enough to avoid sharp
    // polygon outlines across the hull camera.
    opacity=intensity*smoothstep(3.,22.,-mv.z)*(.53+.33*aft);
    gl_Position=projectionMatrix*mv;
   }`,
  fragmentShader:`
   uniform sampler2D field;
   uniform float clock,day;
   varying vec2 q;
   varying float opacity;
   void main(){
    vec4 cloud=texture2D(field,vec2(q.x*4.,q.y*.63-clock*.29));
    float t=q.y;
    float n=dot(cloud,vec4(.42,.26,.18,.14))-.5;
    float x=clamp(.65+n*1.67,.0,1.);
    float a=opacity*x*(1.-smoothstep(.19,.97,t-n*.36))*smoothstep(.0,.22,t);
    vec3 c=vec3(.86,.926,1.)*(.078+day*(.94+.28*cloud.w));
    gl_FragColor=vec4(c,a*.49);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`})
 mat.forceSinglePass=true
 const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1,mobile?48:80,9),mat,6)
 mesh.name='Transonic condensation';mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=5
 group.add(mesh)
 return (f:StackFrame,day:number)=>{
  const strength=smooth(f.mach,.865,.991)*(1-smooth(f.mach,1.015,1.185))*smooth(f.dynamicPressure,14000,26500)
  mesh.visible=strength>.001
  if(!mesh.visible)return
  u.intensity.value=strength;u.clock.value=f.time;u.day.value=day;u.mach.value=f.mach
 }
}

export function efflux(ship:T.Group,booster:T.Group,field:T.Texture,mobile:boolean){
 const gas=vents(ship,field,mobile,true),fog=vents(booster,field,mobile,false)
 const ring=deflector(booster,field,mobile),shock=collar(ship,field,mobile)
 const normal=new T.Vector3()
 return (f:StackFrame,gap:number)=>{
  const daylight=smooth(normal.set(0,0,-1).applyQuaternion(ship.quaternion).dot(f.sun),-.09,.36)
  gas(f.time,daylight,f.boosterThrottle,f.ambientTime);fog(f.time,daylight,f.boosterThrottle,f.ambientTime)
  ring(f,gap);shock(f,daylight)
 }
}
