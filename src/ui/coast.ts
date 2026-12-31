import {clamp,v,V} from '../sim/math'
import {B,isCompact} from '../sim/world'
import type {Flight} from '../sim/flight'
import type {CoastTrack,CoastPoint} from '../sim/coast-map'
import {$,icon,dist,fmt} from './icons'
import {travelTime} from './planning'

export const coastControl=`
<section id="coast-scope" hidden aria-label="Unpowered trajectory">
 <button id="coast-toggle" class="secondary" data-action="map-coast" aria-expanded="false" aria-controls="coast-strip" title="Predict unpowered flight in the full gravity field">${icon('Activity',16)} Coast</button>
 <div id="coast-strip" hidden>
  <div id="coast-hint"><b>Forecast</b><span></span></div>
  <div id="coast-chart">
   <canvas width="540" height="70" aria-hidden="true"></canvas>
   <input id="coast-time" type="range" min="0" max="1000" value="375" step="1" aria-label="Preview a future point without advancing the simulation">
  </div>
 </div>
</section>`

export type CoastArc={points:V[],cursor:V,selected:number,alt:number,low:number,high:number,end:number,event?:string}
function describe(event:CoastTrack['event']){
 if(!event)return
 switch(event.kind){
  case 'soi':return 'To '+B[event.body].name
  case 'thermal':return 'Thermal limit'
  case 'carrier':return 'Collision'
  case 'impact':return 'Impact'
  case 'entry':return 'Air entry'
 }
}
function interpolate(a:CoastPoint,b:CoastPoint,t:number){
 const k=clamp((t-a[0])/Math.max(1e-8,b[0]-a[0]))
 return v(a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k,a[3]+(b[3]-a[3])*k)
}
function altitude(m:number){
 return Math.abs(m)<1e3?fmt(m,1)+' m':dist(m)
}
export class CoastPreview{
 private wrap=$('#coast-scope')
 private strip=$('#coast-strip')
 private toggle=$('#coast-toggle')
 private title=$('#coast-hint b')
 private value=$('#coast-hint span')
 private input=$<HTMLInputElement>('#coast-time')
 private plot=$<HTMLCanvasElement>('#coast-chart canvas')
 private trace?:CoastTrack
 private worker?:Worker
 private expiry=0
 private serial=''
 private choice?:boolean
 private busy=false
 private failed=false
 private impulse=0
 private requested=0
 private points?:V[]
 constructor(private draw:()=>void){
  this.input.addEventListener('input',()=>this.draw())
 }
 private stop(){
  window.clearTimeout(this.expiry)
  this.worker?.terminate()
  this.worker=undefined;this.busy=false
 }
 close(){
  this.stop()
  this.trace=undefined;this.points=undefined;this.failed=false
  this.wrap.hidden=true
 }
 set(enabled?:boolean){
  this.choice=enabled??!!this.strip.hidden
  if(!this.choice||this.failed)this.close()
  this.draw()
 }
 private request(f:Flight){
  this.requested=performance.now()
  this.impulse=f.s.impulse
  const fail=()=>{
   this.failed=true;this.stop()
   this.draw()
  }
  try{
   const w=this.worker??=new Worker(new URL('../sim/forecast.worker.ts',import.meta.url),{type:'module'})
   this.busy=true
   w.onmessage=({data}:{data:CoastTrack|null})=>{
    if(this.worker!==w)return
    window.clearTimeout(this.expiry)
    if(!data||data.id!==f.s.primary)return fail()
    this.busy=false
    this.trace=data
    this.points=data.path.map(p=>v(p[1],p[2],p[3]))
    this.expiry=window.setTimeout(()=>this.stop(),15000)
    this.draw()
   }
   w.onerror=()=>{if(this.worker===w)fail()}
   window.clearTimeout(this.expiry)
   this.expiry=window.setTimeout(fail,25000)
   w.postMessage({seed:f.snapshot(),coast:true})
  }catch{this.failed=true;this.stop()}
 }
 update(f:Flight,local:boolean):CoastArc|undefined{
  const {s,d,time}=f
  const id=f.startCount+' '+d.id+' '+s.vehicle
  if(id!==this.serial){
   this.close();this.serial=id;this.choice=undefined
   this.input.value='375'
  }
  if(!local||s.onGround||s.destroyed||f.ap||s.throttle||f.translation.lengthSq()||
     (d.b.atmos?d.alt<=d.b.atmos:d.height<=0)||isCompact(d.id)||d.id==='sun'||f.jump||s.station||s.rescue||d.r>1.3*d.b.soi){
   if(!this.wrap.hidden)this.close()
   return
  }
  this.wrap.hidden=false
  const show=this.choice??d.r>=.30*d.b.soi
  this.toggle.setAttribute('aria-expanded',String(show))
  this.wrap.classList.toggle('open',show)
  this.strip.hidden=!show
  if(!show)return
  let trace=this.trace
  if(s.impulse!==this.impulse||trace&&(time<trace.start||time>=trace.end)){
   this.trace=trace=undefined;this.points=undefined;this.failed=false
  }
  if(!this.busy&&!this.failed&&(!trace||time>trace.start+.25*(trace.end-trace.start)&&performance.now()-this.requested>750)){
   this.request(f)
  }
  const visible=!!trace&&!!this.points
  this.input.disabled=!visible
  this.wrap.classList.toggle('pending',!visible)
  this.wrap.classList.toggle('hazard',!!trace?.event)
  if(!trace||!this.points){
   this.title.textContent=this.failed?'Unavailable':'Forecast'
   this.value.textContent=this.failed?'Reopen to retry':'Calculating…'
   return
  }
  const {path,end,event}=trace,points=this.points
  let start=0
  while(start<path.length-1&&path[start][0]<=time)start++
  const from=path[start-1]??path[0]
  const location=interpolate(from,path[start],time)
  if(location.distanceTo(s.p)>Math.max(.5,.001*d.r)){
   this.trace=undefined;this.points=undefined
   return
  }
  const fraction=Number(this.input.value)/1000,selected=time+fraction*(end-time)
  const c=this.plot.getContext('2d')!,w=this.plot.width,h=this.plot.height
  let low=d.alt,high=d.alt,index=start
  for(let i=start;i<path.length;i++){
   const p=path[i]
   low=Math.min(low,p[4]);high=Math.max(high,p[4])
   if(p[0]<selected&&i<path.length-1)index=i+1
  }
  const prev=path[index-1],next=path[index],cursor=interpolate(prev,next,selected)
  const k=clamp((selected-prev[0])/Math.max(1e-8,next[0]-prev[0]))
  const alt=prev[4]+k*(next[4]-prev[4])
  const color=event?'#ffbf72':'#82e8ff',red=describe(event)
  const display=red??'Coast forecast'
  const value='+'+travelTime(selected-time)+' · '+altitude(alt)
  if(this.title.textContent!==display)this.title.textContent=display
  if(this.value.textContent!==value)this.value.textContent=value
  this.input.setAttribute('aria-valuetext',travelTime(selected-time)+' ahead at '+altitude(alt)+' altitude')
  c.clearRect(0,0,w,h)
  const x=(t:number)=>8+(w-16)*(t-time)/(end-time)
  const y=(a:number)=>h*.5-(h-22)*(a-(low+high)*.5)/Math.max(.001,high-low)
  const tick=x(selected)
  c.beginPath();c.moveTo(8,y(d.alt))
  for(let i=start;i<path.length;i++)c.lineTo(x(path[i][0]),y(path[i][4]))
  c.strokeStyle=color;c.lineWidth=2.7;c.lineJoin='round';c.stroke()
  c.lineTo(w-8,h);c.lineTo(8,h);c.closePath()
  const fill=c.createLinearGradient(0,0,0,h)
  fill.addColorStop(0,color+'5f');fill.addColorStop(1,color+'05')
  c.fillStyle=fill;c.fill()
  c.beginPath();c.moveTo(tick,0);c.lineTo(tick,h);c.lineWidth=2;c.strokeStyle='#ffedb9';c.stroke()
  c.beginPath();c.arc(tick,y(alt),6.6,0,Math.PI*2);c.fillStyle='#ffedb9';c.fill()
  return {points:[s.p,...points.slice(start)],cursor,selected,alt,low,high,end,event:red}
 }
}
