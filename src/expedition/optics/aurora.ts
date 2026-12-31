import * as T from 'three'
import {magneticPole} from './routes'
import vs from '../../view/screen.vert?raw'
import fs from './aurora.frag?raw'

export class Magnetosphere{
 private mesh:T.Mesh<T.BufferGeometry,T.ShaderMaterial>
 constructor(scene:T.Scene,orb:T.Mesh<T.BufferGeometry,T.ShaderMaterial>,geom:T.BufferGeometry,noise:T.Texture){
  const u=orb.material.uniforms
  const uniforms:Record<string,T.IUniform>={
   magnetic:{value:magneticPole},flow:{value:noise},phase:{value:0},samples:{value:18}
  }
  for(const name of ['uRight','uUp','uLook','uSize','uClip','eye','axisX','axisY','axisZ','light','flatten','altitude'])uniforms[name]=u[name]
  this.mesh=new T.Mesh(geom,new T.ShaderMaterial({
   vertexShader:vs,fragmentShader:fs,uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false,depthTest:false
  }))
  this.mesh.frustumCulled=false
  scene.add(this.mesh)
 }
 set visible(show:boolean){this.mesh.visible=show}
 update(time:number,low:boolean,quiet:boolean,order:number){
  this.visible=true
  this.mesh.renderOrder=order+1e-8
  const u=this.mesh.material.uniforms
  const period=quiet?7200:1800
  u.phase.value=2*Math.PI*((time%period)/period)
  u.samples.value=low?12:26
 }
}
