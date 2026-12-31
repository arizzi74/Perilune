import {fmt,icon as i} from '../../ui/icons'
import {AscentRun,stamp} from './mission'
import {LaunchPlot,traces,type Trace} from './plot'
import type {LaunchRecorder} from './recorder'
import type {LaunchScene} from './scene'
import {flightCsv} from './telemetry-csv'

// Select landmarks from the flight that was flown. A manual ascent can
// stage late, briefly coast before insertion or never reach Mach one.
export function landmarks(log:LaunchRecorder){
 const points=new Map<number,string>([[0,'Start']])
 const phases=new Set<string>()
 let peak=0,mach=false,space=false
 for(let j=1;j<log.length;j++){
  const s=log.sample(j),p=log.sample(j-1)
  if(s.dynamicPressure>log.sample(peak).dynamicPressure)peak=j
  if(!phases.has(s.stage)){
   if(s.stage==='booster')points.set(j,'Liftoff')
   if(s.stage==='hot')points.set(j,'Hot staging')
   if(s.stage==='upper'&&p.stage==='hot')points.set(j,'Separation')
   if(s.stage==='coast')points.set(j,'Coast')
   if(s.stage==='insertion')points.set(j,'Insertion')
   phases.add(s.stage)
  }
  if(!mach&&s.mach>=1){points.set(j,'Mach 1');mach=true}
  if(!space&&s.alt>=100000){points.set(j,'100 km');space=true}
 }
 if(peak>0&&log.sample(peak).dynamicPressure>1&&!points.has(peak))points.set(peak,'Max Q')
 if(log.length>1){
  const n=log.length-1,stage=log.sample(n).stage
  points.set(n,stage==='failed'?'Flight ended':stage==='orbit'?'Orbit':'Paused here')
 }
 return [...points].sort(([a],[b])=>a-b)
}

const value=(n:number,key:Trace)=>{
 switch(key){
  case 'alt':return n<1e3?fmt(n,1)+' m':fmt(n*.001,2)+' km'
  case 'speed':return n<1e3?fmt(n,1)+' m/s':fmt(n*.001,3)+' km/s'
  case 'load':return fmt(n,2)+' g'
  case 'dynamicPressure':return fmt(n*.001,2)+' kPa'
  case 'prop':return fmt(n*.001,1)+' t'
 }
}
const options=(items:Record<string,string>)=>Object.entries(items)
 .map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')
const viewMarkup=(data:LaunchRecorder)=>
 '<div class="ar-lines"><div class="ar-head">'+
 '<label class="as-choice" id="ar-signal"><span></span>'+i('ChevronDown',15)+
 '<select aria-label="Telemetry channel">'+options(traces)+'</select></label>'+
 '<b id="ar-readout"></b><label class="as-choice" id="ar-mark">'+i('MapPin',16)+'<span>Events</span>'+i('ChevronDown',15)+
 '<select aria-label="Go to a flight event"><option value="" disabled selected>Flight events</option>'+
 landmarks(data).map(([n,name])=>'<option value="'+n+'">'+name+' · '+stamp(data.sample(n).time)+'</option>').join('')+
 '</select></label></div>'+
 '<canvas class="ar-graph" tabindex="0" role="slider" aria-label="Flight time. Drag or use arrow keys to seek." aria-orientation="horizontal"></canvas></div>'+
 '<div class="ar-bottom"><button id="ar-play" data-pad="playback"></button>'+
 '<label class="as-choice" id="ar-rate"><span></span>'+i('ChevronDown',14)+
 '<select aria-label="Replay speed"><option value="1">1×</option><option value="5">5×</option><option value="10">10×</option>'+
 '<option value="25">25×</option><option value="60">60×</option></select></label>'+
 '<button id="ar-csv" title="Save flight data as CSV" aria-label="Save flight data as CSV">'+i('ArrowDownToLine',18)+'<span>CSV</span></button>'+
 '<button class="as-go" id="ar-fly">'+i('Rocket',17)+'<span>Fly from here</span></button></div>'

export class LaunchReplay{
 readonly flight:AscentRun
 private root=document.createElement('section')
 private graph:HTMLCanvasElement
 private plot:LaunchPlot
 private trace:Trace='alt'
 private observer:ResizeObserver
 private selected=-1
 private time=0
 private rate=1
 private end:number
 private needsDraw=true
 private playButton:HTMLButtonElement
 private fly:HTMLButtonElement
 private readout:HTMLElement
 private dragging?:number
 private nodes=<T extends HTMLElement=HTMLElement>(selector:string)=>this.root.querySelector<T>(selector)!
 get index(){return this.selected}
 constructor(private log:LaunchRecorder,run:AscentRun,panel:HTMLElement,private scene:LaunchScene,branch:()=>void){
  const {root}=this
  this.flight=new AscentRun(run.window,run.recovery)
  this.flight.started=true;this.flight.paused=true
  this.end=log.sample(log.length-1).time
  this.rate=this.end>170?10:this.end>25?5:1
  root.className='ar-review'
  root.setAttribute('aria-label','Flight recorder')
  root.innerHTML=viewMarkup(log)
  panel.querySelector('.as-instruments')!.append(root)
  this.graph=this.nodes('.ar-graph')
  this.plot=new LaunchPlot(this.graph,log)
  this.playButton=this.nodes('#ar-play')
  this.fly=this.nodes('#ar-fly');this.readout=this.nodes('#ar-readout')
  this.bind(branch)
  this.playMode()
  this.jump(0)
  this.observer=new ResizeObserver(()=>this.paint())
  this.observer.observe(this.graph)
  this.playButton.focus({preventScroll:true})
 }
 private bind(branch:()=>void){
  const {graph,log}=this
  this.fly.onclick=()=>{
   if(!this.flight.finished){this.pause();branch()}
  }
  const input=(key:string,fn:(v:string)=>void)=>{
   const node=this.nodes<HTMLSelectElement>('#ar-'+key+' select')
   node.onchange=e=>{e.stopPropagation();fn(node.value)}
   return node
  }
  const signal=this.nodes('#ar-signal>span')
  signal.textContent=traces[this.trace]
  input('signal',k=>{
   if(!Object.hasOwn(traces,k))return
   this.trace=k as Trace;signal.textContent=traces[this.trace];this.paint()
  })
  const markers=input('mark',v=>{
   if(v==='')return
   this.jump(Number(v));markers.value=''
   graph.focus({preventScroll:true})
  })
  const rate=this.nodes('#ar-rate>span')
  rate.textContent=this.rate+'×'
  input('rate',n=>{this.rate=Number(n);rate.textContent=n+'×'}).value=String(this.rate)
  this.nodes('#ar-csv').onclick=()=>{
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([flightCsv(log)],{type:'text/csv;charset=utf-8'}))
   a.download='Perilune-Starship-'+this.flight.window+'.csv'
   this.root.append(a);a.click();a.remove()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  const seek=(e:PointerEvent)=>this.jump(log.indexAt(this.plot.timeAt(e.clientX)))
  graph.onpointerdown=e=>{
   if(e.button!==0||this.dragging!==undefined)return
   e.preventDefault();graph.focus({preventScroll:true});graph.setPointerCapture(e.pointerId)
   this.dragging=e.pointerId;seek(e)
  }
  graph.onpointermove=e=>{if(this.dragging===e.pointerId)seek(e)}
  graph.onpointerup=e=>{if(this.dragging===e.pointerId){seek(e);this.dragging=undefined}}
  graph.onlostpointercapture=graph.onpointercancel=e=>{if(this.dragging===e.pointerId)this.dragging=undefined}
  graph.setAttribute('aria-valuemin',String(log.sample(0).time))
  graph.setAttribute('aria-valuemax',String(this.end))
  graph.onkeydown=e=>{
   const n=this.index,step=e.shiftKey?10:1
   const target:Record<string,number>={
    ArrowLeft:n-step,ArrowRight:n+step,ArrowDown:n-step,ArrowUp:n+step,
    Home:0,End:log.length-1,PageUp:log.indexAt(this.time+10),PageDown:log.indexAt(this.time-10)
   }
   if(!Object.hasOwn(target,e.code))return
   e.preventDefault();e.stopPropagation();this.jump(target[e.code])
  }
 }
 private playMode(){
  const moving=!this.flight.paused
  this.playButton.innerHTML=i(moving?'Pause':'Play',18)
  this.playButton.title=moving?'Pause replay (P)':'Play replay (P)'
  this.playButton.setAttribute('aria-label',moving?'Pause replay':'Play replay')
 }
 private paint(){
  const n=this.index
  if(n<0||!this.root.isConnected)return
  const s=this.log.sample(n),reading=value(s[this.trace],this.trace)
  this.plot.draw(n,this.trace)
  this.readout.textContent=reading
  this.graph.setAttribute('aria-valuenow',String(s.time))
  this.graph.setAttribute('aria-valuetext',stamp(s.time)+', '+traces[this.trace]+', '+reading)
 }
 pause(){
  if(this.flight.paused)return
  // A playback frame can fall between two samples. Hold the closest
  // recorded instant, so the HUD, graph and restart use the same state.
  // Never send an active flight forward into an impact or engine cutoff.
  let n=this.log.indexAt(this.time)
  if(n>this.index&&n===this.log.length-1){
   const end=this.log.sample(n).stage
   if(end==='orbit'||end==='failed')n=this.index
  }
  this.jump(n)
 }
 toggle(){
  if(!this.flight.paused){this.pause();return}
  if(this.time>=this.end)this.jump(0)
  this.flight.paused=false;this.playMode()
 }
 private jump(index:number){
  if(!this.flight.paused){this.flight.paused=true;this.playMode()}
  const n=Math.min(this.log.length-1,Math.max(0,index))
  this.time=this.log.sample(n).time
  this.place(n)
 }
 private place(index:number){
  const s=this.flight.state,changed=this.selected!==index
  if(changed||this.time<s.time){
   this.log.restore(index,s)
   this.selected=index
   this.scene.reviewTrail(this.log,index)
   this.paint()
  }
  // Fill the fraction between samples with the actual flight integrator.
  // Choosing to fly always restores the exact recorded sample.
  if(this.time>s.time)s.advance(this.time-s.time)
  this.fly.disabled=this.flight.finished
  this.needsDraw=true
 }
 tick(dt:number){
  if(!this.flight.paused&&dt>0){
   this.time=Math.min(this.end,this.time+Math.min(dt,.25)*this.rate)
   let n=this.log.indexAt(this.time)
   if(n>0&&this.log.sample(n).time>this.time)n--
   this.place(n)
   if(this.time>=this.end)this.pause()
  }
  const dirty=this.needsDraw;this.needsDraw=false
  return dirty
 }
 dispose(){this.observer.disconnect();this.root.remove()}
}
