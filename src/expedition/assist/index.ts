import type {PerspectiveCamera} from 'three'
import type {Controls} from '../../ui/controls'
import {icon,fmt,dist,$,elapsed} from '../../ui/icons'
import {Flight} from '../../sim/flight'
import {clamp,orient,v,tangent,RAD} from '../../sim/math'
import {B} from '../../sim/world'
import {Chart} from './chart'
import {decode,type Cruise,AU} from './course'
import {approach,coastRate,date,jovian,observe,place,RJ,standard,sign,day} from './dynamics'
import './assist.css'

const choice=(key:string,name:string,label:string)=>'<button data-as="'+key+'" title="'+label+'" aria-label="'+label+'">'+name+'</button>'
const measure=(key:string,label:string,s='')=>'<div><small>'+label+'</small><output data-measure="'+key+'">'+s+'</output></div>'
const stats=(value:number)=>fmt(value/1e3,2)+' km/s'
const rateText=(speed:number)=>speed<2?fmt(speed,1)+'×':speed>=1e6?fmt(speed/1e6,2)+'M×':fmt(speed)+'×'
const range=(key:string,label:string,value:number,min:number,max:number,step:number)=>'<label>'+label+'<output data-measure="'+key+'"></output><input type="range" aria-label="'+label+'" data-as-input="'+key+'" value="'+value+'" min="'+min+'" max="'+max+'" step="'+step+'"></label>'
const set=(key:string,text:string)=>{
 const o=$('#flyby [data-measure="'+key+'"]')
 if(o&&o.textContent!==text)o.textContent=text
}
type ViewMode='track'|'chase'|'plot'
export class Assist{
 private host=document.createElement('section')
 private chart?:Chart
 private incoming=standard()
 private readonly reference=jovian(new Flight('jupiter').e)
 private local=approach(this.incoming,this.reference)
 private course?:Cruise
 private loading=false
 private unavailable=false
 private prevFrame=0
 private rate=1
 private chosen:ViewMode='track'
 private nextPaint=0
 private entered=false
 private clock=0
 private nearest=Infinity
 private lastPhase=''
 private resize?:ResizeObserver
 private selected=false
 private ended=false
 private notified=false
 private drag?:{x:number,y:number}
 private az=0
 private el=0
 private zoom=1
 get active(){return !this.host.hidden}
 get flying(){return this.active&&this.entered}
 constructor(private c:Controls){
  const host=this.host
  host.hidden=true
  host.id='flyby'
  host.setAttribute('aria-label','Jupiter gravity assist')
  host.tabIndex=-1
  document.body.append(host)
  host.addEventListener('click',e=>{
   const b=(e.target as Element).closest<HTMLButtonElement>('[data-as]')
   if(!b||b.disabled)return
   this.cmd(b.dataset.as!)
  })
  host.addEventListener('input',e=>{
   const b=e.target as HTMLInputElement,key=b.dataset.asInput
   if(key==='speed'){this.incoming.excess=b.valueAsNumber*1e3;this.preview()}
   if(key==='peri'){this.incoming.rp=b.valueAsNumber*RJ;this.preview()}
   if(key==='time'&&this.selected&&this.course){
    this.clock=b.valueAsNumber;this.move(this.clock);this.paintFlight()
   }
  })
  host.addEventListener('pointerdown',e=>{
   if(!this.flying||!(e.target as Element).matches('.as-field')||this.chosen==='plot')return
   host.setPointerCapture(e.pointerId)
   this.drag={x:e.clientX,y:e.clientY}
  })
  host.addEventListener('pointermove',e=>{
   if(!this.drag||!host.hasPointerCapture(e.pointerId))return
   const x=e.clientX-this.drag.x,y=e.clientY-this.drag.y
   if(this.chosen==='chase')this.c.hud.view.rig.drag(x,y)
   else {this.az-=x*.004;this.el=clamp(this.el+y*.004,-1.27,1.27)}
   this.drag={x:e.clientX,y:e.clientY};this.prevFrame=0
  })
  host.addEventListener('lostpointercapture',()=>this.drag=undefined)
  host.addEventListener('wheel',e=>{
   if(!this.flying||this.chosen==='plot')return
   const scale=Math.exp(clamp(e.deltaY,-150,150)*.0012)
   if(this.chosen==='chase')this.c.hud.view.rig.zoomBy(scale)
   else this.zoom=clamp(this.zoom*scale,.35,2.4)
   this.prevFrame=0
  },{passive:true})
  window.addEventListener('keydown',e=>{
   if(!this.active)return
   if(e.code==='Escape'){this.close();e.stopImmediatePropagation();return}
   if(e.target instanceof HTMLInputElement||e.target instanceof HTMLButtonElement)return
   if(this.flying&&(e.code==='Space'||e.code==='KeyC')){
    this.cmd(e.code==='Space'?'pause':'camera');e.preventDefault()
   }
  })
 }
 open(mode=''){
  if(this.active)return
  const {c}=this
  if(c.f.jump||c.f.plunge||c.eva.active||c.galaxy.shown)return
  c.exp.close();c.prepareOverlay(false)
  this.selected=mode==='earth'
  this.host.hidden=false;this.entered=false
  document.body.classList.add('in-flyby')
  this.brief()
  this.host.focus({preventScroll:true})
  void this.load()
 }
 close(){
  if(!this.active)return
  const {c}=this
  if(this.entered)this.handoff()
  this.resize?.disconnect();this.chart=undefined
  this.host.hidden=true;this.host.replaceChildren()
  document.body.classList.remove('in-flyby')
  c.release();c.hud.update(true)
 }
 private async load(){
  if(this.course||this.loading)return
  this.loading=true;this.unavailable=false
  try{
   const r=await fetch(import.meta.env.BASE_URL+'trajectories/jupiter.bin')
   if(!r.ok)throw Error('Missing trajectory')
   this.course=decode(await r.arrayBuffer())
  }catch{this.unavailable=true}
  this.loading=false
  if(this.active&&!this.entered&&this.selected)this.brief()
 }
 private cmd(key:string){
  const {c}=this,{f}=c
  c.sound.tick()
  switch(key){
   case 'close':this.close();return
   case 'cruise':case 'approach':this.selected=key==='cruise';this.brief();return
   case 'trailing':case 'leading':this.incoming.gain=key==='trailing';this.preview();return
   case 'retry':void this.load();this.brief();return
   case 'fly':this.launch();return
   case 'plan':this.handoff();this.brief();return
   case 'pause':if(this.ended){this.restart();return}f.paused=!f.paused;break
   case 'camera':this.chosen=this.chosen==='track'?'plot':this.chosen==='plot'?'chase':'track';this.az=this.el=0;this.zoom=1;break
   case 'track':case 'plot':case 'chase':this.chosen=key;this.az=this.el=0;this.zoom=1;break
   case 'rate':this.rate=this.rate===1?4:this.rate===4?.25:1;break
   case 'save':this.logObservation();return
   case 'departure':case 'coast':case 'incoming':case 'swing':case 'outgoing':
    this.clock={departure:0,coast:32,incoming:88,swing:112,outgoing:135}[key]
    this.move(this.clock);this.chosen=key==='coast'?'plot':'track'
    break
  }
  this.prevFrame=0;this.paintFlight()
 }
 private setup(){
  this.resize?.disconnect()
  this.chart=new Chart(this.host.querySelector('canvas')!)
  this.resize=new ResizeObserver(()=>{if(this.active)this.entered?this.paintFlight():this.preview()})
  this.resize.observe(this.host.querySelector('canvas')!)
 }
 private brief(){
  this.entered=false
  const {course:m,selected:full,incoming:a}=this
  this.host.className='brief'
  const head='<header><div><small>Mission planner</small><h2>Jupiter gravity assist</h2></div>'+choice('close',icon('X',20),'Back to flight')+'</header>'
  const tabs='<nav><button data-as="approach" aria-pressed="'+!full+'">Jupiter approach</button><button data-as="cruise" aria-pressed="'+full+'">From Earth</button></nav>'
  const planner=full?m?'<h3>Earth to Jupiter</h3><p>Depart a 420 km parking orbit in the PL-01. One finite burn sets up an unpowered encounter with Jupiter.</p>'+
    '<div class="as-values">'+measure('launch','Departure',date(m.start))+measure('arrival','Flyby',date(m.start+m.peak))+measure('burn','Engine burn',fmt(m.burn,1)+' s')+measure('dv','Burn Δv',stats(m.dv))+
    measure('rp','Closest radius',fmt(m.rp/RJ,2)+' Rⱼ')+measure('max','Flyby speed',stats(m.speed))+'</div>'+
    '<p class="as-description">Follow a precomputed trajectory through 696 days of flight. The clock speeds up during cruise. You can take manual control at any point.</p>':
    this.unavailable?'<h3>Course unavailable</h3><p>Check your connection or start a local approach.</p>'+choice('retry','Load again','Retry loading'):'<p>Loading trajectory…</p>':
    '<h3>Shape the encounter</h3><p>Coast from 36 Jupiter radii. Fly behind Jupiter to gain energy relative to the Sun, or ahead to give some back.</p>'+
    '<div class="as-toggle">'+choice('trailing','Behind · Gain','Pass behind Jupiter')+choice('leading','Ahead · Brake','Pass in front of Jupiter')+'</div>'+
    range('speed','Incoming excess speed',a.excess/1e3,5,21,.25)+range('peri','Closest radius',a.rp/RJ,1.5,5,.02)+
    '<div class="as-values">'+measure('turn','Deflection')+measure('peak','Closest speed')+measure('solar','Solar speed change')+measure('energy','Energy change')+'</div>'+
    '<p class="as-description">Two-body estimates far from Jupiter. Flight includes the oblate planet and nearby moons. One Rⱼ is 71,492 km.</p>'
  this.host.innerHTML='<section>'+head+tabs+'<div class="as-page"><div class="as-chart"><canvas></canvas><b>'+(full?'Heliocentric view':'Flyby plane')+'</b><small>'+(full?'Projected onto the orbit plane':'Radius shown on a square-root scale')+'</small></div>'+
   '<div class="as-controls">'+planner+((!full||m)?'<footer><button data-as="fly" class="as-accent">'+icon('Rocket',18)+'Start '+(full?'Earth departure':'flyby')+'</button><small>Starts a new flight and replaces the current one.</small></footer>':'')+'</div></div></section>'
  this.setup();this.preview()
  this.host.scrollTop=0
 }
 private preview(){
  if(!this.active||this.flying)return
  if(this.selected){if(this.course)this.chart?.solar(this.course,0);return}
  const p=this.local=approach(this.incoming,this.reference)
  set('speed',stats(p.excess));set('peri',fmt(p.rp/RJ,2)+' Rⱼ')
  set('turn',fmt(p.turn/RAD,1)+'°');set('peak',stats(p.peak))
  set('solar',sign(p.boost/1000)+' km/s');set('energy',sign(p.energy/1e6,1)+' km²/s²')
  for(const name of ['leading','trailing'])this.host.querySelector('[data-as="'+name+'"]')?.setAttribute('aria-pressed',String((name==='trailing')===p.gain))
  this.chart?.local(p)
 }
 private launch(){
  const {c}=this
  if(this.selected&&!this.course)return
  c.prepareOverlay();c.computer.reset()
  this.entered=true;this.notified=false
  this.host.className='running'
  const full=this.selected
  this.host.innerHTML='<div class="as-field"></div><canvas></canvas><header><div><small data-measure="primary"></small><h2 data-measure="phase"></h2></div><div>'+
   choice('save',icon('NotebookPen',18),'Save reading')+choice('plan',icon('Waypoints',18),'Review flight plan')+choice('close',icon('X',19),'Take control')+
   '</div></header><aside>'+measure('alt','Altitude')+measure('sun','Sun speed')+measure('local','Jupiter speed')+measure('fuel','Propellant')+
   '</aside><footer><div class="as-film">'+choice('pause',icon('Pause',18),'Pause or resume')+'<div><small data-measure="met"></small><b data-measure="status"></b></div>'+
   choice('rate','1×','Playback rate')+'<button data-as="close" class="as-accent">'+icon('Navigation',16)+'<span>Take control</span></button></div>'+
   (full?'<input type="range" aria-label="Flight time" data-as-input="time" value="0" min="0" max="'+this.course!.duration+'" step=".01">'+
    '<div class="as-phases">'+['departure','coast','incoming','swing','outgoing'].map((a,i)=>choice(a,['Burn','Cruise','Approach','Flyby','Exit'][i],'Go to '+a)).join('')+'</div>':
    '<div class="as-progress"><i></i></div>')+
   '<div class="as-switch">'+choice('track','Track world','Aim along the planet direction')+choice('chase','Chase','Follow the ship')+choice('plot','Chart','Show the trajectory')+'</div>'+
   '<p data-measure="hint"></p></footer>'
  this.setup();this.restart()
  this.host.focus({preventScroll:true})
 }
 private restart(){
  const {c}=this,{f}=c
  this.rate=1;this.az=this.el=0;this.zoom=1;this.chosen='track';this.clock=0;this.nearest=Infinity;this.entered=true
  this.ended=false;this.prevFrame=this.nextPaint=0
  if(this.selected)this.course!.begin(f)
  else {f.reset('jupiter',f.s.vehicle);place(f,this.local)}
  f.paused=false
  this.lastPhase='';c.displayedEnd=false
  c.hud.view.rig.change('chase');this.paintFlight()
 }
 private handoff(){
  if(!this.entered)return
  const {f,hud}=this.c
  this.entered=false
  f.s.burn=0;f.s.throttle=0;f.s.control='hold'
  f.setRate(1);f.paused=this.ended||!!f.s.destroyed
  f.note('Flight deck · Manual control')
  this.c.sound.fadeCabin()
  hud.view.cameraEffect=undefined
  hud.view.rig.change('chase')
  this.c.release()
 }
 private move(position:number){
  const m=this.course!,f=this.c.f
  const t=m.time(position)
  m.sample(f,t)
  this.ended=position>=m.duration
  this.prevFrame=0
 }
 private logObservation(){
  const {f,exp}=this.c,o=observe(f)
  exp.journal.add((this.selected?'Earth transfer':'Jupiter flyby')+' · '+date(f.time)+' · '+dist(f.d.alt)+' altitude · '+stats(o.solar)+' relative to Sun · '+stats(o.local)+' relative to Jupiter','science')
  this.notified=true
  this.paintFlight()
  window.setTimeout(()=>{this.notified=false;if(this.flying)this.paintFlight()},2500)
 }
 private phase(){
  const t=this.c.f.elapsed,m=this.course
  if(this.ended)return 'Encounter complete'
  if(this.selected&&m){
   if(t<m.burn)return 'Departure burn'
   if(t<1.35*day)return 'Leaving Earth'
   if(t<m.peak-65*day)return 'Solar cruise'
   if(Math.abs(t-m.peak)<=3600)return 'Closest approach'
   return t<m.peak?'Jupiter approach':'Outbound coast'
  }
  return this.c.f.d.vr<0?'Inbound coast':'Outbound coast'
 }
 private paintFlight(){
  if(!this.flying)return
  const {f}=this.c,o=observe(f),full=this.selected,m=this.course,t=f.elapsed
  const phase=this.phase(),alt=f.d.id==='sun'?fmt(f.d.r/AU,3)+' AU':dist(f.d.alt)
  if(phase!==this.lastPhase){
   this.lastPhase=phase
   if(full&&phase==='Solar cruise')this.chosen='plot'
   else if(full&&phase==='Jupiter approach'&&this.chosen==='plot')this.chosen='track'
  }
  set('primary',f.d.b.name+'  /  '+date(f.time))
  set('phase',phase);set('alt',alt)
  set('sun',stats(o.solar));set('local',stats(o.local));set('fuel',fmt(f.s.prop)+' kg')
  set('met',(f.paused?'Paused':rateText(f.actualRate))+'  /  '+elapsed(t))
  const closest=full&&m?m.peak:this.local.span
  const status=this.ended?'Manual flight ready':f.s.burn?'Main engine · '+fmt(100*f.s.burn)+'%':Math.abs(t-closest)<60?'Passing periapsis':(t<closest?'Flyby in ':'Flyby + ')+elapsed(Math.abs(t-closest))
  set('status',status)
  set('hint',this.notified?'Reading added to your flight journal.':
   this.ended?'Closest radius '+fmt((full?m!.rp:this.nearest)/RJ,3)+' Rⱼ · Take control or replay.':
   full&&t<m!.burn?'Finite engine burn · '+stats(f.s.impulse)+' delivered':
   full&&t<m!.peak-65*day?'Coasting · '+dist(o.r.length())+' to Jupiter':
   'Engines off · '+fmt(o.r.length()/RJ,2)+' Rⱼ from Jupiter’s center')
  const host=this.host
  host.classList.toggle('as-map',this.chosen==='plot')
  if(this.chosen==='plot'){
   if(full&&m)this.chart?.solar(m,t)
   else this.chart?.local(this.local,o.r)
  }
  if(full)$<HTMLInputElement>('[data-as-input="time"]').value=String(this.clock)
  else $('.as-progress i').style.width=100*clamp((1+(o.radial<0?-1:1)*Math.log(Math.max(1,o.r.length()/this.local.rp))/Math.log(this.local.limit/this.local.rp))/2)+'%'
  const pause=$('[data-as="pause"]'),tag=this.ended?'RotateCcw':f.paused?'Play':'Pause'
  if(pause.dataset.ico!==tag){pause.dataset.ico=tag;pause.innerHTML=icon(tag,18);pause.setAttribute('aria-label',this.ended?'Replay':f.paused?'Resume':'Pause')}
  $('[data-as="rate"]').textContent=this.rate+'×'
  for(const el of host.querySelectorAll<HTMLButtonElement>('.as-switch button'))el.setAttribute('aria-pressed',String(el.dataset.as===this.chosen))
 }
 private aim(cam:PerspectiveCamera,f:Flight){
  const subject=f.d.id==='earth'?'earth':'jupiter'
  const r=f.s.relative(f.e,subject),ang=Math.asin(clamp(B[subject].r/r.length()))
  const shape=Math.min(1,cam.aspect),planetSize=subject==='earth'?.91:.58
  const fov=clamp(2*Math.atan(Math.tan(ang)/(planetSize*shape)),.157,1.31)
  cam.fov=fov/RAD;cam.zoom=1
  const q=orient(r,B[subject].pole)
  if(subject==='earth'){
   // Look nearly along the sunlit limb during the departure burn.
   const radial=r.clone().normalize(),sun=tangent(f.s.relative(f.e,'sun'),radial)
   const theta=Math.max(0,ang-.09)
   const aim=radial.clone().multiplyScalar(Math.cos(theta)).addScaledVector(sun,Math.sin(theta))
   q.copy(orient(aim,theta>.04?radial.negate():B.earth.pole))
  }else q.multiply(orient(v(.22*shape*Math.tan(fov/2),-.125*Math.tan(fov/2),-1),v(0,1)))
  cam.quaternion.copy(q)
  cam.rotateY(this.az);cam.rotateX(this.el)
  const l=f.s.spec.length*.5/(.227*Math.tan(fov*.5)*shape)*this.zoom
  cam.position.set(l*Math.tan(fov*.5)*.303*shape,l*Math.tan(fov*.5)*.12,l).applyQuaternion(cam.quaternion)
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
 }
 frame(dt:number){
  if(!this.flying)return
  const {c}=this,{f}=c,view=c.hud.view
  if(!f.paused&&!this.ended){
   const h=Math.min(.18,dt)*this.rate
   const before=f.time
   if(this.selected){
    this.clock=Math.min(this.course!.duration,this.clock+h)
    this.move(this.clock)
    f.clock+=dt
    f.actualRate=Math.max(1,(f.time-before)/dt)
   }else{
    let remaining=h
    while(remaining>1e-8&&!this.ended){
     f.setRate(coastRate(f.d.r))
     const chunk=Math.min(remaining,.1)
     f.advance(chunk);remaining-=chunk
     this.nearest=Math.min(this.nearest,f.d.r)
     this.ended=!!f.s.destroyed||f.d.r>=this.local.limit&&f.d.vr>0||f.elapsed>this.local.span*3
    }
   }
   if(this.ended){
    f.paused=true;f.actualRate=1
    this.logObservation()
   }
   const at=f.time
   if(Math.abs(at-before)<12000)c.exp.studio.tape.record(f,dt)
   else c.exp.studio.tape.clear()
   c.sound.update(f,c.computer.active)
  }
  const now=performance.now()
  if(now>this.nextPaint||this.ended||!this.prevFrame){this.paintFlight();this.nextPaint=now+50}
  if(this.chosen==='plot')return
  if(f.paused&&this.prevFrame&&now-this.prevFrame<420)return
  this.prevFrame=now
  view.cameraEffect=this.chosen==='track'?(cam,ship)=>this.aim(cam,ship):undefined
  try{
   if(!f.paused)view.adapt(dt)
   view.draw(f,dt)
  }finally{view.cameraEffect=undefined}
 }
}
