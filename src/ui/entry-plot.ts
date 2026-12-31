import {EntryPoint,EntryRecord} from '../sim/record'
import {isGiant,B} from '../sim/world'
import {clamp} from '../sim/math'
import {icon,fmt,elapsed} from './icons'
import {thumb} from './layout'

const metrics=[
 ['heat','Heat flux','kW/m²',.001],['load','Load','g',1],
 ['pressure','Air pressure','kPa',.001],['dynamic','Dynamic pressure','kPa',.001],
 ['alt','Altitude','km',.001],['air','Airspeed','km/s',.001],['vr','Radial speed','m/s',1],
 ['mach','Mach','',1],['temp','Air temperature','K',1],['hull','Skin temperature','K',1],
 ['wind','Wind (+ east)','m/s',1]
] as const
const mmss=(seconds:number)=>elapsed(Math.floor(seconds)).replace(/^00:/,'')
const precise=(n:number)=>fmt(n,Math.abs(n)>=100?1:Math.abs(n)>=1?2:3)
const heat=(x:number)=>x>=1e6?precise(x/1e6)+' MW/m²':precise(x/1e3)+' kW/m²'
const airPressure=(x:number)=>x>=1e4?precise(x/1e5)+' bar':x>0&&x<.01?x.toExponential(2)+' Pa':precise(x)+' Pa'
const short=(x:number)=>Math.abs(x)>=1e4?fmt(x/1000,1)+'k':fmt(x,Math.abs(x)>100||x===0?0:Math.abs(x)>=1?1:3)
const x0=50,x1=350,y0=11,y1=120
const reading=(name:string,text:string)=>'<div class="read"><small>'+name+'</small><span>'+text+'</span></div>'

// All graph values come from the flight in this tab. The cursor moves through
// the stored readings without altering or rewinding the live simulation.
export class EntryPlot{
 private metric=0
 private series:EntryPoint[]=[]
 private cursor=0
 private scale=1
 private units:string='kW/m²'
 private following=true
 private lastDraw=0
 private finished=false
 private end=1
 private bottom=0
 private range=1
 private el=<T extends HTMLElement=HTMLElement>(selector:string)=>this.root.querySelector<T>(selector)!
 constructor(private root:HTMLElement,private source:EntryRecord){
  const world=source.world!
  const title=B[world].name
  root.innerHTML=`
   <div class="report trace-title"><img src="${thumb(world)}" alt="">
    <div><small>${world!=='earth'&&world!=='jupiter'?'Modeled atmosphere':'Atmospheric entry'}</small><h3>${title}</h3></div>
    <button class="secondary" id="plot-follow"></button>
   </div>
   <div class="trace-control"><select id="plot-value" aria-label="Plotted measurement">
    ${metrics.map(([,label],i)=>'<option value="'+i+'">'+label+'</option>').join('')}
   </select><strong id="plot-reading"></strong></div>
   <div id="trace-frame">
    <svg viewBox="0 0 360 148" role="img" aria-label="Measurement by time since entry">
     <defs><linearGradient id="trace-fill" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stop-color="#7feefa" stop-opacity=".34"/>
      <stop offset="1" stop-color="#7feefa" stop-opacity=".02"/>
     </linearGradient></defs>
     <g id="plot-grid"></g>
     <path id="plot-area" fill="url(#trace-fill)"/>
     <path id="plot-line" fill="none" stroke="#8dedff" stroke-width="1.7" stroke-linejoin="round"/>
     <g id="plot-cursor"></g>
    </svg>
    <input type="range" min="0" max="0" value="0" step="any" aria-label="Time since atmospheric entry" id="plot-time">
   </div>
   <div class="trace-titles"><small>Time from entry</small><time id="plot-seconds"></time></div>
   <div class="trace-peaks">
    <button class="secondary" id="plot-hottest"><small>Peak heating</small><b></b></button>
    <button class="secondary" id="plot-heaviest"><small>Peak load</small><b></b></button>
   </div>
   <div id="trace-readings"></div>
   <p class="note">${isGiant(world)?'Zero altitude is the 1-bar pressure level. ':'Altitude is relative to the reference ellipsoid. '}Drag the cursor or tap a peak to inspect the descent.</p>
   <button class="primary expand" id="plot-export">${icon('ArrowDownToLine',17)}Download flight data · CSV</button>`
  this.el<HTMLSelectElement>('#plot-value').onchange=e=>{
   this.metric=+(e.target as HTMLSelectElement).value
   this.update(true)
  }
  const slider=this.el<HTMLInputElement>('#plot-time')
  slider.oninput=()=>this.seek(this.closest(+slider.value))
  slider.onkeydown=e=>{
   const step=['ArrowLeft','ArrowDown'].includes(e.key)?-1:['ArrowRight','ArrowUp'].includes(e.key)?1:0
   if(step){e.preventDefault();this.seek(this.closest(+slider.value)+step)}
  }
  this.el('#plot-follow').onclick=()=>{this.following=true;this.update(true)}
  this.el('#plot-hottest').onclick=()=>this.peak(0,source.hottest)
  this.el('#plot-heaviest').onclick=()=>this.peak(1,source.heaviest)
  this.el('#plot-export').onclick=()=>{
   const blob=new Blob([this.source.csv()],{type:'text/csv'})
   const a=document.createElement('a'),url=URL.createObjectURL(blob)
   a.href=url;a.download='Perilune-'+title.replaceAll(' ','')+'-entry.csv';a.click()
   setTimeout(()=>URL.revokeObjectURL(url),12000)
  }
  const svg=root.querySelector('svg[viewBox="0 0 360 148"]')!
  const seek=(e:PointerEvent)=>{
   const box=svg.getBoundingClientRect()
   const t=clamp((360*(e.clientX-box.x)/box.width-x0)/(x1-x0))*this.end
   this.seek(this.closest(t))
  }
  svg.addEventListener('pointerdown',e=>{svg.setPointerCapture((e as PointerEvent).pointerId);seek(e as PointerEvent)})
  svg.addEventListener('pointermove',e=>{if(svg.hasPointerCapture((e as PointerEvent).pointerId))seek(e as PointerEvent)})
  this.update(true)
 }
 private closest(seconds:number){
  let a=0,b=this.series.length-1
  while(b-a>1){
   const mid=(a+b)>>1
   if(this.series[mid].t<=seconds)a=mid
   else b=mid
  }
  return seconds-this.series[a].t<=this.series[b].t-seconds?a:b
 }
 private peak(index:number,p?:EntryPoint){
  if(!p)return
  this.metric=index;this.following=false;this.cursor=p.t
  this.el<HTMLSelectElement>('#plot-value').value=String(index)
  this.update(true)
 }
 private seek(index:number){
  if(!this.series[index])return
  this.following=false;this.cursor=this.series[index].t
  this.read(index)
 }
 private x(t:number){return x0+(x1-x0)*t/this.end}
 private y(p:EntryPoint){return y1-(y1-y0)*(this.value(p)-this.bottom)/this.range}
 private value(p:EntryPoint){
  const [key,,,unit]=metrics[this.metric]
  return p[key]*unit*this.scale
 }
 private read(index:number){
  const p=this.series[index]
  const x=this.x(p.t),y=this.y(p)
  this.el('#plot-cursor').innerHTML='<line x1="'+x+'" y1="'+y0+'" x2="'+x+'" y2="'+y1+'" stroke="#ffc180" stroke-dasharray="3 3"/><circle cx="'+x+'" cy="'+y+'" r="4.3" stroke="#09161d" stroke-width="2" fill="#ffc180"/>'
  this.el('#plot-reading').textContent=precise(this.value(p))+' '+this.units
  const time=this.el<HTMLInputElement>('#plot-time')
  time.value=String(p.t)
  time.setAttribute('aria-valuetext',p.t.toFixed(1)+' seconds')
  this.el('#plot-seconds').textContent=mmss(p.t)+'.'+Math.floor(p.t*10%10)
  this.el('#plot-follow').textContent=this.source.active?(this.following?'Live':'Go live'):'Latest'
  this.el('#plot-follow').classList.toggle('selected',this.following)
  const giant=isGiant(this.source.world!)
  this.el('#trace-readings').innerHTML=reading(giant?p.alt<0?'Below 1 bar':'Above 1 bar':'Altitude',precise((giant?Math.abs(p.alt):p.alt)/1e3)+' km')+
   reading('Airspeed',p.air>=1000?precise(p.air/1e3)+' km/s':precise(p.air)+' m/s')+
   reading('Pressure',airPressure(p.pressure))+reading('Heat flux',heat(p.heat))+
   reading('Load',precise(p.load)+' g')+reading('Skin temperature',fmt(p.hull)+' K')
 }
 update(force=false){
  if(!force&&(this.finished||performance.now()-this.lastDraw<230))return
  this.finished=!this.source.active
  this.lastDraw=performance.now()
  this.series=this.source.series()
  const rows=this.series
  if(!rows.length)return
  const last=rows.at(-1)!
  this.end=Math.max(.5,last.t)
  // Scale the entire graph and the readout together, even as the cursor
  // passes from a cold atmosphere to the peak of a hypersonic heat pulse.
  this.scale=1;this.units=metrics[this.metric][2]
  if(this.metric===0&&this.source.hottest!.heat>=1e6){this.scale=.001;this.units='MW/m²'}
  if(this.metric===2||this.metric===3){
   const key=this.metric===2?'pressure':'dynamic'
   const peak=rows.reduce((m,p)=>Math.max(m,p[key]),0)
   if(peak>=1e6){this.scale=.01;this.units='bar'}
   else if(peak<.01){this.scale=1e9;this.units='µPa'}
   else if(peak<1){this.scale=1e6;this.units='mPa'}
   else if(peak<1000){this.scale=1e3;this.units='Pa'}
  }
  let min=0,max=0
  for(const p of rows){
   const y=this.value(p)
   min=Math.min(min,y);max=Math.max(max,y)
  }
  this.bottom=min
  this.range=Math.max(.001,max-min)
  const d=rows.map((p,i)=>(i?'L':'M')+this.x(p.t).toFixed(2)+' '+this.y(p).toFixed(2)).join('')
  this.el('#plot-line').setAttribute('d',d)
  this.el('#plot-area').setAttribute('d',d+'L'+this.x(last.t)+' '+y1+'L'+x0+' '+y1+'Z')
  let grid=''
  for(let i=0;i<5;i++){
   const k=i/4,y=y1-k*(y1-y0),x=x0+k*(x1-x0)
   grid+='<path stroke="#bce6ff23" d="M'+x0+' '+y+'H'+x1+'M'+x+' '+y0+'V'+y1+'"/>'+
    '<text x="44" y="'+(y+3.4)+'" text-anchor="end">'+short(min+k*this.range)+'</text>'+
    '<text x="'+x+'" y="139" text-anchor="'+(i===0?'start':i===4?'end':'middle')+'">'+mmss(k*this.end)+'</text>'
  }
  this.el('#plot-grid').innerHTML=grid
  this.el<HTMLInputElement>('#plot-time').max=String(this.end)
  this.el('#plot-hottest b').textContent=heat(this.source.hottest!.heat)
  this.el('#plot-heaviest b').textContent=precise(this.source.heaviest!.load)+' g'
  this.read(this.following?rows.length-1:this.closest(this.cursor))
 }
}
