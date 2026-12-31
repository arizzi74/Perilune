import {photoSampling} from './photo-samples'
import {framePixelLimit,photoPixelLimit} from '../expedition/optics/resolution'
import type {FlightFrame} from './abi'
import {FlightDraw} from './draw'
import {Film,frameSize} from './film'
import {Unavailable} from './pipelines'
import {WeatherField} from './weather'
import {Geodesics} from './lens'
import {GalaxyField} from './galaxy'
import {Passage} from './passage'
import {NativeInstrument} from './instrument'
import {mountInstruments} from './panel'
import {FrameTiming} from './timing'
import type {Aperture} from '../view/fold'

export type NativeStatus='ready'|'waiting'|'unavailable'
export class NativeFlight{
 readonly output=document.createElement('canvas')
 private readonly ctx:GPUCanvasContext
 readonly draw:FlightDraw
 private readonly film:Film
 private readonly weather:WeatherField
 private readonly lens:Geodesics
 private readonly galaxy:GalaxyField
 private passage?:Passage
 private readonly coarse=matchMedia('(pointer:coarse)').matches
 private closed=false
 private recent=''
 private unmount:()=>void
 private timer?:FrameTiming
 measure=false
 get gpuTime(){return this.timer?.milliseconds}
 get supportsTiming(){return this.device.features.has('timestamp-query')}
 frames=0
 constructor(public readonly device:GPUDevice,private source:HTMLCanvasElement,private failed:(reason:unknown)=>void){
  const output=this.output
  output.id='optical-image'
  const context=output.getContext('webgpu')
  if(!context)throw new Error('Cannot open a WebGPU canvas')
  this.ctx=context
  output.hidden=true
  output.dataset.renderer='webgpu'
  output.setAttribute('aria-hidden','true')
  const lose=(e:unknown)=>{if(!this.closed)this.failed(e)}
  device.lost.then(lose)
  device.addEventListener('uncapturederror',event=>lose(event.error))
  const format=navigator.gpu.getPreferredCanvasFormat()
  context.configure({device,format,alphaMode:'opaque'})
  this.draw=new FlightDraw(device,lose)
  this.film=new Film(device,format,this.draw.textures)
  this.weather=new WeatherField(device)
  this.lens=new Geodesics(device)
  this.galaxy=new GalaxyField(device)
  source.after(output)
  this.unmount=mountInstruments((canvas,samples,update)=>new NativeInstrument(device,this.draw,canvas,samples,update))
 }
 get status(){return this.recent}
 releasePhoto(){this.film.releasePhoto()}
 get photoLimit(){return photoPixelLimit(this.coarse)}
 wait(){return this.draw.shaders.wait()}
 hasArrival(gate:Aperture){return !this.closed&&(this.passage?.hasArrival(gate)??false)}
 preview(frame:FlightFrame,aperture:Aperture){
  if(this.closed)return false
  try{
   const plan=this.draw.prepare(frame,1)
   if(!plan)return false
   const gate=this.passage??=new Passage(this.device)
   const encoder=this.device.createCommandEncoder({label:'Arrival orbit'})
   gate.preview(encoder,frame,aperture)
   this.galaxy.update(encoder,frame)
   this.draw.renderSky(encoder,frame,plan,gate.to.layer,
    (slot,mat)=>gate.arrival(slot,mat)??this.galaxy.resolve(slot,mat))
   this.device.queue.submit([encoder.finish()])
   gate.captured(aperture)
   return true
  }catch(error){
   if(!(error instanceof Unavailable))this.failed(error)
   return false
  }
 }
 render(frame:FlightFrame):NativeStatus{
  if(this.closed)return 'unavailable'
  const {width:w,height:h}=frame
  if(w<2||h<2||Math.max(w,h)>this.device.limits.maxTextureDimension2D||w*h>(frame.photograph?this.photoLimit:framePixelLimit))return 'unavailable'
  try{
   const dimensions=frameSize(frame,this.coarse,!!this.film.transient)
   const plan=this.draw.prepare(frame,dimensions.samples)
   if(!frame.aperture&&this.passage){this.passage.dispose();this.passage=undefined}
   if(frame.aperture&&!(this.passage??=new Passage(this.device)).ready(frame.aperture))return 'waiting'
   if(!plan)return 'waiting'
   if(this.output.width!==w)this.output.width=w
   if(this.output.height!==h)this.output.height=h
   const photo=photoSampling(frame,this.coarse,dimensions.samples,!!(plan.local.length||plan.orbital.length||plan.foreground.length))
   this.film.resize(dimensions,photo,!!(frame.foreground||frame.orbital))
   const encoder=this.device.createCommandEncoder({label:'Flight frame'})
   const timer=this.measure&&this.supportsTiming?(this.timer??=new FrameTiming(this.device)):undefined
   const stamp=timer?.begin(encoder)
   if(!frame.studio&&frame.gallery?.ease!==1){
    this.weather.update(encoder,frame)
    this.lens.update(encoder,frame)
    this.galaxy.update(encoder,frame)
   }
   this.draw.render(encoder,frame,plan,this.film.sky,this.film.local,
    (slot,material)=>this.weather.resolve(slot,material)??this.lens.resolve(slot)??this.galaxy.resolve(slot,material)??this.passage?.resolve(slot),
    this.passage?.from.layer,this.film.still(frame,this.coarse),this.film.photo)
   this.film.finish(encoder,frame,this.ctx.getCurrentTexture().createView(),this.weather,stamp,this.draw.skyDetail.status==='sharp')
   if(stamp)timer!.resolve(encoder)
   this.device.queue.submit([encoder.finish()])
   if(stamp)void timer!.sample()
   this.frames++
   this.recent=''
   if(this.output.hidden)this.output.hidden=false
   if(this.output.style.filter!==this.source.style.filter)this.output.style.filter=this.source.style.filter
   return 'ready'
  }catch(error){
   this.draw.skyDetail.reset()
   if(error instanceof Unavailable){
    if(import.meta.env.DEV&&this.recent!==error.message)console.warn('WebGL scene:',error.message)
    this.recent=error.message
   }else this.failed(error)
   return 'unavailable'
  }
 }
 hide(){
  if(!this.output.hidden){this.output.hidden=true;this.film.reset()}
 }
 dispose(){
  if(this.closed)return
  this.closed=true
  this.unmount()
  this.timer?.dispose()
  this.output.remove()
  this.ctx.unconfigure()
  this.passage?.dispose();this.draw.dispose();this.weather.dispose();this.lens.dispose();this.galaxy.dispose();this.film.dispose()
  this.device.destroy()
 }
}
