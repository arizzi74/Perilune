import * as T from 'three'
import {v,V,cross,TAU} from '../../sim/math'
import {passRock,ecliptic} from './belt'
import {BeltMap} from './belt-map'
import {readNucleus} from './comet'
import {makeStone,rockyMesh} from './stone'
import {cometJets} from './jets'
import type {Lens} from '../events/orrery'
import type {Panel} from '../../webgpu/panel'

const shadowVertex=`void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
const shadowFragment=`void main(){gl_FragColor=vec4(vec3(gl_FragCoord.z),1.);}`

const pole=v(0,1,0),solar=v(-.81,.422,.349).normalize()
export class Encounters{
 private group=new T.Group()
 private rock?:ReturnType<typeof makeStone>
 private comet=new T.Group()
 private nucleus?:ReturnType<typeof rockyMesh>
 private request?:AbortController
 private unavailable=false
 private shadow?:T.WebGLRenderTarget
 private sunCamera=new T.OrthographicCamera(-3,3,3,-3,.5,14)
 private shadowScene=new T.Scene()
 private shade=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({vertexShader:shadowVertex,fragmentShader:shadowFragment}))
 private jets?:ReturnType<typeof cometJets>
 private map?:BeltMap
 constructor(private scene:T.Scene,private noise:T.Texture,private update:()=>void,private notice?:(message:string)=>void){
  this.group.add(this.comet)
  this.scene.add(this.group)
 }
 retryComet(){
  if(this.unavailable){this.unavailable=false;this.request=undefined}
 }
 private async makeComet(){
  this.request=new AbortController()
  try{
   const url=new URL('./shap5.bin',import.meta.url)
   const response=await fetch(url,{signal:this.request.signal})
   if(!response.ok)throw new Error('67P shape HTTP '+response.status)
   const data=await response.arrayBuffer()
   if(this.request.signal.aborted)return
   this.nucleus=rockyMesh(readNucleus(data),this.noise,true)
   this.nucleus.material.uniforms.sun.value.copy(solar)
   this.jets=cometJets(this.nucleus.geometry)
   this.comet.add(this.nucleus,this.jets)
   this.update()
  }catch(error){
   if(this.request.signal.aborted)return
   this.unavailable=true
   console.warn('67P shape unavailable',error)
   this.notice?.('Could not load the 67P shape model. Select the comet again to retry.')
  }
 }
 shadowPass(renderer:Panel){
  const stone=this.comet.visible?this.nucleus:this.rock
  if(!stone?.visible||!this.group.visible)return
  if(!this.shadow){
   const shadow=this.shadow=new T.WebGLRenderTarget(1024,1024)
   shadow.depthTexture=new T.DepthTexture(1024,1024)
   this.shadowScene.add(this.shade)
   this.shade.matrixAutoUpdate=false
  }
  const lamp=this.sunCamera,un=stone.material.uniforms
  stone.updateWorldMatrix(true,false)
  this.shade.geometry=stone.geometry
  this.shade.matrix.copy(stone.matrixWorld)
  this.shade.matrixWorldNeedsUpdate=true
  this.shade.material.side=T.BackSide
  lamp.position.copy(un.sun.value).multiplyScalar(7)
  lamp.lookAt(0,0,0)
  lamp.updateMatrixWorld()
  un.shadowClip.value.multiplyMatrices(lamp.projectionMatrix,lamp.matrixWorldInverse)
  un.shadowMapTex.value=this.shadow.depthTexture!
  un.shadowPass.value=1
  renderer.prepare({scene:this.shadowScene,camera:lamp,target:this.shadow,slot:'shadowMapTex'})
 }
 private aim(camera:T.PerspectiveCamera,eye:V,target:V,n:V,lens:Lens,fov:number){
  const offset=eye.sub(target)
  offset.applyAxisAngle(n,lens.yaw)
  const side=cross(n,offset).normalize()
  offset.applyAxisAngle(side,-lens.pitch)
  camera.position.copy(offset).add(target)
  camera.up.copy(n).applyAxisAngle(side,-lens.pitch)
  camera.fov=fov;camera.zoom=lens.zoom*Math.min(1,camera.aspect*1.04)
  camera.near=.007;camera.far=96
  camera.lookAt(target)
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
 }
 hide(){this.group.visible=false}
 draw(id:'belt'|'67p',t:number,camera:T.PerspectiveCamera,lens:Lens,beacon:T.Vector4){
  const overview=id==='belt'&&lens.other,dt=t-.5
  this.group.visible=true
  this.comet.visible=id==='67p'
  if(this.rock)this.rock.visible=id==='belt'&&!overview
  if(this.map)this.map.group.visible=overview
  if(overview){
   if(!this.map){
    this.map=new BeltMap()
    this.group.add(this.map.group)
   }
   this.map.draw(t)
   const eye=v(1,0,0).applyAxisAngle(ecliptic,.32+t*.74)
   eye.multiplyScalar(5.8).addScaledVector(ecliptic,5.86+1.93*Math.sin(t*Math.PI))
   this.aim(camera,eye,v(),ecliptic,lens,44)
   beacon.set(0,0,.013,.93)
  }else if(id==='belt'){
   const body=passRock(7200*t)
   if(!this.rock){
    this.rock=makeStone(body.key,this.noise)
    this.group.add(this.rock)
   }
   this.rock.quaternion.setFromAxisAngle(body.axis,7200*t*body.spin)
   const sun=body.p.normalize().negate()
   this.rock.material.uniforms.sun.value.copy(sun)
   const eye=sun.applyAxisAngle(body.n,.506+dt*2.675)
   eye.multiplyScalar(2.73+13.2*dt*dt).addScaledVector(body.n,.45-.86*dt)
   this.aim(camera,eye,v(),body.n,lens,50)
  }else{
   if(!this.request)void this.makeComet()
   if(this.jets)this.jets.material.uniforms.time.value=t*10
   this.comet.rotation.set(.271,(t-.5)*TAU/(12.4043*2),.569,'ZXY')
   const angle=lens.other?.122+dt*TAU:dt*2.06-.22
   const r=lens.other?7.22:6.11+12.7*dt*dt
   const eye=v(Math.sin(angle)*r,.47+.72*Math.cos(t*TAU),Math.cos(angle)*r)
   this.aim(camera,eye,v(0,.1,0),pole,lens,50)
  }
 }
 dispose(){
  this.request?.abort();this.shadow?.dispose();this.shade.material.dispose()
  for(const node of [this.nucleus,this.rock,this.jets]){
   if(node){node.geometry.dispose();node.material.dispose()}
  }
  this.map?.dispose()
  this.scene.remove(this.group)
 }
}
