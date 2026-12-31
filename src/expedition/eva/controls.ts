import {clamp} from '../../sim/math'
import {esc,icon,type Icon} from '../../ui/icons'
import type {EvaMode} from './motion'
import './eva.css'

export type Entry={id:string,name:string,note:string,active?:boolean}
export type Readout={
 mode:EvaMode,zone:string,heading:string,ship:string,paused:boolean,
 charge:number,oxygen:string,range:string,speed:string,status:string,pressure:number,
 message:string,warning:boolean,action:string,busy:boolean,detail:string,progress:number,
 thumper?:string,
 tracking:boolean,light:boolean,showRoutes:boolean,transport:boolean,driving:boolean,bridge:boolean,canReel:boolean,canCycle:boolean
}

const keys:Record<string,string>={
 KeyE:'use',KeyB:'vehicle',KeyN:'table',KeyM:'routes',KeyF:'turn',KeyL:'lamp',KeyR:'return',KeyP:'pause',
 Escape:'back',KeyH:'help',Slash:'help',KeyV:'visor'
}
const move=['KeyW','KeyS','KeyA','KeyD','ShiftLeft','ShiftRight','ArrowLeft','ArrowRight','ArrowUp','ArrowDown',
 'Space','ControlLeft','ControlRight','KeyX','KeyQ','KeyZ']
function button(id:string,label:string,ico:Icon,caption=''){
 return '<button data-eva="'+id+'" aria-label="'+label+'" title="'+label+'">'+icon(ico,18)+(caption?'<span>'+caption+'</span>':'')+'</button>'
}
function held(code:string,label:string,ico:Icon){
 return '<button data-jet="'+code+'" aria-label="'+label+'">'+icon(ico,19)+'<span>'+label+'</span></button>'
}
function layout(){
 return `
  <div class="eva-glass"></div>
  <div class="eva-look" aria-hidden="true"></div>
  <div class="eva-scene">
   <div class="eva-title"><small id="eva-ship"></small><strong id="eva-zone"></strong><span id="eva-heading"></span></div>
   <div class="eva-bar">
    ${button('routes','Destinations','Route','Destinations')}
    ${button('help','Controls','Keyboard')}
    ${button('pause','Pause','Pause')}
    ${button('back','Back to flight','X','Flight')}
   </div>
   <div class="eva-suit">
    <span><small>O₂</small><b id="eva-oxygen"></b></span>
    <span><small>Jets</small><b id="eva-jets"></b></span>
    <span id="eva-line"></span>
    <b id="eva-speed"></b>
   </div>
   <div class="eva-message" role="status" hidden></div>
   <i class="eva-aim"></i>
   <button id="eva-target" data-eva="turn" hidden><i></i><span></span></button>
   <div class="eva-move">
    <div id="eva-stick" aria-label="Move"><i></i><span>Move</span></div>
    <div class="eva-thrusters">${held('Space','Up','ArrowUp')}${held('ControlLeft','Down','ArrowDown')}${held('KeyX','Brake','Pause')}</div>
   </div>
   <div class="eva-hints"><span><kbd>WASD</kbd> Move</span><span>Drag to look</span><span id="eva-hint"></span></div>
   <div class="eva-utility">
    ${button('visor','Toggle visor HUD','EyeOff')}
    ${button('table','Navigation table','Orbit','Nav table')}
    ${button('vehicle','Deploy vehicle','ShipWheel','Deploy')}
    ${button('lamp','Helmet light','Sun')}
    ${button('turn','Face destination','Crosshair')}
    ${button('return','Return to airlock','ArrowDownToLine','Return')}
    ${button('seal','Close outer hatch','Shield','Seal')}
   </div>
   <div class="eva-prompt">
    <span id="eva-detail"></span>
    <div class="eva-pressure"><div></div></div>
    <button id="eva-thumper" data-eva="thumper" aria-keyshortcuts="T" hidden><kbd>T</kbd><b></b></button>
    <button class="eva-use" data-eva="use"><kbd>E</kbd><b></b>${icon('ChevronRight',16)}</button>
   </div>
   <aside class="eva-popup" role="dialog" aria-modal="true" aria-labelledby="eva-menu-title" hidden>
    <header><h2 id="eva-menu-title"></h2>${button('dismiss','Close','X')}</header>
    <div></div>
   </aside>
  </div>
  ${button('restore','Show visor controls','Eye')}
 `
}
const help=`
 <p>Drag the view to look around. Move with the left stick or WASD. Hold Shift to run. Use the arrow keys to turn.</p>
 <dl>
 <dt>E</dt><dd>Use the highlighted action</dd>
 <dt>M</dt><dd>Choose a deck, repair or landmark</dd>
 <dt>F</dt><dd>Face the selected destination</dd>
 <dt>Space / Ctrl</dt><dd>Thrust up or down</dd>
 <dt>X</dt><dd>Brake in free flight</dd>
 <dt>R</dt><dd>Return to the hatch or select it while driving</dd>
 <dt>T</dt><dd>Start the Fremen thumper on Arrakis, then watch the sands</dd>
 <dt>B / N</dt><dd>Surface vehicle / navigation table</dd>
 <dt>L / V</dt><dd>Helmet light / hide controls</dd>
 <dt>P / Esc</dt><dd>Pause / return to flight</dd>
 </dl>
 <p>On open ground, choose Mark position in Destinations. A marker stays on that world when you leave. Follow the lift marker back to board, or choose Recover and return from the exit menu.</p>
 <p>At any Arrakis landing pad, choose Fremen thumper in Destinations. Use Start thumper at the case, then Watch the sands to face the worm. The lure resets after 24 seconds.</p>
 <p>On open sand on Arrakis and Qelso, steady steps and rover wheels can attract a worm near your ship. Pause between steps to stay quiet. If a worm approaches, the suit returns you to the controls. Lift off immediately.</p>
 <p>Outside, thrust changes velocity. Coasting uses no jets. The safety line can reel you back even with an empty pack. Approach a damaged service panel to fit a repair kit.</p>
 <p>Suit capacity, shortened pressure cycles, the surface lift and powered return are simulation features.</p>`

export class EvaControls{
 readonly root=document.createElement('section')
 keys=new Set<string>()
 stickX=0;stickY=0
 private names=new Map<string,HTMLElement>()
 private pointers=new Map<number,{kind:string,x:number,y:number}>()
 private codeFor=new Map<number,string>()
 private popup=''
 private cachedPause=false
 private signal?:AbortController
 private restoreFocus?:HTMLElement
 private menuFocus?:HTMLElement
 constructor(private act:(action:string)=>void,private drag:(dx:number,dy:number)=>void){
  this.root.id='eva'
  this.root.setAttribute('aria-label','Crew exploration')
  this.root.innerHTML=layout()
  this.root.hidden=true
  this.root.tabIndex=-1
  document.body.append(this.root)
 }
 private node(key:string){
  let node=this.names.get(key)
  if(!node){
   node=this.root.querySelector<HTMLElement>(key)!
   this.names.set(key,node)
  }
  return node
 }
 private text(key:string,t:string){
  const n=this.node(key)
  if(n.textContent!==t)n.textContent=t
 }
 get hidden(){return this.root.classList.contains('eva-clean')}
 get dialog(){return !!this.popup}
 get moving(){return Math.abs(this.stickX)+Math.abs(this.stickY)>.08||['KeyA','KeyD','KeyS','KeyW','Space','ControlLeft','ControlRight','KeyZ','KeyQ','KeyX'].some(k=>this.keys.has(k))}
 get right(){return clamp(this.stickX+Number(this.keys.has('KeyD'))-Number(this.keys.has('KeyA')),-1,1)}
 get forward(){return clamp(this.stickY+Number(this.keys.has('KeyW'))-Number(this.keys.has('KeyS')),-1,1)}
 get vertical(){return Number(this.keys.has('Space')||this.keys.has('KeyQ'))-Number(this.keys.has('ControlLeft')||this.keys.has('ControlRight')||this.keys.has('KeyZ'))}
 get boost(){return this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')||Math.hypot(this.stickX,this.stickY)>.91}
 get brake(){return this.keys.has('KeyX')}
 turn(dt:number){
  const k=this.keys
  this.drag((Number(k.has('ArrowRight'))-Number(k.has('ArrowLeft')))*dt*342,
   (Number(k.has('ArrowDown'))-Number(k.has('ArrowUp')))*dt*258)
 }
 private stick(dx:number,dy:number){
  const l=Math.max(36,Math.hypot(dx,dy))
  this.stickX=dx/l;this.stickY=-dy/l
  this.node('#eva-stick i').style.transform='translate('+this.stickX*26+'px,'+(-this.stickY*26)+'px)'
 }
 reset(){
  for(const id of this.pointers.keys())if(this.root.hasPointerCapture(id))this.root.releasePointerCapture(id)
  for(const [id,code] of this.codeFor){
   const el=this.node('[data-jet="'+code+'"]')
   if(el.hasPointerCapture(id))el.releasePointerCapture(id)
  }
  this.keys.clear();this.pointers.clear();this.codeFor.clear();this.stick(0,0)
  for(const n of this.root.querySelectorAll('.eva-held'))n.classList.remove('eva-held')
 }
 open(){
  const controller=this.signal=new AbortController(),{signal}=controller
  const root=this.root
  this.restoreFocus=document.activeElement instanceof HTMLElement?document.activeElement:undefined
  document.body.classList.add('eva-active')
  root.hidden=false;root.classList.remove('eva-clean')
  root.focus({preventScroll:true})
  const key=(e:KeyboardEvent)=>{
   if(e.type==='keyup'){this.keys.delete(e.code);return}
   if(e.altKey||e.metaKey||e.isComposing)return
   if(e.code==='Tab'){
    const scope=this.dialog?this.node('.eva-popup'):root
    const items=[...scope.querySelectorAll<HTMLButtonElement>('button:enabled')].filter(el=>el.offsetWidth&&el.offsetHeight)
    if(items.length){
     const active=items.indexOf(document.activeElement as HTMLButtonElement)
     const next=active<0?(e.shiftKey?items.length-1:0):(active+items.length+(e.shiftKey?-1:1))%items.length
     items[next].focus({preventScroll:!this.dialog})
    }
    e.preventDefault();return
   }
   if(e.target instanceof HTMLButtonElement&&(e.code==='Enter'||e.code==='Space'&&e.target.matches(':focus-visible')))return
   const cmd=e.code==='KeyT'&&!this.hidden&&this.node('#eva-thumper').matches(':enabled:not([hidden])')?'thumper':keys[e.code]
   if(!cmd&&!move.includes(e.code))return
   e.preventDefault();e.stopPropagation()
   if(e.repeat)return
   if(cmd)this.act(cmd)
   else if(!this.dialog)this.keys.add(e.code)
  }
  for(const name of ['keydown','keyup'] as const)window.addEventListener(name,key,{capture:true,signal})
  root.addEventListener('click',e=>{
   const button=(e.target as HTMLElement).closest<HTMLElement>('[data-eva]')
   if(button){e.stopPropagation();this.act(button.dataset.eva!)}
  },{signal})
  root.addEventListener('pointerdown',e=>{
   const el=e.target as HTMLElement
   if(this.dialog){
    if(!el.closest('button,.eva-popup'))this.act('dismiss')
    return
   }
   const hold=el.closest<HTMLElement>('[data-jet]')
   if(hold){
    const code=hold.dataset.jet!
    hold.setPointerCapture(e.pointerId)
    this.codeFor.set(e.pointerId,code)
    this.keys.add(code);hold.classList.add('eva-held')
    return
   }
   if(el.closest('button,.eva-popup'))return
   if(e.button!==0)return
   const stick=el.closest<HTMLElement>('#eva-stick')
   const rect=stick?.getBoundingClientRect()
   const x=rect?rect.left+rect.width/2:e.clientX,y=rect?rect.top+rect.height/2:e.clientY
   if(stick)this.stick(e.clientX-x,e.clientY-y)
   root.setPointerCapture(e.pointerId)
   this.pointers.set(e.pointerId,{kind:stick?'stick':'look',x,y})
   e.preventDefault()
  },{signal})
  root.addEventListener('pointermove',e=>{
   const p=this.pointers.get(e.pointerId)
   if(!p)return
   const dx=e.clientX-p.x,dy=e.clientY-p.y
   if(p.kind==='stick')this.stick(dx,dy)
   else{
    const sensitivity=e.pointerType==='touch'?1.46:1
    this.drag(dx*sensitivity,dy*sensitivity);p.x=e.clientX;p.y=e.clientY
   }
   e.preventDefault()
  },{signal})
  for(const name of ['pointerup','pointercancel','lostpointercapture'] as const)root.addEventListener(name,e=>{
   const p=this.pointers.get(e.pointerId),code=this.codeFor.get(e.pointerId)
   if(code){
    this.keys.delete(code);this.codeFor.delete(e.pointerId)
    this.node('[data-jet="'+code+'"]').classList.remove('eva-held')
   }
   if(p?.kind==='stick')this.stick(0,0)
   this.pointers.delete(e.pointerId)
  },{signal})
  root.addEventListener('contextmenu',e=>e.preventDefault(),{signal})
 }
 close(){
  this.signal?.abort();this.reset();this.dismiss()
  this.root.hidden=true;document.body.classList.remove('eva-active')
  if(this.restoreFocus?.isConnected)this.restoreFocus.focus({preventScroll:true})
  this.restoreFocus=undefined
 }
 visor(){
  this.reset()
  this.root.classList.toggle('eva-clean')
  this.dismiss()
 }
 dismiss(){
  const wasOpen=this.dialog,prior=this.menuFocus
  this.menuFocus=undefined
  this.popup='';this.node('.eva-popup').hidden=true
  this.root.classList.remove('eva-dialog')
  if(wasOpen&&!this.signal?.signal.aborted){
   const target=prior?.isConnected&&prior.offsetWidth&&!prior.matches(':disabled')?prior:this.root
   target.focus({preventScroll:true})
  }
 }
 menu(type:'routes'|'help'|'rescue'|'vehicles',entries:Entry[]=[]){
  if(this.popup===type){this.dismiss();return}
  if(!this.dialog&&document.activeElement instanceof HTMLElement&&this.root.contains(document.activeElement))this.menuFocus=document.activeElement
  this.reset();this.popup=type
  const panel=this.node('.eva-popup')
  this.root.classList.remove('eva-clean')
  this.root.classList.add('eva-dialog')
  panel.hidden=false
  this.text('.eva-popup h2',type==='help'?'Crew controls':type==='rescue'?'Return to flight?':type==='vehicles'?'Surface vehicles':'Destinations')
  this.node('.eva-popup > div').innerHTML=type==='help'?help:type==='rescue'?
   '<p>Follow the return marker to board normally, or end the outing now with an assisted recovery.</p>'+
    button('dismiss','Keep exploring','ArrowLeft','Keep exploring')+button('recover','End outing','Shield','Recover and return') :
   entries.map(({id,name,note,active})=>'<button data-eva="route/'+esc(id)+'" aria-current="'+!!active+'"><b>'+esc(name)+'</b><small>'+esc(note)+'</small>'+icon('ChevronRight',15)+'</button>').join('')
  this.node('.eva-popup [data-eva=dismiss]').focus({preventScroll:true})
 }
 update(info:Readout){
  this.root.dataset.mode=info.mode
  const outside=info.mode==='space'||info.mode==='surface',airlock=info.mode==='airlock'
  this.text('#eva-zone',info.zone)
  this.text('#eva-ship',info.ship)
  this.text('#eva-heading',info.heading)
  if(info.paused!==this.cachedPause){
   this.cachedPause=info.paused
   const b=this.node('[data-eva=pause]'),name=info.paused?'Resume':'Pause'
   b.innerHTML=icon(info.paused?'Play':'Pause',18);b.title=name;b.setAttribute('aria-label',name)
  }
  this.node('[data-eva=routes]').hidden=!info.showRoutes
  this.node('[data-eva=table]').hidden=!info.bridge
  const vehicle=this.node('[data-eva=vehicle]')
  vehicle.hidden=!info.transport||info.driving
  this.node('[data-eva=lamp]').hidden=!outside||info.driving
  this.node('[data-eva=lamp]').setAttribute('aria-pressed',String(info.light))
  this.node('.eva-utility [data-eva=turn]').hidden=!outside||info.driving
  this.node('[data-eva=seal]').hidden=!info.canCycle
  this.node('[data-eva=return]').hidden=!info.canReel
  this.node('[data-eva=return]').setAttribute('aria-pressed',String(info.tracking))
  this.node('.eva-suit').hidden=!outside||info.driving
  this.node('.eva-thrusters').hidden=!outside
  this.node('[data-jet=KeyX]').hidden=info.mode!=='space'&&!info.driving
  this.text('#eva-hint',info.driving?info.showRoutes?'M  Route · X  Brake':'X  Brake · Shift  Boost':outside?'F  Aim · M  Route':'Shift  Run')
  if(outside){
   this.text('#eva-oxygen',info.oxygen)
   this.text('#eva-jets',Math.ceil(info.charge*100)+'%')
   this.text('#eva-line',info.range)
   this.text('#eva-speed',info.speed)
   this.node('#eva-oxygen').classList.toggle('eva-caution',info.status==='reserve')
  }
  this.node('.eva-message').hidden=!info.message
  this.node('.eva-message').classList.toggle('eva-caution',info.warning)
  this.text('.eva-message',info.message)
  this.node('.eva-use').hidden=!info.action
  this.node('#eva-thumper').hidden=!info.thumper
  this.text('#eva-thumper b',info.thumper??'')
  this.text('.eva-use b',info.action)
  this.node('.eva-use').toggleAttribute('disabled',info.busy)
  this.text('#eva-detail',info.detail)
  this.node('.eva-pressure').hidden=!airlock&&info.progress<0
  this.node('.eva-pressure div').style.transform='scaleX('+clamp(airlock?info.pressure:info.progress)+')'
 }
 marker(label='',x=.5,y=.5,edge=false){
  const target=this.node('#eva-target')
  target.hidden=!label
  if(!label)return
  this.text('#eva-target span',label)
  target.style.left=x*100+'%';target.style.top=y*100+'%'
  target.classList.toggle('eva-edge',edge)
  target.style.setProperty('--bearing',Math.atan2(y-.5,x-.5)+'rad')
 }
}
