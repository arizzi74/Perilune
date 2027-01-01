import {deepName,lyLabel} from './deep/model'
import {Flight,type Snapshot} from '../sim/flight'
import {availableDestination} from '../sim/catalog'
import {B,type Key} from '../sim/world'
import {vehicleIds} from '../sim/vehicles'
import {isGalaxyBody} from './galaxy/ids'
import type {GalaxyVisit} from './galaxy'
import {dist} from '../ui/icons'
import type {Progress,Tracker} from './missions/tracker'
import {readFlightFile,reviewCheckpoint,writeFlightFile,type FlightPreview} from './flight-file'

type EventKind='discovery'|'note'|'flight'|'walk'|'science'|'crew'|'capture'
export type Memory={id:number,body:Key,location:string,phase:string,vehicle:string,at:number,text:string,kind:EventKind,alt:number}
type Save={id:number,location:string,phase:string,vehicle:string,at:number,state:Snapshot,site?:Flight['surfacePoint'],mission?:Progress}
const journalStorage='perilune.journal.1',checkpointStorage='perilune.checkpoints.1'
function read<T>(key:string,limit:number,valid:(row:T)=>boolean):T[]{
 try{
  const a=JSON.parse(localStorage.getItem(key)??'[]')
  if(Array.isArray(a))return a.filter(item=>item&&valid(item)).slice(0,limit)
 }catch{}
 return []
}
function write(key:string,rows:unknown[]){
 try{localStorage.setItem(key,JSON.stringify(rows));return true}catch{return false}
}
const validId=(id:unknown)=>typeof id==='string'&&(id==='sun'||availableDestination(id)||isGalaxyBody(id))
const line=(row:Memory|Save)=>Number.isSafeInteger(row.id)&&row.id>0&&Number.isFinite(row.at)&&
 [row.location,row.phase,row.vehicle].every(x=>typeof x==='string'&&x.length<150)
const valid=(row:Memory)=>line(row)&&validId(row.body)&&Number.isFinite(row.alt)&&typeof row.text==='string'&&row.text.length<=600&&
 ['discovery','note','flight','walk','science','crew','capture'].includes(row.kind)
const durable=(row:Save)=>line(row)&&row.state&&validId(row.state.target)&&validId(row.state.body?.primary)&&
 vehicleIds.includes(row.state.body.vehicle)&&Number.isFinite(row.state.began)&&Number.isFinite(row.state.ephemeris?.time)

export class Journal {
 rows=read<Memory>(journalStorage,400,valid)
 saves=read<Save>(checkpointStorage,5,durable)
 pending?:FlightPreview
 persistent=true
 private count=-1
 private location=''
 private state=''
 private walk=''
 private fault=''
 private lastTime=0
 constructor(public f:Flight,private tracker?:Tracker){}
 get visited(){return new Set(this.rows.map(e=>e.body)).size}
 private index(){return this.lastTime=Math.max(Date.now(),this.lastTime+1,(this.rows[0]?.id||0)+1,(this.saves[0]?.id||0)+1)}
 private header(){
  const {f}=this
  return {id:this.index(),location:f.s.deep?deepName(f.s.deep.id):f.d.b.name,phase:f.phase,vehicle:f.s.spec.name,at:Math.max(f.elapsed,0)}
 }
 add(text:string,kind:EventKind='note',body=this.f.d.id){
  text=text.trim().slice(0,600)
  if(!text)return false
  const head=this.header()
  const row:Memory={...head,body,location:this.f.s.deep&&body===this.f.s.primary?head.location:B[body]?.name||head.location,text,kind,alt:this.f.d.alt}
  this.rows.unshift(row)
  if(this.rows.length>400){
   // Prefer retaining the pilot's own entries over automatic state changes.
   let i=this.rows.length-1
   while(i>0&&this.rows[i].kind==='note')i--
   this.rows.splice(i<=0?this.rows.length-1:i,1)
  }
  this.persistent=write(journalStorage,this.rows)
  return true
 }
 remove(id:number){
  this.rows=this.rows.filter(x=>x.id!==id)
  this.persistent=write(journalStorage,this.rows)
 }
 found(v:GalaxyVisit){
  if(this.rows.some(e=>e.body===v.body&&e.kind==='discovery'&&v.landed===(e.phase==='Landed'||e.phase==='Splashdown')))return
  this.add((v.landed?'First contact with the surface':'First visit')+' · '+v.system+' · MW '+v.address,'discovery',v.body)
 }
 tick(walk:string,warning:string){
  const {f}=this
  const current=f.s.deep?f.s.deep.id+f.s.deep.eye.join(','):f.d.id
  if(this.count!==f.startCount){
   this.count=f.startCount;this.location=current;this.state=f.phase;this.walk='';this.fault=''
   const last=this.rows[0]
   if(!last||last.body!==f.d.id||last.phase!==f.phase||last.vehicle!==f.s.spec.name||last.kind!=='flight'||Date.now()-last.id>180000)
    this.add('Flight opened · '+f.s.spec.name,'flight')
  }
  if(!f.jump&&this.location!==current){
   this.location=current
   if(f.s.deep)this.add('Arrived at '+deepName(f.s.deep.id)+' · '+lyLabel(Math.hypot(...f.s.deep.eye))+' from Sol','discovery')
   else this.add('Entered the '+f.d.b.name+' frame of reference','flight')
  }
  if(this.state!==f.phase){
   this.state=f.phase
   if(f.s.destroyed)this.add('Signal lost · '+f.s.destroyed,'flight')
   else if(f.s.onGround)this.add(f.d.water?'Made a splashdown':'Touched down safely','flight')
   else if(f.falling?.crossed)this.add('Passed the event horizon','science')
   else if(['Orbit','Entry','Atmosphere','Free fall','Parachute'].includes(f.phase))this.add(f.phase+' · '+dist(f.d.alt)+' altitude','flight')
  }
  if(this.walk!==walk&&walk)this.add(walk,'walk')
  if(warning&&this.fault!==warning)this.add(warning,'crew')
  this.fault=warning;this.walk=walk
 }
 get canSave(){const f=this.f;return !(f.port&&!f.s.onGround||f.plunge||f.jump||f.liners.pilot||f.s.destroyed||f.ap||f.viperReturning||f.s.burn>.001||f.s.throttle)}
 save(){
  if(!this.canSave)return false
  const row:Save={...this.header(),state:this.f.snapshot(),site:this.f.surfacePoint,mission:this.tracker?.checkpoint()}
  this.saves.unshift(row);this.saves.length=Math.min(5,this.saves.length)
  this.persistent=write(checkpointStorage,this.saves)
  return true
 }
 forgetSave(id:number){
  this.saves=this.saves.filter(x=>x.id!==id)
  this.persistent=write(checkpointStorage,this.saves)
 }
 file(id:number){
  const save=this.saves.find(e=>e.id===id)
  if(!save)return
  const checked=reviewCheckpoint(save)
  if(!checked)return
  return {name:'Perilune-'+checked.state.body.vehicle+'-'+checked.state.body.primary+'-'+save.id+'.json',data:writeFlightFile(checked)}
 }
 offer(raw:string){
  this.pending=readFlightFile(raw)
  return !!this.pending
 }
 load(id:number|'file'){
  const record=id==='file'?this.pending:this.saves.find(e=>e.id===id)
  const save=record&&reviewCheckpoint(record)
  if(!save)return false
  try{
   if(!this.f.resumeSnapshot(save.state))return false
   this.f.surfacePoint=save.site
   this.f.surfaceStart=!!save.site
   this.tracker?.resume(save.mission)
   this.pending=undefined
   return true
  }catch{return false}
 }
}
