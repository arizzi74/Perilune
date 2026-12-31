import {novaShockAt} from '../../odyssey/nova-model'
import {novaAge} from '../../odyssey/state'
import {clamp} from '../../sim/math'
import {icon,fmt,esc} from '../../ui/icons'
import type {Controls} from '../../ui/controls'
import {button,group,row,stack} from '../cards'
import {axes,axisTitle,Mapper} from './inputs'
import {Gyro} from './gyro'

export class Equipment{
 enabled=false
 private dirty=true
 private previousThrottle?:number
 private owned?:Controls['f']['s']
 private bound?:Controls['f']['s']
 private lastPad=-1
 private lastUpdate=0
 private rumbleAt=0
 private tactile=true
 private name=''
 private list:Gamepad[]=[]
 readonly pad=new Mapper()
 readonly gyro:Gyro
 constructor(private c:Controls,private notice:(text:string)=>void,private repaint:()=>void){
  this.gyro=new Gyro(notice)
  try{
   const data=JSON.parse(localStorage.getItem('perilune.controllers')||'{}')
   this.enabled=data.enabled===true;this.tactile=data.rumble!==false
   this.pad.configure(data.profile==='stick'?'stick':'pad')
   if(Number.isFinite(data.dead))this.pad.dead=clamp(data.dead,.02,.4)
   for(const axis of axes){
    const value=data.mapping?.[axis]
    if(value&&Number.isSafeInteger(value.slot)&&value.slot>=-1&&value.slot<32&&Math.abs(value.sign)===1)this.pad.mapping[axis]=value
   }
  }catch{}
  window.addEventListener('blur',()=>this.rest())
  window.addEventListener('gamepaddisconnected',()=>{this.rest();this.dirty=true})
  window.addEventListener('gamepadconnected',()=>{this.dirty=true})
  document.addEventListener('visibilitychange',()=>{
   if(document.hidden){this.rest();this.gyro.recenter()}
  })
 }
 private persist(){
  try{
   const p=this.pad
   localStorage.setItem('perilune.controllers',JSON.stringify({enabled:this.enabled,profile:p.profile,mapping:p.mapping,dead:p.dead,rumble:this.tactile}))
  }catch{}
 }
 rest(restoreThrottle=true){
  this.pad.reset()
  if(!restoreThrottle)this.previousThrottle=undefined
  this.releaseThrust()
 }
 private releaseThrust(){
  const f=this.c.f
  if(this.owned===f.s&&this.previousThrottle!=null&&!f.ap&&!f.jump&&!f.plunge)f.setThrottle(this.previousThrottle)
  this.previousThrottle=this.owned=undefined
 }
 private scan(){
  try{return Array.from(navigator.getGamepads?.()??[]).filter((p):p is Gamepad=>!!p&&p.connected)}catch{return []}
 }
 private get padActive(){return this.list.find(p=>p.index===this.lastPad)??this.list[0]}
 private allowed(){
  const c=this.c
  return this.enabled&&!c.panels.open&&!c.hud.map&&!c.exp.exclusive&&!c.computer.access.shown&&!c.events.shown&&!c.eva.active&&!c.galaxy.shown&&
   !c.heighliner.shown&&!c.imperium.shown&&!c.spacetime.shown&&
   !document.hidden&&document.hasFocus()&&!c.f.jump&&!c.f.s.destroyed
 }
 private vibrate(pad:Gamepad){
  const actuator=pad.vibrationActuator
  const {s,d}=this.c.f,t=performance.now()
  if(!this.tactile||!actuator||t<this.rumbleAt||this.c.f.paused)return
  const age=novaAge(this.c.f)
  const shock=age>2&&age<27&&!s.deep?novaShockAt(age,s.relative(this.c.f.e,'jupiter').length()):0
  const load=Math.max(shock,clamp((s.load-1.6)/7+.42*s.burn+.22*clamp(d.pressure/100000)))
  if(load<.05)return
  this.rumbleAt=t+135
  try{
   void actuator.playEffect('dual-rumble',{duration:136,strongMagnitude:load*.37,weakMagnitude:load*.59}).catch(()=>{})
  }catch{}
 }
 tick(){
  const c=this.c,now=performance.now()
  const show=c.exp.panel.open&&!!document.querySelector('#ex-hardware')
  if(!this.enabled&&!show)return
  // Staging and crew transfers can replace the craft within one flight.
  // Wait for neutral before accepting input on the new vehicle.
  if(this.bound!==c.f.s){this.rest();this.bound=c.f.s}
  this.list=this.scan()
  const pad=this.padActive
  if(this.dirty||(pad?.id||'')!==this.name){
   this.dirty=false;this.name=pad?.id||''
   if(show)this.repaint()
  }
  if(show&&now>=this.lastUpdate){
   this.lastUpdate=now+100
   const read=document.querySelector<HTMLElement>('#ex-axes')
   if(read&&pad)read.textContent=Array.from(pad.axes).map((x,n)=>'A'+n+' '+fmt(x,2)).join('    ')+'    '+pad.buttons.flatMap((b,n)=>b.pressed?['B'+n]:[]).join(' ')
   const gyro=document.querySelector('#ex-gyro')
   if(gyro)gyro.textContent=this.gyro.received?'Receiving motion data':this.gyro.enabled?'Waiting for sensor…':'Motion camera off'
  }
  if(!pad||!this.allowed()){this.rest();return}
  const actions=this.pad.use(pad)
  if(actions.includes('cut')||actions.includes('abort'))this.previousThrottle=this.owned=undefined
  for(const key of actions)c.action(key)
  this.vibrate(pad)
 }
 // Mix analog and manual controls before the same physical RCS step.
 apply(dt:number){
  const {f,keys,hud}=this.c,p=this.pad
  if(!this.allowed()||!p.armed||this.bound!==f.s){this.releaseThrust();return}
  if(p.look.x||p.look.y)hud.view.rig.drag(p.look.x*dt*290,p.look.y*dt*290)
  if(f.paused||f.s.destroyed){this.releaseThrust();return}
  f.axes.add(p.axes).clampScalar(-1,1)
  f.translation.add(p.travel).clampScalar(-1,1)
  if(keys.has('Space')){this.previousThrottle=this.owned=undefined;return}
  if(p.throttle!=null){
   if(p.throttle>0){
    if(this.previousThrottle===undefined||this.owned!==f.s){
     this.owned=f.s;this.previousThrottle=f.ap?0:f.s.throttle
    }
    f.setThrottle(p.throttle)
   }else this.releaseThrust()
  }
 }
 act(key:string){
  const [a,opt]=key.split('/')
  if(a==='gamepad'){this.rest();this.enabled=!this.enabled;this.dirty=true}
  else if(a==='haptics')this.tactile=!this.tactile
  else if(a==='pad-reset'){this.pad.configure(this.pad.profile)}
  else if(a==='gyro'){void this.gyro.toggle().then(()=>{this.repaint();if(this.gyro.enabled)this.notice('Center the phone, then choose Look ahead.')})}
  else if(a==='center-gyro'){this.gyro.recenter();this.notice('Motion reference centered.')}
  else if(a==='invert'){
   const k=axes[Number(opt)]
   if(k)this.pad.mapping[k].sign*=-1
   this.rest()
  }else return false
  this.persist();this.repaint();return true
 }
 change(el:HTMLInputElement|HTMLSelectElement){
  const key=el.dataset.pad
  if(!key)return
  const value=el.value
  this.rest()
  if(key==='device'){this.lastPad=parseInt(value);this.dirty=true}
  else if(key==='profile')this.pad.configure(value==='stick'?'stick':'pad')
  else if(key==='deadzone')this.pad.dead=clamp(+value/100,.02,.40)
  else if(key.startsWith('axis')){
   const axis=axes[+key.substring(4)]
   if(axis)this.pad.mapping[axis].slot=clamp(Math.round(+value),-1,31)
  }
  this.persist();this.repaint()
 }
 markup(){
  const select=(key:string,label:string,opts:[string,string][],value:string,after='')=>
   '<label class="ex-handle"><span>'+esc(label)+'</span><select data-pad="'+key+'">'+opts.map(([id,item])=>'<option value="'+esc(id)+'"'+(value===id?' selected':'')+'>'+esc(item)+'</option>').join('')+'</select>'+after+'</label>'
  const p=this.pad,pad=this.padActive,stick=p.profile==='stick'
  const formats=select('profile','Control layout',[['pad','Gamepad'],['stick','Joystick / HOTAS']],p.profile)
  const devices=this.list.length?select('device','Device',this.list.map(b=>[String(b.index),b.id]),String(pad.index)):'<p class="ex-caption">Connect a controller, then press any button on it. Some devices expose only a subset of controls.</p>'
  const slots=Array.from({length:Math.max(pad?.axes.length??0,6)+1},(_,n)=>[String(n-1),n?'Axis '+(n-1):'Unassigned'] as [string,string])
  const bindings=axes.map((axis,n)=>{
   const b=p.mapping[axis]
   return '<div class="ex-bind">'+select('axis'+n,axisTitle[n],slots,String(b.slot))+
    '<button data-ex="invert/'+n+'" title="Reverse '+axisTitle[n]+'" aria-label="Reverse '+axisTitle[n]+'" aria-pressed="'+(b.sign<0)+'">'+icon('FlipVertical2',16)+'</button></div>'
  }).join('')
  const headset=this.c.exp.headset.supported
  return '<div id="ex-hardware">'+group('Immersive view')+
   '<div class="ex-two">'+stack(row('headset','Headset','WebXR cockpit',headset?'Enter your paired headset.':'Requires a connected immersive VR device in a WebXR browser.',undefined,!headset),
    row('stereo','Eye','Split-screen viewer','Dual cockpit views. Turn on the motion camera or drag to look.'))+
   '<aside class="ex-aside"><strong>Headset controls</strong><p>Use the left stick for pitch and yaw. Roll with the right stick. Squeeze the right trigger for thrust. Left grip pauses and right grip recenters. Leave with the headset’s exit control.</p></aside></div>'+
   group('Flight controls','Optional hardware')+
   '<div class="ex-two"><section>'+stack(row('gyro','Move','Motion camera',this.gyro.available?'Look around by turning your phone.':'Requires a motion sensor in a secure browser.',this.gyro.enabled,!this.gyro.available),
   this.gyro.enabled?row('center-gyro','Focus','Look ahead','Set the current orientation as forward.'):'',
   row('gamepad','Gamepad2','External controller','Fly with analog controls and a separate throttle.',this.enabled))+
   '<p class="ex-caption" id="ex-gyro"></p></section>'+
   '<section>'+stack(formats,devices)+
   (this.enabled?'<p class="ex-caption">Return the stick to center and throttle to idle before flight. Disconnecting releases thrust.</p>':'<p class="ex-caption">USB or Bluetooth via the browser’s Gamepad API. Mappings are saved on this device.</p>')+'</section></div>'+
   (this.enabled?'<div class="ex-two"><section>'+group('Bindings','Invert with arrows')+stack(bindings)+
   '<div class="ex-actions">'+button('pad-reset','Restore layout','RotateCcw')+'</div></section><section>'+group('Input monitor')+stack(
    '<output id="ex-axes">Waiting for controller</output>',
    '<label class="ex-fader">Dead zone<input type="range" min="2" max="40" value="'+Math.round(p.dead*100)+'" data-pad="deadzone"><output>'+Math.round(p.dead*100)+'%</output></label>',
    row('haptics','Activity','Haptic feedback','Thrust and acceleration on compatible pads.',this.tactile))+
    '<p class="ex-caption">'+(stick?'B0 full thrust, B1 cutoff, B2 hold, B3 camera, B4 gear, B5 pause, B6 cancel course, B7 recenter. Set throttle to Unassigned for trigger only.':
    'Left stick steers, right stick looks. Bumpers roll. Right trigger controls thrust. D-pad translates. Left trigger and right-stick press translate fore and aft. A holds attitude, B cuts thrust, X toggles gear and Y changes camera. Start pauses, Select cancels guidance.')+'</p></section></div>':'')+'</div>'
 }
}
