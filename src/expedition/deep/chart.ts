import {clamp,v,RAD} from '../../sim/math'
import {type DeepState,deepName,direction,galaxies,deepPreset,freeView,lyLabel} from './model'
import {chartRadius,project,unproject} from './plot'

const locations=[...galaxies.map(g=>({id:g.id,name:g.name,p:g.center})),{id:'choir',name:'Choir',p:v(...deepPreset('choir')!.eye)}]
export const plate=(id:string)=>import.meta.env.BASE_URL+'beyond/'+(id==='resonator'||id==='gate'?'choir':id==='point'?'void':id)+'.webp'
type Coordinate={x:number,y:number}
type Hit=Coordinate&{id:string,r:number}
type Bounds=Coordinate&{rx:number,ry:number}
type Tag=Bounds&{id:string}
const collides=(a:Bounds,b:Bounds)=>Math.abs(a.x-b.x)<a.rx+b.rx&&Math.abs(a.y-b.y)<a.ry+b.ry
const abbreviations:Record<string,string>={andromeda:'M31',m87:'M87',milkyway:'MW',lmc:'LMC',smc:'SMC',whirlpool:'M51',triangulum:'M33',sombrero:'M104',centaurus:'Cen A',choir:'Choir'}
const labelOffset:Record<string,[number,number]>={
 andromeda:[30,-8],triangulum:[18,-28],milkyway:[-24,-18],lmc:[18,-24],smc:[-22,-18],
 m87:[12,-34],sombrero:[8,32],whirlpool:[14,30],centaurus:[18,-17],choir:[15,27]
}
function ring(ctx:CanvasRenderingContext2D,x:number,y:number,r:number){
 ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke()
}
function line(ctx:CanvasRenderingContext2D,a:Coordinate,b:Coordinate){
 ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()
}
export class DeepChart{
 private points:Hit[]=[]
 private tags:Tag[]=[]
 private drag?:Coordinate
 private cursor?:Coordinate
 private hit?:string
 private markers=new Map<string,HTMLCanvasElement>()
 private ratio=1
 private radius=1
 private center={x:0,y:0}
 private origin=v()
 private dirty=true
 private selected=deepPreset('andromeda')!
 constructor(readonly canvas:HTMLCanvasElement,private choose:(d:DeepState)=>void){
  for(const g of locations){
   const image=new Image()
   image.onload=()=>{
    // Fade the photographic plate into the grid so its dark corners
    // don't erase the depth rings on mobile compositors.
    const texture=document.createElement('canvas')
    texture.width=texture.height=128
    const ctx=texture.getContext('2d')!
    ctx.drawImage(image,0,0,128,128)
    const falloff=ctx.createRadialGradient(64,64,28,64,64,64)
    falloff.addColorStop(0,'#fff');falloff.addColorStop(1,'#fff0')
    ctx.globalCompositeOperation='destination-in';ctx.fillStyle=falloff;ctx.fillRect(0,0,128,128)
    this.markers.set(g.id,texture);this.dirty=true
   }
   image.src=plate(g.id)
  }
  canvas.addEventListener('pointerdown',e=>{
   if(e.button!==0)return
   canvas.setPointerCapture(e.pointerId)
   const start=this.local(e)
   this.drag=start
   this.cursor=start
   this.hit=this.points.filter(h=>Math.hypot(start.x-h.x,start.y-h.y)<h.r).sort((a,b)=>
    Math.hypot(a.x-start.x,a.y-start.y)-Math.hypot(b.x-start.x,b.y-start.y))[0]?.id??
    this.tags.find(tag=>collides(tag,{...start,rx:1,ry:1}))?.id
   this.dirty=true
  })
  canvas.addEventListener('pointermove',e=>{
   this.cursor=this.local(e)
   if(this.drag&&Math.hypot(this.drag.x-this.cursor.x,this.drag.y-this.cursor.y)>6)this.hit=undefined
   this.dirty=true
  })
  canvas.addEventListener('pointerup',e=>{
   if(!this.drag||!canvas.hasPointerCapture(e.pointerId))return
   const c=this.local(e)
   this.cursor=this.drag=undefined
   if(this.hit)this.choose(deepPreset(this.hit)!)
   else this.choose(this.at(c))
   this.dirty=true
  })
  canvas.addEventListener('pointercancel',()=>{this.drag=this.cursor=undefined;this.dirty=true})
  canvas.addEventListener('pointerleave',()=>{if(!this.drag){this.cursor=undefined;this.dirty=true}})
  canvas.addEventListener('keydown',e=>{
   const d=e.shiftKey?30:6
   if(!this.cursor)this.cursor=this.place(v(...this.selected.eye))
   const c=this.cursor
   if(e.key==='ArrowRight')c.x+=d
   else if(e.key==='ArrowLeft')c.x-=d
   else if(e.key==='ArrowUp')c.y-=d
   else if(e.key==='ArrowDown')c.y+=d
   else if(e.key==='Enter'||e.key===' '){this.choose(this.at(c));this.cursor=undefined}
   else return
   e.preventDefault();e.stopPropagation();this.dirty=true
  })
 }
 set(d:DeepState,origin:ReturnType<typeof v>){
  this.selected=d;this.origin=origin;this.dirty=true
 }
 private local(e:PointerEvent){
  const b=this.canvas.getBoundingClientRect()
  return {x:e.clientX-b.left,y:e.clientY-b.top}
 }
 private place(p:ReturnType<typeof v>){
  const q=project(p)
  return {x:this.center.x+q.x*this.radius,y:this.center.y+q.y*this.radius}
 }
 private at(c:Coordinate){
  const dec=direction(v(...this.selected.eye)).dec
  const p=unproject((c.x-this.center.x)/this.radius,(c.y-this.center.y)/this.radius,dec)
  return freeView(p)
 }
 draw(){
  const {canvas:c}=this
  const w=c.clientWidth,h=c.clientHeight,ratio=Math.min(devicePixelRatio,2.4)
  if(w<1||h<1)return
  if(this.ratio!==ratio||c.width!==Math.round(w*ratio)||c.height!==Math.round(h*ratio)){
   this.ratio=ratio;c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);this.dirty=true
  }
  if(!this.dirty)return
  this.dirty=false
  const ctx=c.getContext('2d')!
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h)
  const min=Math.min(w,h),small=min<465
  const r=this.radius=Math.max(36,min*.5-(small?21:40)),cx=w/2,cy=h/2
  this.center={x:cx,y:cy}
  const taken:Bounds[]=[]
  const glow=ctx.createRadialGradient(cx,cy,1,cx,cy,r*1.35)
  glow.addColorStop(0,'#1c51645c');glow.addColorStop(.64,'#1339543a');glow.addColorStop(1,'#0e223300')
  ctx.fillStyle=glow;ctx.fillRect(0,0,w,h)
  ctx.strokeStyle='#92c6e036';ctx.lineWidth=1
  ctx.textBaseline='middle';ctx.font=(small?'9':'10')+'px "IBM Plex Mono",monospace'
  for(let n=0;n<360;n+=small?5:2){
   const point=(d:number)=>({x:cx+Math.cos(n*RAD)*d,y:cy-Math.sin(n*RAD)*d})
   const major=n%30===0
   ctx.strokeStyle=major?'#a1d2e431':'#a1d2e447'
   line(ctx,point(major?0:r-(n%10?3:6)),point(r))
   if(n%90===0||!small&&n%30===0){
    const p=point(r+(small?13:18))
    ctx.fillStyle='#8ba3bb';ctx.textAlign='center'
    ctx.fillText(n/15+'h',p.x,p.y)
    taken.push({...p,rx:11,ry:7})
   }
  }
  for(const dist of [1e4,1e5,1e6,1e7,1e8]){
   const radius=chartRadius(dist)*r
   ctx.strokeStyle=dist===1e8?'#97cde563':'#83c2e735';ring(ctx,cx,cy,radius)
   if(dist>10000&&(r>=122||dist>=1e6)){
    ctx.fillStyle='#93b9ce';ctx.textAlign='left'
    const label=lyLabel(dist),width=ctx.measureText(label).width
    ctx.fillText(label,cx+4,cy+radius-8)
    taken.push({x:cx+4+width/2,y:cy+radius-8,rx:width/2+3,ry:7})
   }
  }
  const active=this.cursor&&!this.hit?this.at(this.cursor):this.selected
  const pos=v(...active.eye),to=this.place(pos),from=this.place(this.origin)
  ctx.strokeStyle='#97f6ffba';ctx.lineWidth=1.3;ctx.setLineDash([4,4])
  line(ctx,from,to);ctx.setLineDash([])
  ctx.fillStyle='#8ffff4';ctx.beginPath();ctx.arc(from.x,from.y,3,0,Math.PI*2);ctx.fill()
  ctx.strokeStyle='#68f0ea';ring(ctx,from.x,from.y,6)
  this.points=[]
  const all=locations.map(place=>({...place,...this.place(place.p)}))
  // Symbols may be very close along a single line of sight. Keep the
  // physical point and separate the icon using a short leader.
  const captions:(Hit&{lit:boolean,name:string})[]=[]
  taken.push({...from,rx:8,ry:8},{...this.place(v(...this.selected.eye)),rx:9,ry:9})
  const step=Math.min(36,Math.max(r<90?18:23,r*.12))
  for(const pin of all){
   const {id}=pin
   const [dx,dy]=labelOffset[id]
   let {x,y}=pin
   for(let tries=0;tries<22&&this.points.some(h=>Math.hypot(h.x-x,h.y-y)<step);tries++){
    x+=dx*.14;y+=dy*.14
   }
   x=clamp(x,14,w-14);y=clamp(y,14,h-14)
   const p={x,y,r:step*.62,id}
   this.points.push(p)
   const lit=id===this.selected.id||!!this.cursor&&Math.hypot(this.cursor.x-x,this.cursor.y-y)<p.r
   ctx.strokeStyle=lit?'#89edff':'#8abee87a'
   if(x!==pin.x||y!==pin.y)line(ctx,pin,p)
   const img=this.markers.get(id)!,sz=step*(lit?1.62:1.28)
   if(img){
    ctx.save();ctx.globalCompositeOperation='screen';ctx.drawImage(img,x-sz/2,y-sz/2,sz,sz);ctx.restore()
   }
   if(lit)ring(ctx,x,y,sz*.48)
   taken.push({x,y,rx:sz*.37,ry:sz*.37})
   if(w>=325&&h>=250||lit||['milkyway','m87','andromeda','lmc'].includes(id))captions.push({...p,lit,name:pin.name})
  }
  // Prefer the familiar clock positions, then try shorter labels or an
  // adjacent clear row. Leader lines preserve the association even when
  // the Local Group projects onto a small region of a phone display.
  this.tags=[]
  for(const pin of captions.sort((a,b)=>Number(b.lit)-Number(a.lit))){
   const {x,y,id,lit}=pin,[dx,dy]=labelOffset[id]
   ctx.font=(lit?'600 ':'500 ')+(small?'10':'12')+'px Inter,sans-serif'
   const short=abbreviations[id]
   const compact=small&&!lit||w<700&&(id==='lmc'||id==='smc')
   const names=compact?[short]:[pin.name,short]
   let tag:Tag|undefined,label=''
   for(const name of names){
    const rx=ctx.measureText(name).width/2+4,ry=small?8:9
    let best=Infinity
    for(const dir of [Math.sign(dx),-Math.sign(dx),0]){
     const tx=clamp(x+dir*(rx+Math.abs(dx)*(small?.7:1)),rx+2,w-rx-2)
     for(const shift of [0,-1,1,-2,2,-3,3]){
      const ty=y+(small?.74:1)*dy+shift*(2*ry+2)
      if(ty<ry+3||ty>h-ry-3)continue
      const area={x:tx,y:ty,rx,ry,id}
      if(taken.some(b=>collides(area,b)))continue
      const cost=Math.abs(shift)*15+(dir===Math.sign(dx)?0:dir===0?18:32)+.33*Math.hypot(Math.max(0,Math.abs(x-tx)-rx),ty-y)
      if(cost<best){tag=area;best=cost;label=name}
     }
    }
    if(tag)break
   }
   if(!tag)continue
   taken.push(tag);this.tags.push(tag)
   const end={x:clamp(x,tag.x-tag.rx,tag.x+tag.rx),y:clamp(y,tag.y-tag.ry,tag.y+tag.ry)}
   const distance=Math.hypot(x-end.x,y-end.y)
   if(distance>step*.65){
    const k=step*.48/distance
    ctx.strokeStyle=lit?'#94e4fb9c':'#a2c2d65c'
    line(ctx,{x:x+(end.x-x)*k,y:y+(end.y-y)*k},end)
   }
   ctx.textAlign='center';ctx.lineWidth=3.5;ctx.strokeStyle='#030a13';ctx.strokeText(label,tag.x,tag.y)
   ctx.fillStyle=lit?'#9df4ff':'#d0deec';ctx.fillText(label,tag.x,tag.y);ctx.lineWidth=1
  }
  const cursor=this.cursor||this.selected.id==='point'
  ctx.strokeStyle='#ffcd85';ctx.lineWidth=1.25
  const size=cursor?8:4
  ring(ctx,to.x,to.y,size)
  for(const k of [-1,1]){
   line(ctx,{x:to.x+k*size*.64,y:to.y},{x:to.x+k*(size+5),y:to.y})
   line(ctx,{x:to.x,y:to.y+k*size*.64},{x:to.x,y:to.y+k*(size+5)})
  }
  if(this.cursor){
   const label=this.hit?deepName(this.hit):lyLabel(pos.length())+'   '+direction(pos).ra.toFixed(1)+'°'
   ctx.font='500 11px "IBM Plex Mono",monospace'
   const width=ctx.measureText(label).width+18
   const x=clamp(this.cursor.x-width/2,0,w-width),y=this.cursor.y<48?this.cursor.y+16:this.cursor.y-40
   ctx.fillStyle='#0a1a2df7';ctx.fillRect(x,y,width,25)
   ctx.fillStyle='#f9d59a';ctx.textAlign='center';ctx.fillText(label,x+width/2,y+13)
  }
 }
}
