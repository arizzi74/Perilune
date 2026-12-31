import * as T from 'three'
import {seeded,v,TAU,cross} from '../../sim/math'
import {type CloudId} from './routes'

const vertex=`
uniform vec3 viewer;
uniform float angleScale;
uniform float aspect;
uniform mat3 lensFrame;
attribute vec4 lum;
varying vec3 tint;
void main(){
 vec3 toStar=position-viewer;
 vec3 place=toStar*lensFrame;
 float range=length(toStar);
 float rel=lum.a/max(.2,angleScale*.73*range);
 tint=lum.rgb*smoothstep(.04,.31,range)*min(1.34,.52+rel*.33);
 gl_PointSize=clamp(1.55+rel*3.,1.,45.);
 gl_Position=vec4(place.xy/vec2(aspect,1.),0.,-place.z*angleScale);
}`
const fragment=`
varying vec3 tint;
void main(){
 vec2 uv=gl_PointCoord*2.-1.;
 float r=dot(uv,uv);
 float flux=.23*exp(-r*4.6)+.76*exp(-r*40.);
 gl_FragColor=vec4(tint,flux);
}`

// Faint nearby stars and knots of plasma share the volumetric camera.
// Unlike a sky map, these tracers exhibit parallax on a change of position.
export function cloudKnots(id:CloudId,uniforms:Record<string,T.IUniform>){
 const random=seeded(id==='crab'?8832:id==='eagle'?44873:9484)
 const positions:number[]=[],colors:number[]=[]
 const p=v()
 function sphere(){
  const y=2*random()-1,a=random()*TAU,r=Math.sqrt(1-y*y)
  return p.set(r*Math.cos(a),r*Math.sin(a),y)
 }
 for(let i=0;i<(id==='orion'?2180:1230);i++){
  sphere().multiplyScalar(.17+random()**.59*2.08)
  const light=.42+random()**5*2.19,main=random()>.31
  positions.push(p.x,p.y,p.z)
  colors.push(light*(main?.79:1.04),light*(main?.91:.84),light*(main?1.14:.58),light*1.67)
 }
 if(id==='crab'){
  // A sparse web of cooling ejecta, concentrated near the outer shock.
  const along=v(),axis=v(0,0,1)
  for(let i=0;i<298;i++){
   const a=sphere().clone(),b=cross(a,axis).normalize().applyAxisAngle(a,random()*TAU)
   const c=cross(a,b)
   const span=.111+random()**1.8*.83,r=.794+random()*.27
   const first=random()*TAU,seed=random()*TAU
   const count=Math.floor(span*550),oxygen=random()<.19
   for(let j=0;j<count;j++){
    const t=j/count,w=t*span
    const lobe=first+w*11.4
    const waviness=.071*Math.sin(lobe)+.024*Math.sin(w*39.+seed)+.008*Math.sin(w*92.14+first)+.003*Math.cos(w*231.+seed)
    along.copy(a).multiplyScalar(Math.cos(w)).addScaledVector(b,Math.sin(w)).addScaledVector(c,waviness)
    along.normalize().multiplyScalar(r+.04*Math.cos(lobe*.78+seed)+.004*random())
    along.y*=.82;along.z*=.87;along.applyAxisAngle(axis,.57)
    const power=.91*(.12+random()**3)*Math.sin(Math.PI*t)*(.45+.44*Math.sin(w*34+seed))
    for(let k=0;k<2;k++){
     const drift=k?.006:.0011
     positions.push(along.x+(random()-.5)*drift,along.y+(random()-.5)*drift,along.z+(random()-.5)*drift)
     const f=k?power*.09:power
     colors.push(f*(oxygen?.32:1.03),f*(oxygen?.81:.38),f*(oxygen?1.04:.125),k?3.5:1.23)
    }
   }
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 geo.setAttribute('lum',new T.Float32BufferAttribute(colors,4))
 const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms,
  transparent:true,blending:T.AdditiveBlending,depthWrite:false,depthTest:false})
 const points=new T.Points(geo,material)
 points.frustumCulled=false
 return points
}
