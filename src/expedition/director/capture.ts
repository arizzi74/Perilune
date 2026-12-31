import {photoSize} from '../optics/resolution'
import type {View} from '../../view/view'

export type ExportMedia={file:File,url:string,summary:string}
export class Capture {
 private recording?:MediaRecorder
 private current?:MediaStream
 private disconnect?:()=>void
 private parts:Blob[]=[]
 private byteLength=0
 private start=0
 private film?:CanvasRenderingContext2D
 private next=0
 private destination?:MediaStreamAudioDestinationNode
 private active?:ExportMedia
 private downloadable=0
 private pending=false
 get busy(){return this.pending}
 get rolling(){return !!this.recording}
 get seconds(){return Math.max(0,(performance.now()-this.start)/1000)}
 get result(){return this.active}
 get canRecord(){return !!globalThis.MediaRecorder&&!!HTMLCanvasElement.prototype.captureStream}
 constructor(private view:View,private done:(media:ExportMedia)=>void,private notice:(text:string)=>void){}
 private source(blob:Blob,name:string,details:string){
  this.clear()
  const file=new File([blob],name,{type:blob.type})
  const url=URL.createObjectURL(file)
  this.active={file,url,summary:details}
  this.done(this.active)
 }
 clear(){
  if(!this.active)return
  const old=this.active.url
  this.active=undefined
  // Leave Safari time to start reading a just-downloaded blob.
  if(performance.now()-this.downloadable<3500)setTimeout(()=>URL.revokeObjectURL(old),5000)
  else URL.revokeObjectURL(old)
 }
 saved(){this.downloadable=performance.now()}
 async share(){
  if(!this.active)return
  const files=[this.active.file]
  try{
   if(navigator.canShare?.({files})){await navigator.share({files});return}
  }catch(e){if((e as Error).name==='AbortError')return}
  this.notice('Use the download button to save this file.')
 }
 dimensions(long:number){
  const v=this.view
  return photoSize(v.rig.camera.aspect,long,v.maxTextureSize,v.optics.photoLimit)
 }
 async still(draw:()=>void,long:number,name:string){
  if(this.rolling||this.pending)return
  this.pending=true
  const {view}=this,{rig}=view
  try{
   const {width,height}=this.dimensions(long)
   // A photograph may use a different sample count from the live display.
   // Finish that pipeline before reading the frame. Browser presentation
   // discards the canvas contents at the next animation frame.
   const expose=()=>{
    view.size(width,height,1)
    rig.camera.aspect=width/height
    // A one-frame photo has no time to refine the live sky. Integrate
    // directly at the requested export size before reading the canvas.
    view.optics.photograph=true
    try{draw()}finally{view.optics.photograph=false}
   }
   if(view.optics.ultraReady)await view.optics.warm(expose)
   if(!view.optics.native)expose()
   if(view.optics.output.width!==width||view.optics.output.height!==height)throw Error('Incomplete frame')
   const result=new Promise<Blob|null>(resolve=>view.optics.output.toBlob(resolve,'image/png'))
   view.resize()
   const blob=await result
   if(!blob?.size)throw Error('PNG encoding failed')
   this.source(blob,name+'.png',width+' × '+height+' · PNG')
  }catch{
   this.notice('Could not render this size. Try HD or Performance mode.')
  }finally{view.optics.releasePhoto();view.resize();this.pending=false}
 }
 // Copy the just-rendered image before the compositor discards the
 // backbuffer. A separate encoder canvas stays valid if the phone rotates.
 push(letterbox=false){
  const ctx=this.film,now=performance.now()
  if(!ctx||!this.rolling||now<this.next)return
  this.next=now+1000/30-1.5
  const src=this.view.optics.output,{width:w,height:h}=ctx.canvas
  const factor=Math.min(w/src.width,h/src.height),sw=src.width*factor,sh=src.height*factor
  ctx.fillStyle='#000'
  if(sw!==w||sh!==h)ctx.fillRect(0,0,w,h)
  ctx.drawImage(src,(w-sw)/2,(h-sh)/2,sw,sh)
  if(letterbox){const bar=Math.floor(h*.09);ctx.fillRect(0,0,w,bar);ctx.fillRect(0,h-bar,w,bar)}
  const track=this.current?.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack|undefined
  track?.requestFrame?.()
 }
 movie(name:string,audio:GainNode[]){
  if(this.rolling){this.stop();return}
  if(!this.canRecord||this.pending)return
  let type=''
  try{
   const source=this.view.optics.output
   const dest=document.createElement('canvas'),scale=Math.min(1,1920/Math.max(source.width,source.height))
   dest.width=Math.max(2,Math.round(source.width*scale*.5)*2)
   dest.height=Math.max(2,Math.round(source.height*scale*.5)*2)
   const context=dest.getContext('2d',{alpha:false})
   if(!context)throw Error('Missing recorder context')
   this.film=context;this.next=0
   const stream=this.current=dest.captureStream(30)
   if(audio.length){
    const context=audio[0].context as AudioContext
    if(context.createMediaStreamDestination){
     const sink=this.destination=context.createMediaStreamDestination()
     audio.forEach(source=>source.connect(sink))
     for(const track of sink.stream.getAudioTracks())stream.addTrack(track)
     this.disconnect=()=>{audio.forEach(source=>source.disconnect(sink))}
    }
   }
   for(const format of ['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/mp4','video/webm']){
    if(MediaRecorder.isTypeSupported(format)){type=format;break}
   }
   const rec=this.recording=new MediaRecorder(stream,{...(type?{mimeType:type}:{}),videoBitsPerSecond:9e6})
   this.parts=[];this.byteLength=0
   rec.ondataavailable=event=>{
    if(event.data.size>0){this.parts.push(event.data);this.byteLength+=event.data.size}
    if(this.seconds>60||this.byteLength>88e6)this.stop()
   }
   rec.onstop=()=>{
    const mime=rec.mimeType||type||'video/webm',extension=mime.includes('mp4')?'mp4':'webm'
    const result=new Blob(this.parts,{type:mime.split(';')[0]})
    this.cleanup()
    if(result.size)this.source(result,name+'.'+extension,(result.size/1e6).toFixed(1)+' MB · '+extension.toUpperCase())
    else this.notice('No frames recorded. Try a still image.')
   }
   rec.onerror=()=>{this.notice('Recording interrupted by the browser.');this.stop()}
   this.start=performance.now();rec.start(500)
  }catch{
   this.cleanup();this.notice('Video capture is unavailable in this browser.')
  }
 }
 stop(){
  if(this.recording&&this.recording.state!=='inactive')this.recording.stop()
 }
 private cleanup(){
  this.disconnect?.();this.disconnect=undefined;this.destination=undefined
  this.current?.getTracks().forEach(track=>track.stop())
  this.current=undefined;this.recording=undefined;this.film=undefined;this.parts=[]
 }
}
