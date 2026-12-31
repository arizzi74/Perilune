import type {Controls} from '../ui/controls'
import {icon,type Icon} from '../ui/icons'
import {clamp} from '../sim/math'
import {atMonolith,cueFor,fromOrbit,receivedReply,transmit} from './contact'
import {ENCLOSURE,SECOND_SUN,lunarAge,swarmAge} from './state'
import './panel.css'

function key(action:string,symbol:Icon,label:string,primary=false){
 return '<button data-action="'+action+'" class="'+(primary?'dawn-primary':'dawn-key')+'">'+icon(symbol,16)+label+'</button>'
}
const free=()=>key('odyssey/free','ShipWheel','Free flight')
const film=()=>'<button class="dawn-music" data-action="odyssey/music" title="Original score" aria-label="Original score" aria-pressed="false">'+icon('Music2',16)+'</button><button class="dawn-eye" data-action="hud" title="Hide instruments (H)" aria-label="Hide instruments">'+icon('EyeOff',16)+'</button>'
const lens=()=>'<button class="dawn-key" data-action="odyssey/lens" aria-pressed="false">'+icon('Focus',16)+'<span>Close-up</span></button>'
const jump=()=>key('odyssey/follow','ArrowUpRight','Next · Jupiter',true)
const pulse=()=>key('odyssey/pulse','Radio','Send pulse',true)
const walk=()=>key('spacewalk','Footprints','Walk')
const chapter=(place:string,title:string,actions:string,progress=false)=>
 '<div class="dawn-info"><small>'+place+'</small><strong role="status">'+title+'</strong></div>'+
 '<div class="dawn-buttons">'+actions+'</div>'+(progress?'<div class="dawn-track" aria-hidden="true"><i></i></div>':'')

const phases=[
 [0,'First contact'],[3.5,'Replication'],[11,'The swarm'],[21,'Clouds in shadow'],[33,'The closing sky'],
 [45,'Eclipse'],[53,'Totality'],[ENCLOSURE,'Ignition'],[60,'The shock front'],[71,'Afterglow'],[83,'A second sun']
] as const
const latest=[...phases].reverse()
const jovianTitle=(age:number)=>latest.find(([start])=>age>=start)?.[1]??''

export class OdysseyPanel{
 private readonly element=document.createElement('section')
 private drawn=''
 private quiet=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
 constructor(private c:Controls){
  this.element.id='odyssey'
  this.element.hidden=true
  this.element.setAttribute('aria-label','A Space Odyssey')
  document.getElementById('hud')!.append(this.element)
 }
 private setFrame(key:string,markup:()=>string){
  if(this.drawn===key)return
  const active=this.element.querySelector<HTMLButtonElement>('button:focus-visible')?.dataset.action
  this.drawn=key
  this.element.hidden=!key
  this.element.dataset.chapter=key
  this.element.innerHTML=markup()
  document.body.classList.toggle('dawn-frame',!!key&&key!=='beacon')
  if(active&&key){
   // Timed cuts can replace a control between key presses. Keep Space
   // on a button, away from thrust and the new flight at the final cut.
   const next=this.element.querySelector<HTMLButtonElement>('[data-action="'+active+'"]')??
    this.element.querySelector<HTMLButtonElement>(key==='dawn'?'[data-action="odyssey/free"]':'button')
   next?.focus({preventScroll:true})
  }
 }
 update(obscured:boolean){
  const {f,hud,panels,computer,eva}=this.c
  const rig=hud.view.rig
  const cue=cueFor(f)
  if(!cue||obscured||hud.map||hud.clean||hud.showData||panels.open||eva.active||computer.access.shown||
    rig.mode!=='chase'||f.s.throttle||f.s.burn>.01||f.s.services?.danger){
   this.setFrame('',()=>'')
   return
  }
  if(!f.odyssey?.guided||cue==='signal'){
   if(!f.odyssey||cue==='signal'&&f.odyssey.guided){
    this.setFrame('beacon',()=>cue==='signal'?key('odyssey/local','Radio','Receive signal',true):
     key('odyssey/frame','Radio','Lunar monolith',true))
   }else this.setFrame('',()=>'')
   return
  }
  const elapsed=lunarAge(f),age=swarmAge(f)
  if(cue==='moon'){
   if(elapsed<0){
    this.setFrame('landing',()=>chapter('I  /  Lunar highlands','The monolith',pulse()+walk()+free()+film()))
   }else if(elapsed<4){
    this.setFrame('listening',()=>chapter('I  /  Lunar highlands','Listening…',lens()+free()+film(),true))
   }else{
    this.setFrame('signal',()=>chapter('I  /  Signal received','Jupiter',jump()+lens()+free()+film(),true))
   }
  }else if(cue==='reply'){
   this.setFrame('reply',()=>chapter('I  /  Signal received','Jupiter',jump()+free()+film()))
  }else if(cue==='europa'){
   this.setFrame('ice',()=>chapter('IV  /  Europa','Twin dawn',
    key('spacewalk','Footprints','Walk',true)+free()+key('odyssey/restore','Orbit','Restore Jupiter')+film()))
  }else if(age<SECOND_SUN){
   this.setFrame(age<ENCLOSURE?'swarm':'nova',()=>chapter(age<ENCLOSURE?'II  /  Jupiter':'III  /  Jupiter',
    jovianTitle(age),lens()+free()+film(),true))
   const title=this.element.querySelector('strong')!,phase=jovianTitle(age)
   if(title.textContent!==phase)title.textContent=phase
  }else{
   this.setFrame('dawn',()=>chapter('III  /  Jupiter','A second sun',
    key('journey/europa-dawn','ArrowUpRight','Next · Europa',true)+key('odyssey/local','RotateCcw','Replay')+
    free()+film()))
  }
  const detail=this.element.querySelector<HTMLButtonElement>('[data-action="odyssey/lens"]')
  if(detail&&detail.getAttribute('aria-pressed')!==String(!!rig.odysseyDetail)){
   detail.setAttribute('aria-pressed',String(!!rig.odysseyDetail))
   detail.querySelector('span')!.textContent=rig.odysseyDetail?'Wide view':'Close-up'
  }
  const track=this.element.querySelector<HTMLButtonElement>('.dawn-music')!
  if(track.getAttribute('aria-pressed')!==String(this.c.exp.score.enabled))track.setAttribute('aria-pressed',String(this.c.exp.score.enabled))
  const progress=cue==='moon'?elapsed/16:age/SECOND_SUN
  this.element.style.setProperty('--arc',String(clamp(progress)))
 }
 action(opt:string){
  const {c}=this,{f,hud,panels}=c
  // Controls blurs pointer activations before dispatch. Keyboard users
  // should be able to press a toggle again without tabbing through the HUD.
  const keyboard=document.activeElement instanceof HTMLButtonElement&&document.activeElement.dataset.action==='odyssey/'+opt
  if(panels.open)panels.close()
  if(opt==='lens'&&f.odyssey?.guided){
   const rig=hud.view.rig,close=!rig.odysseyDetail
   rig.change('chase')
   rig.odysseyDetail=close
  }else if(opt==='music'){
   const score=c.exp.score
   score.toggle()
   if(score.enabled)score.select()
   hud.toast(score.enabled?'Original score on · Follow flight':'Original score off')
  }else if(opt==='free'||opt==='restore'){
   if(opt==='free'&&f.odyssey)f.odyssey.guided=false
   if(opt==='restore')f.odyssey=undefined
   hud.view.rig.change('chase')
   this.update(false)
   if(opt==='restore')hud.toast('Jupiter restored · Position unchanged')
   else hud.toast('Free flight · Reopen the encounter in Free roam')
  }else if(opt==='follow'&&f.odyssey?.guided&&receivedReply(f)){
   // A deliberate chapter cut. Never start a burn or change a route just
   // because the pilot approached the artefact.
   c.action('journey/swarm')
   if(!this.quiet?.matches)(document.getElementById('optical-image')??hud.view.canvas).animate([{opacity:.06},{opacity:1}],{duration:880,easing:'ease-out'})
  }else if(opt==='frame'||opt==='pulse'||opt==='local'){
   if(opt==='pulse'&&!transmit(f)||opt==='local'&&!fromOrbit(f))return
   if(opt==='frame'){
    if(f.odyssey)f.odyssey.guided=true
    else if(atMonolith(f))f.odyssey={chapter:'landing',since:f.time,guided:true}
    else return
   }
   hud.view.rig.change('chase')
  }
  hud.update(true)
  this.update(false)
  if(!keyboard||this.element.hidden)document.getElementById('space')?.focus({preventScroll:true})
  else if(!this.element.contains(document.activeElement))this.element.querySelector('button')?.focus({preventScroll:true})
 }
}
