import {Color,type Scene,type Camera} from 'three'
import {depthFormat,radianceFormat} from './pipelines'
import type {ColourLayer,FlightDraw} from './draw'
import type {NativeInput} from './abi'
import type {Instrument,Plate} from './panel'

// The galaxy plate is constant across rotations. Small body solar-depth
// maps, in contrast, are rebuilt for each new observing geometry.
class Auxiliary{
 private image:GPUTexture
 private depth:GPUTexture
 private mips?: (encoder:GPUCommandEncoder)=>void
 private layer:ColourLayer
 private ready=false
 readonly input:NativeInput
 constructor(device:GPUDevice,private draw:FlightDraw,readonly target:Plate['target']){
  const {width,height}=target,size=[width,height],usage=GPUTextureUsage.RENDER_ATTACHMENT
  const filter=target.texture.generateMipmaps
  const mipLevelCount=filter?1+Math.floor(Math.log2(Math.max(width,height))):1
  const image=this.image=device.createTexture({label:'Instrument plate',size,mipLevelCount,format:radianceFormat,
   usage:usage|GPUTextureUsage.TEXTURE_BINDING})
  this.depth=device.createTexture({label:'Instrument plate depth',size,format:depthFormat,usage})
  this.layer={colour:image.createView({mipLevelCount:1}),depth:this.depth.createView(),width,height,samples:1}
  this.input={view:image.createView(),sampler:device.createSampler(filter?{minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'}:{})}
  if(filter)this.mips=draw.textures.mipChain(image,radianceFormat,mipLevelCount)
 }
 bake(plate:Plate){
  if(this.ready&&plate.once)return true
  const backdrop=plate.slot==='shadowMapTex'?new Color(0xffffff):undefined
  return this.ready=this.draw.panel(plate.scene,plate.camera,this.layer,radianceFormat,()=>undefined,backdrop,this.mips)
 }
 dispose(){this.image.destroy();this.depth.destroy()}
}

export class NativeInstrument implements Instrument{
 private output=document.createElement('canvas')
 private ctx:GPUCanvasContext
 private format=navigator.gpu.getPreferredCanvasFormat()
 private colour?:GPUTexture
 private depth?:GPUTexture
 private auxiliary?:Auxiliary
 private waiting=false
 private closed=false
 constructor(private device:GPUDevice,private draw:FlightDraw,source:HTMLCanvasElement,private samples:number,private update:()=>void){
  const element=this.output
  element.setAttribute('aria-hidden','true')
  element.dataset.renderer='webgpu'
  element.className='instrument-image'
  element.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none'
  const context=element.getContext('webgpu')
  if(!context)throw new Error('Chart canvas unavailable')
  this.ctx=context
  context.configure({device,format:this.format,alphaMode:'opaque'})
  source.after(element)
 }
 private resize(width:number,height:number){
  if(this.depth?.width===width&&this.depth?.height===height)return
  this.colour?.destroy();this.depth?.destroy()
  this.output.width=width;this.output.height=height
  const allocation={size:[width,height],sampleCount:this.samples,usage:GPUTextureUsage.RENDER_ATTACHMENT}
  if(this.samples>1)this.colour=this.device.createTexture({...allocation,format:this.format,label:'Chart samples'})
  this.depth=this.device.createTexture({...allocation,format:depthFormat,label:'Chart depth'})
 }
 private refresh(){
  if(this.waiting)return
  this.waiting=true
  void this.draw.shaders.wait().then(()=>{
   this.waiting=false
   if(!this.closed)this.update()
  })
 }
 render(scene:Scene,camera:Camera,width:number,height:number,plate?:Plate){
  if(plate){
   if(this.auxiliary?.target!==plate.target){
    this.auxiliary?.dispose()
    this.auxiliary=new Auxiliary(this.device,this.draw,plate.target)
   }
   if(!this.auxiliary.bake(plate))return this.refresh()
  }
  this.resize(width,height)
  const target=this.ctx.getCurrentTexture().createView()
  const layer={colour:this.colour?.createView()??target,depth:this.depth!.createView(),width,height,
   samples:this.samples,resolve:this.colour?target:undefined}
  if(!this.draw.panel(scene,camera,layer,this.format,slot=>plate?.slot===slot.name?this.auxiliary?.input:undefined)){
   return this.refresh()
  }
  this.output.style.display='block'
 }
 dispose(){
  this.closed=true
  this.output.remove()
  this.colour?.destroy();this.depth?.destroy();this.auxiliary?.dispose()
  this.ctx.unconfigure()
 }
}
