import {cloudIds,clouds,galacticCenter,CloudId} from '../environment/routes'
import {clamp,TAU,v,V} from '../../sim/math'
import {GalaxyField} from './field'
import {GalaxyBody,GalaxyFilter,GalaxySystem,isStar,matchWorld,orbitState,starMatches,systemAt} from './model'
import {nearAddress,SUN} from './spatial'
import {portrait} from './portrait'

export type Selection={system:GalaxySystem,body:GalaxyBody}
type Marker={x:number,y:number,r:number,halfHeight?:number,point:Selection}
type Args={
 select(point:Selection):void
 view(system:boolean):void
 pickHome():void
 pickCloud(id:CloudId):void
 now():number
 alert(note:string):void
}
type Pointer={x:number,y:number}
const sky=v(),white='#f3f8ff',cyan='#93f1ff',green='#8aedbe'
const mono='500 11px "IBM Plex Mono",monospace'
export class Chart{
 private field:GalaxyField
 private ctx:CanvasRenderingContext2D
 private observer:ResizeObserver
 private pending=0
 private w=1
 private h=1
 private yaw=.51
 private pitch=.55
 private center=v()
 private zoom=1
 private scale=1
 private systemYaw=.25
 private systemPitch=.74
 private fitAngle=true
 private manualAngle=false
 private get orbitPitch(){
  const room=Math.max(70,this.h-this.controlsBottom-34)
  return Math.atan(Math.tan(this.systemPitch)*clamp(room/(.61*this.w),.6,1))
 }
 private pan={x:0,y:0}
 private controlsBottom=0
 private zoomBox={x:0,y:0,w:0,h:0}
 private pointers=new Map<number,Pointer>()
 private down?:Pointer
 private moved=false
 private labels:Marker[]=[]
 private showClouds=false
 private clouds:{x:number,y:number,r:number,id:CloudId}[]=[]
 private textBoxes:{x:number,y:number,w:number,h:number}[]=[]
 private images=new Map<string,HTMLImageElement>()
 private selection!:Selection
 private candidates:Selection[]=[]
 private filter:GalaxyFilter='all'
 private home?:Pointer
 private place?:V
 private inSystem=false
 private visible=false
 private listeners=new AbortController()
 constructor(private root:HTMLElement,private actions:Args){
  this.field=new GalaxyField(root.querySelector<HTMLCanvasElement>('.gx-space')!,()=>this.drawSoon())
  const el=root.querySelector<HTMLCanvasElement>('.gx-overlay')!
  this.ctx=el.getContext('2d')!
  this.observer=new ResizeObserver(()=>this.resize())
  this.observer.observe(root)
  const {signal}=this.listeners
  const gap=()=>{
   const [a,b]=this.pointers.values()
   return a&&b?Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)):0
  }
  el.addEventListener('pointerdown',e=>{
   if(e.button!==0&&e.button!==2)return
   el.setPointerCapture(e.pointerId)
   const p={x:e.clientX,y:e.clientY}
   if(!this.pointers.size){this.down=p;this.moved=false}
   else this.moved=true
   this.pointers.set(e.pointerId,p)
  },{signal})
  el.addEventListener('pointermove',e=>{
   const prev=this.pointers.get(e.pointerId)
   if(!prev)return
   const pinch=gap(),dx=e.clientX-prev.x,dy=e.clientY-prev.y
   this.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
   if(this.down&&Math.hypot(e.clientX-this.down.x,e.clientY-this.down.y)>5)this.moved=true
   if(!this.moved)return
   if(pinch>0){
    this.magnify(gap()/pinch)
    if(this.inSystem)this.panSystem(dx*.5,dy*.5)
    else this.field.pan(dx*.5,dy*.5,this.center)
   }else if(e.shiftKey||e.buttons===2){
    if(this.inSystem)this.panSystem(dx,dy)
    else{
     this.field.pan(dx,dy,this.center)
     if(this.center.length()>73000)this.center.setLength(73000)
    }
   }else this.rotate(-dx*.005,dy*.005)
   this.drawSoon()
  },{signal})
  el.addEventListener('pointerup',e=>{
   if(!this.pointers.has(e.pointerId))return
   this.pointers.delete(e.pointerId)
   if(!this.moved){
    const box=el.getBoundingClientRect()
    this.pick(e.clientX-box.x,e.clientY-box.y)
   }
  },{signal})
  el.addEventListener('pointercancel',e=>this.pointers.delete(e.pointerId),{signal})
  el.addEventListener('contextmenu',e=>e.preventDefault(),{signal})
  el.addEventListener('wheel',e=>{
   e.preventDefault()
   const box=el.getBoundingClientRect()
   this.magnify(Math.exp(clamp(-e.deltaY*.0019,-.6,.6)),e.clientX-box.left-this.w/2,e.clientY-box.top-this.h/2)
  },{signal,passive:false})
  el.addEventListener('dblclick',e=>{if(!this.inSystem){e.preventDefault();this.view(true)}},{signal})
  el.addEventListener('keydown',e=>{
   if(e.key==='ArrowRight')this.rotate(.14,0)
   else if(e.key==='ArrowLeft')this.rotate(-.14,0)
   else if(e.key==='ArrowUp')this.rotate(0,.11)
   else if(e.key==='ArrowDown')this.rotate(0,-.11)
   else if(e.key==='+'||e.key==='=')this.magnify(1.7)
   else if(e.key==='-')this.magnify(1/1.7)
   else if(e.key==='Home')this.reset()
   else if(e.key==='Enter')this.view(!this.inSystem)
   else return
   e.preventDefault()
  },{signal})
 }
 private get fit(){return Math.max(35900,55200*this.h/this.w)}
 private get radius(){return this.fit/this.zoom}
 private resize(){
  if(!this.visible||!this.root.offsetWidth)return
  const w=this.w=this.root.clientWidth,h=this.h=this.root.clientHeight,d=clamp(devicePixelRatio,1,2)
  const tools=this.root.querySelector<HTMLElement>('.gx-tools')!
  const zoom=this.root.querySelector<HTMLElement>('.gx-zoom')!
  this.controlsBottom=tools.offsetTop+tools.offsetHeight
  this.zoomBox={x:zoom.offsetLeft,y:zoom.offsetTop,w:zoom.offsetWidth,h:zoom.offsetHeight}
  if(!this.manualAngle)this.fitAngle=true
  this.panSystem(0,0)
  this.ctx.canvas.width=Math.round(w*d);this.ctx.canvas.height=Math.round(h*d)
  this.ctx.setTransform(d,0,0,d,0,0)
  this.field.resize(w,h)
  this.drawSoon()
 }
 refresh(selected:Selection,prospects:Selection[],filter:GalaxyFilter,place:V|undefined){
  if(this.selection?.system.address!==selected.system.address){
   this.images.clear()
   this.pan.x=this.pan.y=0;this.scale=1
   this.fitAngle=true;this.manualAngle=false
   if(this.zoom>1.3)this.center.copy(selected.system.pos)
  }
  this.selection=selected;this.candidates=prospects;this.filter=filter;this.place=place
  if(!this.visible){this.visible=true;this.resize()}
  this.drawSoon()
 }
 hide(){
  this.visible=false;this.pointers.clear()
  cancelAnimationFrame(this.pending);this.pending=0
 }
 highlightClouds(on:boolean){
  this.view(false)
  this.showClouds=on
  this.reset()
 }
 get system(){return this.inSystem}
 view(on:boolean){
  if(this.inSystem!==on){
   this.inSystem=on;this.actions.view(on)
   this.drawSoon()
  }
 }
 reset(){
  if(this.inSystem){
   this.scale=1;this.systemYaw=.25;this.systemPitch=.74;this.pan.x=this.pan.y=0
   this.fitAngle=true;this.manualAngle=false
  }
  else if(this.showClouds){
   this.center.copy(SUN)
   this.yaw=.37;this.pitch=1.27
   this.zoom=this.fit/Math.max(7450,8270*this.h/this.w)
  }else {this.center.setScalar(0);this.yaw=.51;this.pitch=.55;this.zoom=1}
  this.drawSoon()
 }
 focus(){
  if(this.showClouds){this.reset();return}
  if(this.inSystem)this.view(false)
  this.center.copy(this.selection.system.pos)
  this.zoom=this.fit/180
  this.drawSoon()
 }
 magnify(factor:number,x=0,y=0){
  if(this.inSystem){
   const before=this.scale
   this.scale=clamp(this.scale*factor,.48,5)
   const delta=1-this.scale/before
   this.panSystem((x-this.pan.x)*delta,(y-this.pan.y)*delta)
  }
  else{
   const next=clamp(this.zoom*factor,.55,this.fit/7)
   if(x||y)this.field.pan(x*(this.zoom/next-1),y*(this.zoom/next-1),this.center)
   if(next<1.01)this.center.multiplyScalar(Math.min(1,next*.5))
   this.zoom=next
  }
  this.drawSoon()
 }
 private panSystem(dx:number,dy:number){
  const reach=Math.min(this.w,this.h)*.47*this.scale
  this.pan.x=clamp(this.pan.x+dx,-reach,reach)
  this.pan.y=clamp(this.pan.y+dy,-reach,reach)
 }
 private rotate(x:number,y:number){
  if(this.inSystem){
   this.fitAngle=false;this.manualAngle=true
   this.systemYaw+=x;this.systemPitch=clamp(this.systemPitch+y,-1.55,1.55)
  }else{
   this.yaw+=x;this.pitch=clamp(this.pitch+y,-1.55,1.55)
  }
  this.drawSoon()
 }
 private pick(x:number,y:number){
  if(this.showClouds){
   const item=this.clouds.find(m=>Math.hypot(m.x-x,m.y-y)<m.r)
   if(item)this.actions.pickCloud(item.id)
   else if(this.home&&Math.hypot(this.home.x-x,this.home.y-y)<20)this.actions.pickHome()
   return
  }
  const found=this.labels.reduce<Marker|undefined>((best,m)=>{
   if(m.halfHeight&&Math.abs(m.y-y)>m.halfHeight+2)return best
   const d=Math.hypot(m.x-x,m.y-y)
   return d<m.r&&(!best||d<Math.hypot(best.x-x,best.y-y))?m:best
  },undefined)
  if(found){this.actions.select(found.point);return}
  if(this.home&&Math.hypot(this.home.x-x,this.home.y-y)<20){this.actions.pickHome();return}
  if(this.inSystem)return
  const accepts=(n:number)=>this.filter==='saved'||this.filter==='visited'?this.candidates.some(a=>a.system.address===n):
   starMatches(n,this.filter)&&!!matchWorld(systemAt(n),this.filter)
  let n=this.field.nearest(x,y,accepts)
  if(!n&&this.filter==='all'){
   const point=v(x/this.w*2-1,1-y/this.h*2,.5).unproject(this.field.camera)
   const c=this.field.camera.position,d=point.sub(c).normalize()
   const distance=(this.center.y-c.y)/d.y
   if(distance>0)n=nearAddress(c.clone().addScaledVector(d,distance))
  }
  if(!n){this.actions.alert('Choose a marked system or widen the filter.');return}
  const system=systemAt(n)
  const marked=this.filter==='saved'||this.filter==='visited'?this.candidates.find(a=>a.system.address===n):undefined
  const body=marked?.body??matchWorld(system,this.filter)??system.main
  this.actions.select({system,body})
 }
 private drawSoon(){
  if(!this.visible||this.pending)return
  this.pending=requestAnimationFrame(()=>{
   this.pending=0
   if(!this.visible)return
   this.labels=[];this.textBoxes=[];this.home=undefined
   this.ctx.clearRect(0,0,this.w,this.h)
   if(this.inSystem)this.drawOrbits()
   this.field.draw(this.inSystem?this.selection.system.pos:this.center,this.inSystem?120:this.radius,
    this.inSystem?this.systemYaw:this.yaw,this.inSystem?this.orbitPitch:this.pitch,this.inSystem)
   if(!this.inSystem)this.drawGalaxy()
  })
 }
 private caption(x:number,y:number,text:string,color:string,emphasis:boolean,gap=13){
  const c=this.ctx
  c.font=emphasis?'600 14px Inter,sans-serif':'500 12px Inter,sans-serif'
  const w=c.measureText(text).width+14,h=23
  const pos=[[x+gap,y-12],[x-w-gap,y-12],[x-w/2,y+gap],[x-w/2,y-h-gap]]
  if(this.inSystem){
   for(const a of [x+gap*.64,x-w-gap*.64])pos.push([a,y+gap*.64],[a,y-h-gap*.64])
  }
  if(this.showClouds&&text==='Sol')pos.unshift([x-w/2,y-h-15])
  for(const [a,b] of pos){
   if(a<7||a+w>this.w-8||b<this.controlsBottom+2||b+h>this.h-27)continue
   if(this.textBoxes.some(r=>a<r.x+r.w+6&&a+w+6>r.x&&b<r.y+r.h+4&&b+h+4>r.y))continue
   this.textBoxes.push({x:a,y:b,w,h})
   c.save()
   c.fillStyle=emphasis?'rgba(4,15,28,.94)':'rgba(4,9,20,.61)'
   c.beginPath();c.roundRect(a,b,w,h,5);c.fill()
   if(emphasis){c.strokeStyle='#89eafd66';c.stroke()}
   c.fillStyle=color;c.textBaseline='middle'
   c.shadowColor='#000';c.shadowBlur=3;c.fillText(text,a+7,b+h/2)
   c.restore()
   return {x:a+w/2,y:b+h/2,r:w/2,halfHeight:h/2}
  }
 }
 private pin(x:number,y:number,point:Selection,active=false){
  if(x<8||x>this.w-7||y<55||y>this.h-35)return
  const {system:s}=point,c=this.ctx
  const color=active?cyan:this.filter==='habitable'||this.filter==='ocean'?green:s.stars[0].color
  const r=active?14:7
  if(!active&&this.labels.some(m=>Math.hypot(m.x-x,m.y-y)<(this.w<500?57:102)))return
  const label=this.caption(x,y,s.name,active?cyan:white,active)
  if(!label&&!active)return
  c.save()
  c.shadowBlur=10;c.shadowColor=color
  c.fillStyle=active?cyan:'#fff3df';c.strokeStyle=color
  c.beginPath();c.arc(x,y,active?4:2.4,0,TAU);c.fill()
  c.lineWidth=active?1.5:1
  c.beginPath();c.arc(x,y,r,0,TAU);c.stroke()
  if(active){
   c.shadowBlur=0
   for(let i=0;i<4;i++){
    const a=TAU*i/4,l=Math.cos(a),q=Math.sin(a)
    c.beginPath();c.moveTo(x+l*(r-3),y+q*(r-3));c.lineTo(x+l*(r+4),y+q*(r+4));c.stroke()
   }
  }
  c.restore()
  this.labels.push({x,y,r:active?25:15,point})
  if(label)this.labels.push({...label,r:Math.min(37,label.r),point})
 }
 private inBounds(q:V){return q.z> -1&&q.z<1&&q.x>12&&q.y>32&&q.x<this.w-9&&q.y<this.h-10}
 private drawGalaxy(){
  const c=this.ctx,a=this.field.project(this.selection.system.pos)
  const sol=this.field.project(SUN),current=this.field.project(this.place??SUN)
  if(this.showClouds){
   this.clouds=[]
   if(this.inBounds(sol)){
    this.home=sol
    c.fillStyle='#ffebb7';c.beginPath();c.arc(sol.x,sol.y,4.7,0,TAU);c.fill()
    this.caption(sol.x,sol.y,'Sol','#fff1b7',false)
   }
   for(const id of cloudIds){
    const cloud=clouds[id],q=this.field.project(galacticCenter(id))
    if(!this.inBounds(q))continue
    const {x,y}=q
    c.save()
    c.strokeStyle=cloud.tint+'a7';c.lineWidth=1.23;c.setLineDash([3.5,5])
    c.beginPath();c.moveTo(sol.x,sol.y);c.lineTo(x,y);c.stroke()
    c.setLineDash([])
    const aura=c.createRadialGradient(x,y,0,x,y,34)
    aura.addColorStop(0,cloud.tint+'bc');aura.addColorStop(.4,cloud.tint+'3e');aura.addColorStop(1,cloud.tint+'00')
    c.fillStyle=aura;c.fillRect(x-34,y-34,68,68)
    c.strokeStyle=c.fillStyle=cloud.tint
    c.beginPath();c.arc(x,y,4.5,0,TAU);c.fill()
    c.beginPath();c.arc(x,y,12,0,TAU);c.stroke()
    const label=this.caption(x,y,this.w<580?cloud.messier:cloud.name,cloud.tint,true,18)
    this.clouds.push({x,y,r:24,id})
    if(label)this.clouds.push({...label,r:Math.min(label.r,38),id})
    c.restore()
   }
   this.drawScale()
   return
  }
  if(this.inBounds(current)&&this.inBounds(a)&&current.distanceTo(a)>46){
   c.save();c.strokeStyle='#8de8ffc4';c.setLineDash([3.5,5]);c.lineWidth=1.2
   c.beginPath();c.moveTo(current.x,current.y);c.lineTo(a.x,a.y);c.stroke();c.restore()
  }
  if(this.inBounds(a))this.pin(a.x,a.y,this.selection,true)
  const tag=(q:V,label:string,color:string)=>{
   if(!this.inBounds(q)||q.distanceTo(a)<35)return false
   c.lineWidth=1.4;c.strokeStyle=color;c.fillStyle='#061322'
   c.beginPath();c.arc(q.x,q.y,5,0,TAU);c.fill();c.stroke()
   this.caption(q.x,q.y,label,color,false)
   return true
  }
  if(tag(sol,'Sol','#fff1b7'))this.home=sol
  if(current.distanceTo(sol)>30)tag(current,"Current position",green)
  const centre=this.field.project(sky)
  if(this.inBounds(centre)&&a.distanceTo(centre)>79){
   const textX=centre.x-70,textY=centre.y-this.h*.105
   c.save();c.lineWidth=1;c.strokeStyle='#eed1aec2'
   c.beginPath();c.moveTo(centre.x,centre.y-4);c.lineTo(textX+46,textY+12);c.stroke()
   this.caption(textX,textY,'Galactic center','#ffe0c4',false);c.restore()
  }
  for(const p of this.candidates){
   if(p.system===this.selection.system)continue
   if(this.labels.length>=(this.w<450?6:14))break
   const pos=this.field.project(p.system.pos)
   if(this.inBounds(pos)&&pos.distanceTo(centre)>this.h*.105)this.pin(pos.x,pos.y,p)
  }
  this.drawScale()
 }
 private drawScale(){
  const c=this.ctx
  const ly=2*this.radius/this.h,unit=10**Math.floor(Math.log10(ly*100))
  const length=(ly*100/unit>5?5:ly*100/unit>2?2:1)*unit
  const span=length/ly,x=21,y=this.h-24
  c.save();c.strokeStyle='#a1c9dfac';c.lineWidth=1
  c.beginPath();c.moveTo(x,y-5);c.lineTo(x,y);c.lineTo(x+span,y);c.lineTo(x+span,y-5);c.stroke()
  c.font=mono;c.fillStyle='#becfe1';c.fillText(length.toLocaleString('en-US')+' ly',x,y-9)
  c.restore()
 }
 private globe(b:GalaxyBody,x:number,y:number,r:number,selected:boolean){
  const c=this.ctx
  let image=this.images.get(b.id)
  if(!image){
   image=new Image()
   image.onload=()=>this.drawSoon()
   image.src=portrait(b)
   this.images.set(b.id,image)
  }
  const star=isStar(b)
  const extent=r*(star?4:1.55)
  const halo=c.createRadialGradient(x,y,0,x,y,extent)
  halo.addColorStop(0,b.color+(star?'fd':'c6'))
  halo.addColorStop(.28,b.color+(star?'96':'7c'))
  halo.addColorStop(1,b.color+'00')
  c.fillStyle=halo;c.fillRect(x-extent,y-extent,2*extent,2*extent)
  if(image.naturalWidth)c.drawImage(image,x-r,y-r,r*2,r*2)
  if(selected){
   c.strokeStyle=cyan;c.lineWidth=1.6;c.beginPath();c.arc(x,y,r+6,0,TAU);c.stroke()
  }
 }
 private drawOrbits(){
  const {system:s,body:selected}=this.selection,c=this.ctx,now=this.actions.now()
  const top=this.controlsBottom+6,bottom=this.h-28
  const room=Math.max(70,bottom-top)
  const compact=this.w<570||room<340
  const pitch=this.orbitPitch
  // Fit the tilted ellipses between the toolbar and the scale legend.
  // Perspective moves the apparent center toward the nearer arc.
  const right=this.w-(this.w<480?this.w-this.zoomBox.x:8)
  const base=Math.min((right-12)*.442,(room-17)/(2.3*Math.max(.2,Math.abs(Math.sin(pitch))+.04)))
  const cx=(right+8)*.5+this.pan.x,cy=(top+bottom)*.5-base*.233*Math.sin(pitch)*Math.cos(pitch)+this.pan.y
  const scale=base*this.scale
  this.textBoxes.push(this.zoomBox)
  const project=(p:V,size:number,yaw=this.systemYaw)=>{
   const x=(p.x*Math.cos(yaw)-p.z*Math.sin(yaw))*size
   const z=(p.z*Math.cos(yaw)+p.x*Math.sin(yaw))*size
   const dy=(-p.y*size*Math.cos(pitch)+z*Math.sin(pitch)),depth=z*Math.cos(pitch)+p.y*size*Math.sin(pitch)
   const mag=scale/(1-depth*.24)
   return {x:cx+x*mag,y:cy+dy*mag,depth}
  }
  const scaleFor=(b:GalaxyBody)=>{
   if(!b.orbit)return 0
   if(isStar(b))return .227/s.stars.reduce((sum,k)=>sum+Math.abs(k.orbit!.size),0)
   return (.228+.775*b.index/s.planets.length)/b.orbit.size
  }
  const samples=[...s.stars,...s.planets].map(b=>{
   const size=scaleFor(b),state=orbitState(b.orbit,now)
   const symbol=isStar(b)?s.stars.length>1?16:24:b.giant?15:10
   const radius=symbol*clamp(Math.min(this.w/730,base/180),.51,1.24)
   const r=(isStar(b)&&s.stars.length>1?Math.min(radius,.09*base):radius)*Math.sqrt(this.scale)
   return {b,size,state,r}
  })
  if(this.fitAngle){
   // Pick a camera azimuth with minimal symbol overlap. Orbital phases
   // remain those of the live ephemeris, even on a short phone screen.
   this.fitAngle=false
   let best=Infinity
   for(let i=0;i<24;i++){
    const yaw=.25+TAU*i/24
    const dots=samples.map(o=>project(o.state.p,o.size,yaw))
    let cost=0
    for(let j=0;j<dots.length;j++)for(let k=0;k<j;k++){
     const gap=Math.hypot(dots[j].x-dots[k].x,dots[j].y-dots[k].y)-samples[j].r-samples[k].r
     cost+=Math.max(0,9-gap)**2
    }
    if(cost<best){best=cost;this.systemYaw=yaw}
    if(!best)break
   }
  }
  const objects=samples.map(({b,size,state,r})=>{
   const p=project(state.p,size)
   if(b.orbit){
    c.beginPath()
    for(let i=0;i<=150;i++){
     const {x,y}=project(orbitState(b.orbit,now+i*b.orbit.period/150,state).p,size)
     if(!i)c.moveTo(x,y)
     else c.lineTo(x,y)
    }
    c.strokeStyle=b===selected?'#92edffa0':'#b0c9e339';c.lineWidth=b===selected?1.45:1;c.stroke()
   }
   return {b,p,r}
  })
  objects.sort((a,b)=>a.p.depth-b.p.depth)
  for(const {b,p,r} of objects){
   this.globe(b,p.x,p.y,r,b===selected)
   this.textBoxes.push({x:p.x-r,y:p.y-r,w:2*r,h:2*r})
  }
  objects.sort((a,b)=>Number(b.b===selected)-Number(a.b===selected))
  for(const {b,p,r} of objects){
   const point={system:s,body:b}
   const active=b===selected
   const suffix=isStar(b)?b.id.slice(-1).toUpperCase():b.name.slice(-1)
   const caption=(text:string)=>this.caption(p.x,p.y,text,active?cyan:white,active,r+(active?10:7))
   const label=(!compact||active?caption(b.name):undefined)??caption(suffix)
   this.labels.push({x:p.x,y:p.y,r:r+10,point})
   if(label)this.labels.push({...label,point})
  }
  c.save();c.fillStyle='#becfe1';c.font=mono
  c.fillText(this.w<425?'Orbits · Compressed scale':'Orbital phase at flight time · Scale compressed',14,this.h-16);c.restore()
 }
 dispose(){
  this.hide();this.listeners.abort();this.observer.disconnect();this.field.dispose()
 }
}
