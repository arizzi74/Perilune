import {hasDedicatedDrive} from '../../sim/vehicles'
import {driveName} from '../../sim/drive'
import {beaconTrain,echoTrain,radioFrame} from './radio'
import {type Controls} from '../../ui/controls'
import {icon as i,type Icon,$,dist} from '../../ui/icons'
import {findGalaxy,isContact,deepName,deepPreset,type DeepState} from './model'
import {alignPassage,contactProgress,entryGuide,outboundLimit,signal} from './encounter'
import {startDeep} from './flight'
import {sightOptions} from './markup'

const key=(id:string,label:string,icon:Icon,detail=label)=>'<button data-deck="'+id+'" title="'+detail+'" aria-label="'+detail+'">'+i(icon,16)+(label?'<span>'+label+'</span>':'')+'</button>'

// Radio receiver sonification. Emit short, frequency-swept chirps tied to
// received pulses only. Muting the cockpit also silences this receiver.
function radio(c:Controls,echo:boolean){
 const {ctx,master,enabled}=c.sound
 if(!ctx||ctx.state!=='running'||!master||!enabled||c.computer.active)return
 const {spacing,length}=echo?echoTrain:beaconTrain
 for(let n=0;n<3;n++){
  const source=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime+n*spacing
  source.frequency.setValueAtTime(echo?582+n*47:928,t)
  source.frequency.exponentialRampToValueAtTime(echo?1354+n*109:642,t+length)
  gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(echo?.077:.056,t+.018)
  gain.gain.exponentialRampToValueAtTime(.0001,t+length)
  source.connect(gain);gain.connect(master)
  source.start(t);source.stop(t+length+.01)
 }
}
export class DeepDeck{
 private box=document.createElement('section')
 private previous=''
 private identity?:DeepState
 private sent?:number
 private received?:number
 private lastPass=false
 constructor(private c:Controls){
  const box=this.box
  box.id='deep-deck';box.hidden=true
  box.setAttribute('aria-label','Intergalactic flight controls')
  $('#hud').append(box)
  box.addEventListener('click',e=>{
   const ctrl=(e.target as Element).closest<HTMLButtonElement>('[data-deck]')
   if(!ctrl)return
   this.c.sound.tick()
   this.act(ctrl.dataset.deck!)
  })
  box.addEventListener('change',e=>{
   const el=e.target as HTMLSelectElement
   if(el.tagName==='SELECT')this.look(el.value)
  })
 }
 look(id:string){
  const c=this.c,f=c.f,d=f.s.deep
  if(!d||f.jump)return 'Use the intergalactic atlas to reach open space first.'
  if(id==='choir'&&isContact(d.id))d.look='choir'
  else{
   const g=findGalaxy(id)
   if(!g)return 'Select a galaxy in the intergalactic atlas.'
   d.look=g.id
  }
  c.prepareOverlay(false)
  c.hud.view.rig.change('target')
  return f.note('Telescope · '+deepName(id))
 }
 private act(k:string){
  const c=this.c,f=c.f,rig=c.hud.view.rig,d=f.s.deep
  if(!d||f.jump||f.s.destroyed)return
  if(k==='drive')c.action('craft')
  if(k==='chart')c.action('beyond')
  if(k==='scope')rig.change(rig.mode==='target'?'chase':'target')
  if(k==='signal')signal(f)
  if(k==='passage'||k==='align'){
   alignPassage(f,k==='passage')
   if(f.jump||d.approach)rig.change('chase')
  }
  if(k==='gain'){
   const levels=[.6,1,1.6,2.4,4,6]
   d.gain=levels.find(n=>n>d.gain)??levels[0]
   f.note('Telescope exposure · '+d.gain+'×')
  }
  if(k==='board'&&d.passed&&entryGuide(d).z<=-outboundLimit){
   const arrival=deepPreset('resonator')!
   c.release();f.reset('earth','lyra');startDeep(f,arrival)
   f.s.deep!.answer=f.time-16
   f.note('Lyra · Magnetic nozzle online','good')
   rig.change('chase')
  }
 }
 tick(){
  const c=this.c,{f,hud}=c,d=f.s.deep,rig=hud.view.rig
  const hidden=!d||!!(f.jump||f.s.destroyed||hud.map||hud.clean||hud.showData||c.panels.open||c.exp.exclusive||c.eva.active||c.galaxy.shown||c.events.shown)
  if(this.box.hidden!==hidden)this.box.hidden=hidden
  if(!d){this.identity=undefined;return}
  if(f.jump)return
  const alien=isContact(d.id)
  if(this.identity!==d){
   this.previous='';this.identity=d
   this.received=d.answer!=null&&f.time>d.answer?d.answer:undefined
   this.sent=d.pulse!=null&&f.time-d.pulse>.05?d.pulse:undefined
   this.lastPass=false
  }
  const action=contactProgress(d,f.time)
  if(alien&&d.pulse!==this.sent){this.sent=d.pulse;radio(c,false)}
  if(alien&&action>0&&this.received!==d.answer){
   this.received=d.answer;radio(c,true)
   c.exp.journal.add('The Choir returned our three pulses. The city is opening a passage.','discovery')
  }
  const guide=alien?entryGuide(d):undefined
  const passed=!!d.passed&&guide&&guide.z<=-outboundLimit
  if(passed&&!this.lastPass){
   c.exp.journal.add('Crossed the Choir Gate. A Lyra vessel has joined our flight.','discovery')
   this.lastPass=true
  }
  if(hidden)return
  const main=alien?(passed?'welcome':d.approach?'during':d.answer==null?'send':action===0?'echo':action<1?'opening':'fly'):'sky'
  const scope=rig.mode==='target'
  const drive=!scope&&hasDedicatedDrive(f.s.vehicle)?driveName(f.s.vehicle,f.s.fieldLevel):''
  const id=[main,d.id,d.look,d.gain,scope,drive].join('/')
  if(id!==this.previous){
   this.previous=id
   const tag=main==='welcome'?'An invitation':main==='during'?'Passing the core':main==='send'?'Unidentified signal':main==='echo'?'Transmitting':main==='opening'?'Reply received':main==='fly'?'Passage open':''
   const indication=main==='send'?'A pattern repeats in threes.':main==='echo'?'Waiting for the city…':main==='opening'?'They returned our signal.':
    main==='fly'?'Follow the illuminated channel.':main==='welcome'?'The Choir offers you a vessel.':''
   const controls=main==='send'?key('signal','Send beacon','Radio'):
    main==='fly'?key('passage','Fly through','Waypoints','Align and fly through on autopilot')+key('align','Manual','Crosshair','Align at the entrance for manual flight'):
    main==='welcome'?key('board','Board Lyra · new flight','Rocket'):''
   this.box.innerHTML=
    '<div class="dd-bar">'+key('chart','Beyond','Waypoints','Intergalactic atlas')+
    key('scope',scope?'Ship':'Telescope',scope?'Rocket':'Telescope')+
    (drive?key('drive',drive==='Alcubierre'?'Bubble':drive,'Rocket','Choose propulsion'):'')+
    (scope?key('gain',d.gain+'×','Sun','Change exposure'):'')+'</div>'+
    (scope?'<select aria-label="Point telescope">'+(alien?'<option value="choir">Choir Gate</option>':'')+sightOptions+'</select>':'')+
    (alien&&!scope?'<div class="dd-signal"><div><em><b></b><b></b><b></b></em><strong>'+tag+'</strong></div>'+
     '<small>'+indication+'</small><div class="dd-buttons">'+controls+'</div></div>':'')
   const select=this.box.querySelector('select')
   if(select)select.value=d.look
  }
  if(!alien||scope)return
  const meter=this.box.querySelector('em')!
  const pulse=radioFrame(d,f.time)
  const code=pulse?(pulse.echo?'rx':'tx')+pulse.index:''
  if(meter.dataset.pulse!==code)meter.dataset.pulse=code
  const readout=this.box.querySelector('small')
  if(readout&&main==='during'&&guide){
   const text=guide.z>0?'To gate plane · '+dist(guide.z):'Clearing city · '+dist(Math.max(0,outboundLimit+guide.z))
   if(readout.textContent!==text)readout.textContent=text
  }
  if(readout&&main==='opening'){
   const text='They answered · '+Math.round(action*100)+'%'
   if(readout.textContent!==text)readout.textContent=text
  }
 }
}
