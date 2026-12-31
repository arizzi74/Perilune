import {CityPlate} from '../expedition/deep/plate'
import {copyDeep,isContact} from '../expedition/deep/model'
import * as T from 'three'
import {Flight} from '../sim/flight'
import {fieldSurge} from '../sim/drive'
import {Jump} from '../sim/warp'
import {instruments} from '../sim/telemetry'
import {Rig} from './rig'
import {Celestial} from './celestial'
import foldShader from './fold.frag?raw'
import foldVertex from './fold.vert?raw'
import {PassagePlate,type PassageChoice} from '../expedition/spacetime/plate'

// In local field travel there is only one sky. Reuse the post-junction
// rendering path and keep the silhouette in the unsheared ship frame.
export class LocalField{
 readonly crossed=true
 readonly fraction=1
 intensity=0
 surge=0
 prism=3
 private craft?:Flight['s']
 update(f:Flight,dt:number,hide:boolean){
  const s=f.s
  if(hide||f.jump||s.destroyed||f.plunge){this.intensity=0;this.surge=0;this.craft=undefined;return}
  const target=s.fieldSpeed>0?Math.sqrt(s.burn):0
  const speed=fieldSurge(s.fieldSpeed)
  // Flight recordings reconstruct a fresh Craft for each interpolated
  // sample, which must also work during a paused photo or a seek.
  if(this.craft!==s){this.intensity=target;this.surge=speed;this.craft=s}
  if(!target&&!this.intensity)return
  this.prism=s.vehicle==='asterion'?3:4
  // Smooth the optics only. Cutting thrust stops displacement immediately.
  if(!f.paused||!target){
   const k=1-Math.exp(-Math.max(0,dt)*(target?8:14))
   this.intensity+=(target-this.intensity)*k
   this.surge+=(speed-this.surge)*k
  }
  if(this.intensity<.001&&!target){this.intensity=0;this.surge=0;return}
  if(this.intensity)return this
 }
}
type Transit=Jump|LocalField
export type Aperture={scene:T.Scene,city?:T.Scene,width:number,height:number,jump:{readonly crossed:boolean}}
export type ArrivalCamera={
 canvas:HTMLCanvasElement,ratio:number,photograph?:boolean,
 hasArrival:(aperture:Aperture)=>boolean,
 capture:(flight:Flight,cam:T.PerspectiveCamera,aperture:Aperture)=>boolean
}

// Two local coordinate systems share the same screen for a few seconds.
// Keep ship geometry and the cockpit in a separate, undistorted foreground.
export class Fold{
 private from=new T.WebGLRenderTarget(1,1,{depthBuffer:true,stencilBuffer:false})
 private to=new T.WebGLRenderTarget(1,1,{depthBuffer:true,stencilBuffer:false})
 private scene=new T.Scene()
 private uniforms={
  engines:{value:new T.Vector4()},sphere:{value:new T.Vector4()},fieldAxis:{value:new T.Vector4()},cruising:{value:0},
  departure:{value:this.from.texture},destination:{value:this.to.texture},
  phase:{value:0},prism:{value:0},cockpit:{value:0},aspect:{value:1},shortSide:{value:720},soften:{value:0}
 }
 private reduced=matchMedia('(prefers-reduced-motion: reduce)')
 private passage?:Jump
 private other?:Flight
 private camera=new Rig()
 private last=[-1,-1]
 private width=0
 private height=0
 private plate?:CityPlate
 private opposite?:CityPlate
 private nearby?:T.Scene
 private alternate?:PassagePlate
 private journey?:T.Scene
 tint?:number
 constructor(private noise:T.Texture,private choice?:PassageChoice){
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
   depthWrite:false,depthTest:false,
   uniforms:{...this.uniforms,grain:{value:noise}},
   vertexShader:foldVertex,
   fragmentShader:foldShader
  }))
  quad.frustumCulled=false
  this.scene.add(quad)
 }
 private capture(renderer:T.WebGLRenderer,sky:Celestial,camera:T.PerspectiveCamera,target:T.WebGLRenderTarget,city?:T.Scene){
  try{
   renderer.setRenderTarget(target)
   renderer.clear()
   renderer.render(sky.scene,camera)
   if(city){renderer.clearDepth();renderer.render(city,camera)}
  }finally{renderer.setRenderTarget(null)}
 }
 aperture(jump:Transit):Aperture{
  return {jump,width:this.width,height:this.height,scene:this.journey??this.scene,city:this.nearby}
 }
 prepare(f:Flight,j:Transit,renderer:T.WebGLRenderer|ArrivalCamera,rig:Rig,sky:Celestial,quality:string,stars:number){
  const native='capture' in renderer,index=native?1:0
  const {width:w,height:h}=native?renderer.canvas:renderer.domElement
  const pixels=quality==='low'?550000:quality==='high'?(j.prism?2650000:2100000):1160000
  // The field only uses a single sky. Resolve desktop photographs at
  // export resolution while preserving the live and mobile budgets.
  const full=native&&renderer.photograph&&j instanceof LocalField&&!matchMedia('(pointer:coarse)').matches
  const scale=full?1:Math.min(1,Math.sqrt(pixels/Math.max(1,w*h)))
  const width=Math.max(2,Math.round(scale*w)),height=Math.max(2,Math.round(scale*h))
  if((!j.crossed&&this.passage!==j)||this.width!==width||this.height!==height){
   this.width=width;this.height=height
   this.from.setSize(width,height);this.to.setSize(width,height)
   this.last.fill(-1)
   this.uniforms.aspect.value=rig.camera.aspect
   this.uniforms.shortSide.value=Math.min(width,height)
  }
  // 0 is a two-sky passage. 1..2 carries the live field's spectral load.
  this.uniforms.cruising.value=j instanceof LocalField?1+j.surge:0
  if(j.prism>=3){
   // Project the centre and the instantaneous field poles in the camera's
   // tangent plane. A free camera can look back through the trailing wall.
   const cam=rig.camera
   const axis=f.s.forward.applyQuaternion(cam.quaternion.clone().invert())
   const centre=new T.Vector3().project(cam)
   const exterior=!rig.first&&rig.mode!=='target'&&Number.isFinite(centre.x+centre.y)
   const half=Math.tan(cam.fov*Math.PI/360)*Math.min(1,cam.aspect)/cam.zoom
   const radius=exterior?T.MathUtils.clamp(.346*f.s.spec.length/(half*Math.max(1,cam.position.length())),.15,.88):.495
   this.uniforms.sphere.value.set(exterior?centre.x*.5+.5:.5,exterior?centre.y*.5+.5:.5,radius,j.intensity)
   if(j.prism===4&&exterior){
    const vent=(side:number)=>new T.Vector3(side*132,30,202).applyQuaternion(f.s.q).project(cam)
    const port=vent(-1),starboard=vent(1)
    this.uniforms.engines.value.set(port.x,port.y,starboard.x,starboard.y).multiplyScalar(.5).addScalar(.5)
   }else this.uniforms.engines.value.set(-4,-4,-4,-4)
   this.uniforms.fieldAxis.value.set(axis.x,axis.y,-axis.z,j instanceof LocalField?f.clock:j.fraction*3.45)
  }
  this.uniforms.prism.value=j.prism
  this.uniforms.soften.value=+this.reduced.matches
  this.uniforms.cockpit.value=+rig.first
  this.uniforms.phase.value=j.fraction
  // A visual preference affects only point-to-point jumps. Retain the
  // low-motion dissolve and the continuous field drives on both paths.
  const entry=j instanceof LocalField||this.reduced.matches?undefined:this.choice?.selected
  this.tint=entry?.color
  this.journey=entry?(this.alternate??=new PassagePlate(this.noise)).prepare(entry,j.fraction,
   rig.camera.aspect,Math.min(width,height),quality,0,0,1,this.from.texture,this.to.texture):undefined
  this.nearby=!j.crossed&&f.s.deep&&isContact(f.s.deep.id)?(this.plate??=new CityPlate()).update(f,quality==='low'):undefined
  if(j.crossed)return false
  if(this.passage!==j||!this.other){
   this.passage=j
   const other=this.other=Flight.branch(f.snapshot())
   other.e.at(j.startTime+j.junction)
   other.s.place(j.frame,j.arrival.p,j.arrival.u,j.arrival.q)
   if(j.deep)other.s.deep=copyDeep(j.deep)
   other.plunge=f.plunge
   other.d=instruments(other.s,other.e)
   other.target=j.target
   this.camera=new Rig()
   this.camera.update(other,1)
  }
  // The far end is a view into the arrival orbit at the junction, independent
  // of the current attitude. Refresh its moving stars and disk at a lower rate.
  const aperture=this.aperture(j)
  if(j.age-this.last[index]<(quality==='low'?.175:.084)&&rig.first===this.camera.first&&
   (!native||renderer.hasArrival(aperture)))return false
  const other=this.other,cam=this.camera.camera
  if(j.deep&&isContact(j.deep.id)){
   const plate=this.nearby?(this.opposite??=new CityPlate()):(this.plate??=new CityPlate())
   aperture.city=plate.update(other,quality==='low',true)
  }else aperture.city=undefined
  other.clock=f.clock
  cam.aspect=rig.camera.aspect
  this.camera.change(rig.first?'cockpit':'chase')
  this.camera.update(other,1)
  sky.update(other,cam,(native?renderer.ratio:renderer.getPixelRatio())*scale,quality==='low',stars,false,true)
  for(const m of sky.planets.values())m.material.uniforms.exposure.value=1
  if(native){
   if(renderer.capture(other,cam,aperture))this.last[index]=j.age
  }else{
   this.capture(renderer,sky,cam,this.to,aperture.city)
   this.last[index]=j.age
  }
  return true
 }
 draw(j:Transit,renderer:T.WebGLRenderer,cam:T.PerspectiveCamera,sky:Celestial){
  this.capture(renderer,sky,cam,j.crossed?this.to:this.from,this.nearby)
  this.uniforms.phase.value=j.fraction
  renderer.clear()
  renderer.render(this.journey??this.scene,cam)
 }
 release(){
  if(!this.width)return
  this.from.dispose();this.to.dispose()
  this.passage=undefined;this.other=undefined;this.nearby=undefined;this.journey=undefined;this.tint=undefined
  this.width=this.height=0
 }
 get light(){return this.reduced.matches?.24:1}
}
