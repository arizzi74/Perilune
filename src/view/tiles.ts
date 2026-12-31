import * as T from 'three'
import {assets,blank,smallDevice} from './assets'
import {Flight} from '../sim/flight'
import {ids,SolarId as Id,exotic,integratedIds} from '../sim/world'
import {clamp,TAU} from '../sim/math'

// Four overlapping 30-degree tiles supply detail near the sub-vehicle point.
// Retain the stitched canvas. Overlapping tiles can be copied from it
// without keeping a second, full-resolution set of decoded images alive.
export class GroundTiles{
 map={value:blank([0,0,0]) as T.Texture}
 origin={value:new T.Vector2(-2,-2)}
 scale={value:0}
 body={value:-1}
 private key=''
 private quadrants=new Map<string,number>()
 private pending=false
 private last=-3000
 private selected=''
 private controller?:AbortController
 private anisotropy=1
 update(f:Flight,enabled:boolean,filtering:number){
  const id=f.s.primary
  const allowed=enabled&&!exotic(id)&&id!=='jupiter'&&id!=='sun'&&ids.indexOf(id)<integratedIds.length&&typeof createImageBitmap==='function'
  const limit=id==='earth'?1400e3:980e3
  const next=allowed?id+(smallDevice()?'-compact':''):''
  if(next!==this.selected){
   this.clear();this.selected=next;this.last=-3000
  }
  if(!allowed||f.jump||f.d.alt>limit){
   if((this.pending||this.key)&&f.d.alt>limit*1.25)this.clear()
   this.scale.value=0
   return
  }
  // Apply the same automatic filtering decision to an already loaded tile.
  if(this.anisotropy!==filtering){
   this.anisotropy=filtering
   if(this.key){
    this.map.value.anisotropy=smallDevice()?1:filtering
    this.map.value.needsUpdate=true
   }
  }
  this.scale.value=this.key?clamp((limit-f.d.alt)/(limit*.69)):0
  const now=performance.now()
  if(this.pending||f.actualRate>300||now<this.last+1150)return
  const p=f.d.n,axes=f.e.axes(id)
  const x=(Math.round((.5+Math.atan2(p.dot(axes.z),p.dot(axes.x))/TAU)*12)+11)%12
  const y=clamp(Math.round((.5-Math.asin(p.dot(axes.y))/Math.PI)*6)-1,0,4)
  if(this.key===x+'_'+y)return
  this.last=now;this.pending=true
  const ctrl=this.controller=new AbortController()
  void this.load(id,x,y,ctrl.signal).catch(()=>{
   if(!ctrl.signal.aborted)this.last=performance.now()+12000
  }).finally(()=>{if(this.controller===ctrl)this.pending=false})
 }
 private release(){
  const texture=this.map.value
  texture.dispose()
  // Release the backing store immediately on mobile WebKit. The old
  // quadrant pixels have already been copied into the incoming mosaic.
  if(texture instanceof T.CanvasTexture){
   const image=texture.image as HTMLCanvasElement
   image.width=image.height=0
  }
 }
 private clear(){
  this.controller?.abort();this.controller=undefined;this.pending=false
  this.key='';this.body.value=-1;this.scale.value=0
  this.quadrants.clear()
  this.release();this.map.value=blank([0,0,0]);this.origin.value.set(-2,-2)
 }
 private async load(id:Id,x:number,y:number,signal:AbortSignal){
  const quadrants=new Map<string,number>()
  const compact=smallDevice()
  // Compact mosaics have always capped each tile at 1024 px. Fetch
  // Earth at the displayed resolution, including its packed cloud field.
  const folder=compact&&id==='earth'?'earth-compact':id
  const pieces=await Promise.all([0,1,2,3].map(async i=>{
   const dx=i%2,dy=i>>1
   const url=assets+folder+'/'+(x+dx)%12+'-'+(y+dy)+'.webp'
   quadrants.set(url,i)
   const old=this.quadrants.get(url)
   if(old!==undefined)return old
   const res=await fetch(url,{signal})
   if(!res.ok)throw Error('Tile unavailable')
   return res.blob()
  }))
  if(signal.aborted)return
  const previous=this.map.value.image as HTMLCanvasElement
  const canvas=document.createElement('canvas')
  // Fetch compressed tiles in parallel, then decode one at a time. An
  // aborted jump or failed decoder must leave the previous map intact.
  try{
   let width=0,ctx:CanvasRenderingContext2D|undefined
   for(const [i,piece] of pieces.entries()){
    const bitmap=typeof piece==='number'?null:await createImageBitmap(piece)
    try{
     if(signal.aborted)return
     if(!ctx){
      width=bitmap?Math.min(compact?1024:2048,bitmap.width):previous.width/2
      canvas.width=canvas.height=width*2
      ctx=canvas.getContext('2d')!
      ctx.imageSmoothingQuality='high'
     }
     const dx=i%2*width,dy=(i>>1)*width
     if(typeof piece==='number'){
      const w=previous.width/2
      ctx.drawImage(previous,piece%2*w,(piece>>1)*w,w,w,dx,dy,width,width)
     }else ctx.drawImage(bitmap!,dx,dy,width,width)
    }finally{bitmap?.close()}
   }
   const texture=new T.CanvasTexture(canvas)
   texture.anisotropy=compact?1:this.anisotropy
   this.release();this.map.value=texture
   this.quadrants=quadrants
   this.body.value=ids.indexOf(id)
   this.origin.value.set(x/12,1-(y+2)/6);this.key=x+'_'+y
  }finally{
   if(this.map.value.image!==canvas)canvas.width=canvas.height=0
  }
 }
}
