import {clamp,cross,tangent,TAU,v,type V} from '../../sim/math'
import type {BurnPoint,BurnPrediction} from './predict'

export type BurnView='plane'|'oblique'|'side'
type Pixel={x:number,y:number,z:number}
type Rect={x:number,y:number,w:number,h:number}
const cyan='#66dcec',amber='#ffb961',ivory='#fff9ed',warning='#ff887b'
const labelFace='Inter, system-ui, sans-serif'
const mono='"IBM Plex Mono", ui-monospace, monospace'
const distance=(a:Pixel,b:Pixel)=>Math.hypot(a.x-b.x,a.y-b.y)
function measure(m:number){
 const a=Math.abs(m)
 if(a<1000)return m.toFixed(a<10?2:a<100?1:0)+' m'
 const digits=a<1e5?2:a<1e6?1:0
 return (m/1000).toLocaleString('en-US',{maximumFractionDigits:digits})+' km'
}
function basis(data:BurnPrediction,view:BurnView){
 const normal=v().fromArray(data.current.normal).normalize()
 let radial=v().fromArray(data.ship).normalize()
 // In edge view look across the line of nodes to reveal the full
 // rotation of the plane, even for an ignition on the far side.
 if(view==='side'){
  const node=cross(normal,v().fromArray(data.after.normal))
  if(node.lengthSq()>1e-10){
   if(node.dot(radial)<0)node.negate()
   radial=node.normalize()
  }
 }
 const yaw=view==='oblique'?-.42:0
 const tilt=view==='plane'?0:view==='side'?Math.PI/2:.826
 const x=radial.applyAxisAngle(normal,yaw)
 const y=cross(normal,x).normalize().applyAxisAngle(x,tilt)
 return {x,y,z:cross(x,y)}
}
function intersects(a:Rect,b:Rect,gap=3){
 return a.x<b.x+b.w+gap&&b.x<a.x+a.w+gap&&a.y<b.y+b.h+gap&&b.y<a.y+a.h+gap
}

export class BurnPlot{
 private context:CanvasRenderingContext2D
 private observer:ResizeObserver
 private zoom=1
 private panX=0
 private panY=0
 private data?:BurnPrediction
 private view:BurnView='oblique'
 private points=new Map<number,[number,number]>()
 private touchAction:string
 private cursor:string
 private label:string|null
 constructor(private canvas:HTMLCanvasElement){
  this.context=canvas.getContext('2d')!
  this.touchAction=canvas.style.touchAction
  this.cursor=canvas.style.cursor
  this.label=canvas.getAttribute('aria-label')
  canvas.style.touchAction='none'
  canvas.style.cursor='grab'
  this.observer=new ResizeObserver(()=>this.paint())
  this.observer.observe(canvas)
  canvas.addEventListener('pointerdown',this.down)
  canvas.addEventListener('pointermove',this.move)
  canvas.addEventListener('pointerup',this.up)
  canvas.addEventListener('pointercancel',this.up)
  canvas.addEventListener('lostpointercapture',this.up)
  canvas.addEventListener('wheel',this.wheel,{passive:false})
  canvas.addEventListener('dblclick',this.reset)
 }
 destroy(){
  const c=this.canvas
  this.observer.disconnect()
  c.removeEventListener('pointerdown',this.down)
  c.removeEventListener('pointermove',this.move)
  c.removeEventListener('pointerup',this.up)
  c.removeEventListener('pointercancel',this.up)
  c.removeEventListener('lostpointercapture',this.up)
  c.removeEventListener('wheel',this.wheel)
  c.removeEventListener('dblclick',this.reset)
  c.style.touchAction=this.touchAction;c.style.cursor=this.cursor
  if(this.label!==null)c.setAttribute('aria-label',this.label)
  else c.removeAttribute('aria-label')
  this.points.clear()
 }
 private down=(e:PointerEvent)=>{
  if(e.button!==0||this.points.size>=2)return
  this.canvas.setPointerCapture(e.pointerId)
  this.canvas.style.cursor='grabbing'
  this.points.set(e.pointerId,[e.clientX,e.clientY])
 }
 private up=(e:PointerEvent)=>{
  this.points.delete(e.pointerId)
  if(!this.points.size)this.canvas.style.cursor='grab'
 }
 private move=(e:PointerEvent)=>{
  const prior=this.points.get(e.pointerId)
  if(!prior)return
  const dx=e.clientX-prior[0],dy=e.clientY-prior[1]
  if(this.points.size===2){
   const other=[...this.points.values()].find(x=>x!==prior)!
   const from=Math.hypot(other[0]-prior[0],other[1]-prior[1])
   const to=Math.hypot(other[0]-e.clientX,other[1]-e.clientY)
   const box=this.canvas.getBoundingClientRect()
   if(from>5&&to>5)this.magnify(to/from,(prior[0]+other[0])/2-box.left,(prior[1]+other[1])/2-box.top)
   this.panX+=dx/2;this.panY+=dy/2
  }else{this.panX+=dx;this.panY+=dy}
  this.points.set(e.pointerId,[e.clientX,e.clientY])
  this.paint()
 }
 private wheel=(e:WheelEvent)=>{
  e.preventDefault()
  const box=this.canvas.getBoundingClientRect()
  this.magnify(Math.exp(-clamp(e.deltaY*(e.deltaMode===1?.036:.0017),-.48,.48)),e.clientX-box.left,e.clientY-box.top)
  this.paint()
 }
 private magnify(factor:number,x:number,y:number){
  const before=this.zoom
  this.zoom=clamp(before*factor,.48,40)
  const k=1-this.zoom/before
  this.panX+=(x-this.canvas.clientWidth*.5-this.panX)*k
  this.panY+=(y-this.canvas.clientHeight*.5-this.panY)*k
 }
 zoomBy(factor:number){
  if(!(factor>0&&Number.isFinite(factor)))return
  this.magnify(factor,this.canvas.clientWidth/2,this.canvas.clientHeight/2)
  this.paint()
 }
 reset=()=>{this.zoom=1;this.panX=this.panY=0;this.paint()}
 clear(){
  this.data=undefined
  this.canvas.setAttribute('aria-label','Waiting for an orbital prediction')
  this.paint()
 }
 draw(data:BurnPrediction,view:BurnView='oblique'){
  if(this.view!==view||this.data&&this.data.body!==data.body){
   this.zoom=1;this.panX=this.panY=0
  }
  this.data=data;this.view=view
  const {after:a}=data
  this.canvas.setAttribute('aria-label',data.primary.name+' orbit. After burn, periapsis '+measure(a.pe)+
   (Number.isFinite(a.ap)?', apoapsis '+measure(a.ap):', open trajectory')+'. '+data.advisory)
  this.paint()
 }
 private paint(){
  const canvas=this.canvas,c=this.context,w=canvas.clientWidth,h=canvas.clientHeight
  if(w<2||h<2)return
  const ratio=clamp(devicePixelRatio||1,1,2.5),width=Math.round(w*ratio),height=Math.round(h*ratio)
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
  c.setTransform(width/w,0,0,height/h,0,0)
  c.clearRect(0,0,w,h)
  const data=this.data
  if(!data)return
  this.render(data,w,h)
 }
 private render(data:BurnPrediction,w:number,h:number){
  const c=this.context,{x,y,z}=basis(data,this.view),b=data.primary,small=h<285||w<415
  const project=(p:BurnPoint):Pixel=>({
   x:p[0]*x.x+p[1]*x.y+p[2]*x.z,
   y:-(p[0]*y.x+p[1]*y.y+p[2]*y.z),
   z:p[0]*z.x+p[1]*z.y+p[2]*z.z
  })
  const planet=Math.max(b.r,b.b),extent=planet+b.atmos
  let left=-extent,right=extent,top=-extent,bottom=extent
  const paths=[data.current.path,data.after.path,data.coast,data.burn].map(path=>path.map(p=>{
   const a=project(p)
   left=Math.min(a.x,left);right=Math.max(a.x,right);top=Math.min(a.y,top);bottom=Math.max(a.y,bottom)
   return a
  }))
  const padX=Math.min(w*.17,small?39:73),padY=Math.min(h*.18,small?22:34)
  const fit=Math.min((w-2*padX)/(right-left),(h-2*padY)/(bottom-top))
  const scale=fit*this.zoom
  if(!(scale>0&&Number.isFinite(scale)))return
  this.panX=clamp(this.panX,-(w+(right-left)*scale)*.46,(w+(right-left)*scale)*.46)
  this.panY=clamp(this.panY,-(h+(bottom-top)*scale)*.46,(h+(bottom-top)*scale)*.46)
  const cx=w*.5+this.panX-(left+right)*scale*.5,cy=h*.5+this.panY-(top+bottom)*scale*.5
  const screen=(p:Pixel):Pixel=>({x:cx+p.x*scale,y:cy+p.y*scale,z:p.z*scale})
  const at=(p:BurnPoint)=>screen(project(p))
  const center:Pixel={x:cx,y:cy,z:0},radius=planet*scale
  const [current,after,coast,burn]=paths.map(path=>path.map(screen))
  const bg=c.createRadialGradient(w*.5,h*.46,0,w*.5,h*.46,Math.hypot(w,h)*.61)
  bg.addColorStop(0,'#102133');bg.addColorStop(1,'#060e19')
  c.fillStyle=bg;c.fillRect(0,0,w,h)
  c.lineCap=c.lineJoin='round'
  const circle=(a:Pixel,r:number)=>{
   c.beginPath();c.arc(a.x,a.y,r,0,TAU)
  }
  const stroke=(color:string,width=1)=>{c.lineWidth=width;c.strokeStyle=color;c.stroke()}
  const dot=(a:Pixel,r:number,color:string)=>{circle(a,r);c.fillStyle=color;c.fill()}
  // Atmospheric shell, body and both conics share one physical scale.
  const length=Math.min(w,h)*.23
  const step=Math.pow(10,Math.floor(Math.log10(length/scale)))
  const unit=step*([5,2,1].find(n=>n*step<=length/scale)??1)
  const gap=unit*scale
  c.beginPath()
  for(let px=cx%gap;px<w;px+=gap){c.moveTo(px,0);c.lineTo(px,h)}
  for(let py=cy%gap;py<h;py+=gap){c.moveTo(0,py);c.lineTo(w,py)}
  stroke('rgba(99,150,184,.095)')
  const trace=(path:Pixel[],color:string,width:number,dash:number[],near:boolean)=>{
   c.setLineDash(dash);c.beginPath()
   let drawing=false
   for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i]
    if((a.z+b.z>=-1e-6)!==near){drawing=false;continue}
    if(!drawing)c.moveTo(a.x,a.y)
    c.lineTo(b.x,b.y);drawing=true
   }
   stroke(color,width);c.setLineDash([])
  }
  const passes=(near:boolean)=>{
   c.globalAlpha=near?1:.54
   trace(after,amber,small?1.7:2.1,[],near)
   trace(current,cyan,small?1.36:1.55,[5,4],near)
   if(coast.length>1)trace(coast,cyan,small?1.76:2.15,[],near)
   if(burn.length>1)trace(burn,ivory,small?2.45:3.1,[],near)
   c.globalAlpha=1
  }
  const axis=v().fromArray(b.pole)
  this.globe(center,scale,data,x,y,z,axis)
  // Keep the hidden arc legible, particularly on a short descent which
  // can lie entirely behind the disk in an oblique projection.
  passes(false)
  passes(true)
  const ship=at(data.ship),ignition=data.ignitionPoint&&at(data.ignitionPoint)
  const end=data.cutoffPoint&&at(data.cutoffPoint)
  const close=!!ignition&&distance(ignition,ship)<15
  const labels:{p:Pixel,title:string,color:string}[]=[]
  const occupied:Rect[]=[]
  const inside=(p:Pixel)=>p.x>=0&&p.x<=w&&p.y>=0&&p.y<=h
  const add=(p:Pixel,title:string,color:string)=>{
   if(!inside(p))return
   labels.push({p,title,color})
   occupied.push({x:p.x-5,y:p.y-5,w:10,h:10})
  }
  const marker=(p:Pixel,color:string,ring=3.1)=>{
   dot(p,ring+1.6,'#050d18');dot(p,ring,color)
  }
  const apsis=(p:BurnPoint|undefined,name:string,m:number)=>{
   if(!p||!Number.isFinite(m))return
   const a=at(p)
   marker(a,amber)
   add(a,name+' '+measure(m),amber)
  }
  apsis(data.after.periapsis,'Pe',data.after.pe)
  apsis(data.after.apoapsis,'Ap',data.after.ap)
  if(data.closestPoint&&data.closestAltitude!=null)apsis(data.closestPoint,'Low',data.closestAltitude)
  if(data.riskPoint){
   const p=at(data.riskPoint)
   const title=data.risk==='entry'?'Entry':data.risk==='impact'?'Impact':data.risk==='soi'?'SOI exit':'Rings'
   marker(p,warning,3.8);add(p,title,warning)
  }
  if(end&&ignition&&distance(end,ignition)>11){
   marker(end,ivory,2.7)
   if(distance(end,ignition)>(small?80:47))add(end,'Cutoff',ivory)
  }
  if(ignition){
   const r=close?9:5.7,p=close?ship:ignition
   circle(p,r);stroke('#07121c',4.6);stroke(amber,1.9)
   if(!close){marker(ignition,amber,1.8);add(ignition,'Ignition',amber)}
  }
  const prograde=cross(v().fromArray(data.current.normal),v().fromArray(data.ship)).normalize()
  const angle=Math.atan2(-prograde.dot(y),prograde.dot(x))
  c.save();c.translate(ship.x,ship.y);c.rotate(angle)
  c.beginPath();c.moveTo(7.7,0);c.lineTo(-5.3,-4.75);c.lineTo(-3.3,0);c.lineTo(-5.3,4.75);c.closePath()
  stroke('#061321',2.4);c.fillStyle='#fff';c.fill();c.restore()
  add(ship,close?'Ship · ignition':'Ship',ivory)
  // Labels are placed after every marker has reserved its footprint.
  // Prefer a short outward leader and avoid both the body and the ruler.
  const font=small?10.5:12
  const rulerY=h-10,rulerX=13
  const ruler=measure(unit)
  c.font='10px '+mono
  occupied.push({x:6,y:h-37,w:Math.max(c.measureText(ruler).width,gap)+14,h:36})
  c.beginPath();c.moveTo(rulerX,rulerY-4);c.lineTo(rulerX,rulerY);c.lineTo(rulerX+gap,rulerY);c.lineTo(rulerX+gap,rulerY-4)
  stroke('#89a8bd',1)
  c.fillStyle='#a1bed1';c.textAlign='left';c.textBaseline='bottom';c.fillText(ruler,rulerX,rulerY-5)
  c.font='600 '+font+'px '+labelFace
  c.textBaseline='middle'
  for(const {p,title,color} of labels.reverse()){
   const tw=Math.ceil(c.measureText(title).width)+10,th=font+8
   const theta=Math.atan2(p.y-cy,p.x-cx)
   let best=Infinity,box:Rect|undefined
   for(let step=0;step<3;step++)for(let i=0;i<16;i++){
    const a=theta+(i%2?1:-1)*Math.ceil(i*.5)*Math.PI/8
    const l=15+step*17
    const px=clamp(p.x+Math.cos(a)*(tw*.5+l)-tw*.5,4,w-4-tw)
    const py=clamp(p.y+Math.sin(a)*(th*.5+l)-th*.5,4,h-4-th)
    const test={x:px,y:py,w:tw,h:th}
    if(occupied.some(o=>intersects(test,o)))continue
    const nearest=Math.hypot(clamp(cx,px,px+tw)-cx,clamp(cy,py,py+th)-cy)
    const cost=step*13+i*2+(nearest<radius?65:0)+Math.hypot(px+tw*.5-p.x,py+th*.5-p.y)*.17
    if(cost<best){box=test;best=cost}
   }
   if(!box)continue
   occupied.push(box)
   const ex=clamp(p.x,box.x,box.x+tw),ey=clamp(p.y,box.y,box.y+th)
   const d=Math.hypot(ex-p.x,ey-p.y)
   c.beginPath();c.moveTo(p.x+(ex-p.x)*6/d,p.y+(ey-p.y)*6/d);c.lineTo(ex,ey)
   stroke(color+'89')
   c.fillStyle='#061220ec';c.beginPath();c.roundRect(box.x,box.y,tw,th,4);c.fill()
   c.fillStyle=color;c.fillText(title,box.x+5,box.y+th*.5+.5)
  }
 }
 private globe(center:Pixel,scale:number,data:BurnPrediction,x:V,y:V,z:V,axis:V){
  const c=this.context,b=data.primary
  const r=b.r*scale,t=axis.dot(z),polar=scale*Math.sqrt(b.r**2*t*t+b.b**2*(1-t*t))
  const angle=Math.atan2(-axis.dot(x),-axis.dot(y))
  c.save();c.translate(center.x,center.y);c.rotate(angle)
  if(b.atmos>0){
   const h=b.atmos*scale
   c.beginPath();c.ellipse(0,0,r+h,polar+h,0,0,TAU);c.fillStyle='#72b5ef26';c.fill()
   c.strokeStyle='#8cd1f45c';c.lineWidth=1;c.stroke()
  }
  c.beginPath();c.ellipse(0,0,r,polar,0,0,TAU)
  c.strokeStyle='#83bdde9c';c.lineWidth=1.1;c.stroke()
  c.clip();c.rotate(-angle)
  const grad=c.createRadialGradient(-r*.53,-r*.55,0,0,0,r*1.06)
  grad.addColorStop(0,'#385976');grad.addColorStop(.68,'#142d44');grad.addColorStop(1,'#06101c')
  c.fillStyle=grad;c.fillRect(-r,-r,r*2,r*2)
  c.fillStyle=b.color;c.globalAlpha=.13;c.fillRect(-r,-r,r*2,r*2)
  c.globalAlpha=1
  if(r>12){
   const east=tangent(x,axis),other=cross(axis,east)
   // A dim longitude grid gives the projected equator an orientation
   // reference. Longitudes are schematic, not a rotating ground track.
   for(let row=-2;row<=8;row++){
    const meridian=row>2
    c.beginPath()
    let active=false
    for(let i=0;i<=96;i++){
     const a=meridian?(row-3)*Math.PI/6:TAU*i/96
     const lat=meridian?TAU*i/96:row*Math.PI/6,level=Math.sin(lat)*b.b*scale
     const p=axis.clone().multiplyScalar(level).addScaledVector(east,r*Math.cos(a)*Math.cos(lat)).addScaledVector(other,r*Math.sin(a)*Math.cos(lat))
     if(p.dot(z)<0){active=false;continue}
     if(!active)c.moveTo(x.dot(p),-y.dot(p))
     else c.lineTo(x.dot(p),-y.dot(p))
     active=true
    }
    c.strokeStyle=meridian?'#9adeff14':row===0?'#abdbfc4b':'#9adeff1f';c.lineWidth=1;c.stroke()
   }
  }
  if(r>25){
   c.font='600 '+(r>54?12:10)+'px '+labelFace;c.textAlign='center';c.textBaseline='middle'
   c.shadowColor='#030812';c.shadowBlur=4;c.fillStyle='#d5ecfa';c.fillText(b.name,0,this.view==='side'?-r*.63:0,r*1.58)
  }
  c.restore()
 }
}
