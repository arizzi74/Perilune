import type {FlightFrame} from './abi'

type Source={
 pipeline:GPURenderPipeline
 resources:GPUBindGroup
 program?:{code:{label:string}}
 offset:number
 bytes:number
}
type Fingerprint={pipeline:GPURenderPipeline,resources:GPUBindGroup,words:Uint32Array}
type Extent={width:number,height:number}

export function fixedSky(frame:FlightFrame){
 return !!frame.flight.s.deep&&!frame.studio&&!frame.gallery&&!frame.cloudy&&!frame.aperture&&!frame.flight.jump
}

// A still view can afford more samples than a moving camera. Prefer a
// native-pixel sky, or a full 2 x 2 integration if it fits. On larger
// screens never allocate beyond the attachment budget for this device.
export function detailSize(frame:FlightFrame,coarse:boolean,sky:Extent):Extent|undefined{
 if(frame.photograph||!fixedSky(frame)||frame.quality==='low'||frame.width*frame.height>4800000)return
 const high=frame.quality==='high'
 const limit=coarse?(high?1940000:1160000):(high?4800000:2660000)
 const scale=Math.min(2,Math.sqrt(limit/(frame.width*frame.height)))
 // Prefer exact texel centers when native resolution fits. Fractional
 // supersampling introduces beating as the sample grid drifts over dust.
 const k=scale>=2?2:Math.min(1,scale)
 const width=Math.floor(k*frame.width),height=Math.floor(k*frame.height)
 if(width*height<=sky.width*sky.height*1.04)return
 return {width,height}
}

export class DeepPlate{
 private target?:GPUTextureView
 private inputs:Fingerprint[]=[]
 private size?:Extent
 private next=0
 private held=0
 status:'live'|'settling'|'refining'|'fixed'|'sharp'='live'
 get pending(){return this.status==='settling'||this.status==='refining'}
 private same(sources:Source[],heap:ArrayBuffer){
  if(this.inputs.length!==sources.length)return false
  for(let i=0;i<sources.length;i++){
   const old=this.inputs[i],draw=sources[i]
   if(old.pipeline!==draw.pipeline||old.resources!==draw.resources||old.words.byteLength!==draw.bytes)return false
   const words=new Uint32Array(heap,draw.offset,draw.bytes/4)
   for(let j=0;j<words.length;j++)if(old.words[j]!==words[j])return false
  }
  return true
 }
 reset(){
  this.target=undefined;this.inputs=[];this.size=undefined;this.next=0;this.held=0;this.status='live'
 }
 // Compare the actual uniform blocks sent to the GPU. These two shaders
 // use fixed screen geometry and an immutable noise texture. Reject any
 // other pass, including the two skies on either side of a moving portal.
 step(frame:FlightFrame,sky:{colour:GPUTextureView}&Extent,sources:Source[],heap:ArrayBuffer,size?:Extent){
  if(!fixedSky(frame)||sources[0]?.program?.code.label!=='deep-field'||
      sources.slice(1).some(d=>d.program?.code.label!=='deep-galaxy')){
   if(this.target)this.reset()
   return {draw:true}
  }
  if(this.target!==sky.colour||this.size?.width!==size?.width||this.size?.height!==size?.height||!this.same(sources,heap)){
   this.target=sky.colour;this.size=size;this.next=this.held=0
   this.inputs=sources.map(s=>({pipeline:s.pipeline,resources:s.resources,words:new Uint32Array(heap,s.offset,s.bytes/4).slice()}))
   this.status=size?'settling':'fixed'
   return {draw:true}
  }
  if(!size||this.next===size.height||++this.held<2)return {draw:false}
  // Keep the entire moving-camera sky visible until the second layer is
  // complete. Align boundaries to derivative quads and never expose tiles.
  const row=this.next
  const area=Math.max(48000,Math.floor(sky.width*sky.height*.33))
  const rows=Math.max(2,2*Math.floor(area/(2*size.width)))
  this.next=Math.min(size.height,row+rows)
  this.status=this.next===size.height?'sharp':'refining'
  return {draw:false,strip:{row,height:this.next-row}}
 }
}
