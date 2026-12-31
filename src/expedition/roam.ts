import type {Flight} from '../sim/flight'
import {B,availableDestination,type Id,regionOf,systems,isCompact} from '../sim/world'
import {isPort,linerFrame} from '../sim/heighliner'
import {elements} from '../sim/orbit'
import {terrainHeightAllowance} from '../sim/terrain'
import {ENCLOSURE,SECOND_SUN} from '../odyssey/state'
import {ensureGalaxyBody} from './galaxy/install'
import {isGalaxyBody} from './galaxy/ids'
import {reviewCheckpoint,type Checkpoint,type FlightPreview} from './flight-file'

export type Mark={id:Id,gate?:boolean}
export type Stop=FlightPreview&{atUtc:number}
type SavedStop=Checkpoint&{atUtc:number}
type History={stops:SavedStop[],pins:Mark[],recent:Id[]}
type Store=Pick<Storage,'getItem'|'setItem'>
const storageKey='perilune.free-roam.1'
function storage():Store|undefined{try{return localStorage}catch{return}}
function body(id:unknown):id is Id{
 return typeof id==='string'&&id.length<48&&(availableDestination(id)||isGalaxyBody(id))
}
function validMark(m:Mark){
 return m&&body(m.id)&&(m.gate===undefined||typeof m.gate==='boolean'&&(!m.gate||isPort(m.id)))
}
function restore(id:Id){return id.startsWith('mw')?ensureGalaxyBody(id):!!B[id]}
function load(store?:Store){
 const stops:Stop[]=[],recent:Id[]=[],pins:Mark[]=[]
 try{
  const raw=store?.getItem(storageKey)
  if(!raw||raw.length>384000)return {stops,recent,pins}
  const h:History=JSON.parse(raw)
  if(Array.isArray(h.stops))for(const item of h.stops.slice(0,2)){
   if(!item||!Number.isSafeInteger(item.atUtc)||item.atUtc<0||item.mission)continue
   const stop=reviewCheckpoint(item)
   if(stop)stops.push({...stop,atUtc:item.atUtc})
  }
  if(Array.isArray(h.pins))for(const mark of h.pins.slice(0,24)){
   if(validMark(mark))pins.push({id:mark.id,gate:!!mark.gate})
  }
  if(Array.isArray(h.recent))recent.push(...h.recent.slice(0,40).filter(body))
 }catch{}
 return {stops,pins,recent}
}
export function steadyOrbit(f:Flight,clearance=0){
 const {s,d}=f
 if(s.onGround||s.deep||d.alt<d.b.atmos||isCompact(s.primary))return false
 const el=elements(d.b,s.p,s.u)
 const margin=Math.max(50,s.spec.gearHeight+8,clearance)
 return el.e<1&&el.pe>Math.max(d.b.atmos,terrainHeightAllowance(s.primary))+margin
}
export function safeStop(f:Flight){
 const {s}=f
 if(f.ap||f.pending||s.throttle||s.burn>.001||s.destroyed||f.plunge||f.jump||f.liners.pilot||s.fieldSpeed||
    f.lap||f.axes.lengthSq()||f.translation.lengthSq()||s.omega.length()>.01||s.station||s.rescue||s.sortie||
    s.rescued?.abandoned||s.services?.danger)return false
 if(f.port&&(!f.port.landed||f.port.lift?.moving||f.port.hunt))return false
 if(s.onGround||s.deep&&!s.deep.approach)return true
 if(steadyOrbit(f))return true
 // Allow a stopped bubble to leave a checkpoint between stellar charts.
 // Never replace a stable stop with an unbound dive toward a planet.
 return f.d.r>Math.max(1e12,systems[regionOf(s.primary)].span*1.6)&&f.d.r>f.d.b.r*50
}
function location(f:Flight){
 return f.s.deep?'deep/'+f.s.deep.id:f.s.primary+(f.s.onGround?'/ground':'/space')
}
function savedLocation({state:{body:s}}:Stop){
 return s.deep?'deep/'+s.deep.id:s.primary+(s.onGround?'/ground':'/space')
}
// A stationary lander still sees a live signal. Save when the pilot can
// follow it, when the sequence settles, and at any intervening page exit.
function eventProgress(f:Flight,stop:Stop,leaving:boolean){
 const o=f.odyssey
 if(!o||o.chapter==='landing')return false
 const signal=o.chapter==='moon',reveal=signal?4:ENCLOSURE,end=signal?16:SECOND_SUN
 const before=stop.state.ephemeris.time-o.since,now=f.time-o.since
 return now>before&&before<end&&(leaving||now>=end||before<reveal&&now>=reveal)
}
// This book belongs to the free flight, independently of the five manual
// journal slots. Opening a preset or idling on the home screen must not
// erase the previous voyage. A checkpoint never includes a microphone,
// a crew login, or an active control program.
export class RoamBook{
 readonly stops:Stop[]
 readonly pins:Mark[]
 readonly recent:Id[]
 persistent=false
 private start=-1
 private time=-1
 private stableSince=0
 private safePlace=''
 private lastLocation=''
 private lastAt=-1
 private dirty=false
 private wasActive=false
 private initialTarget=''
 private assigned=false
 private lastWrite=0
 private observedEvent?:Flight['odyssey']
 private observedGuide?:boolean
 private pendingEvent=false
 private rememberEvent(f:Flight,pending=false){
  this.observedEvent=f.odyssey
  this.observedGuide=f.odyssey?.guided
  this.pendingEvent=pending
 }
 get onCurrentFlight(){return this.assigned}
 constructor(private store=storage()){
  const data=load(store)
  this.stops=data.stops;this.pins=data.pins;this.recent=data.recent
  this.persistent=!!store
 }
 private write(){
  const data:History={pins:this.pins,recent:this.recent,stops:this.stops.map(({atUtc,state,site})=>({atUtc,state,site}))}
  try{
   this.store?.setItem(storageKey,JSON.stringify(data))
   this.persistent=!!this.store
  }catch{this.persistent=false}
  this.lastWrite=Date.now()
 }
 marked(id:Id,gate=false){return this.pins.some(m=>m.id===id&&!!m.gate===gate)}
 toggle(id:Id,gate=false){
  if(!validMark({id,gate})||!restore(id))return false
  const i=this.pins.findIndex(m=>m.id===id&&!!m.gate===gate)
  if(i>=0)this.pins.splice(i,1)
  else{
   if(this.pins.length>=24)return false
   this.pins.unshift({id,gate})
  }
  this.write()
  return true
 }
 places(f:Flight){
  const origin=f.s.primary
  const nearby=f.s.deep?[]:systems[regionOf(origin)].members.filter((id):id is Id=>id!==origin&&availableDestination(id))
   .map(id=>({id,range:f.s.relative(f.e,id).length()})).sort((a,b)=>a.range-b.range).slice(0,6)
  const gate=isPort(origin)&&!f.s.deep?{id:origin,gate:true,range:f.s.p.distanceTo(linerFrame(origin,f.time).p)}:undefined
  const pins=this.pins.filter(m=>restore(m.id))
  const recent=this.recent.filter(id=>id!==origin).slice(0,6).filter(restore)
  return {gate,nearby,pins,recent}
 }
 private arrive(f:Flight){
  const id=f.s.primary
  if(!f.s.deep&&availableDestination(id)&&this.recent[0]!==id){
   const old=this.recent.indexOf(id)
   if(old!==-1)this.recent.splice(old,1)
   this.recent.unshift(id)
   this.recent.length=Math.min(40,this.recent.length)
  }
 }
 capture(f:Flight){
  if(!safeStop(f))return false
  const stop=reviewCheckpoint({state:f.snapshot(),site:f.surfacePoint})
  if(!stop)return false
  this.arrive(f)
  const old=this.stops[0],key=location(f)
  const replace=old&&savedLocation(old)===key&&old.state.body.vehicle===f.s.vehicle&&
    this.assigned&&this.start===f.startCount
  if(replace)this.stops.shift()
  this.stops.unshift({...stop,atUtc:Date.now()})
  this.stops.length=Math.min(2,this.stops.length)
  this.lastAt=f.clock
  this.lastLocation=key
  this.start=f.startCount
  this.rememberEvent(f)
  this.assigned=true
  this.dirty=false
  this.write()
  return true
 }
 restore(f:Flight,index=0){
  const item=this.stops[index]
  if(!item)return false
  const checked=reviewCheckpoint(item)
  if(!checked||!f.resumeSnapshot(checked.state))return false
  f.surfacePoint=checked.site;f.surfaceStart=!!checked.site
  this.start=f.startCount;this.lastLocation=location(f)
  this.rememberEvent(f)
  this.lastAt=this.time=f.clock
  this.assigned=index===0
  this.initialTarget=f.target
  this.safePlace=this.lastLocation
  this.dirty=this.wasActive=false
  return true
 }
 // Check the cheap activity signals every frame. Orbital elements and
 // validation only run at low cadence and on a stable transition.
 observe(f:Flight,mission=false,leaving=false){
  if(this.start!==f.startCount){
   this.start=f.startCount
   this.initialTarget=f.target
   this.time=this.lastAt=-1;this.lastLocation=this.safePlace=''
   this.dirty=this.wasActive=this.assigned=false
   this.rememberEvent(f)
  }
  if(mission||f.s.destroyed||f.plunge)return
  // An explicit pulse, replay or restoration can change the world while
  // the pilot is stationary. Opening a preset alone leaves old stops intact.
  const changed=this.observedEvent!==f.odyssey||this.observedGuide!==f.odyssey?.guided
  if(changed){
   this.dirty=true
   this.rememberEvent(f,true)
  }
  const busy=f.ap||!!f.jump||!!f.liners.pilot||!!f.port&&!f.s.onGround||!!f.s.throttle||f.s.burn>.001||f.axes.lengthSq()>0||f.translation.lengthSq()>0
  if(busy||f.target!==this.initialTarget||this.lastLocation&&this.lastLocation!==location(f))this.dirty=true
  if(busy){this.wasActive=true;this.safePlace='';return}
  if(!changed&&!leaving&&!this.wasActive&&f.clock-this.time<.5)return
  this.time=f.clock
  this.wasActive=false
  const key=location(f)
  if(!safeStop(f)){this.safePlace='';return}
  if(this.safePlace!==key){this.safePlace=key;this.stableSince=f.clock}
  if(!this.dirty&&!this.assigned&&this.stops.length)return
  const same=this.assigned&&this.lastLocation===key
  if(!this.pendingEvent&&!(same&&eventProgress(f,this.stops[0],leaving))){
   if(!leaving&&f.clock-this.stableSince<1.6)return
   if(same&&!this.dirty&&f.s.onGround)return
   if(leaving){
    if(Date.now()-this.lastWrite<1200&&this.lastLocation===key)return
   }else if(same&&f.clock-this.lastAt<(this.dirty?5:42))return
  }
  if(this.capture(f))this.initialTarget=f.target
 }
}
