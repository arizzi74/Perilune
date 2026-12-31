import * as T from 'three'
import {frontPosition,stormDepth,stormHeight,stormLightning,stormOpacity,stormShear} from '../imperium/storm'
import {smooth} from '../sim/math'
import type {PortFlight} from '../imperium/approach'
import screen from './screen.vert?raw'
import frag from './imperial-front.frag?raw'

const u=<A>(value:A)=>({value})
export class DustFront{
 readonly mesh:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
 readonly fog=new T.Color(.393,.154,.050)
 constructor(map:T.Texture,cam:T.PerspectiveCamera,sun:T.Vector3){
  const mat=new T.ShaderMaterial({
   vertexShader:screen,fragmentShader:frag,transparent:true,depthWrite:false,depthTest:true,
   uniforms:{randomMap:u(map),uRight:u(new T.Vector3()),uUp:u(new T.Vector3()),uLook:u(new T.Vector3()),
    uSize:u(new T.Vector2()),uClip:u(new T.Vector4(0,0,1,1)),toSun:u(sun),eye:u(cam.position),
    conditions:u(new T.Vector4()),front:u(new T.Vector4(0,stormShear,stormDepth,stormHeight)),
    cameraClip:u(new T.Vector4()),transport:u(new T.Vector2())}
  })
  const mesh=this.mesh=new T.Mesh(new T.PlaneGeometry(2,2),mat)
  mesh.frustumCulled=false;mesh.visible=false
  mesh.name='Coriolis storm'
  mesh.renderOrder=5
 }
 update(p:PortFlight,cam:T.PerspectiveCamera,low:boolean,reduced:boolean,lightning=true){
  const {stormClock:t,stormX:origin}=p,eye=cam.position
  const proj=cam.projectionMatrix.elements
  const wind=frontPosition(t,origin)
  const inside=stormOpacity(t,origin,eye.x,eye.y,eye.z)
  const flash=reduced||!lightning?0:stormLightning(t)
  const uniforms=this.mesh.material.uniforms
  const right=uniforms.uRight.value.set(1,0,0).applyQuaternion(cam.quaternion)
  const up=uniforms.uUp.value.set(0,1,0).applyQuaternion(cam.quaternion)
  const sx=1/proj[0],sy=1/proj[5]
  uniforms.uLook.value.set(0,0,-1).applyQuaternion(cam.quaternion).addScaledVector(right,proj[8]*sx).addScaledVector(up,proj[9]*sy)
  uniforms.uSize.value.set(sx,sy)
  uniforms.front.value.x=wind
  uniforms.conditions.value.set(1560*Math.sin(Math.floor(t/9)*3.81+.5),flash,inside,1-smooth(t,213,260))
  uniforms.cameraClip.value.set(cam.near,cam.far,220,low?0:1)
  uniforms.transport.value.set(reduced?0:t,origin)
  this.mesh.visible=t<260
  const ahead=eye.z-wind-eye.x*stormShear
  const mist=(1-smooth(ahead,470,2670))*smooth(ahead,-stormDepth-585,-stormDepth+300)
  return {inside,flash,mist}
 }
 dispose(){this.mesh.material.dispose();this.mesh.geometry.dispose()}
}
