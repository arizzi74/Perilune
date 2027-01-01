import {Beyond} from './deep'
import {deepName} from './deep/model'
import {Spectrometer} from './spectra'
import {Assist} from './assist'
import {BurnPlanner} from './burn'
import {LaunchDesk} from './ascent'
import type {Controls} from '../ui/controls'
import {icon as i,$,esc,fmt} from '../ui/icons'
import {availableDestination} from '../sim/catalog'
import {ensureGalaxyBody,type GalaxyVisit} from './galaxy'
import {galaxyAddress} from './galaxy/ids'
import {startVista} from './galaxy/vistas'
import {alarm,survival,incidents,configure,emergency,setService} from './survival'
import {Journal} from './journal'
import {maxFlightFile} from './flight-file'
import {placeSite,placeSurface,fieldKey} from './sites'
import {GravityDesk,localClocks} from './gravity'
import {Headset} from './equipment/headset'
import {Equipment} from './equipment'
import {Studio} from './director/studio'
import {StationOps} from './fleet'
import {Score,cues} from './score'
import {Tracker} from './missions/tracker'
import {continuePassage,planFor} from './missions/plans'
import {OdysseyPanel} from '../odyssey/panel'
import {odysseyFor} from '../odyssey/catalog'
import {stageEuropa} from '../odyssey/europa'
import {stageMoon,stageSwarm} from '../odyssey/stage'
import {journeyFor,stageJourney} from './journey'
import {journeyList,filterJourneys} from './journey-list'
import {binaryId} from './briefing'
import {board,signpost} from './missions/board'
import {exportCard} from './missions/insignia'
import {tabs,home,crew,surfaces,lab,director,logbook,type Section} from './cards'

export class Expedition{
 readonly panel=document.createElement('dialog')
 private readonly odyssey:OdysseyPanel
 readonly journal:Journal
 readonly gravity:GravityDesk
 readonly beyond:Beyond
 readonly assist:Assist
 readonly burns:BurnPlanner
 readonly launch:LaunchDesk
 readonly headset:Headset
 readonly equipment:Equipment
 readonly studio:Studio
 readonly stations:StationOps
 readonly score:Score
 readonly missions:Tracker
 readonly spectra=new Spectrometer()
 private tab:Section|'missions'|'spectra'|'journeys'='home'
 private planId?:string
 private badge=''
 private filter='all'
 private timer=0
 private warning=''
 private prompt=''
 get exclusive(){return this.beyond?.shown||this.panel.open||this.studio.active||this.stations.opened||this.headset.active||this.headset.starting||this.gravity.active||this.assist.active||this.burns.active||this.launch.active}
 constructor(public controls:Controls){
  const c=controls,p=this.panel
  this.odyssey=new OdysseyPanel(c)
  this.beyond=new Beyond(c)
  this.equipment=new Equipment(c,text=>{if(p.open)this.say(text);else c.hud.toast(text)},()=>{if(p.open&&this.tab==='director')this.paint(true)})
  this.gravity=new GravityDesk(c)
  this.assist=new Assist(c)
  this.burns=new BurnPlanner(c)
  this.launch=new LaunchDesk(c)
  this.headset=new Headset(c,()=>{if(p.open&&this.tab==='director')this.paint(true)},text=>{if(p.open)this.say(text);else c.hud.toast(text)})
  c.hud.view.lookSensor=(cam,dt)=>this.equipment.gyro.frame(cam,dt)
  this.studio=new Studio(c)
  this.stations=new StationOps(c)
  this.missions=new Tracker(c.f,(text,record)=>{
   if(record)this.journal.add(text,'flight')
   if(!c.hud.clean)c.hud.toast(text,record?'good':'info')
   if(this.panel.open&&this.tab==='missions')this.paint(true)
  })
  this.journal=new Journal(c.f,this.missions);this.score=new Score(c.sound)
  const notify=c.f.event
  c.f.event=note=>{
   notify?.(note)
   c.sound.notify(note.text)
   if(note.text.startsWith('Surveyed '))this.journal.add(note.text,'science')
   else if(/^(Docked at |Delivered |Installed )/.test(note.text))this.journal.add(note.text,'flight')
  }
  p.id='expedition';p.setAttribute('aria-label','Expedition')
  p.innerHTML='<header><div class="ex-brand"><img src="'+import.meta.env.BASE_URL+'mark.svg" alt=""><b>Perilune</b><span>Expedition</span></div>'+
   '<div class="ex-tools"><div id="ex-here"></div><button id="ex-song" data-ex="music" title="Toggle soundtrack" aria-label="Toggle soundtrack">'+i('Music2',18)+'</button>'+
   '<button id="ex-mic" data-ex="mic" aria-label="Stop voice mode" title="Stop voice mode" hidden>'+i('MicOff',19)+'</button>'+
   '<button class="ex-close" title="Back to flight" aria-label="Back to flight" data-ex="close">'+i('X',21)+'</button></div></header>'+
   '<nav aria-label="Expedition sections">'+tabs.map(([a,name,title])=>'<button data-ex="tab/'+a+'">'+i(name,18)+'<span>'+title+'</span></button>').join('')+'</nav>'+
   '<main tabindex="-1"><div id="ex-content"></div></main><output id="ex-alert" role="status" hidden></output>'
  document.body.append(p)
  p.addEventListener('cancel',e=>{e.preventDefault();this.close()})
  p.addEventListener('keydown',e=>{
   if(!p.open||e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement)return
   if(['Digit1','Escape'].includes(e.code)){e.preventDefault();e.stopPropagation();this.close()}
  })
  p.addEventListener('click',e=>{
   const b=(e.target as Element).closest<HTMLButtonElement>('[data-ex]')
   if(!b||b.disabled)return
   c.sound.tick()
   this.choose(b.dataset.ex!)
  })
  p.addEventListener('submit',e=>{
   e.preventDefault()
   if((e.target as Element).id==='ex-find-trip'){
    p.querySelector<HTMLButtonElement>('#ex-trip-results button')?.focus()
    return
   }
   if((e.target as Element).id==='ex-entry'){
    const entry=$<HTMLInputElement>('#ex-entry input')
    if(this.journal.add(entry.value)){
     this.filter='all';this.paint(true)
     this.say('Note added to the journal')
     $<HTMLInputElement>('#ex-entry input').focus()
    }
   }
  })
  p.addEventListener('change',e=>{
   const el=e.target as HTMLInputElement
   if(el.id==='ex-flight-file')void this.receiveFile(el)
   else if(el.id==='ex-selene-audio'){
    const file=el.files?.[0]
    el.value=''
    if(file)void this.changeSeleneMusic(file)
   }else this.equipment.change(el)
  })
  p.addEventListener('input',e=>{
   const el=e.target as HTMLInputElement
   if(el.form?.id==='ex-find-trip')filterJourneys(p,el.value)
   if(el.dataset.pad==='deadzone')el.nextElementSibling!.textContent=el.value+'%'
   if(el.id==='ex-volume'){
    const n=el.valueAsNumber
    this.score.volume(n/100);$('.ex-fader output').textContent=n+'%'
    if(!this.score.enabled)this.score.toggle(true)
    this.refresh()
   }
  })
 }
 private async changeSeleneMusic(file:File|null){
  try{
   await this.score.setSelene(file)
   this.paint(true)
   this.say(file?'Selene music saved on this device. Follow flight is on.':'Default Selene music restored.')
  }catch(error){
   this.say(error instanceof Error&&error.message.startsWith('Choose ')?error.message:'Unable to save this cue. Try an MP3 and allow browser storage.')
  }
 }
 private async receiveFile(input:HTMLInputElement){
  const file=input.files?.[0]
  if(!file)return
  input.value=''
  const raw=file.size<=maxFlightFile?await file.text().catch(()=>''):''
  if(!this.panel.open||this.tab!=='journal'||!input.isConnected)return
  window.clearTimeout(this.timer)
  $('#ex-alert').hidden=true
  this.prompt=''
  if(!this.journal.offer(raw)){
   this.paint(true)
   this.say('Choose a valid Perilune flight file, up to 128 KB.')
   return
  }
  this.paint()
  this.panel.querySelector<HTMLButtonElement>('[data-ex="cancel-file"]')?.focus({preventScroll:true})
 }
 private download(name:string,data:string){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([data],{type:'application/json'}))
  link.download=name
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),10000)
 }
 found(visit:GalaxyVisit){this.journal.found(visit)}
 private refresh(){
  const {f,computer}=this.controls
  const s=this.score
  $('#ex-mic').hidden=!computer.active
  $('#ex-here').textContent=f.s.spec.name+'  /  '+(f.s.deep?deepName(f.s.deep.id):f.d.b.name)
  $('#ex-song').setAttribute('aria-pressed',String(s.enabled))
  const play=this.panel.querySelector('#ex-playing')
  if(play){
   const detail=s.error?'The audio file could not be played. Trying again.':!s.enabled?'Music is off. Choose any track to play it.':s.now?'Playing  /  '+s.now:'Loading audio…'
   if(play.textContent!==detail)play.textContent=detail
  }
  const vol=this.panel.querySelector('[data-ex="music"].ex-row')
  if(vol)vol.setAttribute('aria-pressed',String(s.enabled))
 }
 private paint(keep=false){
  const {f}=this.controls
  const main=$('#expedition main'),content=$('#ex-content'),focus=document.activeElement as HTMLElement
  const scroll=main.scrollTop,previous=focus?.dataset?.ex
  const section=this.tab==='missions'||this.tab==='journeys'?'home':this.tab==='spectra'?'lab':this.tab
  this.spectra.close()
  for(const a of this.panel.querySelectorAll<HTMLElement>('nav button'))a.setAttribute('aria-current',a.dataset.ex==='tab/'+section?'page':'false')
  content.innerHTML=this.tab==='journeys'?journeyList():this.tab==='spectra'?this.spectra.markup():this.tab==='missions'?board(this.missions,f,this.planId):this.tab==='home'?signpost(this.missions)+home(f):this.tab==='surface'?surfaces(f,this.controls.hud.view.ground.weatherLabel):this.tab==='crew'?crew(f):this.tab==='lab'?lab(f,this.controls.hud.view.sky.stellar)+localClocks(f):
   this.tab==='director'?director(f,this.score,this.studio.tape.duration)+this.equipment.markup():logbook(this.journal,this.filter)
  if(this.tab==='spectra')this.spectra.attach(()=>this.paint(true),msg=>this.say(msg))
  if(this.tab==='journeys')filterJourneys(content)
  if(keep&&previous&&focus.matches(':focus-visible')){
   Array.from(this.panel.querySelectorAll<HTMLButtonElement>('[data-ex]')).find(el=>el.dataset.ex===previous)?.focus({preventScroll:true})
  }
  this.refresh()
  main.scrollTop=keep?scroll:0
 }
 open(tab?:string,planId?:string){
  const {controls:c,panel:p}=this
  if(c.eva.active||c.galaxy.shown||c.events.shown)return
  if(this.stations.opened)this.stations.close()
  if(!p.open){
   c.prepareOverlay(false)
   p.showModal()
   $('#expedition main').focus({preventScroll:true})
   document.body.classList.add('in-expedition')
  }
  if(!tab&&this.missions.run){tab='missions';planId=this.missions.run.plan.id}
  if(tab==='spectra')this.spectra.open(c.f.d.id,planId)
  this.tab=tab==='missions'||tab==='spectra'||tab==='journeys'?tab:tabs.find(([v])=>v===tab)?.[0]??'home'
  if(this.tab!=='journal')this.journal.pending=undefined
  this.planId=planId
  this.prompt='';$('#ex-alert').hidden=true
  this.paint()
  if(this.tab==='journeys')$('#expedition main').focus({preventScroll:true})
 }
 close(){
  if(!this.panel.open)return
  this.journal.pending=undefined
  this.spectra.close()
  this.panel.close()
  // When opened by a shortcut from flight there may be no focusable
  // opener. Chromium can leave the next key targeted at the hidden dialog.
  const active=document.activeElement
  if(active instanceof HTMLElement&&this.panel.contains(active))active.blur()
  document.body.classList.remove('in-expedition')
  this.controls.release();this.controls.hud.update(true)
 }
 private say(text:string){
  const msg=$('#ex-alert')
  window.clearTimeout(this.timer)
  msg.hidden=false;msg.textContent=text
  this.timer=window.setTimeout(()=>{msg.hidden=true;this.prompt=''},3600)
 }
 private restart(change:()=>void){
  const {controls:c}=this
  this.close();c.prepareOverlay();c.computer.reset()
  change()
  c.hud.view.rig.change('chase')
  c.displayedEnd=false;c.hud.update(true)
 }
 private flyJourney(id:string){
  const j=journeyFor(id),chapter=odysseyFor(id)
  const c=this.controls,{f,hud}=c,rig=hud.view.rig
  if(id==='moonbase'||id==='viper'){
   const links=f.liners.links
   const picker=c.panels.name==='scenario'||c.panels.name==='hangar'
   const vehicle=picker?c.panels.previewVehicle:f.s.vehicle
   const capsule=picker?c.panels.previewCapsule:!f.seleneMission||f.seleneLander
   this.restart(()=>{
    if(id==='moonbase')f.startSelene(vehicle,capsule)
    else{f.reset('earth','galactica');f.launchViper()}
    f.liners.links=links
   })
  }else if(chapter){
   const links=f.liners.links
   this.restart(()=>{
    if(chapter.id==='europa-dawn')stageEuropa(f,f.s.vehicle)
    else if(chapter.start<0)stageMoon(f,f.s.vehicle)
    else stageSwarm(f,f.s.vehicle,chapter.start)
    f.liners.links=links
   })
  }else if(j)this.restart(()=>stageJourney(f,j))
  else return
  if(j?.mode==='heighliner')rig.setLinerAngle(f,'forward')
  // The rig resets to chase on the first update of a new vehicle.
  if(j?.mode==='flyby'){rig.update(f,0);rig.change('orbit');rig.trackingApproach=true}
  if(j?.mode==='pilot')hud.toast('Level flight · Steer or choose Auto land')
  c.release();this.updateMission()
  rig.update(f,0);c.heighliner.update(true);c.imperium.update(true);hud.update(true)
  document.getElementById('space')?.focus({preventScroll:true})
 }
 private choose(id:string){
  const {controls:c,journal:j}=this,{f,computer}=c
  const [a,opt]=id.split('/')
  if(a==='close'){this.close();return}
  if(a==='clear-search'){
   const field=$<HTMLInputElement>('#ex-find-trip input')
   field.value='';filterJourneys(this.panel);field.focus();return
  }
  if(a==='jump-sites'){
   this.panel.querySelector<HTMLButtonElement>('.ex-destination')?.focus({preventScroll:true})
   this.panel.querySelector('#ex-trip-results .ex-group')?.scrollIntoView({block:'start'})
   return
  }
  if(a==='tab'){this.open(opt);return}
  if(a==='mission'){this.open('missions',opt);return}
  if(a==='spectra'){this.open('spectra');return}
  if(a==='sp'&&this.tab==='spectra'){this.spectra.action(opt,j);return}
  if(a==='sp-route'&&this.tab==='spectra'){
   const body=this.spectra.id
   if(galaxyAddress(body)&&!ensureGalaxyBody(body)){this.say('Could not locate this simulation.');return}
   if(availableDestination(body)){this.close();c.action('browse/'+body)}
   return
  }
  if(a==='begin'){
   const p=planFor(opt)
   if(!p||this.planId!==p.id)return
   this.restart(()=>this.missions.start(p))
   this.updateMission()
   return
  }
  if(a==='next-objective'){
   const step=this.missions.target
   if(!step||!step.action||this.planId!==this.missions.run?.plan.id)return
   const act=step.action
   this.close()
   if(act==='transfer'||act==='return'||act==='land'||act==='launch'){
    if(f.ap||f.jump||f.s.destroyed||f.plunge)return
    c.prepareOverlay(false)
    if(act==='transfer'){f.setTimeAuto();f.navigate('transfer','moon',100)}
    else if(act==='return'){f.setTimeAuto();f.navigate('return','earth')}
    else if(f.d.id!=='sun'){
     const body=this.planId==='carrier'?'io':binaryId
     if(f.d.id!==body){c.hud.toast('Return to the mission destination first.');return}
     f.setTimeAuto();f.navigate(act,body)
    }
   }else if(act==='liner/guide'&&this.missions.run?.plan.passage){
    c.prepareOverlay(false)
    c.release()
    if(continuePassage(f)){
     if(!c.hud.view.rig.first)c.hud.view.rig.setLinerAngle(f,'forward')
     c.heighliner.update(true)
    }else if(f.inLiner)c.hud.toast('Steer clear of the tunnel before changing the link.')
    else c.action('gate-target/caladan/arrakis')
   }else c.action(act)
   return
  }
  if(a==='stand-down'||a==='discard'){
   if(this.prompt!==id){
    this.prompt=id
    this.say(a==='stand-down'?'Tap again to stop tracking this mission. Your flight continues.':'Tap again to remove this mission record from the collection.')
    return
   }
   if(a==='stand-down')this.missions.clear()
   else this.missions.erase(opt)
   this.updateMission();this.open('missions')
   return
  }
  if(a==='dismiss'&&!this.missions.active){
   this.missions.clear();this.updateMission();this.close()
   return
  }
  if(a==='log-card'){
   const p=planFor(opt),record=this.missions.records.find(r=>r.id===opt)
   if(p&&record)void exportCard(p,record).catch(()=>this.say('Unable to save this image on this device.'))
   return
  }
  if(a==='go'){this.close();c.action(id.slice(3));return}
  if(this.equipment.act(id))return
  if(a==='headset'||a==='stereo'){
   if(f.plunge||f.s.destroyed){this.say('Start this view before entering free fall.');return}
   if(a==='headset')void this.headset.open()
   else this.headset.phone()
   return
  }
  if(a==='spin'||a==='boost'){
   const sky=c.hud.view.sky.stellar
   if(a==='spin')sky.spinning=!sky.spinning
   else sky.motion=!sky.motion
   this.paint(true)
   return
  }
  if(a==='mic'){computer.cancel();this.refresh();return}
  if(a==='copy-site'){
   const key=fieldKey(f),input=$<HTMLInputElement>('#ex-landing-link')
   if(!key||!input)return
   const link=new URL(import.meta.env.BASE_URL+'?site='+key,document.baseURI).href
   const manual=()=>{
    if(!input.isConnected||!this.panel.open)return
    input.value=link;input.hidden=false;input.focus();input.select()
    this.say('Select and copy the landing link.')
   }
   if(navigator.clipboard?.writeText)void navigator.clipboard.writeText(link).then(()=>{
    if(input.isConnected&&this.panel.open)this.say('Landing link copied.')
   },manual)
   else manual()
   return
  }
  if(a==='weather'){c.hud.view.ground.cycleWeather();this.paint(true);this.say(c.hud.view.ground.weatherLabel);return}
  if(a==='site'){this.restart(()=>placeSite(f,opt,opt==='moonbase'?f.s.vehicle:'pl01'));return}
  if(a==='board'){
   this.restart(()=>f.reset('moon','galactica'));c.action('eva');return
  }
  if(a==='return'){
   const body=j.rows.find(row=>row.id===+opt)?.body
   if(!body)return
   const galaxy=galaxyAddress(body)
   if(body==='sun'){this.close();c.action('map');return}
   if(galaxy&&!ensureGalaxyBody(body)){this.say('This system cannot be located.');return}
   if(availableDestination(body)){this.close();c.action('browse/'+body)}
   return
  }
  if(a==='restore'||a==='erase'||a==='forget'){
   if(this.prompt!==id){
    this.prompt=id
    this.say(a==='restore'?'Tap again to replace this flight with the saved position.':'Tap again to delete this record.')
    return
   }
   this.prompt=''
   if(a==='erase')j.remove(+opt)
   if(a==='forget')j.forgetSave(+opt)
   if(a==='restore'){
    if(j.load(+opt)){this.restart(()=>{});c.hud.toast('Checkpoint restored · Paused');return}
    this.say('The saved flight is incompatible with this version.');return
   }
   this.say('Record removed')
  }
  if(a==='save'){
   if(!j.save()){this.say('End autopilot and cut thrust before saving.');return}
   this.say(j.persistent?'Checkpoint saved on this device.':'Saved for this session only.')
  }
  if(a==='filter')this.filter=opt
  if(a==='pick-file'){$<HTMLInputElement>('#ex-flight-file').click();return}
  if(a==='cancel-file'){j.pending=undefined;this.paint(true);return}
  if(a==='file'){
   const file=j.file(+opt)
   if(file)this.download(file.name,file.data)
   else this.say('This checkpoint cannot be saved as a flight file.')
   return
  }
  if(a==='open-file'){
   if(!j.load('file')){this.say('This flight is incompatible with this version.');return}
   this.restart(()=>{});c.hud.toast('Flight opened · Paused');return
  }
  if(a==='export'){
   this.download('Perilune-journal.json',JSON.stringify(j.rows,null,2));return
  }
  if(a==='survival'){
   const enabled=!survival(f)
   configure(f.s,enabled)
   if(enabled){
    const paused=f.paused;f.setRate(1);f.paused=paused
    this.say('Crew systems active for this vehicle.')
   }else this.say('Crew systems on standby. Supplies retained.')
   this.paint();return
  }
  if(a==='service')setService(f,opt)
  if(a==='incident'){
   const incident=incidents.find(x=>x.id===opt)
   if(!incident||!emergency(f,incident.id)){this.say('This drill is unavailable.');return}
   this.paint();this.say(incident.help);return
  }
  if(a==='restore-selene'){void this.changeSeleneMusic(null);return}
  if(a==='music')this.score.toggle()
  if(a==='cue'){
   if(!this.score.enabled)this.score.toggle(true)
   this.score.select(cues[+opt-1])
  }
  this.paint(true)
 }
 private updateMission(){
  const {missions:m,controls:c,gravity}=this
  const {eva}=c
  if(m.run){
   const probe=gravity.active&&gravity.type==='probe'&&gravity.target==='cygnus'
   m.tick({deck:eva.mode==='deck',outside:eva.outside&&!eva.surface,feet:eva.surface,cabin:!eva.active,
    probe,signalLost:probe&&gravity.outOfRange,rift:eva.surface?eva.transport?.riftSamples:undefined,viewedWorks:eva.viewedWorks})
  }
  const r=m.run,key=r?[r.plan.id,r.status,r.data.stamps.length].join('.'):''
  if(this.badge===key)return
  this.badge=key
  const el=$('#view-switch [data-action="expedition"]')
  if(r){
   el.dataset.progress=m.active?(r.data.stamps.length+1)+'/'+r.plan.steps.length:r.status==='complete'?'✓':'!'
   el.title=r.plan.title+' · '+(m.target?.title??r.status)
   el.setAttribute('aria-description',el.title)
  }else{
   delete el.dataset.progress
   el.title='Expedition (1)'
   el.removeAttribute('aria-description')
  }
 }
 tick(dt:number){
  const c=this.controls,{f,computer,eva}=c
  this.odyssey.update(this.exclusive||c.galaxy.shown||c.events.shown||c.spacetime.shown||c.imperium.shown||c.hud.view.hangar.open)
  if(this.launch.active){this.launch.frame(dt);return}
  computer.copilot?.tick()
  if(this.beyond.shown){this.beyond.frame(dt);this.score.tick(f,true,false,computer.active,document.hidden);return}
  this.beyond.deck.tick()
  this.equipment.tick()
  this.burns.tick()
  this.stations.tick()
  this.updateMission()
  this.score.tick(f,c.galaxy.shown||c.events.shown,eva.active,computer.active,document.hidden)
  const h=survival(f),warning=h?alarm(h):''
  this.journal.tick(!eva.active?'':eva.outside?(eva.surface?'Surface traverse':'Spacewalk'):eva.mode==='deck'?'On the bridge':'Inside the ship',warning)
  if(this.panel.open)this.refresh()
  if(this.studio.active)this.studio.frame(dt)
  else if(this.headset.active)this.headset.frame(dt)
  else if(this.gravity.active)this.gravity.frame(dt)
  else if(this.assist.active)this.assist.frame(dt)
  const status=$('#habitat'),hide=!h||!!(f.plunge||f.jump||f.s.destroyed||f.ap||c.hud.clean||c.hud.map)
  if(status.hidden!==hide)status.hidden=hide
  if(!hide&&h){
   const label=warning||'O₂ '+fmt(100*h.oxygen/h.supply)+'%   ·   Power '+fmt(100*h.battery/h.capacity)+'%'
   if(status.querySelector('span')!.textContent!==label)status.querySelector('span')!.textContent=label
   status.classList.toggle('low',!!warning)
  }
  this.warning=warning
 }
 action(key:string){
  const [a,opt]=key.split('/'),{f}=this.controls
  if(a==='expedition'){this.open(opt);return true}
  if(a==='journey'){this.flyJourney(opt);return true}
  if(a==='odyssey'){this.odyssey.action(opt);return true}
  if(a==='mission'){this.open('missions',opt);return true}
  if(a==='spectra'){this.open('spectra',opt);return true}
  if(a==='burn'){
   if(f.jump||f.plunge||f.tesseract||f.s.destroyed){this.controls.hud.toast('Return to orbital flight before planning a burn.');return true}
   this.burns.open(opt==='lower'||opt==='tilt'||opt==='entry'?opt:'raise')
   return true
  }
  if(a==='vista'){
   if(!startVista(this.controls,opt))this.controls.hud.toast('This galaxy view is unavailable.')
   return true
  }
  if(this.panel.open)this.close()
  if(a==='beyond'){this.beyond.open(opt);return true}
  if(a==='ascent'){this.launch.open(opt);return true}
  if(a==='assist'){this.assist.open(opt);return true}
  if(a==='gravity'||a==='downlink'){this.gravity.open(a==='gravity'?'kerr':'probe',opt);return true}
  if(a==='studio'||a==='replay'){
   this.studio.open(a==='replay');return true
  }
  if(this.stations.action(key))return true
  if(a==='reset'&&f.surfacePoint){
   const {id,lat,lon,epoch}=f.surfacePoint
   this.restart(()=>placeSurface(f,id,lat,lon,f.s.vehicle,epoch));return true
  }
  return false
 }
}
