import * as T from 'three'
import {B} from '../../sim/world'
import {RAD,v,V} from '../../sim/math'
import {poles,type PolarCamera} from './polar'
import vs from '../../view/screen.vert?raw'
import fs from './polar.frag?raw'

const bands=['jupiter','saturn','uranus','neptune']
const shared=['uRight','uUp','uLook','uSize','uClip','eye','axisX','axisY','axisZ','flatten','ringLimits','ringProfile']
export class PolarLight{
 private mesh:T.Mesh<T.BufferGeometry,T.ShaderMaterial>
 private camera?:PolarCamera
 private clock=0
 marker?:{x:number,y:number}
 constructor(scene:T.Scene,geom:T.BufferGeometry,noise:T.Texture){
  const u:Record<string,T.IUniform>={
   flow:{value:noise},phase:{value:0},shimmer:{value:0},pixel:{value:0},steps:{value:3},planet:{value:0},
   shell:{value:new T.Vector4()},dipole:{value:v()},meridian:{value:v()},east:{value:v()},
   northFoot:{value:[v(),v(),v(),v()]},southFoot:{value:[v(),v(),v(),v()]}
  }
  for(const name of shared)u[name]={value:null}
  this.mesh=new T.Mesh(geom,new T.ShaderMaterial({
   vertexShader:vs,fragmentShader:fs,uniforms:u,transparent:true,blending:T.AdditiveBlending,depthWrite:false,depthTest:false
  }))
  this.mesh.frustumCulled=false
  scene.add(this.mesh)
 }
 hide(){
  this.marker=undefined
  this.camera=undefined
  this.mesh.visible=false
 }
 update(imager:PolarCamera,orb:T.Mesh<T.BufferGeometry,T.ShaderMaterial>,pixelRatio:number,low:boolean,quiet:boolean){
  if(this.camera!==imager||imager.time<this.clock){
   this.clock=imager.time
   this.camera=imager
  }
  const u=this.mesh.material.uniforms,body=orb.material.uniforms
  for(const name of shared)u[name].value=body[name].value
  const p=poles[imager.id]
  const dt=imager.time-this.clock
  u.dipole.value=imager.frame.axis
  u.meridian.value=imager.frame.meridian
  u.east.value=imager.frame.east
  u.shell.value.set(B[imager.id].r/1000,p.height,p.width,p.oval*RAD)
  u.planet.value=bands.indexOf(imager.id)
  u.steps.value=low?3:5
  u.phase.value=dt/(quiet?18800:6300)
  u.shimmer.value=quiet?0:dt/1800
  u.pixel.value=2*u.uSize.value.y/Math.max(1,innerHeight*pixelRatio)
  for(const [i,t] of imager.footprints.entries()){
   u.northFoot.value[i].copy(t.north).normalize()
   u.southFoot.value[i].copy(t.south).normalize()
  }
  if(imager.focus){
   const local=(w:V)=>v(w.dot(u.axisX.value),w.dot(u.axisY.value),w.dot(u.axisZ.value))
   const eye=u.eye.value.clone();eye.y/=u.flatten.value
   this.marker=imager.marker(eye,local(u.uRight.value),local(u.uUp.value),local(u.uLook.value),u.uSize.value.x,u.uSize.value.y)
  }else this.marker=undefined
  // Darken the daylight reference only in this instrument. The next
  // sky.update restores the normal planetary exposure and all rings.
  body.exposure.value=.36
  this.mesh.renderOrder=orb.renderOrder+1e-8
  this.mesh.visible=true
 }
}
