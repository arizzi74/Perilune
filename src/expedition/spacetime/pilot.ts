import {icon} from '../../ui/icons'
import {clamp} from '../../sim/math'
import {Helm,gamepadInput,helmKeys} from './helm'
import {extraAxis,neighbour,type Chapter} from './catalog'

export function pilotControls(){
 return `<div class="stx-route">
   <div><small>Course</small><span class="stx-destination"></span></div>
   <div class="stx-path"><i></i></div>
   <span class="stx-percent"></span>
  </div>
  <div class="stx-reticle" aria-hidden="true"><i></i><b></b></div>
  <div class="stx-pointer" aria-hidden="true">${icon('ChevronUp',20)}</div>
  <label class="stx-axis" hidden>
   <span>Fourth axis</span>
   <input type="range" min="-100" max="100" step="1" value="0" aria-label="Fourth axis" aria-keyshortcuts="[ ]">
   <output>0</output>
  </label>
  <div class="stx-deck">
   <div class="stx-bank">
    <div class="stx-stick" role="group" aria-label="Steer ship"><i></i></div>
    <div class="stx-roll">
     <button data-key="KeyQ" aria-label="Roll left" title="Roll left (Q)">${icon('RotateCcw',17)}</button>
     <button data-key="KeyE" aria-label="Roll right" title="Roll right (E)">${icon('RotateCw',17)}</button>
    </div>
   </div>
   <div class="stx-power">
    <div class="stx-pilot-data"><span>Throttle</span><strong>0%</strong></div>
    <input type="range" min="-100" max="100" step="1" value="0" aria-label="Pilot throttle">
    <div class="stx-directions"><span>REV</span><span>0</span><span>FWD</span></div>
    <div class="stx-pilot-buttons">
     <button data-st="center" title="Return to center (Home)">${icon('Focus',16)}<span>Center</span></button>
     <button data-st="cut" title="Cut power (X)">${icon('Power',15)}<span>Cut</span></button>
    </div>
   </div>
   <button class="stx-boost" data-key="Space" title="Hold for full thrust (Space)" aria-label="Hold for full thrust">${icon('ChevronsUp',25)}<span>Thrust</span></button>
  </div>`
}
export class PilotControls{
 readonly ship=new Helm()
 private stick:number|undefined
 private held=new Map<number,string>()
 private thumb:HTMLElement
 private throttle:HTMLInputElement
 private axis:HTMLInputElement
 private axisPanel:HTMLElement
 private axisValue:HTMLElement
 private reading:HTMLElement
 private pointer:HTMLElement
 private bar:HTMLElement
 private distance:HTMLElement
 private name:HTMLElement
 private backwards=false
 constructor(private root:HTMLElement){
  const find=(s:string)=>root.querySelector<HTMLElement>(s)!
  const stick=find('.stx-stick')
  this.thumb=find('.stx-stick i')
  this.pointer=find('.stx-pointer')
  this.throttle=root.querySelector<HTMLInputElement>('.stx-power input')!
  this.axis=root.querySelector<HTMLInputElement>('.stx-axis input')!
  this.axisValue=find('.stx-axis output')
  this.axisPanel=find('.stx-axis')
  this.axis.addEventListener('input',()=>{
   this.ship.w=this.axis.valueAsNumber/100
  })
  this.reading=find('.stx-pilot-data strong')
  this.bar=find('.stx-path i')
  this.distance=find('.stx-percent')
  this.name=find('.stx-destination')
  const move=(e:PointerEvent)=>{
   if(this.stick!==e.pointerId)return
   const box=stick.getBoundingClientRect()
   const r=.34*box.width
   const x=e.clientX-box.x-box.width*.5,y=e.clientY-box.y-box.height*.5
   const k=1/Math.max(r,Math.hypot(x,y))
   this.ship.stickX=x*k;this.ship.stickY=-y*k
   this.thumb.style.transform='translate('+x*k*r+'px,'+y*k*r+'px)'
  }
  stick.addEventListener('pointerdown',e=>{
   if(this.stick!==undefined)return
   this.stick=e.pointerId
   stick.setPointerCapture(e.pointerId)
   move(e)
  })
  stick.addEventListener('pointermove',move)
  for(const event of ['pointerup','lostpointercapture','pointercancel'] as const){
   stick.addEventListener(event,e=>{if(e.pointerId===this.stick)this.restStick()})
  }
  for(const button of root.querySelectorAll<HTMLButtonElement>('.stx-deck [data-key]')){
   const key=button.dataset.key!
   button.addEventListener('pointerdown',e=>{
    e.preventDefault()
    button.setPointerCapture(e.pointerId)
    this.held.set(e.pointerId,key)
    this.ship.keys.add(key)
    button.classList.add('stx-pressed')
   })
   for(const event of ['pointerup','lostpointercapture','pointercancel'] as const){
    button.addEventListener(event,e=>{
     this.held.delete(e.pointerId)
     if(![...this.held.values()].includes(key)){
      this.ship.keys.delete(key)
      button.classList.remove('stx-pressed')
     }
    })
   }
   button.addEventListener('keydown',e=>{
    if(e.code==='Enter'||e.code==='Space'){e.preventDefault();this.ship.keys.add(key)}
   })
   button.addEventListener('keyup',e=>{
    if(e.code==='Enter'||e.code==='Space'){e.preventDefault();this.ship.keys.delete(key)}
   })
   button.addEventListener('blur',()=>{if(!this.held.size)this.ship.keys.delete(key)})
  }
  this.throttle.addEventListener('input',()=>{
   const value=this.throttle.valueAsNumber/100
   this.ship.throttle=Math.abs(value)<.035?0:value
   this.throttle.value=String(this.ship.throttle*100)
  })
 }
 private restStick(){
  this.stick=undefined
  this.ship.stickX=this.ship.stickY=0
  this.thumb.style.transform=''
 }
 center(yaw=0,pitch=0){
  this.stop()
  this.backwards=false
  this.ship.center(yaw,pitch)
 }
 stop(){
  this.held.clear()
  this.restStick()
  this.ship.cut()
  for(const btn of this.root.querySelectorAll('.stx-pressed'))btn.classList.remove('stx-pressed')
 }
 key(e:KeyboardEvent){
  if(e.code==='KeyX'){
   this.stop();return true
  }
  if(!helmKeys.has(e.code))return false
  if((e.target===this.throttle||e.target===this.axis)&&e.code.startsWith('Arrow'))return false
  if(this.axisPanel.hidden&&e.code.startsWith('Bracket'))return false
  if((e.target as HTMLElement)?.closest?.('button')&&e.code==='Space')return false
  this.ship.keys.add(e.code)
  return true
 }
 drive(dt:number,u:number){
  let pad:Gamepad|undefined
  try{pad=Array.from(navigator.getGamepads?.()??[]).find((p):p is Gamepad=>!!p?.connected&&p.mapping==='standard')}catch{}
  return this.ship.drive(dt,u,gamepadInput(pad))
 }
 update(u:number,entry:Chapter,zoom:number){
  const s=this.ship
  const axis=extraAxis(entry)
  this.axisPanel.hidden=!axis
  if(axis){
   const w=Math.round(s.w*100)
   if(this.axis.valueAsNumber!==w)this.axis.value=String(w)
   this.axisValue.textContent=(w>0?'+':'')+w
   this.axisPanel.title=axis+' Use [ or ].'
  }else s.w=0
  const p=Math.round(100*s.throttle),actual=Math.round(100*s.thrust)
  this.reading.textContent=(actual>0?'+':'')+actual+'%'
  if(this.throttle.valueAsNumber!==p)this.throttle.value=String(p)
  this.throttle.style.setProperty('--thrust',50+actual*.5+'%')
  this.root.classList.toggle('stx-astern',actual<0)
  if(Math.abs(s.velocity.z)>.002)this.backwards=s.velocity.z<0
  const progress=this.backwards?1-u:u
  const dest=neighbour(entry.id,this.backwards?-1:1)
  this.name.textContent=s.atEdge?'Edge · steer inward':dest.name
  this.bar.style.width=(100*progress)+'%'
  this.distance.textContent=Math.floor(100*progress)+'%'
  // Project a direction toward the far end of this crossing. The chevron
  // stays in view to guide a turn back from the other hemisphere.
  const goal=s.course(u,this.backwards)
  const angle=Math.atan2(goal.x,goal.y)
  const radius=clamp(.54*zoom*Math.hypot(goal.x,goal.y)/Math.max(.0001,goal.z),.052,.284)
  const r=Math.min(this.root.clientWidth,this.root.clientHeight)*radius
  this.pointer.style.transform='translate('+Math.sin(angle)*r+'px,'+-Math.cos(angle)*r+'px) rotate('+angle+'rad)'
  this.pointer.style.opacity=goal.z>.9994?'.25':'1'
 }
}
