/// <reference types="webxr" />
import type {PerspectiveCamera} from 'three'
import {Q,RAD,clamp,v} from '../../sim/math'
import type {Controls} from '../../ui/controls'
import {icon} from '../../ui/icons'
import {normalize} from './inputs'

type Pose={p:ReturnType<typeof v>,q:Q,projection?:Float32Array}
const pose=():Pose=>({p:v(),q:new Q()})
const point=(p:DOMPointReadOnly)=>v(p.x,p.y,p.z)
const rotation=(q:DOMPointReadOnly)=>new Q(q.x,q.y,q.z,q.w)
export class Headset{
 supported=false
 active=false
 starting=false
 private session?:XRSession
 private space?:XRReferenceSpace
 private layer?:XRWebGLLayer
 private resolve?:{buffer:WebGLFramebuffer,target:WebGLRenderbuffer,w:number,h:number}
 private zero?:Pose
 private eye=pose()
 private last=0
 private armed=false
 private trigger=false
 private controlCraft?:Controls['f']['s']
 private lookPointer?:{id:number,x:number,y:number}
 private panel=document.createElement('div')
 private restoreView?:()=>void
 private awake=false
 private screenYaw=0
 private screenPitch=0
 private power=0
 constructor(private c:Controls,private refresh:()=>void,private notice:(s:string)=>void){
  const detect=()=>{void navigator.xr?.isSessionSupported('immersive-vr').then(ok=>{
   this.supported=ok;this.refresh()
  }).catch(()=>{})}
  detect()
  navigator.xr?.addEventListener('devicechange',detect)
  const p=this.panel
  p.id='stereo';p.hidden=true
  p.innerHTML='<button data-stereo="pause" aria-label="Toggle pause">'+icon('Pause',18)+'</button>'+
   '<button data-stereo="center" aria-label="Recenter">'+icon('Focus')+'</button>'+
   '<button data-stereo="exit" aria-label="Leave stereo view">'+icon('X',19)+'</button>'
  p.addEventListener('click',e=>{
   const action=(e.target as Element).closest<HTMLElement>('[data-stereo]')?.dataset.stereo
   if(action==='exit')this.close()
   else if(action==='center')this.recenter()
   else if(action==='pause')this.pause()
  })
  document.body.append(p)
  window.addEventListener('keydown',e=>{
   if(!this.active||e.repeat||e.altKey||e.metaKey||e.isComposing)return
   if(e.key==='Escape')this.close()
   else if(e.code==='KeyP')this.pause()
   else if(e.code==='KeyC')this.recenter()
   else return
   e.preventDefault();e.stopImmediatePropagation()
  },true)
  const canvas=c.hud.view.canvas
  canvas.addEventListener('pointerdown',e=>{
   if(!this.active||this.session||this.lookPointer!==undefined)return
   this.lookPointer={id:e.pointerId,x:e.clientX,y:e.clientY}
   canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove',e=>{
   const prior=this.lookPointer
   if(!this.active||this.session||prior?.id!==e.pointerId||!canvas.hasPointerCapture(e.pointerId))return
   // WebKit can report zero movementX/Y throughout a captured drag.
   this.screenYaw=clamp(this.screenYaw-(e.clientX-prior.x)*.004,-2.81,2.81)
   this.screenPitch=clamp(this.screenPitch-(e.clientY-prior.y)*.004,-1.34,1.34)
   prior.x=e.clientX;prior.y=e.clientY
  })
  for(const name of ['pointerup','pointercancel','lostpointercapture'] as const)canvas.addEventListener(name,e=>{
   if(this.lookPointer?.id===e.pointerId)this.lookPointer=undefined
  })
  window.addEventListener('pagehide',()=>{if(this.active)this.close()})
  canvas.addEventListener('webglcontextlost',()=>{if(this.active)this.close()})
 }
 releaseInputs(){
  if(!this.active)return
  const canvas=this.c.hud.view.canvas,pointer=this.lookPointer?.id
  this.lookPointer=undefined
  if(pointer!==undefined&&canvas.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer)
  this.disarm()
  this.last=0
 }
 private pause(){
  const f=this.c.f
  this.releaseInputs()
  f.paused=!f.paused
  this.panel.querySelector('button')!.innerHTML=icon(f.paused?'Play':'Pause',18)
 }
 get immersive(){return this.active&&!!this.session}
 private recenter(){
  this.zero=undefined;this.screenPitch=this.screenYaw=0
  this.c.exp.equipment.gyro.recenter()
 }
 private poseCamera=(camera:PerspectiveCamera)=>{
  const {eye}=this
  camera.position.add(eye.p.clone().applyQuaternion(camera.quaternion))
  camera.quaternion.multiply(eye.q)
  if(eye.projection){
   camera.projectionMatrix.fromArray(eye.projection)
   camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
   const m=camera.projectionMatrix.elements
   camera.fov=2*Math.atan(1/m[5])/RAD;camera.aspect=m[5]/m[0]
  }else{
   camera.fov=76;camera.near=.04
   camera.updateProjectionMatrix()
  }
  camera.updateMatrixWorld()
 }
 private begin(){
  const c=this.c,view=c.hud.view
  c.exp.close();c.prepareOverlay()
  this.power=c.f.s.throttle;this.trigger=false;this.armed=false
  this.controlCraft=c.f.s
  this.active=true;this.last=0;this.recenter()
  this.restoreView=view.rig.savePose(c.f);view.rig.update(c.f,0)
  view.rig.change('cockpit')
  this.panel.hidden=false
  this.panel.querySelector('button')!.innerHTML=icon(c.f.paused?'Play':'Pause',18)
  document.body.classList.add('in-headset')
  view.cameraEffect=this.poseCamera
 }
 private release(){
  if(!this.active)return
  this.releaseInputs()
  this.active=false
  this.controlCraft=undefined
  const c=this.c,view=c.hud.view
  c.f.axes.setScalar(0)
  this.session=undefined;this.layer=undefined;this.space=undefined
  this.panel.hidden=true;document.body.classList.remove('in-headset')
  this.eye=pose()
  if(this.resolve){
   const gl=view.renderer.getContext()
   gl.deleteRenderbuffer(this.resolve.target);gl.deleteFramebuffer(this.resolve.buffer)
   this.resolve=undefined
  }
  view.renderer.setScissorTest(false)
  view.cameraEffect=undefined
  view.renderer.resetState();view.resize()
  view.renderer.setViewport(0,0,view.canvas.width/view.ratio,view.canvas.height/view.ratio)
  this.restoreView?.();this.restoreView=undefined
  c.release();c.hud.update(true)
 }
 close(){
  if(this.session)void this.session.end().catch(()=>this.release())
  else this.release()
 }
 phone(){
  if(this.active||this.starting)return
  const allowed=this.c.exp.equipment.gyro.enabled
  this.begin()
  this.awake=allowed
 }
 async open(){
  if(this.active||this.starting||!navigator.xr||!this.supported)return
  const gl=this.c.hud.view.renderer.getContext() as WebGL2RenderingContext
  this.starting=true
  let session:XRSession|undefined
  try{
   session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor']})
   await gl.makeXRCompatible()
   const layer=new XRWebGLLayer(session,gl,{antialias:false,depth:false,stencil:false,alpha:false,framebufferScaleFactor:.78})
   session.updateRenderState({baseLayer:layer,depthNear:.035,depthFar:230000})
   const space=await session.requestReferenceSpace('local')
   this.layer=layer;this.space=space;this.session=session
   this.begin()
   session.addEventListener('end',()=>this.release(),{once:true})
   session.addEventListener('inputsourceschange',()=>this.disarm())
   session.addEventListener('visibilitychange',()=>{
    if(session?.visibilityState!=='visible'){
     this.releaseInputs();this.c.f.paused=true
     this.panel.querySelector('button')!.innerHTML=icon('Play',18)
    }
   })
   session.addEventListener('squeeze',e=>{
    if(session?.visibilityState==='visible')e.inputSource.handedness==='right'?this.recenter():this.pause()
   })
   space.addEventListener('reset',()=>{this.disarm();this.recenter()})
   session.requestAnimationFrame(this.headFrame)
  }catch{
   if(session)await session.end().catch(()=>{})
   this.release()
   this.notice('Headset unavailable. Check VR permission or use the split-screen viewer.')
  }finally{this.starting=false;this.refresh()}
 }
 private clearThrust(){
  if(this.trigger&&this.controlCraft===this.c.f.s&&!this.c.f.ap)this.c.f.setThrottle(this.power)
  this.trigger=false
 }
 private disarm(){
  this.armed=false
  this.clearThrust()
  this.c.f.axes.setScalar(0)
 }
 private command(session:XRSession){
  const {f}=this.c
  if(this.controlCraft!==f.s){this.disarm();this.controlCraft=f.s}
  let available=false,demand=0,pitch=0,yaw=0,roll=0
  for(const src of session.inputSources){
   const b=src.gamepad
   if(!b||b.mapping!=='xr-standard'||src.targetRayMode!=='tracked-pointer')continue
   available=true
   if(src.handedness==='left'){
    pitch=normalize(b.axes[3]??0,.19)
    yaw=-normalize(b.axes[2]??0,.19)
   }else if(src.handedness==='right'){
    demand=clamp(b.buttons[0]?.value??0)
    roll=-normalize(b.axes[2]??0,.19)
   }
  }
  if(!available||session.visibilityState!=='visible'||f.paused){this.disarm();return}
  if(!this.armed){
   this.armed=demand<.05&&!(pitch||yaw||roll)
   return
  }
  f.axes.set(pitch,yaw,roll)
  if(demand>.075){
   if(!this.trigger){this.power=f.ap?0:f.s.throttle;this.trigger=true}
   f.setThrottle(demand)
  }else this.clearThrust()
 }
 private step(dt:number){
  const {f,sound,exp}=this.c
  f.advance(dt);exp.studio.tape.record(f,dt)
  if(f.s.destroyed||f.plunge){this.close();return false}
  sound.update(f)
  if(this.immersive)exp.score.tick(f,false,false,false,false)
  return true
 }
 private present(gl:WebGL2RenderingContext,frame:WebGLFramebuffer,x:number,y:number,width:number,height:number){
  // The drawing buffer is multisampled on some devices. WebGL forbids
  // even a translation in the first resolve, so resolve at the origin
  // before placing the two single-sample eyes in the headset framebuffer.
  if(!this.resolve){
   const target=gl.createRenderbuffer(),buffer=gl.createFramebuffer()
   if(!target||!buffer)throw Error('Missing stereo resolve buffer')
   this.resolve={buffer,target,w:0,h:0}
  }
  const r=this.resolve
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null)
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,r.buffer)
  if(r.w!==width||r.h!==height){
   gl.bindRenderbuffer(gl.RENDERBUFFER,r.target)
   gl.renderbufferStorage(gl.RENDERBUFFER,gl.RGBA8,width,height)
   gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,r.target)
   gl.bindRenderbuffer(gl.RENDERBUFFER,null)
   r.w=width;r.h=height
  }
  gl.blitFramebuffer(0,0,width,height,0,0,width,height,gl.COLOR_BUFFER_BIT,gl.NEAREST)
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,r.buffer)
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,frame)
  gl.blitFramebuffer(0,0,width,height,x,y,x+width,y+height,gl.COLOR_BUFFER_BIT,gl.NEAREST)
  gl.bindFramebuffer(gl.FRAMEBUFFER,null)
 }
 private headFrame=(time:number,frame:XRFrame)=>{
  const {session}=frame
  if(!this.active||this.session!==session||!this.space||!this.layer)return
  const pose=frame.getViewerPose(this.space),view=this.c.hud.view,renderer=view.renderer
  const gl=renderer.getContext() as WebGL2RenderingContext
  const dt=this.last?clamp((time-this.last)*.001,.001,.1):1/90
  this.last=time
  try{
   if(pose&&session.visibilityState==='visible'){
    this.command(session)
    if(!this.step(dt))return
    this.zero??={p:point(pose.transform.position),q:rotation(pose.transform.orientation).invert()}
    for(const eye of pose.views){
     const window=this.layer.getViewport(eye)
     if(!window)continue
     const {x,y,width,height}=window
     this.eye.p.copy(point(eye.transform.position)).sub(this.zero.p).applyQuaternion(this.zero.q)
     this.eye.q.copy(this.zero.q).multiply(rotation(eye.transform.orientation))
     this.eye.projection=eye.projectionMatrix
     // The existing atmosphere, warp and surface passes all resolve to the
     // same WebGL backbuffer. Resolve each rendered eye at 1:1 into the
     // WebXR layer, using the headset's actual asymmetric frustum.
     if(view.canvas.width!==width||view.canvas.height!==height||renderer.getPixelRatio()!==1){
      renderer.setPixelRatio(1);renderer.setSize(width,height,false)
     }
     view.rig.camera.aspect=width/height
     view.draw(this.c.f,eye===pose.views[0]?dt:0)
     this.present(gl,this.layer.framebuffer,x,y,width,height)
    }
   }else this.releaseInputs()
   session.requestAnimationFrame(this.headFrame)
  }catch{
   gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null)
   this.close();this.notice('Headset display interrupted. Returning to the flight deck.')
  }
 }
 frame(dt:number){
  if(!this.active||this.session||!this.step(dt))return
  const c=this.c,view=c.hud.view,r=view.renderer
  const width=view.canvas.width/r.getPixelRatio(),height=view.canvas.height/r.getPixelRatio()
  const yaw=new Q().setFromAxisAngle(v(0,1,0),this.screenYaw)
  yaw.multiply(new Q().setFromAxisAngle(v(1,0,0),this.screenPitch))
  if(this.awake){
   const proxy=view.rig.camera.clone()
   proxy.quaternion.copy(yaw);c.exp.equipment.gyro.frame(proxy,dt);yaw.copy(proxy.quaternion)
  }
  view.rig.camera.aspect=width*.5/height
  r.setScissorTest(true)
  try{
   for(let j=0;j<2;j++){
    r.setViewport(j*width*.5,0,width*.5,height)
    r.setScissor(j*width*.5,0,width*.5,height)
    this.eye.p.set(j?.032:-.032,0,0).applyQuaternion(yaw)
    this.eye.q.copy(yaw);this.eye.projection=undefined
    view.draw(c.f,j===0?dt:0)
   }
  }finally{
   r.setScissorTest(false);r.setViewport(0,0,width,height)
  }
 }
}
