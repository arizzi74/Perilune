import {v,V,cross,clamp,seeded} from '../../sim/math'
import {RJ,type Prediction} from './dynamics'
import {type Cruise,AU} from './course'
type P=[number,number]
const blue='#8bedff',amber='#ffbd73',white='#eaf3ff'
type Point={u:number,pos:V}
const dots=(()=>{
 const rng=seeded(91201)
 return Array.from({length:410},()=>[rng(),rng(),.32+rng()*.49,.13+rng()*.57])
})()
export class Chart{
 private el:HTMLCanvasElement
 private ctx:CanvasRenderingContext2D
 private planet=new Image()
 private width=0
 private height=0
 private scale=0
 private path:Point[]=[]
 private source?:Cruise
 constructor(el:HTMLCanvasElement){
  this.el=el;this.ctx=el.getContext('2d')!
  this.planet.src=import.meta.env.BASE_URL+'thumbs/jupiter.webp'
 }
 private begin(){
  const {el,ctx:g}=this,ratio=Math.min(2,window.devicePixelRatio||1)
  const {width:w,height:h}=el.getBoundingClientRect()
  if(!w||!h)return false
  if(this.width!==w||this.height!==h||this.scale!==ratio){
   this.width=w;this.height=h;this.scale=ratio
   el.width=Math.round(w*ratio);el.height=Math.round(h*ratio)
  }
  g.setTransform(ratio,0,0,ratio,0,0)
  const grad=g.createRadialGradient(w*.49,h*.46,0,w*.5,h*.45,.68*Math.hypot(w,h))
  grad.addColorStop(0,'#0e2031');grad.addColorStop(.83,'#030913')
  g.fillStyle=grad;g.fillRect(0,0,w,h)
  for(const [x,y,r,a] of dots){g.fillStyle='rgba(190,216,255,'+a+')';g.fillRect(x*w,y*h,r,r)}
  return true
 }
 private circle([x,y]:P,r:number,fill:string,stroke='',weight=1){
  const g=this.ctx
  g.beginPath();g.arc(x,y,r,0,Math.PI*2)
  if(fill){g.fillStyle=fill;g.fill()}
  if(stroke){g.strokeStyle=stroke;g.lineWidth=weight;g.stroke()}
 }
 private line(points:P[],color:string,weight=1,dash:number[]=[]){
  const g=this.ctx
  g.strokeStyle=color;g.lineWidth=weight;g.setLineDash(dash);g.beginPath()
  points.forEach(([x,y],i)=>{if(i)g.lineTo(x,y);else g.moveTo(x,y)})
  g.stroke();g.setLineDash([])
 }
 private label(point:P,s:string,color:string=white,align:CanvasTextAlign='center'){
  const g=this.ctx
  g.font=(this.width<500?'500 10px':'500 12px')+' Inter, sans-serif'
  const width=g.measureText(s).width
  if(point[0]-width*.5<6)align='left'
  else if(point[0]+width*.5>this.width-6)align='right'
  const x=clamp(point[0],6+(align==='right'?width:align==='left'?0:.5*width),this.width-6-(align==='left'?width:align==='right'?0:.5*width))
  const y=clamp(point[1],16,this.height-8)
  g.textAlign=align;g.fillStyle=color;g.lineWidth=4;g.lineJoin='round';g.strokeStyle='#07101a'
  g.strokeText(s,x,y);g.fillText(s,x,y)
 }
 private arrow(a:P,b:P,c:string){
  const theta=Math.atan2(b[1]-a[1],b[0]-a[0])
  const tip=(off:number):P=>[b[0]-8*Math.cos(theta+off),b[1]-8*Math.sin(theta+off)]
  this.line([a,b],c,1.4);this.line([tip(-.5),b,tip(.5)],c,1.7)
 }
 private craft(p:P){
  this.circle(p,12,'#8de6ff14');this.circle(p,8,'#022332','#9dedfe78')
  this.circle(p,4,white)
 }
 local(plan:Prediction,actual?:V){
  if(!this.begin())return
  const w=this.width,h=this.height,g=this.ctx
  const size=Math.min(w,h),mirror=plan.gain?1:-1
  const center:P=[w*.5,h*(plan.gain?.60:.40)]
  const scale=size*.44/(Math.sqrt(36)+1.2)
  const project=(p:V):P=>{
   const factor=scale/Math.sqrt(Math.max(.01,p.length()/RJ))/RJ
   return [center[0]+p.dot(plan.Q)*factor,center[1]+mirror*p.dot(plan.P)*factor]
  }
  for(const n of [4,9,16,25,36])this.circle(center,scale*Math.sqrt(n),'','#99cfed1b')
  const [x,y]=center
  this.line([[x,0],[x,h]],'#bfe4ff1c',1,[3,5])
  this.line([[0,y],[w,y]],'#bfe4ff1c',1,[3,5])
  const pos=(u:number)=>project(plan.state(plan.span*u*u*u).p)
  const pass=(d:number)=>Array.from({length:200},(_,i)=>pos(d*i/199))
  this.line(pass(-1),blue,2.1);this.line(pass(1),amber,2.1)
  this.arrow(pos(-.72),pos(-.68),blue);this.arrow(pos(.67),pos(.71),amber)
  const q=pos(0)
  const t=pos(-1),u=pos(1)
  this.circle(t,3.8,blue);this.circle(u,3.8,amber)
  this.label([t[0]-11,t[1]+3],'Inbound',blue,'right')
  this.label([u[0]+11,u[1]+3],'Outbound',amber,'left')
  this.label([q[0],q[1]+(mirror>0?21:-10)],(plan.rp/RJ).toFixed(2)+' Rj')
  this.circle(q,3,white)
  this.arrow([Math.max(28,x-size*.43),y+22],[Math.max(28,x-size*.43),y-23],white)
  this.label([Math.max(28,x-size*.43),y+38],'Jupiter')
  this.circle(center,scale*1.35,'#ffd39718')
  this.circle(center,scale,'#da9a68','#ffebd892')
  if(this.planet.complete&&this.planet.naturalWidth)g.drawImage(this.planet,x-scale,y-scale,scale*2,scale*2)
  if(actual)this.craft(project(actual))
 }
 solar(course:Cruise,at=0){
  if(!this.begin())return
  if(this.source!==course){
   this.source=course
   this.path=Array.from({length:301},(_,i)=>{
    const u=i/300*course.length
    return {u,pos:course.state(u).p}
   })
  }
  const w=this.width,h=this.height,span=Math.min(w,h)*.40
  const origin:P=[w*.5,h*.5],e=course.reference(0,'earth')
  const normal=cross(e.p,e.v).normalize()
  const yAxis=course.reference(course.peak,'jupiter').p.normalize().applyAxisAngle(normal,-.94)
  const xAxis=cross(yAxis,normal).normalize()
  const radius=span/(5.28*AU)
  const project=(r:V):P=>[origin[0]+r.dot(xAxis)*radius,origin[1]-r.dot(yAxis)*radius]
  for(const au of [1,2,3,4,5])this.circle(origin,span*au/5.28,'','#9fdbfc1c')
  for(const step of [0,Math.PI/4,Math.PI/2,Math.PI*.75]){
   const f=(t:number):P=>[origin[0]+Math.cos(step)*t,origin[1]+Math.sin(step)*t]
   this.line([f(-span*1.15),f(span*1.15)],'#b9dcf517',1,[2,6])
  }
  for(const key of ['earth','jupiter'] as const){
   const points=Array.from({length:310},(_,i)=>project(course.reference(course.peak*i/309,key).p))
   this.line(points,'#afd6ea40',1.25)
   const p=project(course.reference(at,key).p)
   this.circle(p,key==='earth'?4:7,key==='earth'?'#579fff':'#ffce99')
   const dx=Math.sign(p[0]-origin[0])||1
   this.label([p[0]+dx*10,p[1]+3],key==='earth'?'Earth':'Jupiter',white,dx>0?'left':'right')
  }
  const [x,y]=origin
  this.circle(origin,15,'#feae360d');this.circle(origin,7,'#ffb94521');this.circle(origin,4,'#ffe49e')
  this.label([x,y+20],'Sun','#ffd68a')
  this.line(this.path.map(p=>project(p.pos)),'#74dfefbb',1.7,[5,6])
  const now=project(course.state(at).p)
  this.line([...this.path.filter(p=>p.u<at).map(p=>project(p.pos)),now],blue,2.6)
  this.craft(now)
  const start=project(this.path[0].pos),end=project(this.path.at(-1)!.pos)
  this.circle(start,5,'','#b7f4ff');this.circle(end,5,'','#ffd187')
  this.label([end[0],end[1]-17],'Encounter',amber)
  const dist=span/5.28,edge=w-20
  this.line([[edge-dist,h-23],[edge-dist,h-18],[edge,h-18],[edge,h-23]],'#8da5bf')
  this.label([edge-dist*.5,h-28],'1 AU','#b5cbe1')
 }
}
