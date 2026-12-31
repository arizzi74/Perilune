import type {Controls} from '../../ui/controls'
import {icon,type Icon} from '../../ui/icons'
import {clamp} from '../../sim/math'
import {chapters,chapter,chapterNumber,families,neighbour,seconds,speeds,arrivalAt,linkForScene,type Chapter} from './catalog'
import {stLayout,journeyIndex,theory} from './layout'
import {PilotControls} from './pilot'
import {helmKeys,type Helm} from './helm'
import {CrossingAudio} from './audio'
import {SpacetimeStage} from './stage'
import './screen.css'

const digits=(n:number)=>String(n).padStart(2,'0')
const screenshotName=(entry:Chapter,u:number)=>'Perilune-'+entry.id+'-'+Math.round(u*seconds*1000)+'.png'
type Pane='index'|'science'

export class Spacetime{
 private root=document.createElement('dialog')
 private stage?:SpacetimeStage
 private audio:CrossingAudio
 private helm:PilotControls
 pilot?:Helm
 private savedPause=false
 private focus?:HTMLElement
 private oldFocus?:HTMLElement
 private messageTimer=0
 private pointers=new Map<number,[number,number]>()
 private motion=matchMedia('(prefers-reduced-motion: reduce)')
 private pane?:Pane
 private head=0
 private direction=1
 private speedIndex=2
 private dirty=true
 private held=false
 private dragging=false
 private changeTime=0
 private lastDraw=0
 private lastTap=0
 private previousStart=0
 private downAt=[0,0]
 private lastAudio=false
 private started=false
 private previousSize=''
 playing=false
 tour=false
 entry:Chapter=chapters[0]
 u=0
 yaw=0
 pitch=0
 zoom=1
 withShip=true
 constructor(private c:Controls){
  this.audio=new CrossingAudio(c.sound)
  this.root.id='spacetime'
  this.root.setAttribute('aria-labelledby','stx-title')
  this.root.innerHTML=stLayout()
  this.helm=new PilotControls(this.root)
  this.events()
 }
 get shown(){return this.root.open}
 private get view(){return this.c.hud.view}
 private get surface(){return this.find('.stx-sky')}
 private get slider(){return this.find<HTMLInputElement>('.stx-track input')}
 private get rate(){return this.playing&&!this.pane&&!this.held?this.direction*speeds[this.speedIndex]:0}
 private find<T extends HTMLElement=HTMLElement>(s:string){return this.root.querySelector<T>(s)!}
 private btn(id:string){return this.find<HTMLButtonElement>('[data-st="'+id+'"]')}
 open(id?:string,params?:URLSearchParams){
  if(this.shown)return
  const {f}=this.c
  if(f.jump||f.falling||f.plunge||f.tesseract||f.s.destroyed){
   this.c.hud.toast('Finish this flight sequence before opening Spacetime.');return
  }
  this.c.prepareOverlay()
  this.savedPause=f.paused
  f.paused=true
  this.focus=document.activeElement instanceof HTMLElement?document.activeElement:undefined
  this.stage??=new SpacetimeStage(this.view)
  this.stage.attach(f.s.vehicle)
  this.direction=1;this.speedIndex=2;this.held=false;this.tour=!this.motion.matches
  this.withShip=params?.get('ship')!=='0'
  this.root.classList.remove('stx-clear')
  document.body.append(this.root)
  document.body.classList.add('in-spacetime')
  this.root.showModal()
  this.select(chapter(id)??this.view.passage.selected??this.entry,arrivalAt(params?.get('at')??null))
  if(params?.get('look')){
   const [x,y,z]=params.get('look')!.split(',').map(Number)
   if(Number.isFinite(x+y+z)){
    this.yaw=clamp(x,-Math.PI,Math.PI);this.pitch=clamp(y,-1.47,1.47);this.zoom=clamp(z,.62,3.8)
   }
  }
  if(params?.get('pilot')==='1'){
   this.mode(true,false)
   if(this.helm.ship.restorePose(params.get('pose')))this.helm.update(this.u,this.entry,this.zoom)
  }
  this.surface.focus({preventScroll:true})
  if(id==='all'&&!this.pilot)this.show('index')
  this.sync()
 }
 close(){
  if(!this.shown)return
  this.helm.stop();this.pilot=undefined;this.root.classList.remove('stx-pilot')
  this.audio.stop();this.c.sound.fadeCabin()
  window.clearTimeout(this.messageTimer)
  this.find('.stx-status').hidden=true
  this.find('.stx-hint').hidden=true
  this.dismiss()
  this.pointers.clear()
  this.dragging=false
  this.stage?.detach()
  this.root.close()
  this.root.remove()
  document.body.classList.remove('in-spacetime')
  this.c.f.paused=this.savedPause
  this.c.release();this.c.hud.update(true)
  this.focus?.focus({preventScroll:true})
 }
 private mode(enabled:boolean,hint=true){
  this.helm.stop()
  this.playing=false
  this.root.classList.toggle('stx-pilot',enabled)
  if(enabled){
   this.pilot=this.helm.ship
   this.helm.center(this.yaw,this.pitch)
   this.helm.update(this.u,this.entry,this.zoom)
   if(hint)this.notify(matchMedia('(pointer:coarse)').matches?'Drag to steer · Hold Thrust to fly':'WASD to steer · Q/E to roll · Hold Space to fly')
  }else{
   this.pilot=undefined
   this.reset()
   this.readout()
  }
  this.dirty=true
  this.sync()
 }
 private reset(){
  if(this.pilot)this.helm.center()
  this.yaw=this.pitch=0;this.zoom=1;this.dirty=true
 }
 select(entry:Chapter,at?:number){
  this.reset()
  this.entry=entry
  this.u=at??(this.motion.matches?entry.hero:.2)
  this.playing=at===undefined&&!this.motion.matches
  this.changeTime=performance.now()
  this.held=false
  this.head=-1
  this.started=false
  this.root.dataset.ready='false'
  this.root.dataset.journey=entry.id
  this.find('.stx-num').textContent=chapterNumber(entry)+' / '+chapters.length
  this.find('.stx-family').textContent=families[entry.family]
  this.find('#stx-title').textContent=entry.name
  this.find('.stx-clue').textContent=entry.clue
  this.root.style.setProperty('--beam','#'+entry.color.toString(16).padStart(6,'0'))
  this.root.classList.toggle('stx-still',this.motion.matches)
  this.sync();this.readout()
 }
 private step(n:number,continuous=false){
  const was=this.playing
  const next=neighbour(this.entry.id,n)
  this.select(next,continuous?(this.direction<0?1:0):undefined)
  if(continuous)this.playing=was
  else{
   this.direction=1
   this.playing=was&&!this.motion.matches
   if(!this.playing)this.u=next.hero
  }
  this.sync();this.readout()
 }
 private changeIcon(id:string,name:Icon,label:string,pressed?:boolean){
  const b=this.btn(id)
  b.setAttribute('aria-label',label);b.title=label
  if(pressed!==undefined)b.setAttribute('aria-pressed',String(pressed))
  if(b.dataset.symbol!==name){
   b.dataset.symbol=name
   b.querySelector('svg')?.remove()
   b.insertAdjacentHTML('afterbegin',icon(name,id==='play'?20:18))
  }
 }
 private sync(){
  const applied=this.view.passage.selected===this.entry
  const enabled=this.c.sound.enabled&&this.c.sound.ctx?.state==='running'
  this.lastAudio=enabled
  this.changeIcon('pilot',this.pilot?'Play':'ShipWheel',this.pilot?'Return to guided mode':'Pilot this journey',!!this.pilot)
  this.find('.stx-choice .stx-pilot span').textContent=this.pilot?'Guided':'Pilot'
  this.changeIcon('audio',enabled?'Volume2':'VolumeX',enabled?'Mute sound':'Enable sound',enabled)
  this.changeIcon('play',this.playing?'Pause':'Play',(this.playing?'Pause':'Play')+' crossing (Space)')
  this.changeIcon('ship','Rocket',this.withShip?'Hide ship (C)':'Show ship (C)',this.withShip)
  this.changeIcon('apply',applied?'Check':'Sparkles',applied?'Restore standard jumps':'Use for jumps',applied)
  this.find('.stx-apply span').textContent=applied?'Used for jumps':'Use for jumps'
  this.btn('reverse').setAttribute('aria-pressed',String(this.direction<0))
  this.btn('tour').setAttribute('aria-pressed',String(this.tour))
  this.btn('speed').textContent=speeds[this.speedIndex]+'×'
  this.btn('speed').setAttribute('aria-label','Playback speed '+speeds[this.speedIndex]+'×')
 }
 private readout(){
  const ms=Math.round(1000*seconds*this.u)
  if(ms===this.head)return
  this.head=ms
  this.slider.value=String(ms)
  this.slider.style.setProperty('--head',100*this.u+'%')
  this.slider.setAttribute('aria-valuetext',(ms/1000).toFixed(1)+' of 20 seconds')
  this.find('.stx-now').textContent='00:'+digits(Math.floor(ms/1000))
 }
 private notify(text:string){
  const item=this.find('.stx-status')
  window.clearTimeout(this.messageTimer)
  item.textContent=text;item.hidden=false
  this.messageTimer=window.setTimeout(()=>item.hidden=true,3200)
 }
 private show(pane:Pane){
  this.find('.stx-status').hidden=true
  this.oldFocus=document.activeElement instanceof HTMLElement?document.activeElement:undefined
  this.pane=pane
  if(this.pilot)this.helm.stop()
  const frame=this.find('.stx-drawer'),board=this.find('.stx-board')
  board.innerHTML=pane==='index'?journeyIndex(this.entry,this.view.passage.selected):theory(this.entry,!!this.pilot)
  board.scrollTop=0
  frame.classList.toggle('stx-library-mode',pane==='index')
  frame.hidden=false
  this.root.classList.add('stx-covered')
  for(const node of this.root.querySelectorAll<HTMLElement>('.stx-top,.stx-sky,.stx-footer,.stx-intro,.stx-return,.stx-instruments'))node.inert=true
  this.btn('dismiss').focus({preventScroll:true})
  if(pane==='index')this.find('.stx-card[aria-current=true]').scrollIntoView({block:'nearest'})
  this.audio.stop()
 }
 private dismiss(){
  if(!this.pane)return
  this.pane=undefined
  this.root.classList.remove('stx-covered')
  this.find('.stx-drawer').hidden=true
  for(const node of this.root.querySelectorAll<HTMLElement>('[inert]'))node.inert=false
  this.find('.stx-board').replaceChildren()
  this.oldFocus?.focus({preventScroll:true})
  this.dirty=true
 }
 private toggle(){
  if(!this.playing&&this.u>=1&&this.direction>0)this.u=0
  if(!this.playing&&this.u<=0&&this.direction<0)this.u=1
  this.playing=!this.playing;this.sync()
 }
 private async share(){
  const url=linkForScene(location.href,this.entry,this.u,this.withShip)
  url.searchParams.set('vehicle',this.c.f.s.vehicle)
  if(this.pilot){
   url.searchParams.set('pilot','1')
   url.searchParams.set('pose',this.pilot.pose())
  }
  if(this.zoom!==1||this.yaw||this.pitch)url.searchParams.set('look',[Math.atan2(Math.sin(this.yaw),Math.cos(this.yaw)),this.pitch,this.zoom].map(x=>x.toFixed(5)).join(','))
  try{
   await navigator.clipboard.writeText(url.href)
   this.notify('Link copied to this moment')
  }catch{
   const b=this.find('.stx-board')
   if(b.querySelector('input'))b.querySelector('input')!.remove()
   const input=document.createElement('input')
   input.readOnly=true;input.value=url.href;input.setAttribute('aria-label','Share link')
   b.append(input);input.focus();input.select()
  }
 }
 private photo(){
  // Drawing and copying must occur before the browser discards the
  // framebuffer at the next presentation, including on WebGPU.
  const ready=this.stage?.render(this,0)
  const {optics}=this.view
  if(!ready){this.notify('Preparing the scene. Try a photo in a moment.');return}
  const name=screenshotName(this.entry,this.u)
  const canvas=optics.native?optics.output:this.view.canvas
  canvas.toBlob(blob=>{
   if(!blob){this.notify('Photo unavailable');return}
   const url=URL.createObjectURL(blob)
   const link=document.createElement('a')
   link.href=url;link.download=name;link.click()
   window.setTimeout(()=>URL.revokeObjectURL(url),30000)
   this.notify('Photo ready · '+canvas.width+' × '+canvas.height)
  },'image/png')
 }
 private activate(action:string){
  const [id,value]=action.split('/')
  switch(id){
   case 'leave':this.close();return
   case 'pilot':this.mode(!this.pilot);break
   case 'cut':this.helm.stop();this.dirty=true;break
   case 'previous':this.step(-1);break
   case 'next':this.step(1);break
   case 'play':this.toggle();break
   case 'reverse':
    this.direction*=-1
    if(!this.playing)this.toggle()
    break
   case 'tour':
    this.tour=!this.tour
    if(this.tour&&!this.playing)this.toggle()
    break
   case 'speed':this.speedIndex=(this.speedIndex+1)%speeds.length;break
   case 'ship':this.withShip=!this.withShip;this.dirty=true;break
   case 'clean':
    this.root.classList.toggle('stx-clear')
    this.surface.focus({preventScroll:true});break
   case 'all':case 'index':this.show('index');return
   case 'jump':{
    const first=chapters.find(c=>c.family===Number(value))
    if(first)this.btn('open/'+first.id).scrollIntoView({block:'start',behavior:this.motion.matches?'auto':'smooth'})
    return
   }
   case 'open':{
    const pick=chapter(value)
    this.dismiss()
    if(pick){this.select(pick);if(this.pilot)this.mode(true,false)}
    this.direction=1
    break
   }
   case 'science':this.show('science');return
   case 'dismiss':this.dismiss();return
   case 'center':this.reset();this.dismiss();if(this.pilot)this.helm.update(this.u,this.entry,this.zoom);break
   case 'share':void this.share();return
   case 'apply':{
    const choice=this.view.passage
    choice.set(choice.selected===this.entry?undefined:this.entry)
    this.notify(!choice.selected?'Standard jump restored':this.motion.matches?'Saved. Reduced motion keeps the gentle dissolve.':'Selected for your next jump · '+this.entry.name)
    break
   }
   case 'photo':this.photo();return
   case 'audio':
    if(!this.c.sound.enabled||this.c.sound.ctx?.state==='running')this.c.action('sound')
    if(this.c.sound.enabled)void this.c.sound.unlock().then(()=>this.sync()).catch(()=>this.notify('Audio is unavailable'))
    break
  }
  this.sync()
 }
 private keys(e:KeyboardEvent){
  if(!this.shown||e.metaKey||e.altKey||e.code==='Tab')return
  if(e.ctrlKey&&(!this.pilot||!helmKeys.has(e.code)))return
  if(e.code==='Backslash'){e.preventDefault();if(!e.repeat)this.close();return}
  if(e.code==='Escape'){
   e.preventDefault()
   if(this.pane)this.dismiss()
   else if(this.root.classList.contains('stx-clear'))this.activate('clean')
   else this.close()
   return
  }
  if(this.pane)return
  if(this.pilot&&this.helm.key(e)){e.preventDefault();return}
  if(e.code==='KeyF'){e.preventDefault();if(!e.repeat)this.activate('pilot');return}
  if(this.pilot&&['KeyP','KeyR','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code))return
  const target=e.target instanceof Element?e.target:null
  if((e.code==='Space'||e.code==='Enter')&&target?.matches('button,a'))return
  if(target===this.slider&&/^(Arrow|Page|Home|End)/.test(e.code))return
  const id=({Space:'play',KeyP:'play',KeyC:'ship',KeyH:'clean',KeyR:'reverse',
   ArrowLeft:'previous',ArrowRight:'next',KeyG:'all'} as Record<string,string>)[e.code]
  if(id){
   e.preventDefault()
   if(!e.repeat)this.activate(id)
   return
  }
  if(!['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','Equal','Minus','Home'].includes(e.code))return
  e.preventDefault()
  if(e.code==='Home')this.reset()
  else if(['Equal','Minus','ArrowUp','ArrowDown'].includes(e.code))this.zoom=clamp(this.zoom*(['Equal','ArrowUp'].includes(e.code)?1.12:1/1.12),.62,3.8)
  else{
   this.yaw+=e.code==='KeyA'?-.07:e.code==='KeyD'?.07:0
   this.pitch=clamp(this.pitch+(e.code==='KeyW'?.07:e.code==='KeyS'?-.07:0),-1.47,1.47)
  }
  this.dirty=true
 }
 private events(){
  window.addEventListener('blur',()=>{if(this.pilot){this.helm.stop();this.dirty=true}})
  window.addEventListener('keyup',e=>this.pilot?.keys.delete(e.code),true)
  this.root.addEventListener('keydown',e=>{this.keys(e);e.stopPropagation()})
  this.root.addEventListener('cancel',e=>{e.preventDefault();if(this.pane)this.dismiss();else this.close()})
  this.root.addEventListener('input',()=>this.dirty=true)
  this.root.addEventListener('click',e=>{
   const el=e.target as Element
   if(el.classList.contains('stx-drawer')){this.dismiss();return}
   const button=el.closest<HTMLButtonElement>('button[data-st]')
   if(!button)return
   if(e.detail)button.blur()
   this.activate(button.dataset.st!)
   if(e.detail&&this.shown&&!this.pane)this.surface.focus({preventScroll:true})
  })
  const slider=this.slider
  slider.addEventListener('pointerdown',()=>this.held=true)
  for(const event of ['pointerup','lostpointercapture','pointercancel','blur']){
   slider.addEventListener(event,()=>this.held=false)
  }
  slider.addEventListener('input',()=>{
   this.u=slider.valueAsNumber/(1000*seconds)
   this.playing=false;this.dirty=true;this.sync();this.readout()
  })
  const stage=this.surface,points=this.pointers
  const distance=()=>{const [a,b]=points.values();return a&&b?Math.hypot(a[0]-b[0],a[1]-b[1]):0}
  stage.addEventListener('pointerdown',e=>{
   if(e.button!==0)return
   stage.focus({preventScroll:true})
   stage.setPointerCapture(e.pointerId)
   points.set(e.pointerId,[e.clientX,e.clientY])
   this.dragging=points.size>1
   this.downAt=[e.clientX,e.clientY]
   this.previousStart=performance.now()
  })
  stage.addEventListener('pointermove',e=>{
   const prev=points.get(e.pointerId)
   if(!prev)return
   const gap=distance()
   points.set(e.pointerId,[e.clientX,e.clientY])
   if(Math.hypot(e.clientX-this.downAt[0],e.clientY-this.downAt[1])>5)this.dragging=true
   if(points.size===1){
    const scale=2.28/(this.zoom*Math.min(innerWidth,innerHeight))
    if(this.pilot)this.pilot.rotate((e.clientX-prev[0])*scale,-(e.clientY-prev[1])*scale)
    else{
     this.yaw-=(e.clientX-prev[0])*scale
     this.pitch=clamp(this.pitch+(e.clientY-prev[1])*scale,-1.47,1.47)
    }
   }else if(points.size===2&&gap>2){
    if(this.pilot){
     // Each pointer contributes half the movement of the two-finger
     // midpoint, separately from the change in span used for zoom.
     const k=1.35/Math.max(1,Math.min(innerWidth,innerHeight))
     this.u=this.pilot.slide((e.clientX-prev[0])*k,(prev[1]-e.clientY)*k,this.u)
    }
    this.zoom=clamp(this.zoom*distance()/gap,.62,3.8)
   }
   this.dirty=true
  })
  stage.addEventListener('pointerup',e=>{
   points.delete(e.pointerId)
   const now=performance.now()
   if(!this.dragging&&now-this.previousStart<400){
    if(this.root.classList.contains('stx-clear'))this.activate('clean')
    else if(now-this.lastTap<330)this.reset()
    this.lastTap=now
   }
  })
  stage.addEventListener('lostpointercapture',e=>points.delete(e.pointerId))
  stage.addEventListener('pointercancel',e=>points.delete(e.pointerId))
  stage.addEventListener('wheel',e=>{
   e.preventDefault()
   this.zoom=clamp(this.zoom*Math.exp(-e.deltaY*.0012),.62,3.8)
   this.dirty=true
  },{passive:false})
  document.addEventListener('visibilitychange',()=>{
   if(!this.shown)return
   if(document.hidden){this.helm.stop();this.audio.stop();this.c.sound.fadeCabin()}
   this.dirty=true
  })
  this.motion.addEventListener('change',()=>{
   if(this.motion.matches){this.playing=false;this.tour=false;this.sync()}
  })
 }
 frame(dt:number){
  if(!this.shown)return
  const {optics,canvas}=this.view
  const now=performance.now()
  let rate=this.rate
  const size=canvas.width+'x'+canvas.height
  const time=Math.min(dt,.175)
  if(this.pilot&&!this.pane){
   const h=this.pilot
   const prev=this.u
   if(this.started)this.u=this.helm.drive(time,this.u)
   if((this.u>=1&&h.velocity.z>.0001)||(this.u<=0&&h.velocity.z<-.0001)){
    const forwards=h.velocity.z>0
    // Keep attitude and lateral position continuous at the portals.
    const dest=neighbour(this.entry.id,forwards?1:-1),zoom=this.zoom
    this.pilot=undefined
    this.select(dest,forwards?0:1)
    this.zoom=zoom;this.pilot=h;this.sync()
   }
   if(prev!==this.u||h.keys.size||h.omega.lengthSq()>.000001||h.speed>.00001||h.stickX||h.stickY)this.dirty=true
   rate=h.speed*2.35*Math.sign(h.velocity.z||1)
   this.helm.update(this.u,this.entry,this.zoom)
  }else if(this.started&&rate){
   this.u=clamp(this.u+rate*time/seconds,0,1)
   if(this.u<=0||this.u>=1){
    if(this.tour)this.step(this.direction,true)
    else{this.playing=false;this.sync()}
   }
   this.readout()
  }
  this.c.sound.previewEngine(this.c.f.s.vehicle,this.pilot?Math.abs(this.pilot.thrust)*.26:0)
  this.audio.update(this.entry.id,this.u,this.pilot?rate:this.rate,this.pilot?.yaw??this.yaw)
  const soundOn=this.c.sound.enabled&&this.c.sound.ctx?.state==='running'
  if(this.lastAudio!==soundOn)this.sync()
  if(rate&&this.started)this.view.adapt(dt)
  if(!this.dirty&&!rate&&!optics.waitingForFrame&&this.previousSize===size&&now-this.lastDraw<650)return
  if(this.stage!.render(this,dt))this.started=true
  this.lastDraw=now
  this.dirty=false
  this.previousSize=size
  this.root.dataset.renderer=optics.native?'webgpu':'webgl'
  this.root.dataset.ready=String(this.started)
  if(this.pilot&&!this.motion.matches){
   const fade=Math.min(1,(now-this.changeTime)/360,Math.min(this.u,1-this.u)*64)
   this.root.style.setProperty('--dusk',String(this.pilot.speed>.18?(1-fade)*.55:0))
  }else if(!this.motion.matches&&this.tour){
   const fade=Math.min(1,(now-this.changeTime)/500,Math.min(this.u,1-this.u)*46)
   this.root.style.setProperty('--dusk',String(this.playing?(1-fade)*.76:0))
  }else this.root.style.setProperty('--dusk','0')
 }
}
