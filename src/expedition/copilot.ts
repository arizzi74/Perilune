import {isScenicPass,passNames} from './optics/routes'
import {polarTarget,poles,footprintIds} from './optics/polar'
import {type Id,B,isHole,isFrontier,regionOf} from '../sim/world'
import type {Controls} from '../ui/controls'
import {icon} from '../ui/icons'
import {explorationModes,burnPreview,starbaseLighting} from '../shared/exploration.mjs'
import {decodeBeyond} from '../shared/beyond.mjs'
import {binaryId,binaryReport,Predictions,localReport} from './briefing'

const sections=['expedition','lab','crew','surface','director','journal']
const worlds=['habitable','twoSuns','binary','galaxy']
const events=['eclipse','occultation','supernova','kilonova','comet','flyby','meteors','flare','cme','collision','disruption','paths','orion','crab','eagleCloud','belt','rosetta','eventCalendar']
const routes:Record<string,string>={eagleCloud:'eagle',rosetta:'67p',eventCalendar:'calendar'}
const titles:Record<string,string>={
 eventCalendar:'the seven-day forecast',eagleCloud:'the Pillars of Creation',rosetta:'a comet flyby',
 cme:'a coronal mass ejection',flyby:'the Apophis encounter',disruption:'tidal disruption',paths:'flight paths',belt:'the asteroid belt'
}
export class Copilot{
 readonly prediction:Predictions
 private stop=document.createElement('button')
 private notice=document.createElement('div')
 private noticeTimer=0
 constructor(private c:Controls){
  this.prediction=new Predictions(c.f)
  this.stop.id='expedition-stop'
  this.stop.type='button';this.stop.title='Stop voice mode (V)'
  this.stop.innerHTML=icon('MicOff',17)+'<span>Stop voice</span>'
  this.stop.setAttribute('aria-label','Stop voice mode')
  this.stop.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();c.computer.cancel();this.stop.remove()})
  this.notice.id='expedition-notice'
  this.notice.setAttribute('aria-atomic','true')
  // Capture before local shortcuts (e.g. the EVA visor), even while a view
  // is changing or has its own stop button. Only flight controls start voice.
  window.addEventListener('keydown',e=>{
   if(e.code!=='KeyV'||e.repeat||e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return
   if(!c.computer.active)return
   const field=e.target
   if(field instanceof HTMLTextAreaElement||field instanceof HTMLElement&&field.isContentEditable)return
   if(field instanceof HTMLInputElement&&['text','search','email','url','tel','password'].includes(field.type))return
   e.preventDefault();e.stopImmediatePropagation();c.computer.cancel();this.stop.remove()
  },true)
 }
 private get host(){return document.querySelector('dialog[open]')??document.body}
 clearVoiceNotice(){
  clearTimeout(this.noticeTimer);this.noticeTimer=0
  this.notice.remove()
 }
 // The normal flight toast is inert behind a modal and hidden during EVA.
 // Keep warnings readable and announced without stealing the pilot's focus.
 voiceNotice(text:string,kind:string){
  this.clearVoiceNotice()
  if(!this.busy)return false
  const el=this.notice
  el.setAttribute('role',kind==='warn'?'alert':'status')
  this.host.append(el)
  el.textContent=text
  this.noticeTimer=window.setTimeout(()=>this.clearVoiceNotice(),kind==='warn'?5400:2850)
  return true
 }
 // A modal browser dialog is in the top layer; controls elsewhere on the
 // page become inert. Keep a working microphone stop there on every repaint.
 tick(){
  const {c}=this
  const on=c.computer.active
  if(this.noticeTimer&&this.notice.parentNode!==this.host)this.host.append(this.notice)
  if(!on||!this.busy||c.exp.panel.open){if(this.stop.isConnected)this.stop.remove();return}
  const host=this.host
  if(this.stop.parentNode!==host)host.append(this.stop)
 }
 get busy(){
  const {exp,galaxy,events,eva}=this.c
  return exp.exclusive||galaxy.shown||events.shown||eva.active
 }
 prepare(action:string,mode?:string|null){
  if(action==='explore'&&(mode==='nextEvent'||mode==='nextEclipse'||mode==='eclipseHere'))return this.prediction.prepare()
 }
 private back(){
  const {exp,events,galaxy,eva}=this.c
  if(eva.outside)return false
  if(eva.active)eva.close()
  if(galaxy.shown)galaxy.close()
  if(exp.beyond.shown)exp.beyond.close()
  if(events.shown)events.close()
  if(exp.stations.opened)exp.stations.close()
  if(exp.gravity.active)exp.gravity.close()
  if(exp.assist.active)exp.assist.close()
  if(exp.burns.active)exp.burns.close()
  if(exp.launch?.active)exp.launch.close()
  if(exp.panel.open)exp.close()
  this.tick()
  return !this.busy
 }
 run(mode:string|null|undefined,target:Id|null|undefined,detail:string){
  const c=this.c,{f,exp}=c,j=exp.journal
  if(!mode||!explorationModes.includes(mode))return 'No matching instrument.'
  if(mode==='missionStatus'||mode==='suggestion'&&exp.missions.active)return exp.missions.status()
  if(mode==='writeNote'){
   if(!j.add(detail.slice(0,480)))return 'Say “Journal note” followed by your observation.'
   return j.persistent?'Note added to the journal on this device.':'Note added for this session only.'
  }
  if(mode==='checkpoint'){
   if(c.eva.active||!j.save())return 'Return to the flight deck, end autopilot and cut thrust before saving.'
   return j.persistent?'Checkpoint saved to your local journal.':'Checkpoint available for this session only.'
  }
  if(mode==='nextEvent'||mode==='nextEclipse'||mode==='eclipseHere'){
   const here=mode==='eclipseHere'||mode==='nextEclipse'&&!!this.prediction.next(true,true)
   return this.prediction.read(mode!=='nextEvent',here)
  }
  if(mode==='musicOn'||mode==='musicOff'){
   exp.score.toggle(mode==='musicOn')
   return exp.score.enabled?'Soundtrack on. Music will soften when you speak.':'Soundtrack off.'
  }
  const report=localReport(f,j,mode)
  if(report)return report
  const beyond=mode==='beyond'?decodeBeyond(detail):undefined
  if(mode==='beyond'&&!beyond)return 'No matching intergalactic route.'
  if(beyond?.id==='atlas'&&exp.beyond.shown)return 'The intergalactic atlas is open.'
  if(!this.back())return 'Return to the airlock and finish this activity before switching views.'
  if(mode==='returnView'){
   if(c.hud.view.rig.weather)c.hud.view.rig.change('chase')
   c.action('flight-silent');return 'Back at the flight controls.'
  }
  if(f.jump||f.plunge||f.tesseract)return 'Finish this flight sequence before changing instruments.'
  if(beyond){
   if(beyond.id==='atlas'){
    c.action('beyond')
    return exp.beyond.shown?'The intergalactic atlas is open.':'The intergalactic atlas is unavailable during this activity.'
   }
   return exp.beyond.command(beyond.id,beyond.side,beyond.factor)
  }
  const lighting=starbaseLighting(mode)
  if(lighting){
   c.action('ascent/'+lighting)
   return exp.launch?.active?'Starbase launch preview open. Use the on-screen controls to start the countdown.':'The Starbase launch preview is unavailable during this activity.'
  }
  if(mode==='burnPlanner'){
   const trial=burnPreview(detail||'')
   exp.burns.open(trial??'raise')
   return trial?'Burn preview ready for review. Check the estimated path and click Start maneuver to engage.':
    'Burn planner open. Adjust the velocity and time. The engines stay off until you start the maneuver.'
  }
  if(mode==='giantAurora'||mode==='southernAurora'||mode==='footprint'){
   const id=mode==='footprint'?'jupiter':target
   if(!id||!polarTarget(id)||regionOf(f.d.id)!=='sol')return 'The giant planet cameras are available in the Solar System.'
   const rig=c.hud.view.rig
   if(rig.polar?.id!==id)c.action('giant-aurora/'+id)
   if(rig.polar?.id!==id)return 'Cut thrust and disengage autopilot to open a weather camera.'
   const camera=rig.polar
   if(mode!=='footprint')camera.south=mode==='southernAurora'
   camera.selection=mode==='footprint'?footprintIds.findIndex(m=>m===target):-1
   rig.change('weather')
   c.hud.update(true)
   if(camera.selection>=0&&target)return 'Tracking the magnetic footprint of '+B[target].name+' in the simulated ultraviolet aurora on Jupiter.'
   return 'Showing '+B[id].name+' in false color. The simulated aurora is in the '+(poles[id].band==='UV'?'ultraviolet.':'infrared.')+(id==='jupiter'?' Tap Moons to locate the four magnetic footprints.':'')
  }
  if(mode==='spectra'){
   exp.open('spectra')
   return 'Transmission spectrometer open. These are simulated atmospheres. Band matches alone cannot establish life.'
  }
  if(mode==='missions'){
   exp.open('missions',exp.missions.run?.plan.id)
   return exp.missions.run?exp.missions.status():'Guided missions are open. Choose a flight plan to review the objectives.'
  }
  if(sections.includes(mode)){
   exp.open(mode==='expedition'?'home':mode)
   return mode==='journal'?'Your expedition journal is open.':'Opening '+mode+'.'
  }
  if(worlds.includes(mode)){
   c.action('galaxy/'+(mode==='twoSuns'?binaryId:mode==='galaxy'?'all':mode))
   return mode==='twoSuns'?binaryReport():mode==='habitable'?'Showing generated temperate candidates. Their climates are hypothetical.':'The Milky Way survey is open. Choose a world to see its orbit.'
  }
  if(mode==='localSky'){
   c.action('events/here')
   return 'Forecasting eclipses and occultations from your current position.'
  }
  if(events.includes(mode)){
   c.action('events/'+(routes[mode]||mode))
   return 'Opening '+(titles[mode]||mode)+'. Your flight is on hold.'
  }
  if(mode==='probe'||mode==='kerr'){
   const dest=target&&isHole(target)?target:isHole(f.d.id)?f.d.id:isFrontier(f.d.id)?'gargantua':'cygnus'
   c.action((mode==='probe'?'downlink/':'gravity/')+dest)
   return (mode==='probe'?'The test probe is falling toward ':'Tracing light around ')+B[dest].name+'. Your ship remains in place.'
  }
  if(mode==='bridge'||mode==='airlock'){
   if(mode==='bridge'&&f.s.vehicle!=='galactica'){
    c.action('preview-vehicle/galactica')
    return 'Start a flight aboard Galactica to visit the bridge.'
   }
   c.action(mode==='airlock'?'spacewalk':'eva')
   return c.eva.active?(mode==='airlock'?'Airlock ready. Check your oxygen and tether before leaving.':'On the bridge. Use the doors to reach the hangar.'):'Cut thrust and guidance in a safe orbit or at a landing site first.'
  }
  if(mode==='stationOps'){c.action('stations');return 'Station operations on screen.'}
  if(mode==='ringPass'){
   c.action('ring-pass')
   return c.hud.map?'Saturn’s A ring is selected. Review the hazard warning before jumping.':'The ring approach needs a stable orbit.'
  }
  if(isScenicPass(mode)){
   if(f.s.onGround)return 'Launch into orbit before preparing a pass over Earth.'
   if(f.s.destroyed||f.s.rescue||f.s.station?.docked)return 'Release the craft into free flight before planning an Earth flyover.'
   c.action('earth-pass/'+mode)
   return c.hud.map&&c.map.choosing?
    passNames[mode]+' over Earth. Check your destination and press Jump when ready.':'The flyover needs clearance above the atmosphere.'
  }
  if(mode==='assist'){c.action('assist');return 'Opening the Jupiter gravity assist planner. Review the unpowered encounter before starting.'}
  return 'That tool is unavailable during the current flight.'
 }
}
