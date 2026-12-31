import type {Controls} from '../../ui/controls'
import {icon as i,fmt,$,type Icon,esc} from '../../ui/icons'
import type {Flight} from '../../sim/flight'
import {clamp} from '../../sim/math'
import {Angles,deepVista,lenses,type Lens} from './angles'
import {Capture,type ExportMedia} from './capture'
import {Tape} from './tape'
import {deepName} from '../deep/model'
import './studio.css'

const button=(key:string,name:Icon,title:string,text='',size=18)=>
 '<button data-film="'+key+'" title="'+title+'" aria-label="'+title+'">'+i(name,size)+(text?'<span>'+text+'</span>':'')+'</button>'
const clock=(time:number)=>('0'+Math.floor(time/60)).slice(-2)+':'+('0'+Math.floor(time%60)).slice(-2)
const playback=[.25,.5,1,2,4]
const location=(f:Flight)=>f.s.deep?deepName(f.s.deep.id):f.d.b.name
const filename=(f:Flight)=>'Perilune-'+(f.s.deep?.id??f.d.id)+'-'+Date.now()
export class Studio{
 private pane=document.createElement('section')
 private view
 private serial=0
 private restoreView?:()=>void
 private taps=new Map<number,[number,number]>()
 private dirty=true
 private play=false
 private updateAt=0
 private noticeId=0
 private cameraAt=0
 private refreshAt=0
 private current?:Flight
 private resolution=1920
 private showGrid=false
 private scrubbing=false
 private letterbox=false
 private captureLocation?:string
 active=false
 replay=false
 at=0
 rate=1
 tape=new Tape()
 angles=new Angles()
 readonly capture:Capture
 constructor(private c:Controls){
  this.view=c.hud.view
  const p=this.pane
  p.id='studio';p.hidden=true;p.setAttribute('aria-label','Flight director')
  document.body.append(p)
  this.capture=new Capture(this.view,result=>this.media(result),msg=>this.notify(msg))
  p.innerHTML='<div id="film-field"></div><div class="film-bands"></div><div id="film-grid" hidden></div>'+
   '<header><div class="film-place"><small id="film-mode"></small><b id="film-location"></b></div><div>'+
   button('replay','Film','Toggle instant replay','Replay')+button('clean','EyeOff','Hide director controls')+button('exit','X','Exit director','Flight')+'</div></header>'+
   '<section id="film-export" hidden><div id="film-image"></div><small id="film-spec"></small><div><a id="film-download" download>'+i('Download',16)+'Save</a>'+
   button('share','Send','Share media')+button('dismiss','X','Discard preview')+'</div></section>'+
   '<output id="film-message" role="status" hidden></output><output id="film-time" hidden></output>'+
   '<footer><div id="film-cameras">'+lenses.map((lens,n)=>'<button data-film="lens/'+n+'">'+lens+'</button>').join('')+
   '<button data-film="deep-vista" title="Frame the ship with the galaxy or the Choir Gate" hidden>'+deepVista+'</button></div>'+
   '<div id="film-seek"><div><span id="film-start"></span><input id="film-position" type="range" min="0" max="90" value="0" step=".01" aria-label="Seek replay position"><span id="film-end"></span></div><div id="film-chapters"></div></div>'+
   '<div class="film-deck"><div>'+button('play','Pause','Play or pause')+button('speed','Timer','Replay speed','1×')+button('center','Focus','Recenter shot')+
   button('roll-left','RotateCcw','Roll camera left')+button('roll-right','RotateCw','Roll camera right')+button('grid','Scan','Show framing grid')+
   button('wide','Maximize','Toggle cinema bars')+'</div><div>'+
   button('size','Images','Image resolution','HD')+button('photo','Camera','Capture full resolution photo','Photo',21)+
   button('clip','Video','Record a video clip','Clip',19)+'</div></div></footer>'
  p.addEventListener('click',e=>{
   const target=(e.target as Element).closest<HTMLElement>('[data-film]')
   if(target){this.act(target.dataset.film!);return}
   if((e.target as Element).closest('#film-download'))this.capture.saved()
  })
  const field=$('#film-field')
  field.addEventListener('wheel',e=>{e.preventDefault();this.zoom(Math.exp(clamp(e.deltaY,-150,150)*.0011))},{passive:false})
  field.addEventListener('pointerdown',e=>{
   if(p.classList.contains('film-clean')){p.classList.remove('film-clean');return}
   field.setPointerCapture(e.pointerId)
   this.taps.set(e.pointerId,[e.clientX,e.clientY]);e.preventDefault()
  })
  field.addEventListener('pointermove',e=>{
   const pos=this.taps.get(e.pointerId)
   if(!pos)return
   const other=Array.from(this.taps.entries()).find(([key])=>key!==e.pointerId)?.[1]
   if(other){
    const pre=Math.hypot(pos[0]-other[0],pos[1]-other[1]),now=Math.hypot(e.clientX-other[0],e.clientY-other[1])
    if(pre>10&&now>10)this.zoom(pre/now)
   }else this.drag(e.clientX-pos[0],e.clientY-pos[1])
   this.taps.set(e.pointerId,[e.clientX,e.clientY])
  })
  for(const name of ['pointerup','pointercancel','lostpointercapture'] as const)field.addEventListener(name,e=>this.taps.delete(e.pointerId))
  const seek=$<HTMLInputElement>('#film-position')
  seek.oninput=()=>{this.at=seek.valueAsNumber;this.dirty=true}
  seek.onpointerdown=()=>this.scrubbing=true
  seek.onlostpointercapture=seek.onpointercancel=seek.onpointerup=()=>this.scrubbing=false
  window.addEventListener('resize',()=>{this.dirty=true})
  window.addEventListener('keydown',e=>{
   if(!this.active||e.ctrlKey||e.altKey||e.metaKey||e.repeat&&e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
   if((e.target as Element)?.closest('button,input')&&!['Escape','KeyH'].includes(e.code))return
   if(e.key==='Escape')this.act('exit')
   else if(e.code==='Space')this.act('play')
   else if(e.code==='KeyH')this.act('clean')
   else if(e.code==='KeyF')this.act('photo')
   else if(e.code==='KeyR')this.act('replay')
   else if(e.code==='KeyC'){
    const active=this.angles.lens
    this.act('lens/'+(active===deepVista?0:(lenses.indexOf(active)+1)%lenses.length))
   }
   else if(this.replay&&['ArrowLeft','ArrowRight'].includes(e.key)){this.at=clamp(this.at+(e.key==='ArrowRight'?.2:-.2),0,this.tape.duration);this.dirty=true}
   else return
   e.preventDefault();e.stopImmediatePropagation()
  },true)
  const interrupt=()=>{
   if(this.active){
    this.capture.stop();this.play=false;this.dirty=true
    this.scrubbing=false;this.taps.clear()
   }
  }
  this.view.canvas.addEventListener('webglcontextlost',interrupt)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt()})
 }
 private control(id:string){return $<HTMLButtonElement>('#studio [data-film="'+id+'"]')}
 private notify(message:string){
  const n=$('#film-message')
  clearTimeout(this.noticeId);n.textContent=message;n.hidden=false
  this.noticeId=window.setTimeout(()=>n.hidden=true,3200)
 }
 private media(result:ExportMedia){
  const c=this.c
  const place=this.captureLocation??location(this.current??c.f)
  this.captureLocation=undefined
  c.exp.journal.add((result.file.type.startsWith('image')?'Photographed':'Recorded')+' '+place+' · '+result.summary,'capture')
  if(!this.active){this.capture.clear();return}
  this.play=false
  const box=$('#film-export')
  this.pane.classList.remove('film-clean')
  box.hidden=false
  $('#film-image').innerHTML=result.file.type.startsWith('image')?'<img alt="Flight capture">':'<video controls playsinline muted></video>'
  const frame=$<HTMLImageElement|HTMLVideoElement>('#film-image>*')
  frame.src=result.url
  $('#film-spec').textContent=result.summary
  const link=$<HTMLAnchorElement>('#film-download')
  link.download=result.file.name;link.href=result.url
  this.control('share').hidden=!navigator.canShare?.({files:[result.file]})
  this.dirty=true
 }
 private clearMedia(){
  $('#film-export').hidden=true
  $('#film-image').replaceChildren()
  this.capture.clear()
 }
 private drag(x:number,y:number){
  const lens=this.angles.lens
  if(lens==='Pilot'||lens==='Tracking'||this.current?.falling)this.view.rig.drag(x,y)
  else this.angles.drag(x,y)
  this.dirty=true
 }
 private zoom(scale:number){
  if(this.angles.lens==='Pilot'||this.angles.lens==='Tracking'||this.current?.falling)this.view.rig.zoomBy(scale)
  else this.angles.changeZoom(scale)
  this.dirty=true
 }
 private mode(){
  const lens=this.angles.lens
  this.view.rig.change(lens==='Pilot'?'cockpit':lens==='Tracking'?'orbit':'chase')
 }
 private select(lens:Lens){
  this.angles.choose(lens,this.current??this.c.f)
  this.mode()
  this.cameraAt=this.replay?this.at:0
  this.dirty=true
 }
 private layout(){
  const c=this.c,cap=this.capture
  $('#film-mode').textContent=this.replay?'Instant replay':this.play?'Live flight':'Camera hold'
  const f=this.current??c.f
  $('#film-location').textContent=location(f)+'  /  '+f.phase
  const toggle=this.control('replay'),can=this.tape.duration>=.3
  toggle.innerHTML=i(this.replay?'Rocket':'Film',17)+'<span>'+(this.replay?'Live':'Replay')+'</span>'
  toggle.disabled=!can||cap.rolling
  $('#film-seek').hidden=!this.replay
  this.control('speed').hidden=!this.replay
  this.control('speed').innerHTML=fmt(this.rate,this.rate===.25?2:this.rate<1?1:0)+'×'
  this.control('play').innerHTML=i(this.play?'Pause':'Play')
  const size=this.control('size')
  const {width,height}=cap.dimensions(this.resolution)
  size.textContent=this.resolution===3840?'4K':'HD'
  size.title='Photo size · '+width+' × '+height+' · Change resolution'
  size.setAttribute('aria-label',size.title)
  this.control('grid').setAttribute('aria-pressed',String(this.showGrid))
  this.control('wide').setAttribute('aria-pressed',String(this.letterbox))
  this.control('photo').disabled=cap.rolling||cap.busy
  const clip=this.control('clip')
  clip.hidden=!cap.canRecord
  clip.setAttribute('aria-pressed',String(cap.rolling))
  clip.innerHTML=i(cap.rolling?'Power':'Video',19)+'<span>'+(cap.rolling?'Stop':'Clip')+'</span>'
  $('#film-time').hidden=!cap.rolling
  if(cap.rolling)$('#film-time').textContent='●  '+clock(cap.seconds)
  if(this.replay){
   const el=$<HTMLInputElement>('#film-position')
   el.max=String(this.tape.duration)
   if(!this.scrubbing)el.value=String(this.at)
   $('#film-start').textContent=clock(this.at)
   $('#film-end').textContent=clock(this.tape.duration)
  }
  const vista=this.control('deep-vista'),hasDeep=!!f.s.deep
  const selected=this.angles.lens===deepVista&&!hasDeep?'Free orbit':this.angles.lens
  vista.hidden=!hasDeep
  vista.setAttribute('aria-pressed',String(selected===deepVista))
  for(const [k,lens] of lenses.entries())this.control('lens/'+k).setAttribute('aria-pressed',String(lens===selected))
 }
 private switch(replay:boolean){
  if(replay&&this.tape.duration<.3){this.notify('Fly for a moment before replaying.');return}
  this.replay=replay;this.play=replay||!this.c.f.paused
  this.at=replay?Math.max(0,this.tape.duration-12):0
  this.current=replay?this.tape.sample(this.at):undefined
  if(replay)$('#film-chapters').innerHTML=this.tape.marks.slice(-10).map(m=>'<button data-film="at/'+m.time+'">'+esc(m.phase)+'</button>').join('')
  this.select(this.angles.lens)
  this.layout();this.dirty=true
 }
 open(replay=false){
  if(this.active)return
  const c=this.c,r=this.view.rig
  this.restoreView=r.savePose(c.f)
  c.prepareOverlay();this.active=true
  this.serial=c.f.startCount
  if(this.tape.count===0)this.tape.record(c.f,0,true)
  this.pane.hidden=false
  this.pane.classList.remove('film-clean')
  document.body.classList.add('in-studio')
  if(this.resolution===3840)void this.view.maps.skyPlate(this.view.quality,true)
  this.view.cameraEffect=(cam,f)=>this.angles.frame(cam,f)
  this.select('Free orbit')
  this.switch(replay&&this.tape.duration>=.3)
  if(replay&&!this.replay)this.notify('There is no recent flight to replay. Fly for a moment first.')
 }
 close(){
  if(!this.active)return
  if(this.capture.rolling){this.capture.stop();return}
  if(this.capture.busy)return
  this.clearMedia();this.active=false;this.current=undefined;this.taps.clear()
  this.view.cameraEffect=undefined
  this.restoreView?.();this.restoreView=undefined
  this.pane.hidden=true
  document.body.classList.remove('in-studio')
  if(this.resolution===3840)void this.view.maps.skyPlate(this.view.quality,false)
  this.c.release();this.c.hud.update(true)
 }
 private act(key:string){
  const [a,opt]=key.split('/'),cap=this.capture
  if(a==='exit'){this.close();return}
  if(a==='dismiss')this.clearMedia()
  if(a==='share')void cap.share()
  if(a==='replay'&&!cap.rolling)this.switch(!this.replay)
  if(a==='at'){this.at=+opt;this.dirty=true}
  if(a==='lens')this.select(lenses[+opt])
  if(a==='deep-vista'&&(this.current??this.c.f).s.deep)this.select(deepVista)
  if(a==='size'){
   this.resolution=this.resolution===1920?3840:1920
   // Preload before the synchronous capture gesture, including for a
   // paused replay where the next draw may be the photo itself.
   void this.view.maps.skyPlate(this.view.quality,this.resolution===3840)
  }
  if(a==='play'){
   this.play=!this.play
   if(!this.replay)this.c.f.paused=!this.play
   else if(this.play&&this.at>=this.tape.duration)this.at=0
  }
  if(a==='speed')this.rate=playback[(playback.indexOf(this.rate)+1)%playback.length]
  if(a==='clean')this.pane.classList.toggle('film-clean')
  if(a==='wide'){this.letterbox=!this.letterbox;this.pane.classList.toggle('letterbox',this.letterbox)}
  if(a==='grid'){this.showGrid=!this.showGrid;$('#film-grid').hidden=!this.showGrid}
  if(a==='center')this.select(this.angles.lens)
  if(a.startsWith('roll-'))this.angles.tilt+=(a==='roll-left'?-5:5)
  if(a==='photo'&&!cap.busy&&!cap.rolling){
   this.clearMedia()
   const f=this.mediaFrame()
   this.captureLocation=location(f)
   void cap.still(()=>this.paint(f,0),this.resolution,filename(f))
  }
  if(a==='clip'){
   if(cap.rolling)cap.stop()
   else{
    const mix=[this.c.sound.master,this.c.exp.score.output].filter((x):x is GainNode=>!!x)
    const f=this.mediaFrame()
    this.captureLocation=location(f)
    this.clearMedia();cap.movie(filename(f),mix)
   }
  }
  this.dirty=true;this.layout()
 }
 private mediaFrame(){
  if(!this.replay)return this.c.f
  this.current=this.tape.sample(this.at)
  this.angles.time=Math.max(0,this.at-this.cameraAt)
  return this.current??this.c.f
 }
 private paint(f:Flight,dt:number){
  const lens=this.angles.lens
  if(lens==='Pilot'||lens==='Tracking')this.view.rig.bindStudioLens(f,lens==='Pilot'?'cockpit':'orbit')
  this.view.draw(f,dt)
 }
 frame(dt:number){
  const c=this.c
  if(this.serial!==c.f.startCount){this.close();return}
  if(!this.active||this.capture.busy)return
  const now=performance.now()
  const run=this.play&&!this.scrubbing
  if(this.dirty||run||this.view.optics.resolvingSky||this.view.optics.waitingForFrame||now>=this.refreshAt){
   if(this.replay){
    if(run)this.at=Math.min(this.at+dt*this.rate,this.tape.duration)
    this.current=this.tape.sample(this.at)
    if(this.at>=this.tape.duration&&run){this.play=false;this.capture.stop()}
    this.angles.time=Math.max(0,this.at-this.cameraAt)
   }else{
    this.current=c.f
    if(run){
     c.f.advance(dt);this.tape.record(c.f,dt)
     this.angles.time+=dt
     if(c.f.s.destroyed&&!c.f.tesseract||c.f.paused)this.play=false
    }
   }
   const f=this.current??c.f
   if(run)c.sound.update(f)
   else c.sound.fadeCabin()
   this.paint(f,run?dt:0)
   // The previous swap chain image is still displayed while a new
   // pipeline compiles. Leave that interval out of the encoder.
   if(!this.view.optics.holdingFrame)this.capture.push(this.letterbox)
   this.refreshAt=now+650
   if(this.dirty||now>this.updateAt){this.layout();this.updateAt=now+200}
   this.dirty=false
  }
 }
}
