import * as T from 'three'
import {clamp,smooth,v,V} from '../../sim/math'
import {noiseAtlas} from '../../sim/climates'
import {starClass,starColors} from './model'
import {armAngle,neighborhood,position,unit} from './spatial'
import clouds from './clouds.frag?raw'
import disk from './disk.frag?raw'
import {Panel} from '../../webgpu/panel'

const screen=`varying vec2 coord;
void main(){
 coord=uv;
 gl_Position=vec4(position.xy,0.,1.);
}`
const points=`attribute vec3 tint;
attribute vec2 source;
uniform float gain,pixelRatio,dist;
varying vec3 spectrum;
varying float size;
void main(){
 vec4 local=modelViewMatrix*vec4(position,1.);
 gl_Position=projectionMatrix*local;
 float scale=clamp(pow(dist/max(-local.z,.05),.86),.27,5.);
 float factor=min(1.,-local.z/(.18*dist));
 size=clamp(pixelRatio*source.x*scale,1.,27.);
 gl_PointSize=size;
 spectrum=tint*(source.y*gain*factor);
}`
const glow=`varying vec3 spectrum;
varying float size;
void main(){
 vec2 p=gl_PointCoord*2.-1.;
 float r=dot(p,p);
 if(r>1.)discard;
 float halo=.29*exp(-3.9*r)+.62*exp(-15.*r)+.84*exp(-53.*r);
 if(size<2.)halo=max(1.-r,.23);
 if(size>7.)halo+=.08*exp(-26.*abs(p.x*p.y))*(1.-r);
 gl_FragColor=vec4(spectrum*halo,1.);
}`

// Linear perspective coordinates are shared by the GPU and the picking
// overlay. Positions remain in light years until uploading a screen ray.
export class GalaxyField{
 readonly camera=new T.PerspectiveCamera(42,1,.1,800000)
 private renderer:Panel
 private scene=new T.Scene()
 private density=new T.Scene()
 private clouds:T.ShaderMaterial
 private quad=new T.PlaneGeometry(2,2)
 private plate:T.WebGLRenderTarget
 private noise=new T.DataTexture(noiseAtlas(),256,256,T.RGBAFormat)
 private main:T.ShaderMaterial
 private stars:T.Points<T.BufferGeometry,T.ShaderMaterial>
 private local:T.Points<T.BufferGeometry,T.ShaderMaterial>
 private neighborhood=v(9e8)
 private range=0
 private starsId:number[]
 private localId:number[]=[]
 private size=1
 private width=1
 private height=1
 private level=0
 private lon=0
 private lat=0
 private vp=new T.Matrix4()
 constructor(canvas:HTMLCanvasElement,update:()=>void){
  this.renderer=new Panel(canvas,false,update)
  this.noise.wrapS=this.noise.wrapT=T.RepeatWrapping
  this.noise.magFilter=this.noise.minFilter=T.LinearFilter
  this.noise.needsUpdate=true
  const side=innerWidth<700?960:1536
  this.plate=new T.WebGLRenderTarget(side,side,{depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const randomField={value:this.noise}
  this.clouds=new T.ShaderMaterial({vertexShader:screen,fragmentShader:clouds,uniforms:{randomField}})
  const mesh=new T.Mesh(this.quad,this.clouds);mesh.frustumCulled=false;this.density.add(mesh)
  const m=this.main=new T.ShaderMaterial({
   vertexShader:screen,fragmentShader:disk,depthTest:false,depthWrite:false,
   uniforms:{plate:{value:this.plate.texture},randomField,eye:{value:v()},rays:{value:new T.Matrix3()},proximity:{value:0},field:{value:1}}
  })
  const background=new T.Mesh(this.quad,m)
  background.frustumCulled=false
  background.renderOrder=-10
  this.scene.add(background)
  this.starsId=neighborhood(v(),75000,innerWidth<700?66000:127000,314)
  this.stars=this.build(this.starsId,false)
  this.local=this.build([],true)
 }
 private build(list:number[],local:boolean){
  const pos=new Float32Array(list.length*3),color=new Float32Array(pos.length),data=new Float32Array(list.length*2)
  const p=v(),tint=new T.Color()
  for(let i=0;i<list.length;i++){
   const n=list[i],power=unit(n,677),weight=power**14
   position(n,p).toArray(pos,3*i)
   if(local){
    tint.set(starColors[starClass(unit(n,17))]).convertLinearToSRGB()
    tint.lerp(new T.Color(1,1,1),.29)
    data[i*2]=1.4+weight*8.6
    data[i*2+1]=.46+.47*power+weight
   }else{
    const r=Math.hypot(p.x,p.z)
    const k=unit(n,18),phase=Math.atan2(p.z,p.x)-armAngle(r)
    const arm=Math.exp(-((3.41*Math.sin(2*phase))**2))
    if(r<6800||k<(1-arm*.72)*.44)tint.setRGB(1,.75+k*.21,.48+k*.28)
    else if(k<.53)tint.setRGB(.82,.76,1)
    else tint.setRGB(.49+k*.19,.73+k*.21,1)
    const fade=(1-smooth(r,40500,51800))*(.36+.56*smooth(r,2900,17400))
    const power=unit(n,811)
    data[i*2]=.75+1.34*weight+10*(weight**8)*(power**3)
    data[i*2+1]=(.12+.26*power+.77*weight+.43*(weight**8))*fade
   }
   tint.toArray(color,i*3)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(pos,3))
  geo.setAttribute('tint',new T.BufferAttribute(color,3))
  geo.setAttribute('source',new T.BufferAttribute(data,2))
  const mat=new T.ShaderMaterial({vertexShader:points,fragmentShader:glow,transparent:true,blending:T.AdditiveBlending,depthTest:false,depthWrite:false,
   uniforms:{gain:{value:1},pixelRatio:{value:1},dist:{value:1}}})
  const field=new T.Points(geo,mat)
  field.frustumCulled=false;this.scene.add(field)
  return field
 }
 private drop(mesh:T.Points<T.BufferGeometry,T.ShaderMaterial>){
  this.scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose()
 }
 resize(width:number,height:number){
  this.width=width;this.height=height
  const dpr=clamp(devicePixelRatio,1,1.65)
  const d=Math.min(dpr,Math.sqrt(2350000/(height*width)))
  this.size=d;this.renderer.setPixelRatio(d)
  this.renderer.setSize(width,height)
  this.camera.aspect=width/height
  this.camera.updateProjectionMatrix()
 }
 // Radius is the vertical half field at the focal plane, in ly.
 draw(target:V,radius:number,lon:number,lat:number,system:boolean){
  const c=this.camera
  this.lon=lon;this.lat=lat;this.level=radius
  const fov=Math.tan(c.fov*Math.PI/360)
  const distance=radius/fov
  const ray=v(Math.sin(lon)*Math.cos(lat),Math.sin(lat),Math.cos(lon)*Math.cos(lat))
  c.position.copy(target).addScaledVector(ray,distance)
  c.lookAt(target)
  c.updateMatrixWorld()
  this.vp.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
  const axes=c.matrixWorld.elements,uniforms=this.main.uniforms
  const matrix=uniforms.rays.value as T.Matrix3,fx=fov*c.aspect
  matrix.set(axes[0]*fx,axes[4]*fov,-axes[8],axes[1]*fx,axes[5]*fov,-axes[9],axes[2]*fx,axes[6]*fov,-axes[10])
  uniforms.eye.value.copy(c.position).multiplyScalar(.001)
  uniforms.proximity.value=smooth(radius,14000,900)
  uniforms.field.value=system?.086:1
  if(!system&&radius<19800&&(target.distanceTo(this.neighborhood)>this.range*.35||radius>this.range*1.65||radius<this.range*.61||!this.range)){
   this.neighborhood.copy(target);this.range=radius
   const depth=radius*Math.max(3,1.8*c.aspect)
   this.localId=neighborhood(target,depth,11800,13)
   this.drop(this.local);this.local=this.build(this.localId,true)
  }
  const r=this.renderer
  for(const s of [this.stars,this.local]){
   const un=s.material.uniforms
   un.pixelRatio.value=this.size;un.dist.value=distance
  }
  const spotDensity=clamp((this.height/radius)**2*3.3e8/this.starsId.length,.18,1)
  this.stars.material.uniforms.gain.value=(system?.16:1)*(.21+.83*smooth(radius,1700,22000))*spotDensity
  this.local.material.uniforms.gain.value=system?0:smooth(radius,19800,4400)*.96
  this.local.visible=!system&&radius<19800
  r.prepare({scene:this.density,camera:c,target:this.plate,slot:'plate',once:true})
  r.render(this.scene,c)
 }
 project(p:V,out=v()){
  out.copy(p).applyMatrix4(this.vp)
  out.x=(out.x+1)*this.width*.5;out.y=(1-out.y)*this.height*.5
  return out
 }
 nearest(x:number,y:number,prospect:(n:number)=>boolean){
  const q=v(),p=v(),candidates:{id:number,d:number}[]=[]
  const local=this.local.visible&&this.level<11200
  const data=local?this.local:this.stars
  const attr=data.geometry.getAttribute('position'),lum=data.geometry.getAttribute('source')
  const ids=local?this.localId:this.starsId
  for(let i=0;i<ids.length;i++){
   q.fromBufferAttribute(attr,i);this.project(q,p)
   if(p.z>1||p.z< -1)continue
   const d=(p.x-x)**2+(p.y-y)**2
   if(d<625)candidates.push({id:ids[i],d:d/(2+lum.getX(i)**2)})
  }
  candidates.sort((a,b)=>a.d-b.d)
  return candidates.slice(0,48).find(({id})=>prospect(id))?.id
 }
 pan(x:number,y:number,target:V){
  const {lon:a,lat:b}=this,d=2*this.level/this.height
  target.x+=(-x*Math.cos(a)-y*Math.sin(a)*Math.sin(b))*d
  target.y+=y*Math.cos(b)*d
  target.z+=(x*Math.sin(a)-y*Math.sin(b)*Math.cos(a))*d
  return target
 }
 dispose(){
  this.drop(this.local);this.drop(this.stars);this.main.dispose();this.clouds.dispose()
  this.noise.dispose();this.quad.dispose();this.plate.dispose();this.renderer.dispose()
 }
}
