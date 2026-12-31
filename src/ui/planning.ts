import {Course,Flight} from '../sim/flight'
import type {Prediction,Request} from '../sim/forecast'
import {esc,fmt} from './icons'

export function travelTime(seconds:number){
 if(seconds>86400*730)return fmt(seconds/31557600,1)+' yr'
 if(seconds>0&&seconds<10)return fmt(seconds,2)+' s'
 const total=Math.max(0,Math.round(seconds))
 const days=Math.floor(total/86400),hours=Math.floor(total/3600)%24,minutes=Math.floor(total/60)%60
 if(days)return days+'d '+hours+'h'
 if(hours)return hours+'h '+minutes+'m'
 if(minutes)return minutes+'m '+total%60+'s'
 return total+' s'
}
export function displayPlan(p:Prediction|null){
 if(!p)return '<span>Flight estimate unavailable</span>'
 if(p.error)return '<span class="alert">'+esc(p.error)+'</span>'
 return '<div><span>'+(p.approximate?'Est. time':'Flight time')+'<b>'+travelTime(p.end-p.start)+'</b></span>'+
  '<span>'+(p.approximate?'Est. Δv':'Burn Δv')+'<b>'+fmt(p.fuel/1000,2)+' km/s</b></span>'+
  '<span>Δv left<b>'+fmt(p.remaining/1000,2)+' km/s</b></span></div>'+
  (p.advisory?'<span class="alert">'+esc(p.advisory)+'</span>':'')
}
// Keep one warm worker for rapid changes of destination. Terrain downloads
// finish once and only the latest non-cancelled plan is displayed. The
// active trajectory gets its own request even if a panel is closed.
type Task={job:Request,complete?:(prediction:Prediction|null)=>void}
class ForecastQueue{
 private worker?:Worker
 private pending:Task[]=[]
 private active?:Task
 private timer=0
 request(job:Request,complete:(prediction:Prediction|null)=>void){
  const task:Task={job,complete}
  this.pending.push(task)
  this.pump()
  return ()=>{task.complete=undefined}
 }
 private finish(prediction:Prediction|null,replace=false){
  clearTimeout(this.timer)
  if(replace){this.worker?.terminate();this.worker=undefined}
  const job=this.active
  this.active=undefined
  job?.complete?.(prediction)
  this.pump()
 }
 private pump(){
  if(this.active)return
  clearTimeout(this.timer)
  while(this.pending.length&&!this.pending[0].complete)this.pending.shift()
  const next=this.active=this.pending.shift()
  if(!next){
   if(this.worker)this.timer=window.setTimeout(()=>{this.worker?.terminate();this.worker=undefined},45000)
   return
  }
  try{
   const worker=this.worker??=new Worker(new URL('../sim/forecast.worker.ts',import.meta.url),{type:'module'})
   const relevant=()=>this.active===next&&this.worker===worker
   worker.onmessage=e=>{if(relevant())this.finish(e.data)}
   worker.onerror=()=>{if(relevant())this.finish(null,true)}
   this.timer=window.setTimeout(()=>{if(relevant())this.finish(null,true)},30000)
   worker.postMessage(next.job)
  }catch{this.finish(null,true)}
 }
}
export class Planning{
 private readonly queue=new ForecastQueue()
 private stopPreview=()=>{}
 private stopPath=()=>{}
 private route?:Flight['guidance']
 private path?:Pick<Prediction,'origin'|'start'|'end'|'path'>
 constructor(private f:Flight){
  f.course=course=>{
   this.stopPath();this.stopPath=()=>{};this.path=undefined;this.route=f.guidance
   // A jump ending in orbit has no continuous line to plot. Its actual
   // clock also knows the selected passage duration. Retain the predictor
   // for arrivals followed by a burn, descent or other flight phase.
   if(f.jump&&(course.mode==='warp'||course.mode==='orbit')){
    const {startTime,duration}=f.jump
    this.path={origin:f.s.primary,start:startTime,end:startTime+duration,path:[]}
    return
   }
   this.stopPath=this.queue.request({course,seed:f.snapshot(),trajectory:true},p=>{
    if(p&&!p.error)this.path=p
   })
  }
 }
 get active(){
  return this.f.ap&&this.f.guidance===this.route?this.path:undefined
 }
 cancelPreview(){this.stopPreview()}
 preview(course:Course,element:HTMLElement,ready?:(error?:string)=>void){
  this.stopPreview()
  const gate=course.propulsion==='heighliner'
  const launch=element.closest('.route-footer')?.querySelector<HTMLButtonElement>('[data-action="engage"]')
  if(gate&&launch)launch.disabled=true
  element.innerHTML='<span>Calculating flight…</span>'
  let cancel=()=>{}
  const timer=window.setTimeout(()=>{
   if(!element.isConnected)return
   if(this.f.jump){element.textContent='Wait for the jump to finish.';return}
   cancel=this.queue.request({course,seed:this.f.snapshot(),trajectory:false,atGate:!!this.f.liners.pilot},p=>{
    if(!element.isConnected)return
    element.innerHTML=displayPlan(p)
    // A powered leg after the exit can use more than the reserve left
    // at the far end. Let the pilot book fuel or revise the destination
    // before leaving the first orbit. An unavailable estimate is advisory.
    if(gate&&launch)launch.disabled=!!p?.error&&p.error!=='Forecast horizon reached.'
    ready?.(p?.error)
   })
  },180)
  this.stopPreview=()=>{clearTimeout(timer);cancel()}
 }
}
