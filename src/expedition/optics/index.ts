import {grading,shimmerClock} from '../../imperium/grading'
import {framePixelLimit} from './resolution'
import * as T from 'three'
import {Pass,ref,target} from './pass'
import {Reflections} from './reflection'
import meterShader from './meter.frag?raw'
import pupilShader from './pupil.frag?raw'
import filmShader from './present.frag?raw'
import type {Flight} from '../../sim/flight'
import type {Celestial} from '../../view/celestial'
import type {NativeFlight} from '../../webgpu/native'
import type {FlightFrame,Composition} from '../../webgpu/abi'
import type {Aperture} from '../../view/fold'
import {initialDevice,withinWarmup} from '../../webgpu/device'
import {clamp} from '../../sim/math'

export const modes=['auto','cinema','ultra','standard'] as const
export type OpticsMode=typeof modes[number]
class Film{
 sky=target(1,1,true)
 ship=target(1,1,true)
 meter=target(1,1,false,true)
 prev=target()
 next=target()
 pixel=ref(new T.Vector2())
 buffers={deep:ref(this.sky.texture),hull:ref(this.ship.texture),pixel:this.pixel}
 readout={meter:ref(this.meter.texture),last:ref(this.prev.texture),interval:ref(-1),lod:ref(1),activeExposure:ref(1)}
 finish={...this.buffers,meter:this.readout.meter,pupil:ref(this.next.texture),compensation:ref(1),spread:ref(1),msaa:ref(false),grade:ref(0),thermalTime:ref(-1)}
 measure=new Pass(meterShader,this.buffers)
 adapt=new Pass(pupilShader,this.readout)
 present=new Pass(filmShader,this.finish)
 start=-1
 alpha=1
 size(w:number,h:number,samples:number){
  if(this.ship.samples!==samples){
   this.ship.dispose();this.ship.samples=samples
  }
  this.finish.msaa.value=samples>1
  this.sky.setSize(w,h);this.ship.setSize(w,h)
  const x=Math.ceil(w/4),y=Math.ceil(h/4)
  this.meter.setSize(x,y)
  this.pixel.value.set(1/w,1/h)
  this.readout.lod.value=Math.floor(Math.log2(Math.max(x,y)))
 }
 release(){
  for(const t of [this.sky,this.ship,this.meter,this.next,this.prev])t.dispose()
  for(const p of [this.measure,this.adapt,this.present])p.mat.dispose()
 }
}
export class Optics{
 photograph=false
 private film?:Film
 private mirrors?:Reflections
 private current:OpticsMode='auto'
 private extra?:NativeFlight
 private generation=0
 private first?:Promise<void>
 private starting=false
 private warming=false
 private reason=''
 private held=0
 frames=0
 private hdr?:boolean
 private samples=0
 active=false
 ev=0
 metering=true
 glow=true
 private cutoff=0
 changed?:()=>void
 fallback?:()=>void
 get ultraReady(){return !!this.extra}
 releasePhoto(){this.extra?.releasePhoto()}
 get photoLimit(){return this.extra?.photoLimit??framePixelLimit}
 get resolvingSky(){return this.native&&!!this.extra?.draw.skyDetail.pending}
 get holdingFrame(){return this.native&&this.held>0}
 get waitingForFrame(){return !!this.extra&&(this.holdingFrame||this.reason==='waiting')}
 get preparing(){return this.starting||!!this.extra?.draw.shaders.busy}
 get native(){return !!this.extra&&!this.extra.output.hidden}
 get output(){return this.native?this.extra!.output:this.canvas}
 set timing(active:boolean){if(this.extra)this.extra.measure=active}
 get diagnostics(){
  const native=this.native?this.extra:undefined
  const {width,height}=this.output
  return {width,height,frames:this.frames,status:this.status,timing:!!native?.supportsTiming,ms:native?.gpuTime}
 }
 get capable(){return this.hdr!==false||!!navigator.gpu}
 private get r(){return this.webgl()}
 get status(){
  if(this.native)return 'Native WebGPU'
  if(this.starting||this.reason==='waiting')return 'Starting WebGPU…'
  if(this.mode==='standard'||this.hdr===false)return 'Direct WebGL 2'
  if(this.extra)return 'WebGL 2 · this view'
  return this.mode==='cinema'||this.active?'HDR · WebGL 2':'WebGL 2'
 }
 constructor(private canvas:HTMLCanvasElement,private webgl:()=>T.WebGLRenderer,mode:OpticsMode,device?:GPUDevice){
  this.current=mode
  if(device)this.first=this.start(device)
  else{
   this.checkGL()
   if(mode==='ultra'){
    this.current=this.hdr?'cinema':'standard'
    queueMicrotask(()=>this.fallback?.())
   }else if(!this.hdr)this.current='standard'
  }
 }
 private checkGL(){
  if(this.hdr!==undefined)return
  const gl=this.r.getContext() as WebGL2RenderingContext
  this.hdr=!!gl.getExtension('EXT_color_buffer_float')||!!gl.getExtension('EXT_color_buffer_half_float')
  if(this.hdr){
   const supported=Array.from<number>(gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)??[])
   this.samples=Math.max(0,...supported.filter(n=>n>1&&n<=4))
  }
 }
 private cancelNative(){
  this.generation++
  this.starting=false;this.reason=''
  this.extra?.dispose();this.extra=undefined
 }
 private async start(device?:GPUDevice){
  const turn=++this.generation
  this.starting=true
  const fail=(cause?:unknown)=>{
   if(turn!==this.generation)return
   if(cause&&import.meta.env.DEV)console.warn('WebGPU fallback',String(cause),(cause as Error)?.message)
   const alert=this.current==='ultra'
   this.cancelNative()
   if(alert)this.current=this.hdr===false?'standard':'cinema'
   this.changed?.()
   if(alert)this.fallback?.()
  }
  try{
   // A pilot explicitly switching back to WebGPU can have a busy WebGL
   // command queue. Give that request time to finish while flight continues.
   device??=await initialDevice(this.current,this.current==='ultra'?30000:4500)
   if(!device){fail();return}
   const {NativeFlight}=await import('../../webgpu/native')
   if(turn!==this.generation){device.destroy();return}
   this.extra=new NativeFlight(device,this.canvas,fail)
   this.starting=false
   this.reason='waiting';this.changed?.()
  }catch(error){device?.destroy();fail(error)}
 }
 get mode(){return this.current}
 set mode(value:OpticsMode){
  if(!modes.includes(value)||this.current===value)return
  this.cancelNative()
  this.current=value
  if(value==='ultra'||value==='auto')this.first=this.start()
  this.changed?.()
  if(this.film)this.film.start=-1
  if(value==='standard')this.release()
 }
 hide(){
  const update=this.native||this.reason
  this.extra?.hide();this.reason='';this.held=0
  if(update)this.changed?.()
 }
 async warm(draw:()=>void,budget=this.current==='ultra'?30000:8000){
  const until=performance.now()+budget
  if(!await withinWarmup(this.first,until)||!this.extra)return
  this.warming=true
  try{
   for(let i=0;i<10&&this.extra;i++){
    draw()
    if(this.native||!this.extra?.draw.shaders.busy)break
    if(!await withinWarmup(this.extra.wait(),until))break
   }
  }finally{this.warming=false}
 }
 hasArrival(gate:Aperture){return this.extra?.hasArrival(gate)??false}
 arrival(flight:Flight,sky:Celestial,camera:T.Camera,gate:Aperture,quality:string){
  if(!this.extra)return false
  const {width,height}=gate
  return this.extra.preview({flight,sky,camera,scene:gate.city,dt:0,quality,cloudy:false,ev:0,glow:false,metering:false,width,height},gate)
 }
 render(flight:Flight,sky:Celestial,camera:T.Camera,scene:T.Scene|undefined,dt:number,quality:string,cloudy:boolean,composition?:Composition){
  if(!this.extra||document.body.classList.contains('in-headset'))return false
  const {ev,metering,glow}=this,{width,height}=this.canvas
  const frame:FlightFrame={flight,sky,camera,scene,dt,quality,cloudy,ev,metering,glow,width,height,photograph:this.photograph,...composition}
  const prior=this.status
  const result=this.extra.render(frame)
  // Give an arriving scene a few frames to compile without allocating a
  // second renderer. Preserve the previous visible frame during this gap.
  if(result==='waiting'&&this.native&&!this.warming){
   this.held||=performance.now()
   if(performance.now()-this.held<180)return true
  }else this.held=0
  this.reason=result
  if(result==='ready'){
   this.frames++
   if(this.film)this.release()
   this.active=true
  }else this.extra?.hide()
  if(prior!==this.status)this.changed?.()
  return result==='ready'||result==='waiting'&&this.warming
 }
 release(){
  this.active=false
  this.film?.release();this.film=undefined
  this.mirrors?.invalidate()
 }
 begin(f:Flight,quality:string,ample:boolean){
  this.checkGL()
  const r=this.r,{width,height}=r.domElement
  const available=!!this.hdr&&!r.getRenderTarget()&&!r.getScissorTest()&&!document.body.classList.contains('in-headset')
  const auto=this.mode==='auto'
  const supported=available&&width*height<=framePixelLimit&&this.mode!=='standard'
  this.active=supported&&(!auto||quality==='high'||quality==='auto'&&ample)
  if(!this.active){
   if(this.film&&++this.cutoff>85)this.release()
   return
  }
  this.cutoff=0
  const film=this.film??=new Film()
  // The driver may only offer 4× MSAA. Bound transient memory on mobile
  // and at UHD photo sizes and use the analytic edge filter above the cap.
  const limit=matchMedia('(pointer:coarse)').matches?1200000:2850000
  film.size(width,height,width*height<=limit?this.samples:0)
  film.alpha=r.getClearAlpha()
  if(film.start!==f.startCount)film.start=-1
  r.setRenderTarget(film.sky)
 }
 foreground(){
  if(!this.active)return
  const r=this.r
  r.setClearAlpha(0)
  r.setRenderTarget(this.film!.ship)
  r.clear()
 }
 reflect(f:Flight,sky:Celestial,key:T.Color,occlusion:number){
  this.mirrors??=new Reflections()
  return this.mirrors.update(this.r,f,sky,key,occlusion)
 }
 display(){
  this.frames++
  if(this.native)this.hide()
 }
 finish(f:Flight,dt:number){
  if(!this.active)return
  const film=this.film!,r=this.r
  r.setClearAlpha(film.alpha)
  film.measure.into(r,film.meter)
  film.readout.last.value=film.prev.texture
  film.readout.interval.value=film.start!==f.startCount?-1:clamp(dt,0,.2)
  film.readout.activeExposure.value=+this.metering
  film.adapt.into(r,film.next)
  film.finish.pupil.value=film.next.texture
  film.finish.compensation.value=Math.pow(2,clamp(this.ev,-2,2))
  film.finish.spread.value=this.glow?.71:0
  film.finish.grade.value=grading(f)
  film.finish.thermalTime.value=f.port?shimmerClock(f):-1
  film.present.into(r,null)
  film.start=f.startCount
  const spare=film.prev;film.prev=film.next;film.next=spare
 }
}
