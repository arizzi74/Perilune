import type {Flight} from '../../sim/flight'
import {planFor,plans,type Plan,type Observation} from './plans'
import {survival} from '../survival'

export type Stamp={time:number,reading:string}
export type Progress={id:string,stamps:Stamp[],started:number}
export type RecordEntry=Progress&{completed:number}
type Run={plan:Plan,flight:number,status:'flying'|'complete'|'failed',reason:string,data:Progress}
const shelf='perilune.missions.1'
export function readProgress(raw:Progress|undefined){
 if(!raw||!Number.isSafeInteger(raw.started)||raw.started<0)return
 const plan=planFor(raw.id)
 if(!plan||!Array.isArray(raw.stamps)||raw.stamps.length>plan.steps.length)return
 const stamps:Stamp[]=[]
 for(const s of raw.stamps){
  if(!s||!Number.isFinite(s.time)||s.time<0||typeof s.reading!=='string'||s.reading.length>72)return
  stamps.push({time:s.time,reading:s.reading})
 }
 return {id:plan.id,started:raw.started,stamps}
}
function shelfRecords():RecordEntry[]{
 const collection:RecordEntry[]=[]
 try{
  const a=JSON.parse(localStorage.getItem(shelf)??'[]')
  if(Array.isArray(a))for(const r of a.slice(0,plans.length)){
   const data=readProgress(r)
   if(!data||data.stamps.length!==planFor(data.id)?.steps.length||!Number.isSafeInteger(r.completed)||r.completed<data.started||collection.some(x=>x.id===data.id))continue
   collection.push({...data,completed:r.completed})
  }
 }catch{}
 return collection
}
const n=(x:number,k=0)=>x.toLocaleString('en-US',{maximumFractionDigits:k})
export function reading(f:Flight,p:Plan,i:number){
 const {d,s}=f
 const height=n(d.alt/1000,1)+' km',speed=n(d.speed/1000,2)+' km/s'
 switch(p.id){
  case 'storm':return n(d.air.pressure/1e5,1)+' bar  ·  '+height
  case 'dock':return i===0?n(s.station?.cargo??0)+' kg cargo':i===4?'Port clear':['','Unloaded','Power restored','Installed'][i]
  case 'signal':return i===0?'1.42 GHz':i===1?'Carrier lost':n(f.falling?.radiusRs??0,3)+' Rₛ'
  case 'rift':return ['Europa','Probe deployed','3 of 3 samples','Crew aboard'][i]
  case 'passage':return ['Caladan · Gate acquired','Arrakis orbit','Shield Wall approach','Kite landed'][i]
  case 'vernii':return ['Ix · Vent field','960 m below surface','On deck','Machine works sighted','Courier secured','Surface lock released'][i]
  case 'thumper':return ['Arrakis · Fremen ruins','On foot','Thumper activated','Crew aboard'][i]
  case 'polar':return height+'  ·  '+speed
  case 'repair':return n(survival(f)?.pressure??0,1)+' kPa'
  case 'moonshot':if(i===3)return n(s.peakG,2)+' g peak'
 }
 if(s.onGround)return d.b.name+'  ·  '+(d.water?'Splashdown':'Landed')
 return d.b.name+'  ·  '+height
}
// The checklist observes the live Flight. Simulated trajectories, lab views and
// replay branches never replace that instance or earn flight milestones.
export class Tracker{
 run?:Run
 records=shelfRecords()
 durable=true
 constructor(private f:Flight,private announce:(title:string,record?:boolean)=>void=()=>{}){}
 has(id:string){return this.records.some(x=>x.id===id)}
 get active(){return this.run?.status==='flying'}
 get target(){const r=this.run;return this.active&&r?r.plan.steps[r.data.stamps.length]:undefined}
 private set(plan:Plan,data:Progress){
  this.run={flight:this.f.startCount,plan,data,status:'flying',reason:''}
 }
 start(plan:Plan){
  plan.begin(this.f)
  this.set(plan,{id:plan.id,started:Date.now(),stamps:[]})
  this.announce(plan.title+'  ·  '+plan.steps[0].title)
 }
 checkpoint(){
  if(!this.active||this.f.startCount!==this.run?.flight)return
  return readProgress(this.run.data)
 }
 resume(data?:Progress){
  this.run=undefined
  const next=readProgress(data)
  if(next){
   const plan=planFor(next.id)!
   if(next.stamps.length<plan.steps.length)this.set(plan,next)
  }
 }
 clear(){this.run=undefined}
 erase(id:string){
  this.records=this.records.filter(r=>r.id!==id)
  if(this.run?.status==='complete'&&this.run.plan.id===id)this.clear()
  this.write()
 }
 private write(){
  try{localStorage.setItem(shelf,JSON.stringify(this.records));this.durable=true}catch{this.durable=false}
 }
 status(){
  const r=this.run,step=this.target
  if(!r)return 'Choose a guided mission in Expedition. You have completed '+this.records.length+' of '+plans.length+'.'
  if(r.status==='failed')return r.plan.title+'. '+r.reason+' Open Missions to try again.'
  if(!step)return r.plan.title+' complete. Your flight record is in Missions.'
  return r.plan.title+'. Step '+(r.data.stamps.length+1)+' of '+r.plan.steps.length+'. '+step.title+'. '+step.help
 }
 tick(o:Observation={}){
  const r=this.run,f=this.f
  if(!r)return
  if(f.startCount!==r.flight){this.clear();return}
  if(!this.active)return
  const {plan:p,data}=r
  const failure=f.s.destroyed&&!(p.id==='signal'&&f.falling?.id==='cygnus')?'Vehicle lost.':
   p.coast&&(f.jump?.crossed||f.plunge)?'This flight requires a powered transfer.':
   p.passage&&f.s.primary!==p.passage.from&&f.s.primary!==p.passage.to?'The gate opened into another system.':
   p.id==='repair'&&!survival(f)?'Crew systems are offline.':
   p.port&&f.port?.id!==p.port?'The landing site was left before the survey was complete.':
   p.id==='dock'&&f.s.station?.id!=='iss'?'The station approach has ended.':
   p.id==='eagle'&&!f.s.sortie?'The Apollo flight has ended.':''
  if(failure){
   r.status='failed';r.reason=failure
   this.announce(p.title+'  ·  '+failure)
   return
  }
  if(f.jump)return
  const start=data.stamps.length
  while(this.target?.test(f,o)){
   data.stamps.push({time:Math.max(f.elapsed,0),reading:reading(f,p,data.stamps.length)})
  }
  if(data.stamps.length===start)return
  if(data.stamps.length===p.steps.length){
   r.status='complete'
   this.records=[{...data,completed:Math.max(data.started,Date.now())},...this.records.filter(a=>a.id!==p.id)]
   this.write()
   this.announce(p.title+' complete  ·  '+data.stamps.length+' objectives',true)
  }else if(this.target)this.announce(p.title+'  ·  '+this.target.title)
 }
}
