import * as T from 'three'
import {B} from '../sim/world'
import {foregroundDisc,solarOrder,type ForegroundLamp} from '../view/sky-depth'
import vertexShader from '../view/screen.vert?raw'
import fragmentShader from './nova.frag?raw'
import {novaAxisRatio,novaShockRadius} from './nova-model'

export {jovianIllumination,novaShockAt,novaShockRadius} from './nova-model'

type Axes={x:T.Vector3;y:T.Vector3;z:T.Vector3}

// All distances in the shader are in Jovian radii. Keep the centre subtraction
// on the CPU in double precision, just as on the original planet pass.
export class JovianNova{
 readonly mesh:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
 private readonly forward=new T.Vector3()
 constructor(scene:T.Scene,ref:Record<string,T.IUniform>,noise:T.Texture){
  const uniforms={
   ...ref,uClip:{value:new T.Vector4()},uFlux:{value:noise},uLocal:{value:new T.Matrix3()},
   uObserver:{value:new T.Vector4()},uNova:{value:new T.Vector4()},uMotion:{value:new T.Vector4()},
   foregroundA:{value:new T.Vector4()}
  }
  this.mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
   vertexShader,fragmentShader,uniforms,transparent:true,premultipliedAlpha:true,depthTest:false,depthWrite:false
  }))
  this.mesh.name='Jovian ignition and stellar remnant'
  this.mesh.frustumCulled=false
  this.mesh.visible=false
  scene.add(this.mesh)
 }

 hide(){this.mesh.visible=false}

 update(eyeDelta:T.Vector3,{x,y,z}:Axes,age:number,low:boolean,quiet:boolean,sun?:ForegroundLamp){
  this.hide()
  if(age<0||!Number.isFinite(age))return
  const u=this.mesh.material.uniforms,distance=eyeDelta.length(),r=B.jupiter.r
  const look:T.Vector3=u.uLook.value,right:T.Vector3=u.uRight.value,up:T.Vector3=u.uUp.value
  const size:T.Vector2=u.uSize.value,clip:T.Vector4=u.uClip.value
  const a=Math.min(age,48),shock=novaShockRadius(a)
  const extent=(a<27?Math.max(10,shock*1.25):10)*r
  const depth=eyeDelta.dot(this.forward.crossVectors(right,up))
  if(depth < -extent)return
  if(age===0){
   // The prewarm draw compiles the program without rasterising the sky.
   clip.set(0,0,0,0)
  }else if(depth>extent*2){
   // Conservative projected bounds, including the off-centre flight camera.
   const px=-eyeDelta.dot(right)/depth,py=-eyeDelta.dot(up)/depth
   const x0=(px-look.dot(right))/size.x,y0=(py-look.dot(up))/size.y
   const extra=(1+Math.hypot(px,py))*extent/(depth-extent)
   // Allow room for the point spread of an unresolved distant star.
   const w=extra/size.x+.065,h=extra/size.y+.065
   if(Math.abs(x0)-w>1||Math.abs(y0)-h>1)return
   clip.set(x0,y0,w,h)
  }else clip.set(0,0,1,1)
  // The star can remain visible after Jupiter's own pass is sub-pixel.
  foregroundDisc(u.foregroundA.value,sun,distance)
  u.uLocal.value.set(x.x,x.y,x.z,y.x,y.y,y.z,z.x,z.y,z.z)
  u.uObserver.value.set(x.dot(eyeDelta)/r,y.dot(eyeDelta)/r,z.dot(eyeDelta)/r,novaAxisRatio(a,distance))
  u.uNova.value.set(a,shock,+low,+quiet)
  // Distinct eddy periods keep the surface circulating after the shell
  // dissipates. The reduced-effects setting slows both convection scales.
  const phase=age*(quiet?.36:1),slow=phase*.091,fast=phase*.253
  u.uMotion.value.set(Math.sin(slow),Math.cos(slow),Math.sin(fast),Math.cos(fast))
  this.mesh.renderOrder=solarOrder(distance)+4e-8
  this.mesh.visible=true
 }
}
