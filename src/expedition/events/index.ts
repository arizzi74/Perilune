import type {Flight} from '../../sim/flight'
import {isCloud,flightCamera} from '../environment/routes'
import {clamp,v} from '../../sim/math'
import {icon} from '../../ui/icons'
import {EventCoast,coastReason} from './coast'
import {EventStage} from './stage'
import {type Lens} from './orrery'
import {type AlignmentEvent,predictAlignments} from './geometry'
import {predictSky} from './observer'
import {luminous} from '../../sim/world'
import {AstroEvent,EventId,activityEvents,alignmentEvent,archive,paths,clock,dateLabel,duration,eventTime,progress} from './model'
import {cameraModes,chapters,coastSheet,details,eventHeading,eventRow,guide,observation,readTime,seek,shell} from './template'
import {meter} from './meters'
import './observatory.css'
export {eventIds,type EventId} from './model'
export type EventOptions={
 onRingPass?():void
 onBeltPass?():void
 onClose?():void
 onObservation?(text:string):void
 toast?(message:string):void
}

const neutral=():Lens=>({yaw:0,pitch:0,zoom:1,other:false})
const rates=[.25,.5,1,2,4]
const featured:EventId[]=['flare','eclipse','flyby','meteors','comet','occultation','cme','supernova','kilonova','collision','disruption']
const aliases:Record<string,string>={solar:'flare',meteor:'meteors',asteroid:'flyby',apophis:'flyby',merger:'kilonova',tides:'disruption',forecast:'calendar',archive:'flyby',scenarios:'supernova'}
const openings:Partial<Record<EventId,number>>={eclipse:.08,occultation:.11,collision:.13,supernova:.115,kilonova:.18,disruption:.147,comet:.20,meteors:.30,flyby:.39}
const isPrediction=(e:AstroEvent)=>e.kind==='Prediction'||e.kind==='Simulated'

export class EventCalendar{
 private root?:HTMLDialogElement
 private stage?:EventStage
 private lens=neutral()
 private held=new Set<string>()
 private release=()=>{if(this.held.size)this.dirty=true;this.held.clear()}
 private watcher?:ResizeObserver
 private frameWidth=0
 private paused=true
 private playing=false
 private pending=false
 private tab:'all'|'calendar'|'paths'|'here'='all'
 private worker?:Worker
 private selected?:AstroEvent
 private predictions:AstroEvent[]=[]
 private eruptions:AstroEvent[]=[]
 private reading=0
 private rate=2
 private dirty=true
 private coast?:EventCoast
 private mark?:[number,string]
 private arrival?:{time:number,ship:Flight['s'],event:AstroEvent}
 private quiet=false
 private lastFrame=0
 private lastClock=''
 private warning=0
 private version=0
 private get sheet(){return this.find('.ev-sheet')}
 private find<T extends HTMLElement=HTMLElement>(s:string){return this.root!.querySelector<T>(s)!}
 private get library(){return this.root!.classList.contains('ev-library')}
 constructor(private f:Flight,private options:EventOptions={}){}
 get shown(){return !!this.root?.open}
 private resize(){
  if(!this.shown||!this.stage)return
  const box=this.find('.ev-frame')
  this.frameWidth=Math.max(1,box.clientWidth)
  this.stage.resize(this.frameWidth,Math.max(1,box.clientHeight))
  this.dirty=true
 }
 private changeLens(yaw:number,pitch:number){
  this.lens.yaw+=yaw
  this.lens.pitch=clamp(this.lens.pitch+pitch,-1.45,1.45)
  this.dirty=true
 }
 private zoom(factor:number){
  this.lens.zoom=clamp(this.lens.zoom*factor,.48,5.4)
  this.dirty=true
 }
 private notice(text:string){
  if(!this.shown){this.options.toast?.(text);return}
  const el=this.find('.ev-toast')
  el.textContent=text;el.hidden=false
  clearTimeout(this.warning)
  this.warning=window.setTimeout(()=>el.hidden=true,4700)
 }
 private build(){
  const root=this.root=document.createElement('dialog')
  root.id='observatory'
  root.setAttribute('aria-labelledby','ev-title')
  root.innerHTML=shell()
  document.body.append(root)
  this.quiet=matchMedia('(prefers-reduced-motion: reduce)').matches
  this.watcher=new ResizeObserver(()=>this.resize())
  this.watcher.observe(this.find('.ev-frame'))
  root.addEventListener('cancel',e=>{
   e.preventDefault()
   if(!this.sheet.hidden)this.sheet.hidden=true
   else if(this.library)root.classList.remove('ev-library')
   else if(root.classList.contains('ev-clean'))root.classList.remove('ev-clean')
   else this.close()
  })
  root.addEventListener('click',e=>{
   const target=e.target as Element
   const cmd=target.closest<HTMLElement>('[data-ev]')?.dataset.ev
   if(cmd)this.action(cmd)
   else if(this.library&&!target.closest('.ev-index'))root.classList.remove('ev-library')
  })
  root.addEventListener('input',e=>{
   if(!(e.target instanceof HTMLInputElement)||this.coast)return
   if(this.selected)this.setTime(eventTime(this.selected,e.target.valueAsNumber/10000))
  })
  window.addEventListener('blur',this.release)
  root.addEventListener('keyup',e=>{if(this.held.delete(e.code))this.dirty=true})
  root.addEventListener('keydown',e=>{
   if(e.target instanceof HTMLInputElement&&e.key.startsWith('Arrow'))return
   if(e.ctrlKey||e.altKey||e.metaKey)return
   if(/^Key[WASDQE]$/.test(e.code)&&this.selected&&isCloud(this.selected.id)&&this.sheet.hidden&&!this.library){
    this.held.add(e.code)
   }else if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement))this.action('play')
   else if(e.code==='KeyV')this.action('lens/'+Number(!this.lens.other))
   else if(e.code==='KeyF')this.action('focus')
   else if(e.code==='Home')this.action('reset')
   else if(e.key==='+'||e.key==='=')this.zoom(1.33)
   else if(e.key==='-')this.zoom(1/1.33)
   else if(e.key==='ArrowRight')this.changeLens(.13,0)
   else if(e.key==='ArrowLeft')this.changeLens(-.13,0)
   else if(e.key==='ArrowUp')this.changeLens(0,.1)
   else if(e.key==='ArrowDown')this.changeLens(0,-.1)
   else return
   e.preventDefault()
  })
  const canvas=this.find<HTMLCanvasElement>('.ev-canvas')
  const fingers=new Map<number,{x:number,y:number}>()
  const gap=()=>{
   const [a,b]=fingers.values()
   return a&&b?Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)):0
  }
  canvas.addEventListener('pointerdown',e=>{
   canvas.setPointerCapture(e.pointerId)
   fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
  })
  canvas.addEventListener('pointermove',e=>{
   const p=fingers.get(e.pointerId)
   if(!p)return
   const size=gap(),dx=e.clientX-p.x,dy=e.clientY-p.y
   fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
   if(size)this.zoom(gap()/size)
   else this.changeLens(-dx*.005,dy*.005)
  })
  for(const name of ['pointerup','pointercancel','lostpointercapture'] as const)canvas.addEventListener(name,e=>fingers.delete(e.pointerId))
  canvas.addEventListener('wheel',e=>{
   e.preventDefault()
   this.zoom(Math.exp(-clamp(e.deltaY*.0019,-.6,.6)))
  },{passive:false})
 }
 private get calendar(){
  return [...this.predictions,...this.eruptions].sort((a,b)=>a.peak-b.peak)
 }
 private get local(){
  return this.predictions.filter(e=>e.alignment?.local)
 }
 private get entries(){
  const all=[...this.local,...this.calendar,...archive]
  return featured.flatMap(id=>all.find(e=>e.id===id)??[])
 }
 private get noLocal(){
  return coastReason(this.f,this.f.time+60)||'No complete contacts found '+(this.f.s.onGround?'above the horizon in the next seven days.':'on this short orbit forecast.')
 }
 private list(){
  const all=this.tab==='all',scenic=this.tab==='paths',here=this.tab==='here',entries=scenic?paths:all?this.entries:here?this.local:this.calendar
  for(const b of this.root!.querySelectorAll<HTMLButtonElement>('.ev-tabs button'))b.setAttribute('aria-pressed',String(b.dataset.ev==='tab/'+this.tab))
  this.find('.ev-index-caption').textContent=scenic?'Illustrative camera paths':this.pending?'Calculating alignments…':all?'Events and reconstructions':
   !here?'Next seven days · Flight time':this.f.s.onGround?'Landing site · Next seven days':'Free coast · About two orbits'
  let prev=''
  this.find('.ev-events').innerHTML=entries.map(e=>{
   const date=all||scenic?'':dateLabel(e.peak)
   const head=date&&prev!==date?'<h3>'+date+'</h3>':''
   prev=date
   return head+eventRow(e,this.selected?.uid===e.uid,!all&&!scenic)
  }).join('')+(scenic?'<h3>Live flight</h3><button data-ev="rings" class="ev-row" style="--ev-tint:#dbc19a"><i class="ev-symbol">'+icon('Orbit',19)+'</i><span><b>Saturn’s rings</b><small>Review a jump into the A ring</small></span>'+icon('ChevronRight',15)+'</button><button data-ev="belt-pass" class="ev-row" style="--ev-tint:#b4d4d8"><i class="ev-symbol">'+icon('Orbit',19)+'</i><span><b>Asteroid flyby</b><small>Review a main-belt jump</small></span>'+icon('ChevronRight',15)+'</button>':'')
  if(here&&!this.pending&&!entries.length)this.find('.ev-events').textContent=this.noLocal
 }
 private startPrediction(value:string){
  const version=++this.version
  const seed=this.f.e.snapshot()
  const observer=this.f.ap||this.f.lap||this.f.axes.lengthSq()||this.f.translation.lengthSq()?undefined:this.f.snapshot()
  const input={seed,observer}
  // A fresh search needs a complete transit. Keep the known contacts
  // of the event we just coasted into while the same ship stays paused.
  if(this.arrival&&(this.arrival.ship!==this.f.s||this.arrival.time!==this.f.time||
   !observer||this.f.s.throttle||this.f.s.burn))this.arrival=undefined
  this.pending=true
  this.predictions=[]
  this.eruptions=activityEvents(this.f.time)
  const wait=value==='eclipse'||value==='occultation'||value==='calendar'||value==='here'
  this.find('.ev-loading').hidden=!wait
  this.find('.ev-loading').textContent='Calculating alignments…'
  this.root!.classList.toggle('ev-empty',wait)
  this.list()
  const first=this.tab==='paths'?paths.find(e=>e.id===value)??paths[0]:this.entries.find(e=>e.id===value)??this.entries[0]
  if(!wait)this.choose(first)
  const finish=(events:AlignmentEvent[])=>{
   if(!this.shown||this.version!==version)return
   this.worker?.terminate();this.worker=undefined;this.pending=false
   this.predictions=events.map(alignmentEvent)
   if(this.arrival){
    const active=this.arrival.event,a=active.alignment!
    this.predictions=[active,...this.predictions.filter(e=>{
     const b=e.alignment!
     return b.local!==a.local||b.observer!==a.observer||b.source!==a.source||b.screen!==a.screen||b.start>=a.end
    })]
   }
   this.find('.ev-loading').hidden=true
   this.list()
   if(!this.selected){
    if(value==='here'&&!this.local.length){
     const loading=this.find('.ev-loading')
     loading.innerHTML='<strong>From here</strong><p></p><button class="ev-primary" data-ev="calendar">Explore the calendar</button>'
     loading.querySelector('p')!.textContent=this.noLocal
     loading.hidden=false
     return
    }
    const target=value==='here'?this.arrival?.event??this.local.find(e=>luminous(e.alignment!.source))??this.local[0]:
     value==='calendar'?this.calendar.find(e=>e.peak>this.f.time):this.entries.find(e=>e.id===value)
    this.choose(target??first)
    if(!target)this.notice('No matching alignment found in the next seven days.')
   }
  }
  const fallback=()=>{
   if(!this.shown||this.version!==version)return
   try{finish(predictSky(input))}
   catch{
    try{finish(predictAlignments(seed));this.notice('Local contacts unavailable. Body-center predictions are ready.')}
    catch{finish([]);this.notice('Alignment calculations unavailable. Solar activity and scenes are ready.')}
   }
  }
  try{
   const worker=this.worker=new Worker(new URL('./predict.worker.ts',import.meta.url),{type:'module'})
   worker.onmessage=({data}:{data:AlignmentEvent[]})=>finish(data)
   worker.onerror=fallback
   worker.postMessage(input)
  }catch{window.setTimeout(fallback,25)}
 }
 open(request='all'){
  if(this.f.jump||this.f.plunge||this.f.tesseract){this.notice('Wait for the flight sequence to finish.');return}
  if(this.coast){this.notice('Stop the live coast before changing scenes.');return}
  const value=Object.hasOwn(aliases,request)?aliases[request]:request
  if(!this.root)this.build()
  if(!this.shown){
   this.paused=this.f.paused
   this.f.paused=true;this.root!.showModal()
   this.root!.focus({preventScroll:true})
   try{this.stage??=new EventStage(this.find('.ev-canvas'),()=>this.dirty=true,
    text=>{if(this.shown&&this.selected?.id==='67p')this.notice(text)})}
   catch{this.notice('The 3D view could not start. Times and predictions are still available.')}
  }
  this.root!.classList.remove('ev-clean','ev-library')
  this.sheet.hidden=true
  this.selected=undefined
  this.tab=value==='calendar'||value==='here'?value:value==='paths'||paths.some(e=>e.id===value)?'paths':'all'
  this.worker?.terminate();this.worker=undefined
  this.resize()
  this.startPrediction(value)
 }
 interrupt(){
  if(!this.shown)return
  this.paused=true
  this.release()
  this.setPlay(false)
  if(this.coast)this.finishCoast()
 }
 close(){
  if(!this.shown)return
  if(this.coast)this.finishCoast()
  this.version++
  this.worker?.terminate();this.worker=undefined
  this.release()
  this.root!.close()
  clearTimeout(this.warning)
  this.find('.ev-toast').hidden=true
  this.f.paused=this.paused
  this.options.onClose?.()
 }
 dispose(){
  window.removeEventListener('blur',this.release)
  this.close();this.watcher?.disconnect();this.stage?.dispose();this.root?.remove()
  this.stage=undefined;this.root=undefined
 }
 private choose(e:AstroEvent){
  this.release()
  if(e.id==='67p')this.stage?.retryComet()
  this.selected=e;this.lens=neutral();this.mark=undefined
  this.root!.classList.remove('ev-library','ev-empty')
  this.find('.ev-toast').hidden=true
  this.find('.ev-loading').hidden=true
  this.sheet.hidden=true
  this.find('.ev-title').innerHTML=eventHeading(e)
  this.find('.ev-modes').innerHTML=cameraModes(e,false)
  this.find('.ev-seek').innerHTML=seek(e)
  this.find('.ev-chapters').innerHTML=chapters(e)
  this.find('.ev-chapters').scrollLeft=0
  this.root!.style.setProperty('--ev-accent',e.accent)
  this.find('.ev-coast').hidden=!isPrediction(e)
  const resumed=this.arrival?.event===e&&this.arrival.time===this.f.time
  this.reading=resumed?this.f.time:this.quiet?this.poster(e):eventTime(e,openings[e.id]??.067)
  if(resumed&&e.peak<=this.f.time+.0005)this.mark=e.marks.find(([t])=>t>this.f.time+.0005)
  this.setPlay(!resumed&&!this.quiet)
  this.list()
  this.find('.ev-events').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
  this.dirty=true
 }
 private poster(e:AstroEvent){
  if(e.alignment?.local)return eventTime(e,.185)
  const u:Partial<Record<EventId,number>>={kilonova:.62,supernova:.68,disruption:.38,collision:.36,comet:.47,eclipse:.15,occultation:.11}
  return e.id in u?eventTime(e,u[e.id]!):e.peak
 }
 private setPlay(play:boolean){
  this.playing=play
  const b=this.find<HTMLButtonElement>('.ev-play')
  b.innerHTML=icon(play?'Pause':'Play',18)
  b.setAttribute('aria-label',play?'Pause preview':'Play preview')
  this.dirty=true
 }
 private setTime(time:number){
  this.reading=time;this.mark=undefined;this.setPlay(false)
  this.sheet.hidden=true
  this.dirty=true
 }
 private panel(html:string){
  this.root!.classList.remove('ev-library')
  this.sheet.innerHTML=html;this.sheet.hidden=false
  this.sheet.scrollTop=0
  this.sheet.querySelector('button')?.focus({preventScroll:true})
 }
 private setCoasting(on:boolean){
  const c=this.find<HTMLButtonElement>('.ev-coast')
  c.innerHTML=icon(on?'Pause':'Timer',17)+'<span>'+(on?'Stop coast':'Coast to peak')+'</span>'
  c.title=on?'Stop live coast':'Advance flight to the event peak'
  c.setAttribute('aria-label',c.title)
  for(const el of this.root!.querySelectorAll<HTMLButtonElement|HTMLInputElement>('.ev-speed,.ev-play,.ev-chapters button,[data-ev=rewind],.ev-seek input,[data-ev=library],[data-ev=guide],[data-ev=focus],[data-ev=info],.ev-tabs button,.ev-events button'))el.disabled=on
  this.root!.classList.toggle('ev-coasting',on)
 }
 private requestCoast(e:AstroEvent,confirmed:boolean){
  if(this.coast){this.finishCoast('Coast stopped. Flight paused.');return}
  if(!isPrediction(e))return
  const target=this.mark?.[0]??e.peak
  const reason=coastReason(this.f,target)
  if(reason){this.sheet.hidden=true;this.notice(reason);return}
  if(!confirmed){this.panel(coastSheet(e,this.f.time,this.mark));return}
  this.sheet.hidden=true
  this.paused=true
  this.setPlay(false)
  this.coast=new EventCoast(this.f,target)
  this.setCoasting(true)
  this.reading=Math.max(this.f.time,e.start)
  this.dirty=true
 }
 private finishCoast(note=''){
  this.coast?.stop()
  const a=this.selected?.alignment,t=this.f.time
  this.arrival=a?.local&&this.selected&&a.start<=t+.0005&&a.end>t+.0005?{time:t,ship:this.f.s,event:this.selected}:undefined
  this.coast=undefined
  this.setCoasting(false)
  this.paused=true
  this.dirty=true
  if(note)this.notice(note)
 }
 private action(key:string){
  const [cmd,arg]=key.split('/'),e=this.selected
  if(cmd==='close'){this.close();return}
  if(cmd==='dismiss'){this.sheet.hidden=true;return}
  if(cmd==='calendar'&&!this.coast){
   this.tab='calendar'
   this.choose(this.calendar.find(e=>e.peak>this.f.time)??this.entries[0])
   return
  }
  if(this.coast&&['focus','library','guide','info','tab'].includes(cmd))return
  if(cmd==='focus'){
   this.sheet.hidden=true
   this.root!.classList.remove('ev-library')
   this.root!.classList.toggle('ev-clean')
   return
  }
  if(cmd==='library'){
   this.sheet.hidden=true
   this.root!.classList.toggle('ev-library')
   return
  }
  if(cmd==='guide'){this.panel(guide);return}
  if(cmd==='tab'){
   this.tab=arg==='calendar'||arg==='here'||arg==='paths'?arg:'all'
   this.list()
   return
  }
  if(cmd==='rings'||cmd==='belt-pass'){
   if(!this.coast){
    this.close()
    if(cmd==='rings')this.options.onRingPass?.()
    else this.options.onBeltPass?.()
   }
   else this.notice('Stop the live coast before changing views.')
   return
  }
  if(cmd==='pick'){
   if(this.coast){this.notice('Stop the live coast before changing scenes.');return}
   const item=[...this.calendar,...archive,...paths].find(e=>e.uid===arg)
   if(item){this.find('.ev-loading').hidden=true;this.choose(item)}
   return
  }
  if(!e)return
  switch(cmd){
   case 'lens':
    this.lens={...neutral(),other:arg==='1'}
    this.find('.ev-modes').innerHTML=cameraModes(e,this.lens.other)
    this.dirty=true
    break
   case 'reset':this.lens={...neutral(),other:this.lens.other};this.dirty=true;break
   case 'in':case 'out':this.zoom(cmd==='in'?1.32:1/1.32);break
   case 'info':this.panel(details(e));break
   case 'log':
    this.options.onObservation?.(observation(e,this.reading,this.f.time))
    this.notice('Observation added to your expedition journal.')
    break
   case 'coast':case 'start-coast':this.requestCoast(e,cmd==='start-coast');break
   case 'play':
    if(this.coast)break
    this.mark=undefined;this.sheet.hidden=true
    if(this.reading>=e.end)this.reading=e.start
    this.setPlay(!this.playing)
    break
   case 'rewind':if(!this.coast)this.setTime(e.start);break
   case 'speed':
    this.rate=(this.rate+1)%rates.length
    this.find('.ev-speed').textContent=rates[this.rate]+'×'
    break
   case 'chapter':
    if(e.marks[+arg]&&!this.coast){
     this.setTime(e.marks[+arg][0])
     if(e.alignment)this.mark=e.marks[+arg]
    }
    break
  }
 }
 private updateMeters(e:AstroEvent){
  const p=progress(e,this.reading)
  const first=this.find<HTMLInputElement>('.ev-seek input')
  const now=readTime(e,this.reading)
  first.value=String(Math.round(p*10000))
  first.setAttribute('aria-valuetext',now)
  this.find('.ev-seek').style.setProperty('--ev-seek',p*100+'%')
  const synced=Math.abs(this.reading-this.f.time)<.0005
  const label=this.coast?'Coasting · '+Math.round(this.f.actualRate)+'×':e.dated?(synced&&isPrediction(e)?'Flight · ':'Preview · ')+dateLabel(this.reading,true):e.kind==='Scenic flight'?'Camera':'Scene time'
  const write=(selector:string,value:string)=>{
   const el=this.find(selector)
   if(el.textContent!==value)el.textContent=value
  }
  write('.ev-preview span',label)
  write('.ev-preview time',this.coast&&!synced?clock(this.f.time)+' TDB · Preview':now)
  const state=meter(e,this.reading,this.lens.other,this.lens.offset)
  write('.ev-metric small',state.label)
  write('.ev-metric strong',state.value)
  const eta=(this.mark?.[0]??e.peak)-this.f.time,contact=this.mark&&this.mark[0]!==e.peak
  const goal=contact?'Contact':'Peak'
  const status=this.coast?'≈ '+duration(eta/this.f.actualRate,true)+' left':isPrediction(e)?eta>.0005?goal+' in '+duration(eta,true):Math.abs(eta)<=.0005?'At '+goal.toLowerCase():goal+' passed':
   isCloud(e.id)&&this.frameWidth>550?'WASD move · Q / E down / up':e.kind==='Scenic flight'?'Scenic model':e.kind==='Illustration'?'Illustrative scene':e.id==='flyby'?'Asteroid enlarged':'Scale compressed'
  write('.ev-status',status)
  const c=this.find<HTMLButtonElement>('.ev-coast')
  c.disabled=!this.coast&&eta<=.0005
  write('.ev-coast span',this.coast?'Stop coast':this.frameWidth<=370?'Coast':'Coast to '+goal.toLowerCase())
  c.title=this.coast?'Stop live coast':contact?'Advance flight to '+this.mark![1].toLowerCase():'Advance flight to the event peak'
  c.setAttribute('aria-label',c.title)
  for(const [i,b] of [...this.root!.querySelectorAll('.ev-chapters button')].entries()){
   b.setAttribute('aria-current',String(this.reading>=e.marks[i][0]&&(!e.marks[i+1]||this.reading<e.marks[i+1][0])))
  }
 }
 frame(dt:number){
  if(!this.shown)return
  const e=this.selected
  if(this.coast&&e){
   const note=this.coast.advance(dt)
   this.reading=clamp(this.f.time,e.start,e.end)
   if(this.coast.done)this.finishCoast(note)
   this.dirty=true
  }
  const time=dateLabel(this.f.time,true)+' · '+clock(this.f.time)
  if(this.lastClock!==time){
   this.find('.ev-clock strong').textContent=time
   this.lastClock=time
  }
  if(!e)return
  if(isCloud(e.id)&&this.held.size&&this.sheet.hidden&&!this.library){
   const {forward,right,up}=flightCamera(e.id,this.reading,this.lens)
   const key=(a:string,b:string)=>Number(this.held.has('Key'+a))-Number(this.held.has('Key'+b))
   const step=forward.multiplyScalar(key('W','S')).addScaledVector(right,key('D','A')).addScaledVector(up,key('E','Q'))
   this.lens.offset??=v()
   this.lens.offset.addScaledVector(step.normalize(),Math.min(.1,dt)*.72).clampLength(0,4)
   this.dirty=true
  }
  this.lastFrame+=dt
  if(this.playing&&this.sheet.hidden&&!this.library){
   const s=isCloud(e.id)?55:e.id==='meteors'?38:30
   const u=progress(e,this.reading)+dt*rates[this.rate]/s
   this.reading=eventTime(e,u)
   if(u>=1)this.setPlay(false)
   if(this.lastFrame>=1/36)this.dirty=true
  }
  if(this.dirty){
   this.lastFrame=0;this.dirty=false
   this.updateMeters(e)
   this.stage?.draw(e,this.reading,this.lens,this.quiet,(this.playing||!!this.held.size)&&this.sheet.hidden&&!this.library)
  }
 }
}
