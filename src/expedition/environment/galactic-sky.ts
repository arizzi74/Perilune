import * as T from 'three'
import {v} from '../../sim/math'
import {chartDirection,position} from '../galaxy/spatial'
import {apparentMagnitude,neighboringLights} from './galactic-neighbors'
import {smallDevice} from '../../view/assets'
import starFrag from '../../view/stars.frag?raw'
import density from '../galaxy/clouds.frag?raw'
import panorama from './galactic-light.frag?raw'

const quad=`varying vec2 coord;
void main(){
 coord=uv;
 gl_Position=vec4(position.xy,0.,1.);
}`

export function inertialToChart(){
 const x=chartDirection(v(1)),y=chartDirection(v(0,1)),z=chartDirection(v(0,0,1))
 return new T.Matrix3().set(x.x,y.x,z.x,x.y,y.y,z.y,x.z,y.z,z.z)
}

// Unlike the distant angular field, the nearest charted neighbors
// exhibit parallax as the camera moves across a planetary system.
const starVert=`
attribute vec3 tint;
attribute float mag;
uniform vec3 eyeLY;
uniform vec4 starOne;
uniform vec4 starTwo;
varying vec3 vColor;
varying float vPower;
bool blocked(vec3 ray,vec4 lamp){
 return dot(ray,lamp.xyz)>0.&&length(cross(ray,lamp.xyz))<lamp.w;
}
void main(){
 vec3 offset=position-eyeLY;
 vec3 ray=normalize(offset);
 if(blocked(ray,starOne)||blocked(ray,starTwo)){
  gl_Position=vec4(2.,2.,1.,1.);gl_PointSize=1.;vPower=0.;vColor=vec3(0.);return;
 }
 vec4 clip=projectionMatrix*viewMatrix*vec4(ray,0.);
 gl_Position=vec4(clip.xy,clip.w*.99,clip.w);
 float m=mag+1.0857362*log(max(1.e-10,dot(offset,offset)/dot(position,position)));
 float power=exp(-.51*(m-3.));
 gl_PointSize=clamp(2.4+3.1*pow(power,.48),1.8,16.);
 vColor=mix(tint,vec3(1.),.21);
 vPower=clamp(.19+.84*power,.068,1.98)*(1.-smoothstep(6.7,9.3,m));
}`

export function chartStars(address:number,uniforms:Record<string,T.IUniform>){
 const xyz:number[]=[],tint:number[]=[],mag:number[]=[]
 const color=new T.Color()
 for(const star of neighboringLights(address,smallDevice())){
  const {offset,luminosity}=star
  xyz.push(offset.x,offset.y,offset.z)
  color.set(star.color).convertLinearToSRGB()
  tint.push(color.r,color.g,color.b)
  mag.push(apparentMagnitude(luminosity,offset.length()))
 }
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 geometry.setAttribute('tint',new T.Float32BufferAttribute(tint,3))
 geometry.setAttribute('mag',new T.Float32BufferAttribute(mag,1))
 const mat=new T.ShaderMaterial({uniforms,vertexShader:starVert,fragmentShader:starFrag,
  transparent:true,blending:T.AdditiveBlending,depthWrite:false,depthTest:false})
 const points=new T.Points(geometry,mat)
 points.frustumCulled=false
 points.renderOrder=-90
 return points
}

const layer=(w:number,h:number)=>new T.WebGLRenderTarget(w,h,{
 depthBuffer:false,stencilBuffer:false,generateMipmaps:true,
 minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter
})

// Lazy sky chart. It is never constructed by a Solar System flight.
// One disk plate and two reusable panoramas cover a jump with a visible
// portal at each end. No persistent render targets per charted system.
export class GalacticSky{
 private plate?:T.WebGLRenderTarget
 private cache=new Map<number,T.WebGLRenderTarget>()
 private latest?:number
 private scene=new T.Scene()
 private camera=new T.Camera()
 private paint:T.ShaderMaterial
 private integrate:T.ShaderMaterial
 private plane:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
 private compact:boolean
 private side:number
 constructor(private renderer:T.WebGLRenderer,noise:T.Texture){
  const small=this.compact=smallDevice()
  const side=this.side=small?512:896
  const source={randomField:{value:noise}}
  const settings={vertexShader:quad,depthTest:false,depthWrite:false,blending:T.NoBlending} as const
  this.paint=new T.ShaderMaterial({...settings,fragmentShader:density,defines:{SKY_VOLUME:1},uniforms:source})
  this.integrate=new T.ShaderMaterial({...settings,fragmentShader:panorama,defines:{BINS:small?30:42},
   uniforms:{...source,diskPlate:{value:null},origin:{value:v()},plateScale:{value:side/111}}})
  this.plane=new T.Mesh(new T.PlaneGeometry(2,2),this.paint)
  this.plane.frustumCulled=false
  this.scene.add(this.plane)
 }
 private draw(material:T.ShaderMaterial,target:T.WebGLRenderTarget){
  this.plane.material=material
  this.renderer.setRenderTarget(target)
  this.renderer.render(this.scene,this.camera)
 }
 view(address:number){
  const ready=this.cache.get(address)
  if(ready){
   if(this.latest!==address){
    this.cache.delete(address);this.cache.set(address,ready)
    this.latest=address
   }
   return ready.texture
  }
  const renderer=this.renderer,prior=renderer.getRenderTarget()
  const face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
  try{
   if(!this.plate){
    this.plate=layer(this.side,this.side)
    this.draw(this.paint,this.plate)
    this.integrate.uniforms.diskPlate.value=this.plate.texture
   }
   let target:T.WebGLRenderTarget
   if(this.cache.size>=2){
    const first=this.cache.keys().next().value!
    target=this.cache.get(first)!
    this.cache.delete(first)
   }else{
    target=this.compact?layer(512,224):layer(1024,384)
    target.texture.wrapS=T.RepeatWrapping
   }
   position(address,this.integrate.uniforms.origin.value).multiplyScalar(.001)
   this.draw(this.integrate,target)
   this.cache.set(address,target)
   this.latest=address
   return target.texture
  }finally{renderer.setRenderTarget(prior,face,level)}
 }
}
