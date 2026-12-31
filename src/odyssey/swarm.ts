import * as T from 'three'
import {clamp,smooth} from '../sim/math'
import {COLONY,FIRST_STREAM,SWARM_FULL,SWARM_LOW,swarmSeeds} from './swarm-model'
import screen from '../view/screen.vert?raw'
import mantle from './swarm-shell.frag?raw'
import vertex from './swarm-flight.vert?raw'
import surface from './swarm-flight.frag?raw'

type Orb=T.Mesh<T.BufferGeometry,T.ShaderMaterial>

function slabs(){
 // Eight corners per instance. Crystal facets and the polished bevel are
 // resolved per pixel in local coordinates, without duplicating face vertices.
 const g=new T.InstancedBufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute([
  -1,-1,-1, 1,-1,-1, 1,1,-1, -1,1,-1,
  -1,-1, 1, 1,-1, 1, 1,1, 1, -1,1, 1
 ],3))
 g.setIndex([0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,3,7,6,3,6,2,1,2,6,1,6,5,0,4,7,0,7,3])
 for(const [name,data] of Object.entries(swarmSeeds()))g.setAttribute(name,new T.InstancedBufferAttribute(data,4))
 g.boundingSphere=new T.Sphere(new T.Vector3(),4)
 return g
}

/** Two layers in the Jovian reference frame. The settled population is
 * resolved analytically on the same oblate spheroid as the cloud renderer. */
export class JovianSwarm {
 private readonly shell:Orb
 private readonly shadows:Orb
 private readonly flight:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
 private readonly uniforms:Record<string,T.IUniform>={
  progress:{value:0},novaAge:{value:0},activity:{value:1},opacityScale:{value:1},shadowPass:{value:0}
 }
 constructor(scene:T.Scene,private readonly orb:Orb){
  const uniforms=this.uniforms
  for(const key of ['uRight','uUp','uLook','uSize','uClip','eye','axisX','axisY','axisZ','light','flatten','moment','c','randomMap','exposure','foregroundA']){
   uniforms[key]=orb.material.uniforms[key]
  }
  this.shell=new T.Mesh(orb.geometry,new T.ShaderMaterial({uniforms,vertexShader:screen,fragmentShader:mantle,transparent:true,depthWrite:false,depthTest:false}))
  this.flight=new T.Mesh(slabs(),new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:surface,transparent:true,depthWrite:true,depthTest:true}))
  this.shadows=new T.Mesh(this.flight.geometry,new T.ShaderMaterial({uniforms:{...uniforms,shadowPass:{value:1}},
   vertexShader:vertex,fragmentShader:surface,transparent:true,depthWrite:false,depthTest:false}))
  this.shell.name='Jovian mantle'
  this.flight.name='Replicating monoliths'
  this.shadows.name='Monolith cloud shadows'
  this.shell.frustumCulled=this.flight.frustumCulled=this.shadows.frustumCulled=false
  this.hide()
  scene.add(this.shadows,this.shell,this.flight)
 }
 update(progress:number,low:boolean,quiet:boolean,novaAge=0){
  const u=this.uniforms,range=u.eye.value.length()
  if(!this.orb.visible||novaAge>=5||range<=1.006){this.hide();return}
  u.progress.value=clamp(progress)
  u.novaAge.value=clamp(novaAge,0,5)
  u.activity.value=quiet ? .16 : 1
  u.opacityScale.value=smooth(range,1.006,1.019)*(1-smooth(novaAge,3.8,5))
  this.shell.visible=progress>.11
  const apparent=range*u.uSize.value.y
  this.flight.visible=apparent<140&&(progress<.94||novaAge>2.2&&novaAge<4.8)
  this.shadows.visible=!low&&progress>.118&&progress<.89&&apparent<12
  this.flight.geometry.instanceCount=progress<FIRST_STREAM?COLONY:low?SWARM_LOW:SWARM_FULL
  this.shadows.renderOrder=this.orb.renderOrder+5e-9
  this.shell.renderOrder=this.orb.renderOrder+1e-8
  this.flight.renderOrder=this.orb.renderOrder+2e-8
 }
 hide(){
  this.shell.visible=this.flight.visible=this.shadows.visible=false
 }
}
