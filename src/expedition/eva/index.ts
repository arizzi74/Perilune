import {lunarAge,lunarFace} from '../../odyssey/state'
import {lunarFocusOffset} from '../../odyssey/lunar-site'
import {transmit,atMonolith} from '../../odyssey/contact'
import type * as T from 'three'
import {setRatePreservingPause} from '../fleet/time'
import type {Hud} from '../../ui/hud'
import type {Sound} from '../../ui/sound'
import {dist,elapsed} from '../../ui/icons'
import type {Flight} from '../../sim/flight'
import type {Attitude,Craft} from '../../sim/ship'
import {isDuneVehicle} from '../../sim/vehicles'
import {shipExclusion} from '../../sim/imperial-hulls'
import {clamp,Q,RAD,v,V} from '../../sim/math'
import {alarm,damage,repair,survival} from '../survival'
import {boardRescue,rescueHatch,companionOffset,seats} from '../fleet/rescue'
import {SurfaceVehicle} from '../surface/vehicle'
import {Airlock} from './airlock'
import {Waypoint} from './waypoint'
import {EvaControls,type Entry} from './controls'
import {Equipment} from './equipment'
import {tablePosition} from './plot'
import {Interior} from './interior'
import {berth,deckAt,eyeHeight,hatch,jetReserve,Look,oxygenSeconds,Suit,Walk,type Deck,type EvaMode} from './motion'
import {evaShipRadius} from './variant-hulls'

const titles:Record<Deck,string>={bridge:'Observation bridge',corridor:'Service corridor',hangar:'Flight hangar',airlock:'Airlock 03'}
const zenith=v(0,1),origin=v()
type Previous={ship:Craft,restoreView:()=>void,time:number,rate:number,auto:boolean,attitude:Attitude}
type Destination={id:string,label:string,point:V,reach:number}
const docks=['bridge','corridor','hangar','airlock'] as const
const turnAround=new Q().setFromAxisAngle(zenith,Math.PI)

export class Eva{
 mode:EvaMode='flight'
 readonly position=v()
 readonly look=new Look()
 readonly walk=new Walk()
 readonly suit=new Suit()
 readonly lock=new Airlock()
 transport?:SurfaceVehicle
 private f:Flight
 private ui?:EvaControls
 private room?:Interior
 private gear?:Equipment
 private previous?:Previous
 private centre=v()
 private rotation=new Q()
 private staging=v()
 private stagingView=new Q()
 private localEye=v()
 private yawTo?:V
 private task=''
 private goal='home'
 private readonly pin=new Waypoint()
 private guided=false
 private stalled=0
 private light=true
 private msg=''
 private until=0
 private boarding=false
 private uiDelay=0
 private damped=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
 private seen=new Set<string>()
 private get carrier(){return this.f.s.vehicle==='galactica'}
 private get ground(){return this.hud.view.ground}
 get active(){return this.mode!=='flight'}
 releaseInputs(){if(this.active)this.ui?.reset()}
 get outside(){return this.mode==='space'||this.mode==='surface'}
 get surface(){return this.mode==='surface'}
 get viewedWorks(){return this.surface&&this.ground.survey?.underground&&this.seen.has('lookout')}
 get oxygen(){return this.suit.oxygen/oxygenSeconds}
 get interior(){return !this.outside&&this.lock.outer===0}
 constructor(private hud:Hud,private sound:Sound,private action:(a:string)=>void,private cutReplay?:()=>void){this.f=hud.f}

 open(airlock=false){
  if(this.active)return
  const {f}=this,{s}=f,{view}=this.hud
  if(s.destroyed||f.plunge||f.jump||f.lap)return this.hud.toast('Enter from a stable orbit or a landing site.')
  if(f.port?.hunt)return this.hud.toast('Sandworm approaching · Lift off now','warn')
  if(f.port?.lift?.moving)return this.hud.toast('Wait for the lift to stop before opening the airlock.')
  if(s.rescue&&s.rescue.status!=='standby')return this.hud.toast('Rescue craft at the hatch · Use the docking controls.')
  if(f.ap||s.sortie?.transfer||s.station?.assist||s.throttle||s.burn>.001)return this.hud.toast('Cut thrust and disengage guidance before leaving the seat.')
  if(!s.onGround&&(f.d.alt<f.d.b.atmos||f.d.height<Math.max(150,s.spec.length)))return this.hud.toast('Land or climb above the atmosphere before going outside.')
  this.previous={ship:s,restoreView:view.rig.savePose(f),time:f.time,rate:f.rate,auto:f.autoTime,attitude:s.control}
  f.axes.setScalar(0);f.translation.setScalar(0);setRatePreservingPause(f,1)
  view.rig.change('chase')
  this.room??=new Interior(view.scene.environment)
  if(!this.gear){
   this.gear=new Equipment(this.room.m)
   view.scene.add(this.gear.group)
  }
  if(this.carrier)this.room.assemble(view.ship,view.maps)
  this.ui??=new EvaControls(key=>this.command(key),(dx,dy)=>{
   if(this.f.paused||!dx&&!dy)return
   this.yawTo=undefined
   this.look.set(this.look.yaw-dx*.0058,this.look.pitch-dy*.0053)
  })
  this.mode=this.carrier&&!airlock?'deck':'airlock'
  this.walk.reset(this.mode==='deck'?'bridge':'airlock')
  this.look.set(this.mode==='deck'?0:Math.PI,this.mode==='deck'?.016:-.045)
  this.lock.reset()
  this.goal='home';this.guided=false;this.task='';this.stalled=0
  this.uiDelay=0;this.boarding=false;this.msg='';this.yawTo=undefined
  this.light=true;this.seen.clear()
  this.ui.open()
  this.prepareOutside()
  this.paint()
 }
 close(transfer=false){
  if(!this.active)return
  const prev=this.previous,f=this.f,view=this.hud.view
  if(this.outside&&prev?.ship===f.s&&!f.s.destroyed&&!transfer)f.note('EVA complete · Assisted return to '+f.s.spec.name)
  if(this.transport?.active)this.transport.exit(this.suit.p)
  if(this.gear)this.gear.group.visible=false
  this.ground.observer=undefined
  this.ground.endSurvey()
  this.mode='flight';this.ui?.close()
  this.sound.fadeCabin()
  if(prev&&prev.time!==f.time)this.cutReplay?.()
  if(prev&&prev.ship===f.s&&!f.s.destroyed){
   f.s.control=prev.attitude
   const cabin=survival(f)
   if(prev.auto)f.setTimeAuto()
   else setRatePreservingPause(f,cabin&&(cabin.danger>0||alarm(cabin))?1:prev.rate)
   prev.restoreView()
  }else view.rig.change('chase')
  this.previous=undefined
  this.hud.update(true)
 }
 private prepareOutside(){
  const {s,d}=this.f
  const terrain=s.onGround?this.ground:undefined
  const selene=this.f.seleneLander&&s.vehicle==='pl01'
  const anchor=hatch(s.vehicle,selene)
  if(terrain){
   terrain.update(this.f)
   this.transport??=new SurfaceVehicle(terrain,this.f)
   this.centre.copy(terrain.group.position).negate().applyQuaternion(terrain.group.quaternion.clone().invert())
   const offset=selene||s.vehicle==='viper'?evaShipRadius(s.vehicle,selene)+1.4:
    isDuneVehicle(s.vehicle)?shipExclusion(s.vehicle)+1.4:s.vehicle==='starship'?12.5:8.55
   anchor.copy(this.centre);anchor.x+=offset*(terrain.survey?.liftSide??1)
   const eye=d.water&&!terrain.survey?1.21:eyeHeight
   anchor.y=terrain.surfaceHeight(anchor.x,anchor.z)+eye
   this.staging.copy(anchor);this.staging.z-=1.75
   terrain.resolveWalker(this.staging,.38)
   this.staging.y=terrain.surfaceHeight(this.staging.x,this.staging.z)+eye
   this.stagingView.identity()
   if(terrain.survey?.port.id==='arrakis'&&terrain.survey.specimen.z<this.staging.z)
    this.stagingView.setFromAxisAngle(zenith,-terrain.survey.liftSide*.28)
  }else{
   const aim=new Look()
   this.staging.copy(anchor)
   if(this.carrier){
    this.staging.add(v(4.5,5.25,8))
    aim.set(.94,-.273)
   }else if(selene||s.vehicle==='viper'||isDuneVehicle(s.vehicle)||s.vehicle==='aurora'||s.vehicle==='lyra'||s.vehicle==='asterion'||s.vehicle==='enterprise'){
    this.staging.add(v(4.7,4.35,7.15))
    aim.toward(anchor.clone().sub(this.staging))
   }else{
    this.staging.add(s.vehicle==='starship'?v(7.5,6.6,10.5):v(4.7,4.35,7.15))
    aim.toward(v(0,0,s.vehicle==='starship'?-6.5:-.2).sub(this.staging))
   }
   if(s.rescue)aim.toward(rescueHatch(s).sub(this.staging))
   this.stagingView.copy(aim.q)
  }
  this.suit.reset(anchor,this.staging,s.vehicle,s.onGround,selene)
  this.gear!.setup(s.vehicle,this.suit,terrain,this.centre,!!s.descent,selene)
 }
 private notify(text:string,seconds=3.1){
  this.msg=text;this.until=this.f.clock+seconds;this.uiDelay=0
 }
 private halt(){
  this.walk.destination=undefined;this.guided=false
  this.suit.reel=false;this.yawTo=undefined;this.stalled=0
 }
 private route(id:string){
  this.halt()
  if(!this.outside){
   if(id==='table'&&this.carrier&&deckAt(this.walk.p.z)==='bridge'){
    this.yawTo=tablePosition.clone().sub(this.walk.p);return
   }
   const deck=docks.find(k=>k===id)
   if(!deck||!this.carrier||this.lock.busy)return
   if(this.lock.open){this.lock.returnInside();return}
   this.walk.destination=deck;return
  }
  if(this.task)return
  if(id==='recover'){this.ui!.menu('rescue');return}
  if(id==='mark'&&this.surface&&this.ground.traverse){
   this.pin.save(this.ground.traverse,this.suit.p)
   this.notify('Position marked · Find it in Destinations')
   return
  }
  this.goal=id
  if(this.transport?.crewed)this.notify(this.destination().label+' · Follow the marker')
  else this.focus()
 }
 private project(p:V){
  if(!this.surface||!this.ground.travelling)return p
  return this.ground.traverse!.fromLanding(p).setY(this.suit.p.y)
 }
 private get homeDistance(){return this.suit.p.distanceTo(this.project(this.suit.anchor))}
 private get landmarks(){return [...this.ground.sites,...this.ground.survey?.crossings??[]]}
 private get trail(){
  const g=this.ground
  if(this.surface&&g.traverse)return this.pin.location(g.traverse,this.suit.p,(x,z)=>g.surfaceHeight(x,z))
 }
 private destination():Destination{
  if(this.goal!=='home'){
   if(this.goal==='rescue'&&this.f.s.rescue?.status==='standby')
    return {id:this.goal,label:'Rescue hatch',point:rescueHatch(this.f.s),reach:2.67}
   const station=this.gear?.station(this.goal)
   if(station&&damage(this.f).some(d=>d.system===this.goal))
    return {id:this.goal,label:station.label,point:this.project(station.point),reach:2.9}
   if(this.surface){
    if(this.goal==='trail'){
     const point=this.trail
     if(point)return {id:'trail',label:'My marker',point,reach:3.3}
    }
    const site=this.landmarks.find(s=>s.id===this.goal)
    if(site)return {id:site.id,label:site.label,point:this.project(v(site.x,site.y+1,site.z)),reach:site.radius+2.9}
   }
   this.goal='home'
  }
  return {id:'home',label:this.surface?'Boarding lift':'Airlock',point:this.project(this.suit.anchor),reach:this.surface?3.15:3.75}
 }
 private entries():Entry[]{
  if(!this.outside)return docks.map(id=>({
   id,name:titles[id],note:id==='airlock'?'Prepare for EVA':id==='hangar'?'Inspect or deploy PL-01':id==='bridge'?'Live orbital view':'Passage to the flight pod',
   active:id===deckAt(this.walk.p.z)
  }))
  const rows:Entry[]=[{id:'home',name:this.surface?'Boarding lift':'Airlock',note:dist(this.homeDistance)+' · Return to ship'}]
  if(this.f.s.rescue?.status==='standby')rows.push({id:'rescue',name:'Rescue Dragon',note:dist(this.suit.p.distanceTo(rescueHatch(this.f.s)))+' · Evacuate crew'})
  for(const d of damage(this.f)){
   const station=this.gear!.station(d.system)!
   rows.push({id:d.system,name:station.label,note:dist(this.suit.p.distanceTo(this.project(station.point)))+' · '+Math.floor(d.health*100)+'% · '+d.location})
  }
  if(this.surface&&this.ground.traverse){
   const trail=this.trail
   if(trail)rows.push({id:'trail',name:'My marker',note:dist(this.suit.p.distanceTo(trail))+' · Saved on '+this.f.d.b.name})
   rows.push({id:'mark',name:'Mark position',note:trail?'Replace my marker here':'Save a route back here'})
  }
  if(this.surface&&this.homeDistance>150)rows.push({id:'recover',name:'Assisted return',note:'End this outing safely'})
  if(this.surface)for(const site of this.landmarks){
   const range=this.project(v(site.x,site.y,site.z)).distanceTo(this.suit.p)
   rows.push({id:site.id,name:site.label,note:dist(range)+(this.seen.has(site.id)?' · Surveyed':site.id.startsWith('pad-')?' · Landing area':' · Local landmark')})
  }
  return rows.map(row=>({...row,active:row.id===this.goal}))
 }
 private focus(){
  if(!this.outside)return
  const to=this.destination().point.clone().sub(this.suit.p)
  if(this.surface)to.y=Math.max(to.y,-Math.hypot(to.x,to.z)*.32)
  if(to.length()>.01)this.yawTo=to
 }
 private goHome(){
  const stop=this.suit.reel||this.guided&&this.goal==='home'
  this.halt();this.goal='home';this.task=''
  if(stop)return
  if(this.homeDistance<=this.destination().reach){this.board();return}
  if(this.surface)this.guided=true
  else this.suit.reel=true
  this.focus()
 }
 private board(){
  this.halt();this.task=''
  this.f.note('EVA complete · Back aboard '+this.f.s.spec.name,'good')
  this.boarding=true
  this.ui!.reset()
  this.gear!.group.visible=false
  this.ground.observer=undefined
  this.mode='airlock'
  this.walk.reset('airlock');this.look.set(Math.PI,-.04)
  this.lock.returnInside()
  this.notify('Outer hatch closing',1.3)
 }
 depart(){
  if(this.mode!=='airlock'||this.lock.busy||!this.lock.open)return
  const s=this.f.s
  this.halt();this.ui!.reset()
  this.mode=s.onGround?'surface':'space'
  s.control='hold'
  this.suit.reset(this.suit.anchor,this.staging,s.vehicle,this.surface,this.f.seleneLander&&s.vehicle==='pl01')
  this.look.toward(v(0,0,-1).applyQuaternion(this.stagingView))
  if(this.surface)this.ground.startWalk(this.f)
  else this.suit.velocity.set(.063,.039,.079)
  this.boarding=false
  const d=damage(this.f)[0]
  this.f.note('EVA started · '+this.f.d.b.name+(this.surface?' surface':' orbit'))
  this.goal=s.rescue?'rescue':d?.system??'home'
  if(this.surface&&!d&&!s.rescue&&atMonolith(this.f)&&this.landmarks.some(s=>s.id==='monolith')){
   this.goal='monolith'
   if(!this.damped?.matches)this.focus()
   this.notify('Lunar monolith · Approach and survey to send a pulse')
   this.uiDelay=0
   return
  }
  this.notify(s.rescue?'Safety line secured · Approach the rescue hatch':d?'Service required · '+this.gear!.station(d.system)!.label:
   this.surface?this.f.port?.canHunt?'Sandworms · Pause between steps to stay quiet':
    this.ground.survey?.underground?'Vernii · Choose the viewfinder in Destinations':
    this.ground.survey?.port.id==='arrakis'&&!this.ground.survey.offPad?'Arrakis · Choose Fremen thumper in Destinations':
    this.ground.survey?.platform?'Stay on the platform · Choose a destination':
    'Free roam · Mark your position in Destinations':'Safety line attached · Coast or use jets')
  this.uiDelay=0
 }
 private beginCycle(){
  if(this.lock.busy)return
  if(this.lock.open){this.depart();return}
  this.halt()
  this.walk.velocity.setScalar(0)
  this.walk.p.z=Math.max(45,this.walk.p.z)
  this.prepareOutside();this.boarding=false;this.lock.vent()
  this.yawTo=v(0,-.045,1)
 }
 private ride(id?:string){
  const rider=this.transport
  if(!this.surface||!rider||this.task)return
  if(rider.active){
   const heading=rider.crewed?rider.viewHeading:0
   rider.exit(this.suit.p)
   this.suit.velocity.setScalar(0)
   this.suit.airborne=false
   this.ground.observer=this.suit.p
   this.ui?.reset();this.look.set(heading,0)
   this.notify('On foot');return
  }
  if(!id){
   if(rider.choices.length)this.ui!.menu('vehicles',rider.choices.map(c=>({id:'ride-'+c.id,name:c.label,note:c.detail})))
   return
  }
  this.halt()
  if(rider.deploy(id,this.suit.p,this.look.yaw,this.centre)){
   this.look.set(0,0);this.ui?.reset()
   this.gear!.group.visible=false
   this.notify(id==='rover'&&this.disturbsSand?'Driving near your ship can attract a sandworm':
    id==='fissure'?'Guided ice dive · Steer to take control':['sub','balloon','probe'].includes(id)?
    matchMedia('(pointer:coarse)').matches?'Steer with the stick · Up to rise · Down to descend':'WASD to steer · Space or Q to rise · Ctrl or Z to descend':
    'Steer with the stick or WASD · Drag to look')
  }else this.notify('Move to clear ground before deploying')
 }
 private bridgeAction(){
  const direction=tablePosition.clone().sub(this.walk.p)
  if(direction.length()<6.2&&direction.normalize().dot(this.look.direction)>.946)return 'table'
  if(this.walk.p.z<-2.28&&this.look.direction.z<-.5)return 'helm'
  return ''
 }
 private interact(){
  if(this.f.paused){this.ui?.reset();this.f.paused=false;return}
  if(this.transport?.active){this.ride();return}
  if(this.walk.destination){this.halt();return}
  if(this.mode==='deck'){
   if(deckAt(this.walk.p.z)==='bridge'&&this.bridgeAction()){
    const command=this.bridgeAction()==='table'?'map':'view/cockpit'
    this.close();this.action(command);return
   }
   if(deckAt(this.walk.p.z)==='hangar'){
    if(this.f.canDeployLander){this.close();this.action('deploy-lander')}
    else this.notify(this.f.landerUnavailable)
   }else this.route(deckAt(this.walk.p.z)==='corridor'&&this.look.direction.z<0?'bridge':'hangar')
   return
  }
  if(this.mode==='airlock'){this.beginCycle();return}
  if(this.task){this.task='';this.notify('Work paused');return}
  const dest=this.destination()
  if(dest.id==='home'){this.goHome();return}
  if(this.guided){this.halt();return}
  if(dest.point.distanceTo(this.suit.p)>dest.reach){
   if(!this.surface&&this.suit.propellant<.3){this.notify('Jets depleted · Use the safety line');return}
   this.guided=true;this.focus();return
  }
  if(dest.id==='trail'){
   this.goal='home';this.notify('Marker reached · Boarding lift selected');return
  }
  if(dest.id==='rescue'){
   if(this.suit.speed>.5){this.notify('Brake below 0.5 m/s to board');return}
   this.close(true)
   boardRescue(this.f,true)
   this.hud.update(true)
  }else if(this.gear!.station(dest.id)){
   if(!survival(this.f)?.parts){this.notify('No repair kits left');return}
   this.task=dest.id;this.focus()
  }else{
   this.seen.add(dest.id)
   this.f.note('Surveyed '+dest.label,'good')
   const pad=this.surface?this.ground.survey:undefined
   if(dest.id==='monolith'&&transmit(this.f,true,this.suit.p.clone().sub(dest.point))){
    if(!this.damped?.matches){
     const offset=lunarFocusOffset(lunarFace(this.f),this.ground.monolith.group.rotation.y)
     this.yawTo=dest.point.clone().sub(this.suit.p).add(offset)
    }
    this.notify('Signal received · Return to the flight deck to follow it to Jupiter',7)
   }else if(pad?.underground&&dest.id==='lookout'){
    // Sight the machine works once. Preserve free head movement and
    // keep the view steady for pilots who prefer reduced motion.
    if(!this.damped?.matches)this.yawTo=v(42,88,-936).sub(this.suit.p)
    this.notify('Vernii · Grand machine works')
   }else if(pad?.underground&&dest.id==='beacon'){
    this.notify('Lift locked · '+Math.round(pad.port.depth)+' m below the vent field',4)
   }else this.notify((pad&&dest.id==='specimen'?'Artefact inspected · ':'Survey complete · ')+dest.label)
   this.goal='home'
  }
 }
 private get thumper(){
  if(this.surface&&!this.ground.travelling&&!this.f.paused&&!this.transport?.active&&!this.guided&&!this.task)
   return this.ground.survey?.thumperAction(this.suit.p)
 }
 private thumperControl(){
  const action=this.thumper
  if(action==='start'&&this.ground.survey?.startThumper(this.suit.p)){
   // Keep the notification strip clear of the piston above the reticle.
   this.until=0
  }else if(action==='watch'){
   // The crest is relative to each pad. Frame both the breach and
   // its wake in a single turn, leaving the helmet free to look away.
   const crest=v(20,115,390).sub(this.suit.p)
   if(this.damped?.matches){
    this.yawTo=undefined
    this.look.toward(crest)
   }else this.yawTo=crest
  }
 }
 command(cmd:string){
  if(!this.active||!this.ui)return
  const ui=this.ui
  if(ui.dialog&&!['help','routes','back','dismiss','recover'].includes(cmd)&&!cmd.startsWith('route/'))return
  this.sound.tick()
  if(cmd==='dismiss'||cmd==='back'&&ui.dialog)ui.dismiss()
  else if(cmd==='back'&&ui.hidden||cmd==='restore'||cmd==='visor')ui.visor()
  else if(cmd==='back'){
   if(this.outside||this.lock.busy||this.lock.open)ui.menu('rescue')
   else this.close()
  }else if(cmd==='recover'){this.close();return}
  else if(cmd==='pause'){this.f.paused=!this.f.paused;ui.reset()}
  else if(cmd==='help')ui.menu('help')
  else if(cmd==='table'&&this.mode==='deck')this.route('table')
  else if(cmd==='vehicle')this.ride()
  else if(cmd==='thumper')this.thumperControl()
  else if(cmd==='routes'&&(!this.transport?.active||this.transport.crewed)){
   if(this.outside||this.carrier&&!this.lock.busy&&!this.lock.open)ui.menu('routes',this.entries())
  }else if(cmd.startsWith('route/')){
   ui.dismiss();if(cmd.startsWith('route/ride-'))this.ride(cmd.slice(11));else this.route(cmd.slice(6))
  }else if(cmd==='use')this.interact()
  else if(cmd==='turn')this.focus()
  else if(cmd==='seal'&&this.lock.open)this.lock.returnInside()
  else if(cmd==='return'&&this.outside){
   if(this.transport?.crewed)this.route('home')
   else if(!this.transport?.active)this.goHome()
  }
  else if(cmd==='lamp')this.light=!this.light
  if(this.active)this.paint()
 }

 private indoor(dt:number){
  const {ui,walk,lock,look}=this
  const wasReturning=lock.repressurizing
  if(lock.update(dt)){
   this.sound.tick(true)
   if(wasReturning&&this.boarding){
    if(!this.carrier){this.close();return}
    this.boarding=false;this.look.set(0);this.notify('Cabin pressure restored')
   }
  }
  if(ui!.moving){
   this.halt()
   if(this.task)this.task=''
  }
  const directed=walk.destination
  const guide=walk.guide()
  const wish=look.move(ui!.right,ui!.forward,0,false)
  if(guide){
   wish.subVectors(guide,walk.p);wish.y=0
   wish.clampLength(0,1)
   look.toward(wish,1-Math.exp(-7*dt))
  }else if(directed){
   this.yawTo=directed==='hangar'?berth.clone().sub(walk.p):v(0,-.045,directed==='bridge'?-1:1)
   if(directed==='hangar')this.yawTo.y=.82
  }
  walk.step(dt,lock.busy?origin:wish,!!guide||ui!.boost,!this.carrier||lock.busy||lock.open)
  this.mode=deckAt(walk.p.z)==='airlock'?'airlock':'deck'
  if(lock.open&&walk.p.z>48.48)this.depart()
 }
 private surfaceApproach(to:V,reach:number){
  const limit=evaShipRadius(this.f.s.vehicle,this.f.seleneLander)
  const p=this.suit.p,delta=this.ground.walkWaypoint(p,to,Math.max(.5,reach-1.25),this.centre,limit).sub(p)
  delta.y=0
  return delta.normalize()
 }
 private get disturbsSand(){
  const {p}=this.suit
  return this.surface&&!this.ground.travelling&&this.f.port?.canHunt&&Math.hypot(p.x-this.centre.x,p.z-this.centre.z)<=120
 }
 private outdoor(dt:number){
  const {f,suit,look,ui}=this
  if(this.transport?.active){
   const before=this.transport.roverTravel
   this.transport.drive(dt,{right:ui!.right,forward:ui!.forward,vertical:ui!.vertical,brake:ui!.brake,boost:ui!.boost},look)
   const movement=Math.abs(this.transport.roverTravel-before)
   if(movement>.0001&&this.disturbsSand)f.port!.makeNoise(.22*movement)
   return
  }
  if(ui!.moving){
   this.halt()
   if(this.task){this.task='';this.notify('Work paused')}
  }
  const dest=this.destination()
  const input={direction:look.move(ui!.right,ui!.forward,ui!.vertical,!this.surface),
   up:ui!.vertical,brake:ui!.brake,boost:ui!.boost}
  const before=suit.p.clone(),distance=before.distanceTo(dest.point)
  if(this.guided){
   // A radius around a service panel also includes the far side of the
   // hull. Guide the helmet to the working side of the panel before braking.
   const panel=this.surface?undefined:this.gear!.station(dest.id)
   const goal=panel?dest.point.clone().addScaledVector(panel.normal,1.37):dest.point
   if(panel?before.distanceTo(goal)<.55:distance<dest.reach-.34){
    if(this.surface||suit.speed<(dest.id==='rescue'?.012:.18)){
     this.halt()
     if(dest.id==='home'){this.board();return}
     this.focus()
    }else input.brake=true
   }else if(this.surface){
    input.direction=this.surfaceApproach(dest.point,dest.reach);input.boost=true
    look.toward(input.direction,1-Math.exp(-dt*5))
   }else{
    const delta=goal.clone().sub(suit.p)
    const stopShort=panel ? .15 : 1
    const speed=Math.min(2.5,Math.sqrt(Math.max(0,delta.length()-stopShort)*1.41))
    look.toward(delta,1-Math.exp(-dt*5))
    input.direction=delta.normalize().multiplyScalar(speed).sub(suit.velocity).multiplyScalar(2.85).clampLength(0,1)
   }
  }
  if(this.surface){
   const g=this.ground
   const stride=suit.stride
   suit.surface(dt,input,{centre:this.centre,range:g.range,ship:!g.travelling,roofs:!!g.survey&&!g.travelling,
    blocked:g.travelling?undefined:g.survey?.blocked,
    gravity:f.d.gravity,water:g.liquidAt(suit.p.x,suit.p.z),height:(x,z)=>g.surfaceHeight(x,z),
    collide:(p,r)=>g.resolveWalker(p,r)},f.s.vehicle,!!this.task)
   const clearance=suit.p.y-g.surfaceHeight(suit.p.x,suit.p.z)
   if(g.shift(suit.p)){
    if(!g.travelling)g.update(f)
    suit.p.y=g.surfaceHeight(suit.p.x,suit.p.z)+clearance
    g.traverse!.velocity(suit.velocity)
    this.look.set(g.traverse!.heading(this.look.yaw),this.look.pitch)
   }
   const site=suit.anchor
   if(!g.travelling)site.y=g.surfaceHeight(site.x,site.z)+(g.liquidAt(site.x,site.z)?1.21:eyeHeight)
   g.observer=suit.p
   // Count contacts on the ground, independent of frame rate. A jump,
   // a blocked step or a pause between strides leaves the sand quiet.
   const contacts=Math.floor(suit.stride/Math.PI)-Math.floor(stride/Math.PI)
   if(contacts>0&&this.disturbsSand)f.port!.makeNoise(contacts*(input.boost?.17:.1))
  }else{
   const n=f.d.n.clone().applyQuaternion(f.s.q.clone().invert())
   suit.space(dt,input,f.s.vehicle,n,f.d.gravity/f.d.r,!!this.task)
   if(f.s.rescue){
    // Keep the helmet outside the capsule. Use a short axial segment for
    // the trunk, tapering to the narrower forward docking adapter.
    const port=rescueHatch(f.s)
    for(let i=0;i<(f.s.rescue.crew>seats?2:1);i++){
     if(i)port.add(companionOffset)
     const centre=port.clone()
     centre.y=clamp(suit.p.y,port.y+1.14,port.y+6.6)
     const normal=suit.p.clone().sub(centre),r=clamp(1.48+(centre.y-port.y-1.14)*.45,1.48,2.38)
     if(normal.lengthSq()<r*r){
      normal.normalize();suit.p.copy(centre).addScaledVector(normal,r)
      suit.velocity.addScaledVector(normal,-Math.min(0,normal.dot(suit.velocity)))
     }
    }
   }
  }
  if(this.guided||suit.reel){
   if(suit.p.distanceTo(before)<dt*.065)this.stalled+=dt
   else this.stalled=0
   if(this.stalled>1.8){this.halt();this.notify('Path blocked · Steer around the obstruction')}
  }
  if(this.task){
   const missing=damage(f).find(d=>d.system===this.task)
   if(!missing||distance>dest.reach+.4||!repair(f,this.task,dt*.26)){
    this.task='';this.notify('Move closer to the service panel')
   }else if(!damage(f).some(d=>d.system===this.task)){
    this.notify(dest.label+' restored · '+(survival(f)?.parts??0)+' kits left')
    this.task='';this.goal=damage(f)[0]?.system??'home';this.sound.tick(true)
   }
  }
  if(suit.oxygen<=0){
   this.close();f.note('Suit reserve depleted · Assisted recovery','warn');return
  }
 }
 private paint(){
  const {suit,lock,f,mode,walk}=this
  const dest=this.outside?this.destination():undefined
  const service=!!dest&&!!this.gear!.station(dest.id)
  const here=dest&&dest.point.distanceTo(suit.p)<=dest.reach
  const section=deckAt(walk.p.z)
  const liquid=this.surface&&this.ground.liquidAt(suit.p.x,suit.p.z)
  const driving=!!this.transport?.active
  const zone=driving?this.transport!.label:this.surface?(liquid?'Surface flotation':'Surface walk'):mode==='space'?'Spacewalk':titles[section]
  const location=f.d.b.name+(f.s.onGround?'':' orbit')
  const ship=(this.carrier?'CV 73':f.s.vehicle==='starship'?'Starship':f.s.spec.name)+'  /  '+location
  let heading='',detail='',action='',busy=false,progress=-1
  if(driving){action='Exit vehicle';detail=this.transport!.info;heading=this.transport!.heading}
  else if(this.outside){
   const home=dest!.id==='home'
   heading=this.surface?this.ground.survey?.underground?'Vernii · Lift deck':
    this.ground.weatherLabel||f.d.gravity.toFixed(2)+' m/s²':suit.line.taut?'Tether limit':'Tether secured'
   if(this.task){
    const job=damage(f).find(d=>d.system===this.task)
    progress=job?.health??1;detail='Restoring '+dest!.label+' · '+Math.floor(progress*100)+'%';action='Pause repair'
   }else if(this.guided||suit.reel){
    detail=suit.reel?'Safety reel engaged':'Approaching '+dest!.label
    action='Stop'
   }else if(here){
    if(home){detail='Airlock in reach';action='Board ship'}
    else if(dest!.id==='trail'){detail='Marker reached';action='Select lift'}
    else if(dest!.id==='rescue'){
     detail=suit.speed>.5?'Brake below 0.5 m/s':'Evacuate crew · Leave this hull'
     action='Board Dragon'
    }else if(service){
     detail=dest!.label+' · '+(survival(f)?.parts??0)+' kits left'
     action='Repair system'
    }else{
     detail=dest!.label
     const pad=this.ground.survey
     action=pad?.underground&&dest!.id==='lookout'?'View machine works':
      pad?.underground&&dest!.id==='beacon'?'Read depth':
      this.seen.has(dest!.id)?'Inspect again':pad&&dest!.id==='specimen'?'Inspect artefact':'Survey site'
    }
   }else{
    detail=service?'Repair needed · '+dest!.label:home&&!this.surface?'X to brake · R to reel in':''
    action=home?this.surface?'Return to lift':'Reel in':dest!.id==='rescue'?'Approach Dragon':service?'Approach panel':'Walk to site'
   }
  }else if(mode==='airlock'){
   const ambient=f.d.air.pressure/1000
   heading=lock.busy?(lock.repressurizing?'Restoring cabin pressure':'Equalizing pressure'):lock.open?'Outer hatch open':'Ready for EVA'
   detail='Airlock  ·  '+(101.3*lock.pressure+ambient*(1-lock.pressure)).toFixed(1)+' kPa'
   action=lock.busy?heading:lock.open?'Step outside':'Cycle airlock'
   busy=lock.busy
  }else{
   heading=section==='bridge'?dist(f.d.alt)+' altitude':'Galactica'
   action=section==='hangar'?'Deploy PL-01':'Walk to hangar'
   if(section==='hangar')detail='Starboard flight pod'
   else if(section==='corridor'&&this.look.direction.z<0)action='Walk to bridge'
   else if(section==='bridge'){
    if(this.bridgeAction()==='table'){action='Open orbital map';detail='Navigation table · '+f.d.b.name}
    else if(this.bridgeAction()==='helm'){action='Take helm';detail='Observation controls'}
   }
  }
  if(walk.destination){detail='Walking to '+titles[walk.destination];action='Stop walking'}
  if(this.disturbsSand)heading='Vibration · '+Math.round(100*f.port!.noise.level)+'%'
  if(f.paused){action='Resume';detail='Paused';busy=false}
  // The suit display replaces the flight HUD and its alerts. Keep cabin
  // alarms visible as well as the oxygen remaining in the suit itself.
  const cabin=survival(f),warning=cabin&&alarm(cabin)
  const crew=warning?'Crew · '+warning:''
  const message=crew&&cabin&&cabin.danger>0?crew:this.until>f.clock?this.msg:crew
  const response=this.thumper
  if(response==='watch'&&(!detail||dest?.id==='specimen'))detail='Thumper running'
  this.ui!.update({
   thumper:response==='start'?'Start thumper':response==='watch'?'Watch the sands':'',
   mode,zone,heading,ship,paused:f.paused,charge:suit.propellant/jetReserve,
   oxygen:elapsed(suit.oxygen,false),speed:(driving?this.transport!.speed:suit.speed).toFixed(1)+' m/s',
   status:this.oxygen<.1?'reserve':'',
   range:this.surface?dist(driving?this.transport!.distance:this.homeDistance):suit.line.length.toFixed(1)+' m line',
   pressure:lock.pressure,progress,detail,action,busy,
   message,warning:!!crew&&message===crew,tracking:this.guided||suit.reel,light:this.light,
   showRoutes:(!driving||!!this.transport?.crewed)&&(this.outside||this.carrier&&!lock.busy&&!lock.open),
   bridge:section==='bridge'&&!this.outside,transport:this.surface&&!!this.transport?.choices.length,driving,canReel:(!driving||!!this.transport?.crewed)&&this.outside&&dest?.id!=='home',canCycle:mode==='airlock'&&lock.open
  })
 }
 private marker(){
  const ui=this.ui!
  if(!this.outside||ui.hidden||this.transport?.active&&!this.transport.crewed||
     this.thumper==='watch'&&this.look.direction.z>.84){ui.marker();return}
  const signal=lunarAge(this.f)
  if(this.surface&&this.goal==='home'&&!this.guided&&signal>=0&&signal<16){ui.marker();return}
  const dest=this.destination(),cam=this.hud.view.rig.camera
  const frame=this.ground.group
  const delta=this.transport?.crewed?
   dest.point.clone().applyQuaternion(frame.quaternion).add(frame.position).sub(cam.position).applyQuaternion(cam.quaternion.clone().invert()):
   dest.point.clone().sub(this.suit.p).applyQuaternion(this.look.q.clone().invert())
  const len=dest.point.distanceTo(this.suit.p)
  if(len<1.6||dest.id==='rescue'&&len<dest.reach){ui.marker();return}
  const factor=.5/(Math.tan(cam.fov*.5*RAD)*Math.max(.01,-delta.z))
  let x=delta.x*factor/cam.aspect,y=-delta.y*factor
  const narrow=innerWidth<566&&innerHeight>=innerWidth
  const extentX=Math.min(.411,.5-(narrow?119:77)/Math.max(300,innerWidth))
  const extentY=innerHeight<480?.18:narrow?clamp(.5-248/innerHeight,.075,.208):.296
  if(delta.z>0&&Math.abs(x)+Math.abs(y)<.01)x=1
  const ratio=Math.max(Math.abs(x)/extentX,Math.abs(y)/extentY)
  const edge=ratio>1||delta.z>0
  if(edge){x/=Math.max(.001,ratio);y/=Math.max(.001,ratio)}
  ui.marker((narrow&&dest.id==='monolith'?'Monolith':dest.label)+' · '+dist(len),.5+x,.5+y,edge)
 }
 camera(cam:T.PerspectiveCamera){
  const {f,look,walk,suit}=this
  if(this.surface&&!this.ground.travelling)this.ground.survey?.update(this.ground.observer??suit.p,!!this.damped?.matches)
  if(this.transport?.active){
   this.transport.camera(cam)
   this.position.copy(cam.position)
   return
  }
  const head=this.localEye
  const bob=this.damped?.matches?0:this.outside?
   this.surface&&!suit.airborne?.024*Math.sin(suit.stride):0:
   .016*Math.sin(walk.stride)*clamp(walk.velocity.length()*.54)
  if(this.outside||this.mode==='airlock'&&this.lock.outer>0){
   const surface=f.s.onGround
   const base=this.rotation.copy(surface?this.ground.group.quaternion:f.s.q)
   this.position.copy(this.outside?suit.p:this.staging).applyQuaternion(base)
   if(surface)this.position.add(this.ground.group.position)
   if(!this.outside)base.multiply(this.stagingView).multiply(turnAround)
   else this.gear!.pose(surface?this.ground:undefined,f.s.q,suit,look.q,f.clock,this.light,this.task,damage(f).map(d=>d.system),
    f.s.rescue?rescueHatch(f.s).distanceTo(suit.p):undefined)
   cam.position.copy(this.position).addScaledVector(zenith.clone().applyQuaternion(base),bob)
   cam.quaternion.copy(base).multiply(look.q)
  }else{
   this.position.set(0,78,-175).applyQuaternion(f.s.q)
   cam.position.copy(this.position)
   // Tilt the observation gallery down to the physical limb of the body.
   // The live sky still uses the real spacecraft position, time and attitude.
   const dip=Math.min(.94,Math.acos(clamp(f.d.base/f.d.r))+.105)
   cam.quaternion.copy(f.s.q);cam.rotateX(-dip);cam.quaternion.multiply(look.q)
  }
  head.copy(walk.p);head.y+=bob
  cam.fov=cam.aspect<1?Math.min(89,65+35*(1-cam.aspect)):65
  cam.near=.04;cam.far=230000
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
 }
 overlay(){
  if(this.transport?.active)return
  const {rig}=this.hud.view
  if(this.outside){
   return this.gear!.handsView(rig.camera,this.f.clock,this.suit,!!this.task,this.surface,!!this.damped?.matches)
  }else{
   const distance=Math.abs(this.walk.p.z-44)
   const inner=this.lock.inner*clamp((3.96-distance)*.55)
   return this.room!.layout(this.f,rig.camera,this.localEye,this.look.q,this.lock.pressure,inner,this.lock.outer,this.lock.busy)
  }
 }
 frame(dt:number){
  if(!this.active||!this.ui)return
  const {f,ui}=this,view=this.hud.view
  if(f.s!==this.previous?.ship||f.s.destroyed||f.jump||f.falling){this.close();return}
  dt=clamp(dt,0,.5)
  if(!f.paused&&!ui.dialog){
   ui.turn(dt)
   if(this.yawTo){
    this.look.toward(this.yawTo,1-Math.exp(-7.3*dt))
    if(this.look.direction.dot(this.yawTo.clone().normalize())>.998)this.yawTo=undefined
   }
   f.advance(dt)
   if(f.s.destroyed){this.close();return}
   if(this.outside)this.outdoor(dt)
   else this.indoor(dt)
   if(!this.active)return
   if(f.port?.hunt){
    // Secure the pilot and stow any rover in time to take off. Never
    // restore accelerated time or a cockpit lens during the warning.
    this.close(true)
    setRatePreservingPause(f,1)
    view.rig.change('chase')
    f.note('Sandworm approaching · Back aboard · Lift off now','warn')
    return
   }
   view.adapt(dt)
  }
  if(ui.dialog&&f.port?.wormCountry)this.sound.fadeCabin()
  else this.sound.update(f,false,this.surface?this.ground:undefined)
  view.draw(this.surface?this.ground.viewpoint(f,this.suit.p):f,dt,this)
  this.uiDelay-=dt
  if(this.uiDelay<=0){this.paint();this.uiDelay=.083}
  this.marker()
 }
}
