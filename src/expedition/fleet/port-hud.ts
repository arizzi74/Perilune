import type {Flight} from '../../sim/flight'
import type {Rig} from '../../view/rig'
import {RAD} from '../../sim/math'
import {portPose,portGuide,steeringCue} from './port-camera'

function format(x:number){
 return (Math.abs(x)<.005?0:x).toFixed(2)
}
export class PortHud{
 private group=document.createElement('div')
 private cells:NodeListOf<HTMLElement>
 private target:HTMLElement
 private next=0
 private switcher:HTMLButtonElement
 private touch=globalThis.matchMedia('(pointer:coarse)')
 constructor(){
  const g=this.group
  g.id='port-camera';g.hidden=true
  g.setAttribute('aria-label','Docking camera guidance')
  g.innerHTML='<div class="port-sight"><i></i><i></i><i></i><i></i><em></em></div>'+
   '<div class="port-target"></div>'+
   '<div class="port-leader"><b></b><small>Docking camera</small><button class="port-stick" data-action="translate"></button></div>'+
   '<div class="port-data"><div><small>Closing</small><b></b></div><div><small>Guide</small><b></b></div>'+
   '<div><small>Offset</small><b></b></div><div><small>Angle</small><b></b></div></div>'
  this.target=g.querySelector('.port-target')!
  this.cells=g.querySelectorAll('b')
  this.switcher=g.querySelector('.port-stick')!
  document.querySelector('#hud')!.append(g)
 }
 update(f:Flight,rig:Rig,hide:boolean,translation:boolean){
  const g=this.group,hidden=hide||!rig.portScope||!f.s.station||f.s.station.docked
  if(g.hidden!==hidden){g.hidden=hidden;this.next=0}
  if(hidden||performance.now()<this.next)return
  this.next=performance.now()+40
  const p=portPose(f,rig.width,rig.zoom),r=p.r,a=portGuide(f,r)
  const k=Math.max(1,Math.abs(p.x)/.88,Math.abs(p.y)/.76)
  this.target.style.left=50*(1+p.x/k)+'%'
  this.target.style.top=50*(1+p.y/k)+'%'
  this.target.hidden=p.behind
  this.target.classList.toggle('outside',k>1)
  g.classList.toggle('unsafe',a.danger||!f.s.prop)
  g.classList.toggle('aligned',a.aligned)
  const hasStick=this.touch.matches
  const toggle=translation?'Use stick':'Use RCS'
  if(hasStick&&this.switcher.textContent!==toggle){
   this.switcher.textContent=toggle
   this.switcher.setAttribute('aria-label',translation?'Switch to pitch, yaw and roll':'Switch to RCS translation')
  }
  let instruction=p.behind?'TURN BACK':k>1?'OFF AXIS':a.label
  if(r.angle>=5*RAD&&!a.danger&&f.s.prop){
   const cue=steeringCue(f,r)
   instruction=f.s.station!.assist?'TURNING':hasStick?translation?cue.label:cue.touch:cue.label+' · '+cue.key
  }
  const values=[instruction,format(r.closing)+' m/s',format(a.limit)+' m/s',
   format(r.offset)+' m',(r.angle/RAD).toFixed(1)+'°']
  this.cells.forEach((b,i)=>{if(b.textContent!==values[i])b.textContent=values[i]})
 }
}
