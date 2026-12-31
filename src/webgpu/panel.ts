import * as T from 'three'

// The map and observatory share the flight device. A separate input element
// keeps chart picking, focus and gestures intact on a renderer change.
export interface Plate {
 scene:T.Scene
 camera:T.Camera
 target:T.WebGLRenderTarget
 slot:string
 once?:boolean
}
export interface Instrument {
 render:(scene:T.Scene,camera:T.Camera,width:number,height:number,plate?:Plate)=>void
 dispose:()=>void
}
type Factory=(source:HTMLCanvasElement,samples:number,update:()=>void)=>Instrument
let factory:Factory|undefined
const mounted=new Set<Panel>()

export function mountInstruments(create:Factory){
 factory=create
 for(const panel of mounted)panel.reset()
 return ()=>{
  if(factory!==create)return
  factory=undefined
  for(const panel of mounted)panel.reset()
 }
}

export class Panel{
 private gl?:T.WebGLRenderer
 private instrument?:Instrument
 private blocked=false
 private ratio=1
 private width=1
 private height=1
 private plate?:Plate
 private baked?:T.WebGLRenderTarget
 constructor(private canvas:HTMLCanvasElement,private antialias:boolean,private update:()=>void){mounted.add(this)}
 get native(){return !!factory&&!this.blocked}
 get renderer(){
  if(!this.gl){
   const gl=this.gl=new T.WebGLRenderer({canvas:this.canvas,antialias:this.antialias,alpha:false,powerPreference:'low-power'})
   gl.setPixelRatio(this.ratio)
   gl.setSize(this.width,this.height,false)
  }
  return this.gl
 }
 setSize(width:number,height:number){
  this.width=width;this.height=height
  if(this.gl)this.gl.setSize(width,height,false)
 }
 setPixelRatio(d:number){this.ratio=d;this.gl?.setPixelRatio(d)}
 getPixelRatio(){return this.ratio}
 prepare(plate:Plate){this.plate=plate}
 render(scene:T.Scene,camera:T.Camera){
  const auxiliary=this.plate
  this.plate=undefined
  if(factory&&!this.blocked){
   try{
    this.instrument??=factory(this.canvas,this.antialias?4:1,this.update)
    this.instrument.render(scene,camera,Math.max(1,Math.floor(this.width*this.ratio)),
     Math.max(1,Math.floor(this.height*this.ratio)),auxiliary)
    return
   }catch(error){
    if(import.meta.env.DEV)console.warn('WebGL instrument:',String(error))
    this.blocked=true;this.reset(false)
   }
  }
  const renderer=this.renderer
  if(auxiliary&&(!auxiliary.once||this.baked!==auxiliary.target)){
   const previous=renderer.getRenderTarget()
   renderer.setRenderTarget(auxiliary.target)
   try{renderer.render(auxiliary.scene,auxiliary.camera)}
   finally{renderer.setRenderTarget(previous)}
   this.baked=auxiliary.target
  }
  renderer.render(scene,camera)
 }
 reset(retry=true){
  this.instrument?.dispose();this.instrument=undefined
  if(retry){this.blocked=false;this.update()}
 }
 dispose(){
  mounted.delete(this)
  this.reset(false)
  this.gl?.dispose()
  this.gl=undefined
 }
}
