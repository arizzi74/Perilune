import * as T from 'three'
import {Id,ids,exotic,rocky,isFrontier,frontierIds} from '../sim/world'
import {mapped,newMaps,primeMaps} from './cartography'
import {parentOf} from '../sim/world'
import {noiseAtlas} from '../sim/climates'
import {terrainLayers} from '../sim/geodata'
import {cloudSeed,seedSize} from './cloud-seed'
import {updateTextureAnisotropy} from '../webgpu/textures'

export const assets=(import.meta.env?.BASE_URL??'./')+'maps/'
export const smallDevice=()=>matchMedia('(pointer:coarse)').matches||innerWidth<740
export const isPhone=()=>innerWidth<760 || innerHeight<515
function constrainedDevice(){
 const nav=navigator as Navigator&{connection?:{saveData?:boolean},deviceMemory?:number}
 const ram=nav.deviceMemory
 // These browser hints are optional. Keep the existing automatic visual
 // detail unless data saving is requested or the device reports ≤4 GiB.
 return !!nav.connection?.saveData||(ram!==undefined&&ram>0&&ram<=4)
}
export function noiseMap(size=256){
 const data=noiseAtlas(size)
 const tex=new T.DataTexture(data,size,size,T.RGBAFormat)
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.wrapS=tex.wrapT=T.RepeatWrapping
 tex.generateMipmaps=true;tex.needsUpdate=true
 return tex
}
export function blank(color:number[]){
 const tex=new T.DataTexture(new Uint8Array([...color,255]),1,1,T.RGBAFormat)
 tex.needsUpdate=true
 return tex
}
const cells=(size:number,bytes:Uint8Array)=>{
 const tex=new T.Data3DTexture(bytes,size,size,size)
 tex.format=T.RGFormat
 tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter
 tex.generateMipmaps=true;tex.needsUpdate=true
 return tex
}
interface Ref{value:T.Texture}
const earthMapWidths:Partial<Record<string,readonly number[]>>={
 earth:[8192,4096,2048,512],clouds:[8192,4096,2048],ocean:[4096,2048]
}
const mapPath=(name:string,width:number)=>assets+(name==='relief'?'slope':name)+(width||'')+(name==='clouds'?'.jpg':'.webp')
export class Textures{
 noise=noiseMap()
 droplets={value:cells(1,new Uint8Array([128,128]))}
 offsets={value:blank([128,128,128])}
 private preparing?:Promise<void>
 // Only fetch the fine structure of the cloud column on approach.
 prepareClouds(){
  if(this.preparing)return this.preparing
  this.droplets.value.dispose()
  this.droplets.value=cells(seedSize,cloudSeed())
  return this.preparing=fetch(assets+'cells.bin').then(async res=>{
   if(!res.ok)throw Error()
   const data=new Uint8Array(await res.arrayBuffer())
   const fieldSize=96**3*2
   if(data.length!==fieldSize+64**2*4)throw Error()
   const phases=new T.DataTexture(data.subarray(fieldSize),64,64,T.RGBAFormat)
   phases.wrapS=phases.wrapT=T.RepeatWrapping
   phases.needsUpdate=true
   this.offsets.value.dispose();this.offsets.value=phases
   this.droplets.value.dispose();this.droplets.value=cells(96,data.subarray(0,fieldSize))
  }).catch(()=>{console.warn('Using base cloud density')})
 }
 solar:Ref={value:blank([212,216,225])}
 low=new Map<string,T.Texture>()
 values:Record<string,Ref>={}
 high=new Map<string,T.Texture>()
 private neutral=blank([128,128,128])
 private sizes:Record<string,number>={}
 private requests:Record<string,{path:string}>={}
 private loader=new T.TextureLoader()
 private anisotropy:number
 private hardware:number
 private max:number
 private photoSky=false
 done=0
 total=0
 onprogress=(ratio:number)=>{}
 constructor(renderer:{capabilities:Pick<T.WebGLCapabilities,'getMaxAnisotropy'|'maxTextureSize'>}){
  this.hardware=Math.max(1,Math.min(8,renderer.capabilities.getMaxAnisotropy()))
  this.anisotropy=1
  this.max=renderer.capabilities.maxTextureSize
  for(const name of [...primeMaps,...newMaps,'basins','clouds','milkyway','ocean','relief']){
   this.values[name]={value:name==='earth'?blank([8,20,49]):name==='milkyway'||name==='clouds'||name==='ocean'?blank([0,0,0]):this.neutral}
  }
 }
 // Keep one sky plate. The full 3072 × 1536 atlas costs ~24 MiB with
 // mipmaps. Its half-size variant costs ~6 MiB, with stars still rendered
 // individually from the same catalogue. A 4K session survives resizes.
 skyPlate(quality:string,photo=this.photoSky){
  this.photoSky=photo
  const compact=!photo&&quality!=='high'&&(quality==='low'||smallDevice()||constrainedDevice())
  return this.load('milkyway',compact||this.max<3072?1536:0)
 }
 async load(name:string,w:number,high=false):Promise<void>{
  if(newMaps.has(name))w=Math.min(4096,w)
  const earthWidths=earthMapWidths[name]
  const widths=earthWidths?.filter(width=>width<=Math.min(w,this.max))??[Math.min(w,this.max)]
  const requested=widths[0]
  if(requested===undefined)return
  const path=mapPath(name,requested)
  if(this.requests[name]?.path===path)return
  const request=this.requests[name]={path}
  // The boot textures for Earth, clouds and ocean stay resident. Reuse them
  // immediately when returning from High or a different planet.
  const base=this.low.get(name)
  // Reverting a pending quality change can reuse the displayed backdrop.
  if(name==='milkyway'&&base&&this.sizes[name]===requested)return
  const fallback=high&&earthWidths!==undefined
  const resident=(this.values[name]?.value.image as {width?:number}|undefined)?.width??0
  for(const size of fallback?widths:[requested]){
   // A failed upgrade should keep an already displayed plate of this size or larger.
   if(size!==requested&&resident>=size)break
   if(high&&base&&(base.image as {width:number})?.width===size){
    this.high.get(name)?.dispose();this.high.delete(name)
    this.values[name].value=base;this.sizes[name]=size
    return
   }
   let tex:T.Texture
   try{
    const image=await this.loader.loadAsync(mapPath(name,size))
    if(this.requests[name]!==request){image.dispose();return}
    tex=this.prepareMap(name,image)
   }catch{
    if(this.requests[name]!==request)return
    continue
   }
   if(high){this.high.get(name)?.dispose();this.high.delete(name)}
   if(high&&size!==earthWidths?.at(-1))this.high.set(name,tex)
   else{
    this.low.get(name)?.dispose()
    this.low.set(name,tex)
   }
   this.values[name].value=tex
   this.sizes[name]=size
   return
  }
  console.warn('Texture unavailable',name)
  // A failed replacement can still have a live high-resolution texture.
  // Keep the entry visible to focus() until that texture is evicted.
  if(!fallback)request.path=''
  if(name==='milkyway'&&requested&&!base)await this.load(name,0)
 }
 private prepareMap(name:string,tex:T.Texture){
  if(name==='basins')tex.wrapT=T.RepeatWrapping
  tex.wrapS=T.RepeatWrapping
  tex.anisotropy=name==='milkyway'?1:this.anisotropy
  if(name!=='clouds')return tex
  // Preserve cloud detail at a quarter of the RGBA memory cost.
  const {width,height}=tex.image as HTMLImageElement
  const canvas=document.createElement('canvas')
  try{
   canvas.width=width;canvas.height=height
   const ctx=canvas.getContext('2d',{willReadFrequently:true})!
   ctx.drawImage(tex.image as HTMLImageElement,0,0)
   const data=new Uint8Array(width*height)
   for(let j=0;j<height;j+=128){
    const strip=ctx.getImageData(0,j,width,128).data
    for(let k=0;k<strip.length;k+=4)data[(height-j-1-Math.floor(k/4/width))*width+((k/4)%width)]=strip[k]
   }
   const red=new T.DataTexture(data,width,height,T.RedFormat)
   red.flipY=false;red.wrapS=T.RepeatWrapping
   red.magFilter=T.LinearFilter;red.minFilter=T.LinearMipmapLinearFilter
   red.anisotropy=this.anisotropy;red.generateMipmaps=true;red.needsUpdate=true
   tex.dispose()
   return red
  }catch{
   // Keep the native image on memory-constrained browsers.
   return tex
  }
  finally{canvas.width=canvas.height=1}
 }
 private reliefRequest?:Promise<void>
 resolveBasins(){
  return this.reliefRequest??=this.load('basins',0,true)
 }
 async prime(quality='auto'){
  const todo=[...primeMaps.map(id=>this.load(id,512)),this.load('basins',512),this.load('clouds',2048),this.load('ocean',2048),this.skyPlate(quality),
    fetch(assets+'solar.bin').then(r=>r.arrayBuffer()).then(buf=>{
     if(buf.byteLength!==384*96*4)return
     const table=new T.DataTexture(new Uint8Array(buf),384,96,T.RGBAFormat)
     table.magFilter=table.minFilter=T.LinearFilter;table.needsUpdate=true
     this.solar.value=table
    }).catch(()=>{}),
    ...terrainLayers()]
  this.total=todo.length
  await Promise.all(todo.map(p=>p.finally(()=>this.onprogress(++this.done/this.total))))
  // Late, low bandwidth plates keep satellite views textured before focus.
  for(const id of newMaps)if(!this.requests[id])void this.load(id,512)
 }
 current=''
 allowTiles=true
 get tileFiltering(){return this.anisotropy>1?this.hardware:1}
 focus(id:Id,quality:string,observed?:Id,autoFiltering=false,projection:'flight'|'ascent'='flight'){
  if(observed&&!mapped(observed))observed=undefined
  const constrained=quality==='auto'&&constrainedDevice()
  const key=id+quality+(observed||'')+(autoFiltering?'+':'')+(constrained?'-compact':'')+projection
  if(key===this.current)return
  this.current=key
  this.allowTiles=!constrained
  const low=quality==='low'||constrained||(quality==='auto'&&smallDevice())
  // Extra samples at the limb can dominate render time on a software GPU.
  // Automatic mode starts with trilinear filtering at full map resolution.
  // The tracking camera spends most of ascent looking along Earth's
  // limb. Use trilinear mipmaps on the projected globe there. Launch
  // hardware, volumetric clouds and the map resolution are independent.
  const filtering=projection==='ascent'?1:quality==='high'?this.hardware:(low||!autoFiltering)?1:Math.min(4,this.hardware)
  if(filtering!==this.anisotropy){
   this.anisotropy=filtering
   for(const [name,tex] of [...this.low,...this.high])if(name!=='milkyway'){
    updateTextureAnisotropy(tex,filtering)
   }
  }
  const ultra=!low&&this.max>=8192
  const keep=[id] as string[]
  if(id==='venus'||observed==='venus'){
   keep.push('venusclouds')
   void this.load('venusclouds',low?2048:4096,true)
  }
  const parent=parentOf(id)
  if(!exotic(id)&&parent!=='sun'&&parent!=='earth'&&mapped(parent)){
   keep.push(parent)
   void this.load(parent,2048,true)
  }
  if(id==='moon'&&observed!=='earth'){keep.push('earth');void this.load('earth',2048,true)}
  if(id==='earth')keep.push('ocean','clouds')
  if(id==='moon')keep.push('relief')
  if(observed&&observed!==id){
   keep.push(observed)
   void this.load(observed,low?2048:4096,true)
   if(observed==='moon'){
    keep.push('relief')
    void this.load('relief',low?2048:4096,true)
   }
  }
  for(const name of Object.keys(this.requests)){
   if(keep.includes(name)||name==='milkyway'||name==='basins')continue
   const plate=this.high.get(name),path=this.requests[name]?.path
   if(!plate&&(!path||path.endsWith('512.webp')))continue
   // The global uniform survives disposal. Detach first, or a distant
   // Moon can silently upload the old slope atlas again. 128 is zero
   // relief. Some newly visited planets also lack a preview until it loads.
   const base=this.low.get(name)
   this.values[name].value=base??this.neutral
   delete this.requests[name]
   this.high.delete(name);plate?.dispose()
   if(!base&&mapped(name))void this.load(name,512)
  }
  if(mapped(id))void this.load(id,id==='earth'&&ultra?8192:low?2048:4096,true)
  if(id==='earth'){
   void this.load('ocean',low?2048:4096,true)
   void this.load('clouds',quality==='high'&&ultra?8192:quality==='low'||constrained?2048:4096,true)
  }
  if(id==='moon')void this.load('relief',low?2048:4096,true)
 }
}
