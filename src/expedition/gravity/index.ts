import * as T from 'three'
import {Flight} from '../../sim/flight'
import {Plunge,type HoleId} from '../../sim/plunge'
import {B,isHole} from '../../sim/world'
import {LIGHT,clamp,orient,RAD,v,TAU,G0} from '../../sim/math'
import {instruments} from '../../sim/telemetry'
import {Downlink,clockRate,frameAt,isco,localVelocity} from './model'
import type {Controls} from '../../ui/controls'
import {icon as i,fmt,dist,$,elapsed} from '../../ui/icons'
import {row,group,stack,readout} from '../cards'
import './gravity.css'

const holes=['gargantua','cygnus','quasar'] as const
const seconds=(x:number)=>x>=86400?fmt(x/86400,3)+' d':x>=3600?elapsed(x):x>=1?fmt(x,2)+' s':x>=.001?fmt(x*1e3,3)+' ms':fmt(x*1e6,2)+' µs'
const freq=(x:number)=>x<1e6?fmt(x*.001,2)+' kHz':x<1e9?fmt(x*1e-6,2)+' MHz':fmt(x*1e-9,3)+' GHz'
const spinPreset=(hole:HoleId)=>hole==='cygnus'?.92:hole==='gargantua'?.87:.72
const text=(name:string,value:string)=>{const a=$('#gravity-'+name);if(a&&a.textContent!==value)a.textContent=value}
const value=(id:string,label:string)=>'<div><small>'+label+'</small><output id="gravity-'+id+'"></output></div>'
const slide=(id:string,label:string,start:number,min:number,max:number,step:number)=>
 '<label><span>'+label+'</span><input type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+start+'" id="gravity-r-'+id+'" data-knob="'+id+'"><output id="gravity-'+id+'"></output></label>'
type GravityMode='kerr'|'probe'
export class GravityDesk{
 private host=document.createElement('section')
 private cam=new T.PerspectiveCamera(51,1,.08,230000)
 private f?:Flight
 private signal?:Downlink
 private seq=0
 private moment=0
 private position=0
 private hole:HoleId='gargantua'
 private mode:GravityMode='kerr'
 private spin=0
 private orbit=46
 private inc=13
 private speed=0
 private yaw=0
 private pitch=0
 private zoom=1
 private lost=false
 private submitted=false
 private last=0
 private dirty=true
 private playing=true
 private openData=true
 private drag?:{x:number,y:number}
 active=false
 constructor(private c:Controls){
  const host=this.host
  host.hidden=true;host.id='gravity';host.setAttribute('aria-label','Relativity observatory')
  document.body.append(host)
  host.addEventListener('click',e=>{
   const btn=(e.target as Element).closest<HTMLElement>('[data-gravity]')
   if(!btn)return
   const cmd=btn.dataset.gravity!
   if(cmd==='exit'){this.close();return}
   if(cmd==='back'){this.close();c.exp.open('lab');return}
   if(cmd==='mode'){this.open(this.mode==='kerr'?'probe':'kerr',this.hole);return}
   if(cmd==='options'){this.openData=!this.openData;host.classList.toggle('slim',!this.openData);return}
   if(cmd==='fire'){this.open('probe',this.hole);return}
   if(cmd==='play'){
    if(this.position>=1){this.position=0;this.playing=true}
    else this.playing=!this.playing
   }
   if(cmd==='home'){this.pitch=this.yaw=0;this.zoom=1}
   if(cmd==='bookmark'){
    const f=this.signal!.at(this.position*this.signal!.duration)
    const line=this.mode==='kerr'?'Ray tracing · spin '+fmt(this.spin,3)+' · ISCO '+fmt(isco(this.spin),3)+' GM/c²':
     'Probe · '+fmt(f.x,6)+' Rₛ · '+freq(f.received)+' · '+(f.signal?'receiving':'below receiver threshold')
    this.c.exp.journal.add(line,'science',this.hole)
    btn.innerHTML=i('Check',18)
   }
   this.dirty=true
  })
  host.addEventListener('change',e=>{
   const el=e.target as HTMLSelectElement
   if(el.id==='gravity-target')this.open(this.mode,el.value)
  })
  host.addEventListener('input',e=>{
   const el=e.target as HTMLInputElement,t=el.valueAsNumber
   if(!Number.isFinite(t))return
   if(el.dataset.knob==='spin')this.spin=t
   if(el.dataset.knob==='angle')this.inc=t
   if(el.dataset.knob==='beta')this.speed=t
   if(el.dataset.knob==='radius')this.orbit=t
   if(el.dataset.knob==='time'){this.position=t;this.playing=false}
   this.dirty=true;this.readings()
  })
  host.addEventListener('pointerdown',e=>{
   if(!(e.target as Element).matches('#gravity-field'))return
   host.setPointerCapture(e.pointerId);this.drag={x:e.clientX,y:e.clientY}
  })
  host.addEventListener('pointermove',e=>{
   if(!this.drag||!host.hasPointerCapture(e.pointerId))return
   this.yaw+=.0035*(e.clientX-this.drag.x)*this.zoom
   this.pitch=clamp(this.pitch+(e.clientY-this.drag.y)*.0035*this.zoom,-1.42,1.42)
   this.drag={x:e.clientX,y:e.clientY};this.dirty=true
  })
  host.addEventListener('lostpointercapture',()=>this.drag=undefined)
  host.addEventListener('wheel',e=>{
   if(!(e.target as Element).matches('#gravity-field'))return
   e.preventDefault();this.zoom=clamp(this.zoom*Math.exp(e.deltaY*.0009),.43,2.1);this.dirty=true
  },{passive:false})
  window.addEventListener('resize',()=>{if(this.active)this.resize()})
  window.addEventListener('keydown',e=>{
   if(!this.active)return
   if(e.key==='Escape'){this.close();e.preventDefault();e.stopImmediatePropagation()}
   else if(e.code==='Space'&&!(e.target as Element).matches('button,input,select')){
    this.playing=!this.playing;this.dirty=true;e.preventDefault()
   }
  },true)
 }
 private resize(){
  const view=this.c.hud.view
  const w=view.canvas.clientWidth||innerWidth,h=view.canvas.clientHeight||innerHeight
  const pixels=(view.quality==='high'?1920000:view.quality==='low'?354000:940000)*(this.mode==='probe'?1.16:1)
  view.size(w,h,Math.min(1.7,devicePixelRatio,Math.sqrt(pixels/(w*h))))
  this.cam.aspect=w/h
  this.dirty=true
 }
 get target(){return this.hole}
 get type(){return this.mode}
 get outOfRange(){return this.lost}
 open(mode:GravityMode,primary?:string){
  const c=this.c,host=this.host
  const hole=holes.find(x=>x===primary)??(isHole(c.f.d.id)?c.f.d.id:'gargantua') as HoleId
  this.hole=hole
  this.mode=mode;this.playing=true;this.moment=0;this.dirty=true;this.openData=true
  this.spin=spinPreset(hole);this.orbit=46;this.inc=hole==='quasar'?22:10;this.speed=0
  this.pitch=this.yaw=0;this.position=0;this.zoom=1;this.last=0;this.lost=false;this.submitted=false
  const probe=mode==='probe'
  this.f=new Flight(hole)
  this.signal=new Downlink(hole)
  if(probe){
   this.f.plunge=new Plunge(hole,v(Math.cos(.32),Math.sin(.32),0),this.signal.span)
   c.exp.journal.add('Radial probe dispatched at 12 Rₛ · 1.42 GHz beacon','science',hole)
  }
  c.exp.close();c.prepareOverlay(false)
  this.active=true;host.hidden=false;this.seq++
  document.body.classList.add('in-gravity')
  host.className=probe?'probe':'lens'
  host.innerHTML='<div id="gravity-field"></div><header><div><button data-gravity="back" title="Science" aria-label="Science">'+i('ArrowLeft')+'</button>'+
   '<div><small>'+(probe?'Probe telemetry':'Kerr observatory')+'</small><select id="gravity-target" aria-label="Black hole">'+holes.map(id=>'<option value="'+id+'" '+(hole===id?'selected':'')+'>'+B[id].name+'</option>').join('')+'</select></div></div>'+
   '<div><button data-gravity="mode">'+i(probe?'Telescope':'Satellite',17)+'<span>'+(probe?'Ray trace':'Send probe')+'</span></button>'+
   '<button data-gravity="bookmark" title="Save observation" aria-label="Save observation">'+i('NotebookPen',18)+'</button><button data-gravity="exit" title="Back to flight" aria-label="Back to flight">'+i('X',20)+'</button></div></header>'+
   '<aside>'+(probe?value('radius','Emission radius')+value('timeA','Onboard time')+value('tide','Tidal load · 1.2 m')+value('hz','Signal received')+value('factor','Frequency ratio'):
   value('horizon','Outer horizon')+value('edge','Inner stable orbit')+value('drag','Frame dragging')+value('clock','Orbit clock rate'))+'</aside>'+
   '<div id="gravity-signal" hidden>'+i('SatelliteDish',24)+'<strong>Signal below threshold</strong><span>Light from inside the horizon cannot reach this receiver.</span></div>'+
   '<footer><div class="gravity-play"><button data-gravity="play" aria-label="Pause or resume">'+i('Pause',18)+'</button>'+
   '<div><small id="gravity-status"></small><b id="gravity-caption"></b></div><button data-gravity="home" aria-label="Recenter">'+i('Focus',18)+'</button><button data-gravity="options" aria-label="Show or hide settings">'+i('SlidersHorizontal',18)+'</button></div>'+
   '<section>'+(probe?'<canvas width="820" height="52" id="gravity-wave"></canvas>'+slide('time','Receiver time',0,0,1,.0001)+
   '<p>A radial test particle falls from 12 Rₛ. Playback follows outgoing light reaching a distant receiver. The image is a local reconstruction with the signal shift applied.</p>':
   '<div class="gravity-settings">'+slide('spin','Spin',this.spin,-.998,.998,.001)+slide('angle','Latitude',this.inc,-79,79,.1)+slide('radius','Distance',this.orbit,12,105,1)+slide('beta','Camera speed',this.speed,-.84,.84,.005)+'</div>'+
   '<p>Trace light around a rotating black hole. Spin and observer speed are adjustable inputs. The disk uses illustrative color and motion. Distances are in GM/c².</p>')+
   '</section></footer>'
  this.resize();this.readings()
 }
 close(){
  if(!this.active)return
  this.c.hud.view.sky.stellar.observer=undefined
  this.active=false;this.host.hidden=true
  document.body.classList.remove('in-gravity')
  this.c.hud.view.canvas.style.filter=''
  this.c.hud.view.resize();this.c.release();this.c.hud.update(true)
 }
 private readings(){
  const play=this.host.querySelector<HTMLButtonElement>('[data-gravity=play]')!
  const tag=this.playing?'Pause':this.position>=1?'RotateCcw':'Play'
  if(play.dataset.icon!==tag){play.dataset.icon=tag;play.innerHTML=i(tag,18)}
  if(this.mode==='probe'){
   const signal=this.signal!,s=signal.at(this.position*signal.duration)
   text('radius',fmt(s.x,6)+' Rₛ')
   text('timeA',seconds(s.proper))
   text('tide',s.tide/G0>999999||s.tide/G0<.001?(s.tide/G0).toExponential(2)+' g':fmt(s.tide/G0,3)+' g')
   text('hz',s.signal?freq(s.received):'No lock')
   text('factor',s.factor<.001?s.factor.toExponential(3):fmt(s.factor,5))
   text('time',seconds(s.delay));text('status',s.signal?'Downlink · 1.42 GHz source':'Receiver · no carrier')
   text('caption',s.signal?dist(s.altitude)+' above the horizon':'Last light faded')
   $<HTMLInputElement>('#gravity-r-time').value=String(this.position)
   $('#gravity-signal').hidden=s.signal
   const canvas=$<HTMLCanvasElement>('#gravity-wave'),draw=canvas.getContext('2d')!
   draw.clearRect(0,0,820,52)
   const shift=clamp(1-s.factor/.7114)
   draw.lineWidth=2;draw.strokeStyle='rgb('+Math.round(121+shift*133)+' '+Math.round(238-121*shift)+' '+Math.round(255-178*shift)+')'
   draw.beginPath()
   for(let j=0;j<=820;j+=2){
    const x=j/820
    const amplitude=s.signal?21*Math.pow(s.factor/.7114,.33):0
    const y=26+amplitude*Math.sin(x*TAU*(.7+24*s.factor)-this.moment*3)
    if(j===0)draw.moveTo(j,y)
    else draw.lineTo(j,y)
   }
   draw.stroke()
  }else{
   const t=frameAt(this.orbit,this.spin),drag=t.drag*2*LIGHT/B[this.hole].r
   text('horizon',fmt(t.horizon,3)+' M')
   text('edge',fmt(isco(this.spin),3)+' M')
   text('drag',drag.toExponential(2)+' rad/s')
   text('clock',fmt(t.rate,5)+'×')
   text('spin',fmt(this.spin,3));text('angle',fmt(this.inc,1)+'°')
   text('radius',fmt(this.orbit)+' M');text('beta',fmt(this.speed,3)+' c')
   text('status','Equatorial reference  /  Kerr')
   text('caption',this.playing?'Tracing light paths':'Disk motion paused')
  }
 }
 frame(dt:number){
  const f=this.f
  if(!this.active||!f)return
  const now=performance.now(),probe=this.mode==='probe'
  if(!this.dirty&&(!this.playing||now-this.last<33))return
  const delta=this.last?Math.min(.2,(now-this.last)/1000):dt
  this.last=now;this.dirty=false
  if(this.playing){
   this.moment+=delta
   if(probe)this.position=clamp(this.position+delta/44)
   if(this.position>=1)this.playing=false
  }
  const view=this.c.hud.view,{canvas,sky,optics}=view,cam=this.cam
  const b=B[this.hole],inc=Math.abs(this.inc)>.06?this.inc*RAD:.0011
  const dir=v(Math.cos(inc),Math.sin(inc),0)
  const portrait=cam.aspect<1
  f.clock=this.moment
  let halfAngle:number
  if(probe){
   const sig=this.signal!.at(this.position*this.signal!.duration)
   const p=f.plunge=new Plunge(this.hole,v(Math.cos(.32),Math.sin(.32),0),this.signal!.span)
   f.e.at(0)
   f.s.place(this.hole,p.arrival.p,p.arrival.u,p.arrival.q)
   p.tick(f.s,f.e,p.horizonAge*clamp(1-Math.log(sig.x)/Math.log(p.startRs)))
   f.d=instruments(f.s,f.e)
   cam.quaternion.copy(f.s.q)
   const pan=clamp(Math.pow(1/sig.x,.74)-.19)
   cam.rotateY(.086+pan*1.35);cam.rotateX(-.071-pan*.12);cam.rotateZ(.135+pan*.53)
   halfAngle=.485+.49*pan
   sky.stellar.observer=undefined
   const t=clamp(1-sig.factor/.7115)
   const brightness=sig.signal?Math.min(1.0,Math.pow(sig.factor/.7115,.24)):.007
   canvas.style.filter='brightness('+brightness+') sepia('+t+') saturate('+(1+t*3.4)+') hue-rotate('+(-32*t)+'deg)'
   if(!sig.signal&&!this.submitted){
    this.submitted=true;this.c.exp.journal.add('Lost probe carrier below 0.0001 of the transmitted frequency','science',this.hole)
   }
   if(!sig.signal&&this.lost){this.readings();return}
   this.lost=!sig.signal
  }else{
   f.s.p.copy(dir).multiplyScalar(this.orbit*.5*b.r)
   f.s.u.set(0,0,0);f.d=instruments(f.s,f.e)
   sky.stellar.observer={spin:this.spin,cycle:this.moment*1.92,beta:v(0,0,-this.speed),step:this.c.hud.view.quality==='low'?.121:.087}
   cam.quaternion.copy(orient(dir.clone().negate(),b.pole))
   cam.rotateY(-Math.asin(this.speed))
   halfAngle=clamp(Math.atan(14.5/this.orbit),.125,1.1)
   canvas.style.filter=''
  }
  cam.position.setScalar(0)
  cam.fov=2*Math.atan(Math.tan(halfAngle)*this.zoom/(portrait?Math.max(.4,cam.aspect):1))/RAD
  cam.rotateX(this.pitch-(portrait?.18:.10)*Math.sin(halfAngle));cam.rotateY(this.yaw)
  cam.updateMatrixWorld();cam.updateProjectionMatrix()
  sky.update(f,cam,canvas.width/Math.max(1,canvas.clientWidth),true,1,false)
  if(!optics.render(f,sky,cam,undefined,dt,view.quality,false)){
   this.dirty=optics.preparing
   optics.hide()
   view.renderer.clear();view.renderer.render(sky.scene,cam)
  }
  this.readings()
 }
}
export function localClocks(f:Flight){
 const d=f.d,s=localVelocity(d).length()
 const drift=f.clockLag
 const lag=Math.abs(drift)<.01?fmt(drift*1e6,2)+' µs':seconds(drift)
 return group('Flight clocks',d.b.name)+
  '<div class="ex-stats clock-stats">'+readout('On board',elapsed(f.shipTime))+readout('Reference',elapsed(f.elapsed))+
  readout('Time lag',lag)+readout('Clock rate',fmt(clockRate(d),8),'×')+readout('Local speed',fmt(s,6),'c')+'</div>'+
  '<p class="ex-caption">Rates use a distant reference for the current primary. Local clocks accumulate during flight. The free-fall and jump sequences have their own time scales.</p>'
}
