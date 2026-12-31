import * as T from 'three'
import {v,cross,seeded,TAU} from '../../sim/math'

const vertex=`
attribute vec3 outflow;
attribute vec4 phase;
uniform float time;
uniform float pixelScale;
varying vec3 tint;
varying float flux;
void main(){
 float u=fract(phase.x+time*phase.y);
 vec3 p=position+outflow*(u*(.89+.11*u));
 p.x+=.097*u*u;
 float f=phase.z;
 vec4 eye=modelViewMatrix*vec4(p,1.);
 gl_Position=projectionMatrix*eye;
 gl_PointSize=clamp(phase.z*pixelScale/max(.01,-eye.z),1.,178.);
 tint=mix(vec3(.71,.84,1.),vec3(1.,.89,.78),phase.w);
 float dust=.016+.017*smoothstep(.04,.31,u);
 flux=(1.-u)*smoothstep(0.,.036,u)*(f>6.?dust:.146);
}`
const fragment=`
varying vec3 tint;
varying float flux;
void main(){
 vec2 d=gl_PointCoord*2.-1.;
 gl_FragColor=vec4(tint,flux*exp(-dot(d,d)*6.2));
}`

export function cometJets(surface:T.BufferGeometry){
 const rand=seeded(9163)
 const vertices=surface.getAttribute('position'),normals=surface.getAttribute('normal')
 const pos:number[]=[],velocity:number[]=[],phases:number[]=[]
 const vents=[
  {p:v(.38,.256,.14),dir:v(-.32,1.39,.27)},
  {p:v(.436,.317,-.14),dir:v(.18,1.45,.31)},
  {p:v(-.92,1.32,-.21),dir:v(-1.04,1.31,.04)},
  {p:v(1.37,1.24,.15),dir:v(.64,1.16,.14)},
  {p:v(1.72,.92,.19),dir:v(1.07,1.1,.12)},
  {p:v(-1.61,.91,.32),dir:v(-1.57,.79,.41)},
  {p:v(.12,.79,-.67),dir:v(-1.21,.89,-.52)}
 ]
 for(const [i,{dir,p}] of vents.entries()){
  // Snap each indicative source to an exposed face of the SPC model.
  // A nominal vent coordinate alone can float above the irregular neck.
  dir.normalize()
  let best=Infinity,index=0
  const sample=v(),normal=v()
  for(let j=0;j<vertices.count;j++){
   sample.fromBufferAttribute(vertices,j)
   const d=sample.distanceToSquared(p)
   if(d>=best)continue
   normal.fromBufferAttribute(normals,j)
   const score=d+.18*Math.max(0,.35-dir.dot(normal))
   if(score<best){best=score;index=j}
  }
  p.fromBufferAttribute(vertices,index)
  dir.lerp(normal.fromBufferAttribute(normals,index),.19).normalize()
  const a=cross(dir,v(0,0,1)).normalize(),b=cross(a,dir).normalize()
  const origin=v(),move=v()
  for(let j=0;j<(i<2?4600:1450);j++){
   const k=rand()*TAU
   const mist=rand()<.91
   const width=.021+rand()**1.48*.31
   origin.copy(p).addScaledVector(dir,-.012).addScaledVector(a,.096*(rand()-.5)).addScaledVector(b,.092*(rand()-.5))
   move.copy(dir).addScaledVector(a,width*Math.cos(k)).addScaledVector(b,width*Math.sin(k))
   move.multiplyScalar(2.36+1.6*rand())
   pos.push(origin.x,origin.y,origin.z)
   velocity.push(move.x,move.y,move.z)
   phases.push(rand(),.21+.53*rand(),mist?11+rand()*19:1.55+rand()**3*3.1,mist?.25*rand():rand())
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('outflow',new T.Float32BufferAttribute(velocity,3))
 geo.setAttribute('phase',new T.Float32BufferAttribute(phases,4))
 const mat=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
  uniforms:{time:{value:0},pixelScale:{value:1}},transparent:true,blending:T.AdditiveBlending,depthWrite:false})
 const points=new T.Points(geo,mat)
 points.frustumCulled=false
 // Each dust parcel has a physical size, so a change in resolution or
 // field of view must affect particle and nucleus equally.
 points.onBeforeRender=(renderer,_scene,camera)=>{
  mat.uniforms.pixelScale.value=renderer.domElement.height*camera.projectionMatrix.elements[5]*.0048
 }
 return points
}
