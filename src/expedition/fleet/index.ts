import {setRatePreservingPause} from './time'
import type {Controls} from '../../ui/controls'
import {icon,fmt,esc,type Icon} from '../../ui/icons'
import {B} from '../../sim/world'
import {vehicles,vehicleIds} from '../../sim/vehicles'
import {RAD} from '../../sim/math'
import {damage} from '../survival'
import {lunarConsole,lunarTools,lunarState} from './lunar-console'
import {rescueConsole,rescueTools} from './rescue-console'
import {beginRescue,dockRescue,endRescue,boardRescue} from './rescue'
import {abortPhasing,boardApollo,jumpToApollo,launchEagle,phaseToApollo,releaseEagle,startSortie} from './sortie'
import {stations,stationIds,isStation,stationVehicle,relativePort,setAssist,startStation,stationJob,endApproach,type StationId,type StationJob} from './orbit'
import {PortHud} from './port-hud'
import './stations.css'

const book=(id:StationId)=>id==='iss'?
 '<a target="_blank" rel="noopener" href="https://www.nasa.gov/international-space-station/space-station-facts-and-figures/">NASA · Station facts</a>':
 id==='gateway'?'<a target="_blank" rel="noopener" href="https://ntrs.nasa.gov/citations/20240008729">NASA · Gateway orbit</a>':''
const metre=(x:number)=>fmt(x,Math.abs(x)<10?2:1)+' m'
function button(action:string,label:string,i:Icon,primary=false,disabled=false){
 return '<button data-station="'+action+'" class="'+(primary?'st-main':'st-secondary')+'" '+(disabled?'disabled':'')+'>'+icon(i,16)+label+'</button>'
}
function briefing(shuttle:boolean){
 return '<details class="st-help"><summary>Manual docking &amp; simulation limits</summary>'+
  '<p>Center the cyan dot with small pulses. Counter each pulse to stop drifting. Match the white cross within 32 cm, align within 6° and close at less than 0.25 m/s. A safe contact engages the latch automatically.</p>'+
  (shuttle?'<p>The orbiter docks through the top of its bay. Use I to approach and K to back away. Use U and O for vertical motion.</p>':
  '<p>Press U to approach and O to back away. I and K move up and down. J and L translate left and right. On touch, steer with the RCS stick and tap the arrows to move along the ship’s axis.</p>')+
  '<p>Camera looks along your docking adapter. Aim the center mark at the circle around the target port. Match the guide speed and brake if the cue turns amber. Follow the pitch, yaw and roll cues to align the adapter. On touch, select Use stick to rotate and Use RCS to translate. Choose Exterior to return to the outside view.</p>'+
  '<p>Approach assist consumes maneuvering propellant. Any manual input takes over. A training interlock stops unsafe approaches at the docking plane.</p>'+
  '<p>The stations follow representative trajectories with fixed port attitudes. Gateway starts near lunar periapsis on an approximate ellipse. Ports, cargo, repairs, refueling and assembly are fictional training operations.</p></details>'
}
export class StationOps{
 readonly dialog=document.createElement('dialog')
 private hud=document.createElement('aside')
 private scope=new PortHud()
 private next=0
 private state=''
 private message=''
 private originalMode?:boolean
 private tab:'select'|'active'|'lunar'|'rescue'='select'
 constructor(private controls:Controls){
  const {dialog:p,hud:h}=this
  p.id='station-console';p.setAttribute('aria-label','Orbital stations')
  h.id='station-strip';h.hidden=true;h.setAttribute('aria-label','Docking controls')
  document.body.append(p);document.querySelector('#hud')!.append(h)
  const click=(e:MouseEvent)=>{
   const el=(e.target as Element).closest<HTMLButtonElement>('[data-station]')
   if(!el||el.disabled)return
   e.stopPropagation()
   this.controls.sound.tick()
   this.choose(el.dataset.station!)
  }
  p.addEventListener('click',click);h.addEventListener('click',click)
  p.addEventListener('cancel',e=>{e.preventDefault();this.close()})
  p.addEventListener('keydown',e=>{if(e.code==='Escape'){e.preventDefault();e.stopPropagation();this.close()}})
 }
 get opened(){return this.dialog.open}
 close(){
  if(!this.opened)return
  this.dialog.close()
  this.controls.release()
  this.controls.hud.update(true)
  this.next=0
 }
 private open(tab?:'active'|'select'|'lunar'|'rescue'){
  const c=this.controls
  if(c.eva.active||c.galaxy.shown)return
  this.tab=tab??(c.f.s.station&&!c.f.s.destroyed?'active':'select')
  this.message=''
  if(!this.opened){
   c.prepareOverlay(false)
   this.paint()
   this.dialog.showModal()
  }else this.paint()
 }
 private paint(){
  const p=this.dialog,{s}=this.controls.f,t=s.station
  const wasFocused=document.activeElement as HTMLElement
  const previous=wasFocused?.dataset.station
  const content=this.tab==='rescue'?rescueConsole(this.controls.f,button):this.tab==='lunar'?lunarConsole(this.controls.f,button):this.tab==='active'&&t?this.activePage():this.selectPage()
  const scroll=p.scrollTop
  p.innerHTML='<header><div><small>Mission control</small><h2>'+(this.tab==='rescue'?'Crew rescue':this.tab==='lunar'?'Lunar sortie':'Orbital stations')+'</h2></div>'+
   '<button data-station="close" aria-label="Back to flight" autofocus>'+icon('X',19)+'</button></header>'+
   (this.message?'<output role="status">'+esc(this.message)+'</output>':'')+content
  if(previous)p.querySelector<HTMLButtonElement>('[data-station="'+previous+'"]:enabled')?.focus({preventScroll:true})
  p.scrollTop=scroll
 }
 private selectPage(){
  const f=this.controls.f,t=f.s.station,v=stationVehicle(f.s.vehicle)
  const cards=stationIds.map(id=>{
   const d=stations[id]
   return '<article><div class="st-art" style="background-image:url('+import.meta.env.BASE_URL+'vehicles/station-'+id+'.webp)"><span>'+B[d.world].name+'</span></div>'+
    '<div class="st-info"><small>'+d.orbit+'</small><h3>'+d.name+'</h3><p>'+d.detail+'</p>'+
    button('start/'+id,'Approach '+d.short,'ArrowUpRight',true)+'</div></article>'
  }).join('')
  return '<div class="st-select"><label>Approach vehicle<select aria-label="Approach vehicle">'+
   vehicleIds.filter(id=>stationVehicle(id)===id).map(id=>'<option value="'+id+'" '+(id===v?'selected':'')+'>'+vehicles[id].name+'</option>').join('')+
   '</select></label>'+(t&&!f.s.destroyed?button('active','Current approach','Crosshair'):'')+'</div>'+
   '<p class="st-intro">Starting an approach replaces your flight. Use the maneuvering jets or engage approach assist.</p>'+
   '<section class="st-cards">'+cards+'</section>'+
   '<footer>'+button('lunar','Lunar sortie','Rocket')+button('rescue','Rescue','Shield')+book('iss')+book('gateway')+'</footer>'+briefing(false)
 }
 private activePage(){
  const f=this.controls.f,{s}=f,t=s.station!,d=stations[t.id],r=relativePort(s,t)
  const available=Math.max(0,Math.min(t.supply,s.spec.propellant-s.prop))
  const task=(action:StationJob,title:string,note:string,i:Icon,done=false,disabled=false)=>
   '<button class="st-task" data-station="'+action+'" '+(disabled||done?'disabled':'')+'>'+
   icon(i,22)+'<span><b>'+title+'</b><span>'+note+'</span></span>'+icon(done?'Check':'ChevronRight',16)+'</button>'
  const actions=t.docked&&t.id==='csm'?'<p class="st-intro">The docking latches are secure. Move the crew back to the command module and jettison Eagle.</p><div class="st-row">'+button('close','View docking','Eye')+button('crew','Board Apollo','LogOut',true)+'</div>':t.docked?
   '<section class="st-tasks">'+
   task('deliver','Unload cargo',t.cargo?fmt(t.cargo)+' kg of station parts':'Cargo delivered','Layers',!t.cargo)+
   task('repair','Repair station',t.repaired?'System restored':t.cargo?'Unload the parts first':d.part,'Wrench',t.repaired,!!t.cargo)+
   task('assemble','Install module',t.assembled?'Module online':t.repaired?d.module:'Restore station power first','Satellite',t.assembled,!t.repaired)+
   task('fuel','Refuel',available?fmt(available)+' kg available':!t.supply?'Station supply exhausted':'Tanks full','Flame',!available)+
   task('service','Service vehicle',damage(f).length?damage(f).length+' systems damaged':'Inspect hull and replenish stores','Shield')+
   '</section><div class="st-row">'+button('close','View station','Eye')+button('undock','Undock','ArrowUpRight',true)+'</div>':
   '<section class="st-telemetry"><div><small>Range</small><b>'+metre(r.range)+'</b></div><div><small>Closing</small><b>'+fmt(r.closing,2)+' m/s</b></div>'+
   '<div><small>Offset</small><b>'+metre(r.offset)+'</b></div><div><small>Angle</small><b>'+fmt(r.angle/RAD,1)+'°</b></div></section>'+
   '<p class="st-intro">Center the dot before contact. Hold alignment within 32 cm and 6°, with relative speed below 0.25 m/s.</p>'+
   '<div class="st-row">'+button('camera',this.controls.hud.view.rig.portScope?'Exterior':'Port camera','Camera')+button('manual','Manual RCS','Move')+button('assist',t.assist?'Stop assist':'Approach assist','Crosshair',true)+'</div>'
  return '<section class="st-deck"><div class="st-art" style="background-image:url('+import.meta.env.BASE_URL+'vehicles/'+(t.id==='csm'?'apollo':'station-'+t.id)+'.webp)"></div>'+
   '<div><small>'+B[d.world].name+' · '+(t.docked?'Docked':t.assist?'Approach assist':'Manual docking')+'</small><h3>'+d.name+'</h3><p>'+s.spec.name+' · '+fmt(s.prop*100/s.spec.propellant,1)+'% propellant</p></div></section>'+
   actions+'<footer>'+(!t.docked?button('end-approach','End approach','X'):'')+button('select','All stations','Orbit')+book(t.id)+'</footer>'+briefing(s.vehicle==='shuttle')
 }
 private start(id:StationId){
  const c=this.controls
  const select=this.dialog.querySelector('select')
  const vehicle=vehicleIds.find(v=>v===select?.value)
  this.close()
  c.prepareOverlay();c.computer.reset()
  startStation(c.f,id,vehicle)
  c.hud.view.rig.change('chase')
  c.displayedEnd=false
  this.originalMode??=c.hud.translationMode
  if(!c.hud.translationMode)c.action('translate')
  c.hud.update(true)
  this.state='';this.tick()
 }
 private choose(key:string){
  const [a,opt]=key.split('/'),c=this.controls,f=c.f,t=f.s.station
  if(a==='close')return this.close()
  if(a==='select'||a==='active'||a==='lunar'||a==='rescue')return this.open(a)
  if(a.startsWith('rescue-')){
   this.close();c.release()
   switch(a){
    case 'rescue-call':beginRescue(f);c.hud.view.rig.change('chase');break
    case 'rescue-dock':dockRescue(f);break
    case 'rescue-board':boardRescue(f);break
    case 'rescue-stop':endRescue(f);break
    case 'rescue-eva':c.action('spacewalk');return
   }
   this.state='';this.tick();c.hud.update(true)
   return
  }
  if(a==='start'&&isStation(opt))return this.start(opt)
  if(a==='resume'){c.release();f.paused=false;this.next=0;this.tick();return}
  if(a==='lunar-start'||f.s.sortie&&['release','land','walk','stage','phase','cancel-phase','jump','crew'].includes(a)){
   this.close();c.release()
   switch(a){
    case 'lunar-start':c.prepareOverlay();c.computer.reset();startSortie(f);c.displayedEnd=false;c.hud.view.rig.change('chase');break
    case 'release':releaseEagle(f);break
    case 'land':f.navigate('land','moon');break
    case 'walk':c.action('eva');return
    case 'stage':launchEagle(f);break
    case 'phase':phaseToApollo(f);break
    case 'cancel-phase':abortPhasing(f);break
    case 'jump':jumpToApollo(f);break
    case 'crew':boardApollo(f);break
   }
   this.state='';this.tick();c.hud.update(true)
   return
  }
  if(!t)return
  if(a==='camera'&&!t.docked){
   const rig=c.hud.view.rig,on=!rig.portScope
   this.close()
   rig.change('chase')
   rig.portScope=on
   this.next=0;this.tick();c.hud.update(true)
   return
  }
  if(a==='end-approach'){
   this.close();endApproach(f);this.tick();c.hud.update(true)
   return
  }
  if(a==='assist'||a==='manual'){
   this.close()
   const manual=a==='manual'
   if(manual&&!c.hud.translationMode)c.action('translate')
   if(manual||t.assist){setAssist(f,false);setRatePreservingPause(f,1)}
   else setAssist(f,true)
  }else if(a==='speed'){
   setRatePreservingPause(f,f.rate>=5?1:5)
  }else{
   this.message=stationJob(f,a as StationJob)
   if(a==='undock'||a==='assemble')this.close()
   else this.paint()
  }
  this.next=0;this.tick()
  c.hud.update(true)
 }
 action(key:string){
  const [a,opt]=key.split('/'),f=this.controls.f
  if(a==='stations'){this.open();return true}
  if(a==='rescue'){this.open('rescue');return true}
  if(a==='lunar-sortie'){this.open('lunar');return true}
  if(a==='lunar-start'){this.choose(a);return true}
  if(a==='station-start'&&isStation(opt)){this.start(opt);return true}
  if(this.opened){this.close();if(a==='escape')return true}
  if(a==='cut'&&f.s.station?.assist){setAssist(f,false);setRatePreservingPause(f,1)}
  if(a==='cut'&&f.s.sortie?.transfer){abortPhasing(f);return true}
  if(a==='reset'&&f.s.sortie){this.choose('lunar-start');return true}
  if(a==='reset'&&f.s.station){this.start(f.s.station.id);return true}
  return false
 }
 tick(){
  const c=this.controls,h=this.hud,{s}=c.f,t=s.station,rig=c.hud.view.rig
  const lunar=!!s.sortie&&s.primary==='moon'&&s.sortie.phase!=='complete'&&!c.f.ap&&!c.f.jump
  const hidden=!t&&!lunar&&!s.rescue||!!(s.destroyed||c.eva.active||c.hud.clean||c.hud.map||c.panels.open||c.exp?.exclusive||c.events.shown||c.galaxy.shown||c.hud.view.rig.weather||c.hud.showData)
  if(rig.portScope&&(!t||t.docked||c.f.jump||s.destroyed))rig.change('chase')
  this.scope.update(c.f,rig,hidden,c.hud.translationMode)
  if(h.hidden!==hidden)h.hidden=hidden
  if(!t&&this.originalMode!==undefined){
   const restore=this.originalMode
   this.originalMode=undefined
   if(restore!==c.hud.translationMode&&!c.hud.dockingMode&&!c.panels.open)c.action('translate')
  }
  if(hidden)return
  if(!t){
   const f=c.f,rescue=!!s.rescue,state=(rescue?'rescue/'+s.rescue!.status:'lunar/'+lunarState(f))+'/'+f.paused
   const tools=()=>rescue?rescueTools(f,button):lunarTools(f,button)
   if(this.state!==state){
    this.state=state;this.next=0
    const item=tools()
    h.classList.add('latched');h.classList.remove('st-assist')
    h.innerHTML='<button data-station="'+(rescue?'rescue':'lunar')+'" class="st-guide" aria-label="'+(rescue?'Crew rescue':'Lunar sortie')+' controls">'+
     '<span class="st-scope">'+icon(rescue?'Shield':'Orbit',21)+'</span><span class="st-readings"><b>'+item.title+'</b><span></span></span></button>'+
     '<div class="st-tools">'+(f.paused?button('resume','Resume','Play',true):item.buttons)+'</div>'
   }
   if(performance.now()>=this.next){
    h.querySelector<HTMLElement>('.st-readings span')!.textContent=tools().hint
    this.next=performance.now()+250
   }
   return
  }
  if(t.id==='csm'&&this.originalMode===undefined){
   this.originalMode=c.hud.translationMode
   if(!c.hud.translationMode)c.action('translate')
  }
  const f=c.f,d=stations[t.id],state=[t.id,t.docked,t.assist,f.paused,f.rate,rig.portScope].join()
  if(state!==this.state){
   this.state=state;this.next=0
   h.classList.toggle('latched',t.docked)
   const status=t.docked?'Docked':t.assist?'Assist':'Manual'
   const tools=f.paused?button('resume','Resume','Play',true):
    t.docked&&t.id==='csm'?button('crew','Board Apollo','LogOut',true):
    t.docked?button('active','Services','Wrench',true)+button('undock','Undock','ArrowUpRight'):
    button('assist',t.assist?'Stop assist':'Dock assist',t.assist?'X':'Crosshair',!t.assist)+
    (t.assist?button('speed',f.rate===5?'1×':'5×','Timer'):'')+button('camera',rig.portScope?'Exterior':'Camera','Camera')
   h.classList.toggle('st-assist',t.assist&&!t.docked)
   h.innerHTML='<button data-station="active" class="st-guide" aria-label="'+d.short+' station controls">'+
    '<span class="st-scope">'+(t.docked?icon('Check',20):'<i></i>')+'</span><span class="st-readings"><b>'+d.short+' · '+status+'</b><span></span></span></button><div class="st-tools">'+tools+'</div>'
  }
  if(performance.now()<this.next)return
  this.next=performance.now()+63
  const data=h.querySelector<HTMLElement>('.st-readings span')!
  if(t.docked){
   data.textContent=t.id==='csm'?'Crew transfer':t.assembled?'Assembly complete':t.cargo?'Cargo · '+t.cargo+' kg':!t.repaired?'Repair available':'Ready to assemble'
  }else{
   const r=relativePort(s,t),dot=h.querySelector<HTMLElement>('i')!
   const gain=Math.min(18,16/Math.max(.01,r.offset))
   dot.style.transform='translate('+(-r.error.x*gain)+'px,'+(r.error.y*gain)+'px)'
   dot.classList.toggle('aligned',r.offset<.32&&r.angle<6*RAD)
   data.textContent=metre(r.range)+' · '+fmt(Math.abs(r.closing)<.005?0:r.closing,2)+' m/s'
   data.classList.toggle('st-fast',r.gap<2&&r.speed>.25)
  }
 }
}
