import {elements} from '../../sim/orbit'
import {B} from '../../sim/world'
import {vehicles} from '../../sim/vehicles'
import {clamp,RAD} from '../../sim/math'
import {fmt,icon as i,type Icon} from '../../ui/icons'
import {boosterVisible,cameras,isBoostView,type Angle,type LaunchCamera} from './camera'
import {type LaunchPhysics,superHeavy} from './physics'
import {AscentRun,stamp,phase,windows} from './mission'

export class AscentDisplay{
 private nodes=new Map<string,HTMLElement>()
 private lastStep=-2
 private lastReport=''
 private mode=''
 private audio?:boolean
 private halted?:boolean
 constructor(private panel:HTMLDialogElement){}
 node<T extends HTMLElement=HTMLElement>(selector:string){
  let n=this.nodes.get(selector)
  if(!n){n=this.panel.querySelector<HTMLElement>(selector)!;this.nodes.set(selector,n)}
  return n as T
 }
 get details(){return !this.node('.as-more').hidden}
 showDetails(open:boolean){
  this.node('.as-more').hidden=!open
  this.node('.as-detail').setAttribute('aria-expanded',String(open))
  this.panel.classList.toggle('as-detail-on',open)
 }
 private set(key:string,value:string){
  const n=this.node('#as-'+key)
  if(n.textContent!==value)n.textContent=value
 }
 private fill(key:string,value:number,full:number,separated=false){
  this.set(key,separated?'Released':fmt(value*.001,value<1e5?1:0)+' t')
  const pct=clamp(value/full)
  this.node('#as-'+key+'-bar').style.transform='scaleX('+(separated?0:pct.toFixed(5))+')'
 }
 private slider(key:string,n:number,suffix:string){
  const el=this.node<HTMLInputElement>('#as-'+key)
  if(Math.abs(el.valueAsNumber-n)>.125)el.value=String(n)
  el.setAttribute('aria-valuetext',n.toFixed(1)+(key==='stick'?' degrees':' percent'))
  this.set(key+'-val',n.toFixed(1)+suffix)
 }
 private changeIcon(key:string,name:Icon,description:string){
  const b=this.node('[data-pad='+key+']')
  b.innerHTML=i(name,18)
  b.setAttribute('aria-label',description);b.title=description
 }
 private pick(key:string,value:string,text:string){
  const sel=this.node<HTMLSelectElement>('#as-'+key+' select')
  if(sel.value!==value)sel.value=value
  const label=this.node('#as-'+key+' span')
  if(label.textContent!==text)label.textContent=text
 }
 private report(s:LaunchPhysics,win:boolean){
  this.panel.classList.toggle('as-failure',!win)
  this.set('result',win?s.payload?'Earth orbit · PL-01':'Earth orbit · Starship':'Launch review')
  this.node('.as-report h2').textContent=win?'Orbit achieved':'Flight ended'
  const note=this.node('.as-report p')
  const orbit=elements(B.earth,s.p,s.u)
  note.textContent=win?fmt(orbit.pe/1e3,1)+' × '+fmt(orbit.ap/1e3,1)+' km  ·  '+fmt(orbit.inc/RAD,2)+'° inclination':s.error
  this.set('outcome',win?fmt(s.prop/1e3,1)+(s.payload?' t in Starship':' t remaining')+'  ·  Peak load '+fmt(s.peakLoad,2)+' g':
    'Altitude '+fmt(s.alt/1e3,2)+' km  ·  Peak load '+fmt(s.peakLoad,2)+' g')
  this.node('[data-pad=orbit]').hidden=!win
  this.node('[data-pad=entry]').hidden=!win
  this.node('#as-commit').hidden=!win
  this.set('commit',s.payload?'Your PL-01 has a full tank and new parachutes.':
   s.recovery?'Resume your flight with the propellant left after ascent.':'Continuing replaces your previous flight.')
  this.node('[data-pad=retry]').classList.toggle('as-go',!win)
 }
 private sensors(s:LaunchPhysics){
  const h=s.alt,u=s.u.length()
  this.set('alt',h<1e4?fmt(h):fmt(h*.001,1))
  this.set('alt-unit',h<1e4?'m':'km')
  this.set('speed',fmt(u*.001,3))
  this.set('pitch',fmt(s.pitch/RAD,1))
  this.set('load',fmt(s.load,2))
  this.set('q',fmt(s.dynamicPressure*.001,1))
  this.fill('booster',s.booster.prop,superHeavy.propellant,s.separated)
  this.fill('ship',s.prop,vehicles.starship.propellant)
  if(!this.details)return
  const orb=elements(B.earth,s.p,s.u)
  this.set('ap',Number.isFinite(orb.ap)?fmt(orb.ap*.001,1):'Open')
  this.set('pe',fmt(orb.pe*.001,1))
  this.set('relative',fmt(s.airspeed,1))
  this.set('vertical',fmt(s.u.dot(s.p)/s.p.length(),1))
  this.set('mach',h<B.earth.atmos?fmt(s.mach,2):'—')
  this.set('peak',fmt(s.peakQ*.001,1))
  this.set('throttle',fmt((s.separated?s.throttle:s.booster.throttle)*100,1))
  this.set('mass',fmt(s.mass*.001,1))
  this.set('attitude',fmt(s.pitch/RAD,1))
  this.set('g',fmt(s.load,2))
  this.fill('booster-extra',s.booster.prop,superHeavy.propellant,s.separated)
  this.fill('ship-extra',s.prop,vehicles.starship.propellant)
 }
 refresh(run:AscentRun,rig:LaunchCamera,enabled:boolean){
  const {state:s,started,finished,paused,rate}=run
  const mode=finished?'done':started?'flying':'ready'
  if(mode!==this.mode){
   this.panel.dataset.phase=this.mode=mode
   this.node('.as-report').hidden=!finished
   if(finished)this.showDetails(false)
  }
  this.panel.classList.toggle('as-paused',paused)
  this.node('[data-pad=review]').hidden=!finished&&(!paused||s.time<=-10)
  this.panel.classList.toggle('as-manual',!s.auto)
  if(finished&&s.stage!==this.lastReport)this.report(s,s.stage==='orbit')
  this.lastReport=s.stage
  if(enabled!==this.audio){
   this.audio=enabled
   this.changeIcon('sound',enabled?'Volume2':'VolumeX',enabled?'Mute launch audio':'Enable launch audio')
   this.node('[data-pad=sound]').setAttribute('aria-pressed',String(enabled))
  }
  if(paused!==this.halted){
   this.halted=paused
   this.changeIcon('pause',paused?'Play':'Pause',paused?'Resume launch (P)':'Pause launch (P)')
   if(paused){
    const hint=document.createElement('span')
    hint.textContent='Resume'
    this.node('[data-pad=pause]').append(hint)
   }
  }
  const time=stamp(s.time),clock=this.node('time')
  if(clock.textContent!==time)clock.textContent=time
  const [step,word]=phase(s,started)
  const replay=this.panel.classList.contains('as-reviewing')
  this.set('stage',(replay?'Replay · ':paused?'Paused · ':'')+word)
  if(step!==this.lastStep){
   this.lastStep=step
   this.panel.querySelectorAll('.as-path li').forEach((el,k)=>{
    el.classList.toggle('as-past',k<step)
    if(k===step)el.setAttribute('aria-current','step')
    else el.removeAttribute('aria-current')
   })
  }
  this.pick('light',run.window,windows[run.window].name)
  this.pick('lens',rig.mode,cameras[rig.mode])
  for(const opt of this.node<HTMLSelectElement>('#as-lens select').options){
   const key=opt.value as Angle
   const locked=isBoostView(key)&&!boosterVisible(s)||key==='tower'&&s.alt>2e4||key==='interstage'&&!s.separated
   if(opt.disabled!==locked)opt.disabled=locked
  }
  this.pick('pace',String(rate),(rate?'':'Auto ')+run.speed+'×')
  const manual=this.node('[data-pad=manual]'),name=s.auto?'Autopilot':'Manual'
  if(manual.querySelector('span')!.textContent!==name){
   manual.querySelector('span')!.textContent=name
   manual.setAttribute('aria-pressed',String(!s.auto))
   manual.setAttribute('aria-label',s.auto?'Switch to manual control (M)':'Resume automatic guidance (M)')
  }
  this.node('#as-manual').hidden=s.auto
  if(!s.auto){
   this.slider('stick',s.requestedPitch/RAD,'°')
   this.slider('power',s.requestedThrottle*100,'%')
  }
  this.sensors(s)
 }
}
