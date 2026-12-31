import * as T from 'three'
import {Flight} from '../sim/flight'
import {instruments} from '../sim/telemetry'
import {B} from '../sim/world'
import {clamp,forward,right,up,smooth,v,Q,TAU} from '../sim/math'
import {isPort,linerFrame,linerRadius,linerClearance,passageTurn,throughPoint,toBore,halfBore,type LinerFrame,type PortId} from '../sim/heighliner'
import {HeighlinerModel} from './heighliner-model'
import {ImperialTraffic,regionalHull,trafficReach} from './imperial-traffic'
import type {Celestial} from './celestial'
import type {Aperture,ArrivalCamera} from './fold'
import plateVertex from './fold.vert?raw'
import plateFragment from './heighliner.frag?raw'
import lightVertex from './heighliner-lights.vert?raw'
import lightFragment from './heighliner-lights.frag?raw'

// Angular culling in planet-local coordinates. Far from a Heighliner
// even its 24 km silhouette is subpixel. Never draw it through a world.
export function visibleLiner(f:Flight,camera:T.PerspectiveCamera,tracking=false){
 const id=f.s.primary
 if(!isPort(id)||f.s.deep||f.jump||f.falling||f.port||f.d.alt<0)return
 const targeted=tracking&&f.gateTarget===id
 const p=f.s.p.clone().add(camera.position)
 if(!targeted&&Math.abs(p.length()-linerRadius(id))>24e6)return
 const frame=linerFrame(id,f.time)
 const rel=frame.p.clone().sub(p),length=rel.length()
 // Beyond the exit the liner itself is behind the camera. Its outbound
 // flights are still in front, silhouetted against the destination.
 if(!targeted&&length>24e6)return
 if(length>23000&&forward(camera.quaternion).dot(rel)<-15000){
  if(length>=trafficReach||!regionalHull(id)&&!regionalHull(f.liners.links[id]))return
 }
 if(length>240000){
  // Stretch the polar axis to test the entire host ellipsoid. Using
  // just the minor radius would expose targets behind a giant's limb.
  const {pole,r,b}=B[id],stretch=(r/b)**2-1
  const y=p.dot(pole),dy=rel.dot(pole)
  const k=clamp(-(p.dot(rel)+stretch*y*dy)/(rel.lengthSq()+stretch*dy*dy))
  if(k>0&&k<1&&p.addScaledVector(rel,k).lengthSq()+stretch*(y+k*dy)**2<r*r)return
 }
 return frame
}

function runningLights(){
 const g=new T.BufferGeometry(),pts=[],uv=[],indices=[]
 for(let i=0;i<12;i++){
  const a=TAU*(i+.5)/12,c=Math.cos(a),s=Math.sin(a)
  for(let j=0;j<52;j++){
   const k=pts.length/3
   const z=(j-25.5)*442
   for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
    pts.push(4262*c-s*x*100,4262*s+c*x*100,z+y*158)
    uv.push(x*.5+.5,y*.5+.5)
   }
   indices.push(k,k+1,k+2,k,k+2,k+3)
  }
 }
 g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(indices)
 const signal=new T.Vector3()
 const mesh=new T.Mesh(g,new T.ShaderMaterial({
  uniforms:{signalPhase:{value:signal}},vertexShader:lightVertex,fragmentShader:lightFragment,
  blending:T.AdditiveBlending,premultipliedAlpha:true,transparent:true,side:T.DoubleSide,depthTest:true,depthWrite:false,forceSinglePass:true
 }))
 mesh.name='Heighliner · running lights'
 mesh.renderOrder=8
 return {mesh,signal}
}

const display=()=>new T.WebGLRenderTarget(1,1,{depthBuffer:true,stencilBuffer:false})
export class HeighlinerView{
 readonly scene=new T.Scene()
 readonly camera=new T.PerspectiveCamera()
 private liner=new HeighlinerModel()
 private traffic?:ImperialTraffic
 private lamps=runningLights()
 private sun=new T.DirectionalLight(0xffebcc,4.35)
 private rim=new T.DirectionalLight(0x91bbff,.89)
 private spill=new T.HemisphereLight(0xb4cfff,0x966139,.26)
 private near=display()
 private far=display()
 private other=new Flight()
 private eye=new T.PerspectiveCamera()
 private plate=new T.Scene()
 private uniforms={
  departure:{value:this.near.texture},destination:{value:this.far.texture},
  bearing:{value:v()},across:{value:v()},above:{value:v()},observer:{value:new T.Vector4()}
 }
 // The aperture stays bidirectional after the pilot crosses. Neither
 // camera ever sees a duplicated copy of the other endpoint's plate.
 readonly gate:Aperture={scene:this.plate,jump:{crossed:false},width:1,height:1}
 private lastPair=''
 private lastLane=0
 private laneShift=0
 private still=matchMedia('(prefers-reduced-motion: reduce)')
 private pilotPosition=v()
 private reference=new Q()
 private lamp=v()
 private tint=new T.Color()
 private bounce=new T.Color()
 readonly probe={axis:v(),up:v(),origin:v(),weight:0,phase:0}
 active=false
 constructor(environment:T.Texture){
  this.scene.environment=environment
  this.scene.environmentIntensity=.16
  this.scene.add(this.liner.group,this.sun,this.rim,this.spill)
  this.liner.group.add(this.lamps.mesh)
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
   uniforms:this.uniforms,vertexShader:plateVertex,fragmentShader:plateFragment,depthWrite:false,depthTest:false
  }))
  quad.frustumCulled=false
  this.plate.add(quad)
 }
 update(f:Flight,a:LinerFrame,cam:T.PerspectiveCamera,quality:string,exterior?:PortId,tracking=false){
  const id=f.liners.links[a.id],b=linerFrame(id,f.time)
  const turn=passageTurn(a,b)
  const p=toBore(a,f.s.p)
  const cameraOffset=toBore(a,f.s.p.clone().add(cam.position))
  const distance=cameraOffset.length()
  const key=a.id+'-'+id
  if(key!==this.lastPair){this.gate.jump={crossed:false};this.lastPair=key}
  const pilot=f.liners.pilot
  const beyond=pilot?(cameraOffset.z<0)!==pilot.negative:p.z*cameraOffset.z<0
  const swapped=exterior?exterior===id:beyond&&Math.hypot(cameraOffset.x,cameraOffset.y)<4250&&
   Math.abs(cameraOffset.z)<halfBore&&Math.hypot(p.x,p.y)<4250
  const pose=a.q.clone().invert().multiply(cam.quaternion)
  const aim=forward(pose)
  // When the whole aperture is behind the eye, just the local sky
  // is visible. Keep the physical lights until the ship clears the rim.
  // A tracked side elevation sees only armour. The chord to the disk
  // must fit through both the rim and the equatorial aperture before the
  // remote sky can contribute, even at telescope magnifications.
  const endOn=halfBore*Math.hypot(cameraOffset.x,cameraOffset.y)<11000*(Math.abs(cameraOffset.z)+halfBore)
  this.active=(distance<800000||tracking&&f.gateTarget===a.id&&endOn)&&
   (swapped||aim.dot(cameraOffset)<4960*Math.hypot(aim.x,aim.y)+.001)
  const outbound=pilot?pilot.inverted:(f.liners.arrived===a.id)!==(p.z<0)
  // Use one physical lighting basis for both orbital frames. At the
  // junction the two worlds exchange roles, but the liner does not move.
  const orient=this.reference.copy(a.q)
  // Fix the light frame to one end of the pair, independent of which
  // way the pilot is travelling or whether the guidance field is on.
  const flipped=a.id>id
  if(flipped)orient.multiply(new Q().setFromAxisAngle(v(0,1),Math.PI))
  const inverse=orient.clone().invert()
  // The orbit, view and portal above follow ephemeris time. Keep local
  // animation on the flight's unpaused clock, as in the sky and cabin.
  // Otherwise a high-rate rendezvous can skip a whole convoy between
  // frames. The same clock continues through handoff and reversal.
  const animation=f.clock
  this.liner.update(animation,distance,quality==='low',!!f.liners.pilot)
  this.lamps.mesh.visible=distance<240000
  // Keep the lights and their reflection in phase when reversing or
  // disengaging the guidance field. Change their speed's sign in place.
  const phase=(animation*2.7)%TAU,lane=flipped===outbound?1:-1
  if(this.lastLane&&this.lastLane!==lane)this.laneShift=(-2*phase-this.laneShift)%TAU
  this.lastLane=lane
  this.lamps.signal.set(this.still.matches?0:phase+this.laneShift,0,lane)
  this.sun.position.set(-.82,1.14,.42)
  this.rim.position.set(.9,-.35,-.83)
  this.spill.position.set(.1,.94,-.21)
  this.camera.copy(cam)
  this.camera.position.add(f.s.p).sub(a.p).applyQuaternion(inverse)
  this.camera.quaternion.premultiply(inverse).normalize()
  const probe=this.probe
  probe.axis.set(0,0,1).applyQuaternion(orient)
  probe.up.set(0,1,0).applyQuaternion(orient)
  this.pilotPosition.copy(f.s.p).sub(a.p).applyQuaternion(inverse)
  // The planet-facing mouths exchange roles at the junction. Interpolate
  // their reflected colours in the same fixed frame as the vault lights.
  this.bounce.set(B[flipped?a.id:id].color).lerp(this.tint.set(B[flipped?id:a.id].color),
   smooth(this.pilotPosition.z,-halfBore,halfBore))
  probe.origin.copy(this.pilotPosition).divideScalar(4262)
  probe.phase=this.lamps.signal.x*lane
  probe.weight=(1-smooth(Math.abs(p.z),halfBore-1700,halfBore+8100))*(1-smooth(Math.hypot(p.x,p.y),4000,4750))
  // Eliminate sub-metre depth quantization along the vault, without
  // clipping the pilot's centimetre-scale cockpit geometry.
  this.camera.near=Math.max(2,distance-15500,Math.min(135,(4250-Math.hypot(cameraOffset.x,cameraOffset.y))*.18))
  this.camera.far=Math.max(30000,distance+15500)
  if(regionalHull(a.id)||regionalHull(id)){
   if(!this.traffic){
    this.traffic=new ImperialTraffic()
    this.scene.add(this.traffic.group)
   }
   this.traffic.update(a.id,id,animation,this.camera,swapped,quality==='low',this.pilotPosition,linerClearance(f.s),tracking)
  }else if(this.traffic)this.traffic.group.visible=false
  this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld()
  if(!this.active)return
  const {other,eye,uniforms:u}=this
  other.e=f.e
  other.clock=f.clock
  // Both ends see the same Jupiter, including after a replay or a reset.
  other.odyssey=f.odyssey
  other.s.place(id,throughPoint(a,b,f.s.p,turn),b.u)
  other.d=instruments(other.s,other.e)
  other.target=a.id
  eye.copy(cam)
  eye.position.applyQuaternion(turn);eye.quaternion.premultiply(turn).normalize()
  eye.updateMatrixWorld()
  // Transform the actual pixel projection, including the off-centre
  // projection used for very large photographs, into the bore frame.
  const proj=cam.projectionMatrix.elements
  u.across.value.copy(right(pose)).divideScalar(proj[0])
  u.above.value.copy(up(pose)).divideScalar(proj[5])
  u.bearing.value.copy(forward(pose)).addScaledVector(u.across.value,proj[8]).addScaledVector(u.above.value,proj[9])
  u.observer.value.set(cameraOffset.x/4960,cameraOffset.y/4960,(cameraOffset.z||.00001)/4960,swapped?-1:1)
 }
 private capture(renderer:T.WebGLRenderer,sky:Celestial,eye:T.PerspectiveCamera,target:T.WebGLRenderTarget){
  const previous=renderer.getRenderTarget()
  try{
   renderer.setRenderTarget(target);renderer.clear()
   renderer.render(sky.scene,eye)
  }finally{renderer.setRenderTarget(previous)}
 }
 // Render the live sky through the other end first. A shared Celestial
 // keeps textures resident and is then restored for the local pass.
 prepare(renderer:T.WebGLRenderer|ArrivalCamera,sky:Celestial,quality:string,stars:number){
  const native='capture' in renderer
  const {gate,eye,other}=this
  const {width:w,height:h}=native?renderer.canvas:renderer.domElement
  const limit=quality==='low'?840000:quality==='high'?4200000:2200000
  const scale=Math.min(1,Math.sqrt(limit/Math.max(1,w*h)))
  gate.width=Math.max(2,Math.round(w*scale));gate.height=Math.max(2,Math.round(h*scale))
  sky.update(other,eye,(native?renderer.ratio:renderer.getPixelRatio())*scale,quality==='low',stars,false,true)
  for(const entry of sky.planets.values())entry.material.uniforms.exposure.value=1
  // Unlike a fixed jump preview the remote eye moves every frame. When
  // a new sky pipeline is still compiling, a plate for the previous gaze
  // must not be considered ready just because the two ports still match.
  if(native){
   if(!renderer.capture(other,eye,gate))gate.jump={crossed:false}
  }
  else{
   this.far.setSize(gate.width,gate.height);this.near.setSize(gate.width,gate.height)
   this.capture(renderer,sky,eye,this.far)
  }
 }
 drawSky(renderer:T.WebGLRenderer,sky:Celestial,cam:T.PerspectiveCamera){
  this.capture(renderer,sky,cam,this.near)
  renderer.clear()
  renderer.render(this.plate,cam)
 }
 illuminate(key:T.DirectionalLight,fill:T.DirectionalLight,ambient:T.HemisphereLight){
  const {x,y,z}=this.pilotPosition,d=Math.abs(z),radius=Math.hypot(x,y)
  const gap=Math.max(0,d-halfBore)
  const reach=(1-smooth(gap,56000,154000))*(1-smooth(radius,5000+.035*gap,10600+.17*gap))
  if(reach<=0)return
  const inside=(1-smooth(d,halfBore-1700,halfBore+8100))*(1-smooth(radius,4400,7000))
  const {lamp,tint,reference:q,bounce}=this
  // Pool the upper strips at the mouth into a single grazing light. The
  // same strip backlights an arriving ship and rakes the stern on exit.
  // A wider, softer pool takes over in the tube, opposite the warm key.
  const pool=reach/(1+(gap/44000)**2)
  const mouth=11510*clamp(z/halfBore,-1,1)
  lamp.set(1160-x,4430-y,mouth-z-3860*inside).applyQuaternion(q)
  fill.position.lerp(lamp.setLength(fill.position.length()),reach)
  fill.color.lerp(tint.set(0xffe6c6).lerp(bounce,.18).lerp(this.spill.color,inside),reach)
  fill.intensity=T.MathUtils.lerp(fill.intensity,4.2+.65*inside,pool)

  ambient.position.lerp(lamp.set(0,1,0).applyQuaternion(q),reach)
  ambient.color.lerp(tint.set(0xd0e3ff).lerp(bounce,.24),reach)
  ambient.groundColor.lerp(tint.set(0xe3af82).lerp(bounce,.44),reach)
  ambient.intensity=T.MathUtils.lerp(ambient.intensity,2.1,pool)
  if(inside<=0)return
  // The three pairs of bronze collars in sanctuary() are centred at
  // these distances. Keep the wash tied to the hull, even while paused.
  const offset=Math.min(Math.abs(d-3800),Math.abs(d-6310),Math.abs(d-9052))
  const shine=1/(1+(offset/920)**2)
  const range=key.position.distanceTo(key.target.position)
  lamp.set(-2950-x,3200-y,4420).applyQuaternion(q).setLength(range)
  key.position.lerp(lamp.add(key.target.position),inside)
  key.position.sub(key.target.position).setLength(range).add(key.target.position)
  key.color.lerp(tint.set(0xffdda3),inside)
  key.intensity=T.MathUtils.lerp(key.intensity,3.8+1.6*shine,inside)
 }
 release(){
  this.active=false
  const rows=this.traffic?.group
  if(rows?.visible){
   rows.visible=false
   for(const batch of rows.children)batch.visible=false
  }
  if(!this.near.width||this.near.width===1)return
  this.near.dispose();this.far.dispose()
  this.near.setSize(1,1);this.far.setSize(1,1)
 }
}
