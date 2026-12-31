import {RAD} from '../../sim/math'
import {icon as i} from '../../ui/icons'
import type {Controls} from '../../ui/controls'
import type {LaunchDesk} from './index'
import {launchMarkup,fieldGuide} from './template'
import {AscentDisplay} from './instruments'
import {AscentRun,launchWindow,speeds,stamp,type Lighting} from './mission'
import {LaunchScene} from './scene'
import {type Angle} from './camera'
import {flyOrbit} from './handoff'
import {LaunchAudio} from './sounds'
import {LaunchReplay} from './replay'
import {LaunchRecorder} from './recorder'
import type {Relaunch} from './relaunch'

type Point={x:number,y:number}
type Sheet='help'|'again'|'exit'|'branch'
const drive=new Set(['ArrowUp','ArrowDown','KeyW','KeyS'])
const scale=(pts:Map<number,Point>)=>{
 const [a,b]=pts.values()
 return b?Math.max(3,Math.hypot(a.x-b.x,a.y-b.y)):0
}

export class LaunchBridge{
 readonly scene:LaunchScene
 readonly display:AscentDisplay
 readonly audio:LaunchAudio
 private keys=new Set<string>()
 private fingers=new Map<number,Point>()
 private remove=new AbortController()
 private sheet?:HTMLDialogElement
 private meters=0
 private drawIn=0
 private waiting=0
 private clean=false
 private startPointer?:Point
 private moved=false
 private skip=false
 private sheetHold=false
 private restoring?:HTMLElement
 private recording!:LaunchRecorder
 private review?:LaunchReplay
 private priorView?:{mode:Angle,zoom:number,yaw:number,tilt:number}
 run:AscentRun
 constructor(private owner:LaunchDesk,private c:Controls,window:string,step='',recovery?:Relaunch){
  const p=owner.panel
  this.run=new AscentRun(launchWindow(window),recovery)
  this.scene=new LaunchScene(c.hud.view,!!this.run.state.payload)
  this.audio=new LaunchAudio(c.sound)
  p.innerHTML=launchMarkup();p.className=''
  this.display=new AscentDisplay(p)
  if(recovery){
   const cargo=recovery.vehicle==='pl01'
   this.display.node('#as-title small').textContent='Starbase · Earth recovery'
   this.display.node('#as-title h1').textContent=cargo?'PL-01':'Starship'
   this.display.node('#as-title p').textContent=cargo?'66.1 t cargo aboard Starship':'Serviced and refueled · Super Heavy'
   this.display.node('#as-light').hidden=true
   this.display.node<HTMLSelectElement>('#as-light select').disabled=true
   p.setAttribute('aria-label',cargo?'Launch PL-01 aboard Starship':'Relaunch Starship')
   if(cargo){
    const release=this.display.node('[data-pad=orbit]')
    release.setAttribute('aria-label','Release PL-01 in orbit')
    release.title='Release PL-01 in orbit'
    this.display.node('[data-pad=orbit] span').textContent='Release PL-01'
   }
  }else p.setAttribute('aria-label','Starship launch from Texas')
  this.events()
  this.reset(this.run.window,true,step)
 }
 private get p(){return this.owner.panel}
 private get rig(){return this.scene.rig}
 private get eye(){return this.display.node('.as-view')}
 private reset(light:Lighting,initial=false,step=''){
  if(!initial){
   this.recording.dispose()
   this.run=new AscentRun(light,this.run.recovery)
   this.rig.select('director')
   this.audio.mute()
  }
  this.display.showDetails(false)
  this.release()
  this.setClean(false)
  this.eye.focus({preventScroll:true})
  this.scene.bind(this.run.state)
  this.recording=new LaunchRecorder(this.run.state)
  const practice=this.run.practice(step)
  if(practice&&step==='climb'){
   // Frame the upper stage against the horizon instead of the automatic
   // onboard view at this point in the launch. The pilot can orbit freely.
   this.rig.select('chase')
   this.rig.tilt=.36;this.rig.yaw=4.15;this.rig.zoom=.76
  }
  this.waiting=0
  this.changed()
  if(practice)this.display.node('[data-pad=pause]').focus({preventScroll:true})
 }
 private changed(){
  this.display.refresh(this.review?.flight??this.run,this.rig,this.c.sound.enabled)
  this.drawIn=this.meters=0
 }
 private openReview(){
  const {run,recording,rig}=this
  if(this.review||!run.started||run.running)return
  recording.capture()
  if(recording.length<2)return
  this.release();this.audio.mute()
  this.display.showDetails(false)
  this.priorView={mode:rig.mode,yaw:rig.yaw,tilt:rig.tilt,zoom:rig.zoom}
  rig.select('director')
  this.p.classList.add('as-reviewing')
  this.review=new LaunchReplay(recording,run,this.p,this.scene,()=>this.prompt('branch'))
  this.changed()
 }
 private closeReview(branch=false){
  if(!this.review)return
  const {recording,run,review}=this
  this.release();this.audio.mute();this.skip=true
  if(branch){
   recording.resume(review.index)
   run.paused=true;run.rate=0
  }else if(this.priorView)Object.assign(this.rig,this.priorView)
  this.scene.reviewTrail(recording,recording.length-1)
  this.priorView=undefined
  review.dispose();this.review=undefined
  this.p.classList.remove('as-reviewing')
  this.changed()
  this.display.node(branch?'[data-pad=pause]':'[data-pad=review]').focus({preventScroll:true})
 }
 release(){
  this.keys.clear()
  for(const id of this.fingers.keys()){
   if(this.eye.hasPointerCapture(id))this.eye.releasePointerCapture(id)
  }
  this.fingers.clear()
  this.startPointer=undefined
 }
 interrupt(){
  this.release();this.sheetHold=false
  if(this.review){this.review.pause();this.setClean(false)}
  if(this.run.running){
   this.run.paused=true;this.setClean(false)
  }
  this.audio.mute()
  this.changed()
 }
 private setClean(on:boolean){
  this.clean=on
  this.p.classList.toggle('as-clean',on)
  const restore=this.display.node('#as-restore')
  this.display.node('.as-instruments').inert=on
  if(!on&&document.activeElement===restore)this.display.node('[data-pad=hide]').focus({preventScroll:true})
  restore.hidden=!on
  if(on){this.display.showDetails(false);this.eye.focus({preventScroll:true})}
 }
 private dismiss(resume=true){
  if(!this.sheet)return
  this.sheet.close();this.sheet.remove();this.sheet=undefined
  if(resume&&this.sheetHold&&!document.hidden)this.run.paused=false
  this.sheetHold=false
  if(this.restoring?.isConnected)this.restoring.focus({preventScroll:true})
  this.restoring=undefined
  this.skip=true
  this.changed()
 }
 private prompt(kind:Sheet){
  if(this.sheet)return
  const dl=this.sheet=document.createElement('dialog')
  this.sheetHold=this.run.running
  if(this.sheetHold)this.run.paused=true
  this.release();this.audio.mute()
  dl.className='as-sheet'
  const help=kind==='help',reset=kind==='again',branch=kind==='branch'
  const when=branch?stamp(this.recording.sample(this.review!.index).time):''
  dl.innerHTML=(help?fieldGuide(!this.run.started&&!this.run.recovery,this.run.recovery?.vehicle):'<small>Starship &nbsp; / &nbsp; Launch</small><h2>'+
   (branch?'Fly from '+when+'?':reset?'Restart on the pad?':'Leave this launch?')+'</h2><p>'+
   (branch?'Restart paused with the recorded position, vehicle settings and fuel. This discards the rest of the recording. Your previous flight outside Starbase stays on hold.':
    reset?this.run.recovery?'Restart this launch at the same time.':'The current ascent will end. You can choose a new launch time.':'This ascent will end and your previous flight will resume.')+'</p>')+
   '<footer><button data-pad="cancel" autofocus>'+i(help?'Check':'ArrowLeft',16)+(help?'Back to launch':branch?'Keep replay':'Keep flying')+'</button>'+
   (help?'':'<button class="as-warn" data-pad="confirm-'+kind+'">'+(branch?'Fly from here':reset?'Restart':'Leave launch')+'</button>')+'</footer>'
  dl.querySelector('h2')!.id='as-question'
  dl.setAttribute('aria-labelledby','as-question')
  dl.addEventListener('cancel',e=>{e.preventDefault();e.stopPropagation();this.dismiss()})
  this.restoring=document.activeElement as HTMLElement
  this.p.append(dl);dl.showModal();dl.scrollTop=0
  this.changed()
 }
 escape(){
  if(this.sheet){this.dismiss();return}
  if(this.clean){this.setClean(false);return}
  if(this.review){this.closeReview();return}
  if(this.display.details){this.display.showDetails(false);this.eye.focus();return}
  this.act('exit')
 }
 private accept(returning:boolean){
  const {c}=this
  const transfer=flyOrbit(c.f,this.run.state,returning)
  if(!transfer.ok){
   this.display.node('#as-commit').textContent=transfer.reason
   return
  }
  this.owner.close()
  c.computer.reset()
  c.hud.view.rig.change('chase')
  c.displayedEnd=false
  const cargo=!!this.run.state.payload
  c.f.note(cargo?'PL-01 released in Earth orbit':'Starship in Earth orbit','good')
  c.exp.journal.add(cargo?'Launched from Starbase aboard Starship and released PL-01 in Earth orbit.':
   this.run.recovery?'Relaunched Starship from Starbase and reached Earth orbit.':'Launched Starship from Starbase and reached Earth orbit.','flight')
  if(returning)c.f.navigate('entry','earth')
  c.hud.update(true)
 }
 private unlockAudio(){
  const {sound,exp}=this.c
  if(sound.enabled||exp.score.enabled)void sound.unlock().catch(()=>{})
 }
 private act(action:string){
  const {run,c}=this
  if(this.sheet){
   if(action==='practice'&&!run.started){
    const step=this.sheet.querySelector<HTMLSelectElement>('#as-practice')?.value
    this.dismiss(false);this.reset(run.window,false,step)
    return
   }
   if(action==='cancel')this.dismiss()
   if(action==='confirm-again'){this.dismiss(false);this.reset(run.window)}
   if(action==='confirm-branch'){this.dismiss(false);this.closeReview(true)}
   if(action==='confirm-exit')this.owner.close()
   return
  }
  if(this.review){
   if(action==='pause'||action==='playback'){
    if(this.review.flight.paused)this.unlockAudio()
    this.review.toggle();this.changed();return
   }
   if(action==='exit'||action==='back'){this.closeReview();return}
   if(!['hide','restore','sound','cycle'].includes(action))return
  }
  switch(action){
   case 'review':this.openReview();return
   case 'exit':
    if(!run.started||run.state.stage==='failed')this.owner.close()
    else this.prompt('exit')
    return
   case 'help':this.prompt('help');return
   case 'launch':
    if(run.started)return
    this.unlockAudio()
    this.display.showDetails(false)
    // Include manual commands entered while still on the mount in the
    // initial sample so rewinding to T−10 restores the chosen setup.
    this.recording.capture()
    run.start();this.skip=true;this.eye.focus({preventScroll:true});break
   case 'pause':
    if(!run.started||run.finished)return
    run.paused=!run.paused;this.skip=true
    if(!run.paused){
     this.unlockAudio()
     this.eye.focus({preventScroll:true})
    }
    if(run.paused){this.release();this.audio.mute();this.setClean(false)}
    break
   case 'hide':case 'restore':this.setClean(!this.clean);break
   case 'sound':
    c.action('sound')
    if(!c.sound.enabled)this.audio.mute()
    break
   case 'manual':
    if(run.finished)return
    run.setManual(run.state.auto);this.keys.clear()
    if(!run.state.auto)this.display.showDetails(false)
    break
   case 'again':
    if(run.finished||!run.started)this.reset(run.window)
    else this.prompt('again')
    return
   case 'retry':this.reset(run.window);return
   case 'orbit':case 'entry':this.accept(action==='entry');return
   case 'details':{
    const open=!this.display.details
    this.display.showDetails(open)
    if(open)this.display.node('.as-more [data-pad=details]').focus({preventScroll:true})
    else this.eye.focus({preventScroll:true})
    break
   }
   case 'cycle':{
    const sel=this.display.node<HTMLSelectElement>('#as-lens select')
    const options=Array.from(sel.options).filter(opt=>!opt.disabled)
    const next=options[(options.findIndex(opt=>opt.selected)+1)%options.length]
    if(next)this.rig.select(next.value as Angle)
    break
   }
  }
  this.changed()
 }
 private select(sel:HTMLSelectElement){
  const id=sel.parentElement!.id
  if(sel.selectedOptions[0]?.disabled)return
  if(id==='as-light'&&!this.run.started)this.reset(launchWindow(sel.value))
  if(id==='as-lens')this.rig.select(sel.value as Angle)
  if(id==='as-pace')this.run.rate=speeds.find(n=>n===+sel.value)??0
  this.keys.clear()
  this.changed()
 }
 private events(){
  const {p,eye}=this,config={signal:this.remove.signal}
  p.addEventListener('click',e=>{
   const button=(e.target as Element).closest<HTMLButtonElement>('[data-pad]')
   if(!button||button.disabled)return
   const fromPointer=e.detail>0
   if(fromPointer&&!this.sheet)this.eye.focus({preventScroll:true})
   if(button.dataset.pad!=='sound')this.c.sound.tick()
   this.act(button.dataset.pad!)
  },config)
  p.addEventListener('change',e=>{
   if(e.target instanceof HTMLSelectElement)this.select(e.target)
  },config)
  p.addEventListener('input',e=>{
   if(!(e.target instanceof HTMLInputElement)||e.target.type!=='range')return
   const get=(key:string)=>this.display.node<HTMLInputElement>('#as-'+key).valueAsNumber
   this.run.steer(get('stick'),get('power'));this.changed()
  },config)
  p.addEventListener('keydown',e=>{
   e.stopPropagation()
   if(e.code==='Escape')return
   if(e.code==='Tab')this.keys.clear()
   if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return
   const input=e.target instanceof Element?e.target:null
   if(input?.matches('button,a')&&(e.code==='Space'||e.code==='Enter')){
    if(e.repeat)e.preventDefault()
    return
   }
   if(this.sheet||input?.matches('select,input,a')||input?.matches('button')&&e.code!=='KeyP')return
   this.p.classList.add('as-keyboard')
   if(!this.review&&drive.has(e.code)&&!this.run.state.auto&&!this.run.finished){
    e.preventDefault()
    if(!e.repeat)this.keys.add(e.code)
    return
   }
   if(e.code==='Equal'||e.code==='Minus'){
    e.preventDefault();this.rig.zoomBy(e.code==='Equal'?.91:1.10);this.drawIn=0;return
   }
   const hot:Record<string,string>={KeyP:'pause',Space:'pause',KeyM:'manual',KeyC:'cycle',KeyH:'hide',KeyI:'help'}
   if(!hot[e.code])return
   e.preventDefault()
   if(!e.repeat)this.act(hot[e.code])
  },config)
  window.addEventListener('keyup',e=>this.keys.delete(e.code),config)
  window.addEventListener('resize',()=>{this.release();this.drawIn=0},config)
  eye.addEventListener('wheel',e=>{
   e.preventDefault()
   this.rig.zoomBy(Math.exp(e.deltaY*.0011));this.drawIn=0
  },{...config,passive:false})
  eye.addEventListener('pointerdown',e=>{
   if(e.button!==0||this.fingers.size>=2)return
   p.classList.remove('as-keyboard')
   eye.focus({preventScroll:true})
   const pt={x:e.clientX,y:e.clientY}
   if(!this.fingers.size){this.startPointer=pt;this.moved=false}
   else this.moved=true
   eye.setPointerCapture(e.pointerId)
   this.fingers.set(e.pointerId,pt)
  },config)
  eye.addEventListener('pointermove',e=>{
   const id=e.pointerId,prev=this.fingers.get(id)
   if(!prev)return
   const pt={x:e.clientX,y:e.clientY},start=this.startPointer
   if(!this.moved&&start&&Math.hypot(pt.x-start.x,pt.y-start.y)<5)return
   this.moved=true
   const prevSpan=scale(this.fingers)
   this.fingers.set(id,pt)
   if(this.fingers.size===1)this.rig.drag(pt.x-prev.x,pt.y-prev.y)
   else this.rig.zoomBy(prevSpan/scale(this.fingers))
   this.drawIn=0
  },config)
  for(const key of ['pointerup','pointercancel','lostpointercapture'] as const)eye.addEventListener(key,e=>{
   if(!this.fingers.delete(e.pointerId))return
   if(!this.fingers.size&&key==='pointerup'&&!this.moved){
    if(this.clean)this.setClean(false)
    else if(this.display.details)this.display.showDetails(false)
   }
  },config)
 }
 frame(dt:number){
  const {review,scene,c}=this
  const run=review?.flight??this.run
  if(this.keys.size&&!this.sheet&&!run.state.auto){
   const axis=(a:string,b:string)=>Number(this.keys.has(a))-Number(this.keys.has(b))
   run.steer(run.state.requestedPitch/RAD+axis('KeyW','KeyS')*Math.min(dt,.1)*18,
    run.state.requestedThrottle*100+axis('ArrowUp','ArrowDown')*Math.min(dt,.1)*44)
   this.drawIn=this.meters=0
  }
  const done=run.finished
  if(!run.started&&!this.sheet)this.waiting+=Math.min(.15,dt)
  if(review){
   if(review.tick(this.skip?0:dt)){this.drawIn=this.meters=0}
  }else if(!this.skip)run.tick(dt)
  this.skip=false
  this.meters-=dt;this.drawIn-=dt
  if(!review&&!done&&run.finished){
   this.release();this.setClean(false);this.meters=this.drawIn=0
  }
  if(run.running||this.drawIn<=0){
   if(run.running||!run.started)c.hud.view.adapt(dt)
   scene.draw(run.state,dt,this.waiting+run.state.time)
   this.drawIn=run.started?.5:.075
  }
  if(this.meters<=0){
   this.display.refresh(run,this.rig,c.sound.enabled);this.meters=.08
  }
  if(!review&&!done&&run.finished)this.display.node('.as-report h2').focus({preventScroll:true})
  this.audio.frame(run,this.rig,dt)
  c.exp.score.tick(scene.flight,false,false,false,run.paused)
 }
 dispose(){
  this.release()
  this.remove.abort()
  this.sheet?.close()
  this.review?.dispose()
  this.recording.dispose()
  this.audio.dispose()
  this.scene.dispose()
 }
}
