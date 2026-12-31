import {v} from '../../sim/math'
import {LaunchPhysics} from './physics'

export type LaunchSample=Pick<LaunchPhysics,'time'|'stage'|'alt'|'airspeed'|'mach'|'dynamicPressure'|
 'load'|'prop'|'pitch'|'throttle'|'auto'> & {speed:number,boosterProp:number}
type Parcel=(time:number,east:number,height:number,south:number)=>void

// The live trail and review use identical spacing, even when a rendered
// frame covers many physics steps. All parcels are in rotating pad axes.
export class ParcelEmitter{
 private last=v()
 private prev=-1
 private work=v()
 private current=v()
 get active(){return this.prev>=0}
 reset(){this.prev=-1}
 seed(time:number,east:number,height:number,south:number){
  this.prev=time;this.last.set(east,height,south)
 }
 record(s:LaunchPhysics,emit:Parcel){
  if(s.separated||s.booster.throttle<.05||s.alt>30000||s.alt<235){this.reset();return}
  const rel=this.work.set(0,0,123).applyQuaternion(s.booster.q).add(s.booster.p).sub(s.pad)
  const point=this.current.set(rel.dot(s.east),rel.dot(s.up),rel.dot(s.south))
  if(point.y<0)return
  const gap=this.active?point.distanceTo(this.last):0
  const spacing=6+Math.min(16,point.y*.00078)
  if(gap<spacing&&this.active)return
  const count=Math.max(1,Math.min(4,Math.round(gap/spacing)))
  for(let i=1;i<count;i++){
   const k=i/count,at=this.work.lerpVectors(this.last,point,k)
   emit(this.prev+(s.time-this.prev)*k,at.x,at.y,at.z)
  }
  emit(s.time,point.x,point.y,point.z)
  this.seed(s.time,point.x,point.y,point.z)
 }
}

// Allocate only as the flight grows. Rows start with time, so searches
// and plume playback can read directly without allocating sample objects.
const pageSize=256
class Rows{
 private pages:Float64Array[]=[]
 length=0
 constructor(private width:number){}
 get byteLength(){return this.pages.length*pageSize*this.width*8}
 page(i:number){return this.pages[Math.floor(i/pageSize)]}
 time(i:number){return this.page(i)[i%pageSize*this.width]}
 at(i:number){
  const offset=i%pageSize*this.width
  return this.page(i).subarray(offset,offset+this.width)
 }
 append(){
  if(this.length%pageSize===0)this.pages.push(new Float64Array(pageSize*this.width))
  return this.at(this.length++)
 }
 truncate(n:number){
  this.length=n
  this.pages.length=Math.ceil(n/pageSize)
 }
}

const stages=['countdown','booster','hot','upper','coast','insertion','orbit','failed'] as const
const readings=['time','alt','airspeed','mach','dynamicPressure','load','prop','pitch','throttle',
 'peakQ','peakLoad','peakHeat','ablation','skin','impulse','clockLag'] as const
const scalars=[...readings,'requestedPitch','requestedThrottle','hotAt','separatedAt'] as const
const fields=[...scalars,'stage','speed','auto','separated','boosterAlt','boosterProp','boosterThrottle',
 'parcels','emitting'] as const
const col=Object.fromEntries(fields.map((name,i)=>[name,i])) as Record<typeof fields[number],number>
const p=fields.length,u=p+3,q=u+3,bp=q+4,bu=bp+3,bq=bu+3,history=bq+4

function validBody(body:Pick<LaunchPhysics,'p'|'u'|'q'>){
 return body.q.lengthSq()>0&&Number.isFinite(body.p.lengthSq()+body.u.lengthSq()+body.q.lengthSq())
}

export class LaunchRecorder{
 private frames=new Rows(history+LaunchPhysics.historySize)
 private parcels=new Rows(4)
 private emitter=new ParcelEmitter()
 private readonly start:number
 private readonly seed:ReturnType<LaunchPhysics['e']['snapshot']>
 private initialized=new WeakSet<LaunchPhysics>()
 private stage?:LaunchPhysics['stage']
 private failure=''
 private next=0
 private disposed=false
 constructor(private readonly source:LaunchPhysics){
  if(source.onSubstep)throw new Error('Launch already has a recorder.')
  this.start=source.time
  this.afterStep(source)
  this.seed=source.e.snapshot()
  source.onSubstep=this.afterStep
 }
 get length(){return this.frames.length}
 get byteLength(){return this.frames.byteLength+this.parcels.byteLength}
 private addParcel:Parcel=(time,east,height,south)=>{
  const a=this.parcels.append()
  a[0]=time;a[1]=east;a[2]=height;a[3]=south
 }
 private afterStep=(s:LaunchPhysics)=>{
  this.emitter.record(s,this.addParcel)
  if(!this.length||s.stage!==this.stage||s.time>=this.next-1e-9)this.capture()
 }
 private schedule(s:LaunchPhysics){
  this.stage=s.stage
  // Anchor cadence to the original start, even after extra event samples.
  this.next=this.start+(Math.floor((s.time-this.start)*10+1e-8)+1)/10
 }
 // Include a pause between ticks. If only commands changed at the last
 // instant, update that row. A zero-duration failure is a distinct event.
 capture(){
  if(this.disposed)throw new Error('Launch recorder is closed.')
  const s=this.source,b=s.booster,last=this.length-1,stage=stages.indexOf(s.stage)
  // An invalid command may itself be the reason the run ended.
  if(stage<0||last>=0&&s.time<this.frames.time(last)||!readings.every(key=>Number.isFinite(s[key]))||
   !validBody(s)||!validBody(b)||!Number.isFinite(s.e.time+b.alt+b.prop+b.throttle)||
   s.stage!=='failed'&&!Number.isFinite(s.requestedPitch+s.requestedThrottle))
   throw new RangeError('Invalid launch sample.')
  const repeat=s.stage===this.stage&&last>=0&&s.time===this.frames.time(last)
  const a=repeat?this.frames.at(last):this.frames.append()
  for(const key of scalars)a[col[key]]=s[key]
  a[col.stage]=stage;a[col.speed]=s.u.length();a[col.auto]=+s.auto;a[col.separated]=+s.separated
  a[col.boosterAlt]=b.alt;a[col.boosterProp]=b.prop;a[col.boosterThrottle]=b.throttle
  a[col.parcels]=this.parcels.length;a[col.emitting]=+this.emitter.active
  s.p.toArray(a,p);s.u.toArray(a,u);s.q.toArray(a,q)
  b.p.toArray(a,bp);b.u.toArray(a,bu);b.q.toArray(a,bq)
  s.writeHistory(a,history)
  this.failure=s.error
  this.schedule(s)
 }
 private frame(index:number){
  if(!Number.isInteger(index)||index<0||index>=this.length)throw new RangeError('Invalid launch frame.')
  return this.frames.at(index)
 }
 sample(index:number):LaunchSample{
  const a=this.frame(index)
  return {time:a[col.time],stage:stages[a[col.stage]],alt:a[col.alt],speed:a[col.speed],
   airspeed:a[col.airspeed],mach:a[col.mach],dynamicPressure:a[col.dynamicPressure],load:a[col.load],
   prop:a[col.prop],boosterProp:a[col.boosterProp],pitch:a[col.pitch],
   throttle:a[col.separated]?a[col.throttle]:a[col.boosterThrottle],auto:!!a[col.auto]}
 }
 indexAt(time:number){
  if(!Number.isFinite(time)||!this.length)throw new RangeError('Invalid launch time.')
  let lo=0,hi=this.length
  while(lo<hi){
   const mid=(lo+hi)>>>1
   if(this.frames.time(mid)<=time)lo=mid+1
   else hi=mid
  }
  if(!lo)return 0
  return lo<this.length&&this.frames.time(lo)-time<time-this.frames.time(lo-1)?lo:lo-1
 }
 private apply(a:Float64Array,s:LaunchPhysics){
  // The ephemeris discards old integration boundaries. One seed per
  // recording keeps even a launch crossing that boundary reversible.
  if(!this.initialized.has(s)){
   s.e.restore(this.seed)
   this.initialized.add(s)
  }
  for(const key of scalars)s[key]=a[col[key]]
  s.stage=stages[a[col.stage]];s.auto=!!a[col.auto];s.separated=!!a[col.separated]
  s.error=s.stage==='failed'?this.failure:''
  const b=s.booster
  b.alt=a[col.boosterAlt];b.prop=a[col.boosterProp];b.throttle=a[col.boosterThrottle]
  s.p.fromArray(a,p);s.u.fromArray(a,u);s.q.fromArray(a,q)
  b.p.fromArray(a,bp);b.u.fromArray(a,bu);b.q.fromArray(a,bq)
  s.restoreHistory(a,history)
 }
 restore(index:number,other:LaunchPhysics){
  if(other===this.source||other.epoch!==this.source.epoch)throw new Error('Use a separate launch with the same epoch.')
  if(other.recovery?.vehicle!==this.source.recovery?.vehicle)throw new Error('Relaunch vehicle does not match the recording.')
  this.apply(this.frame(index),other)
 }
 resume(index:number){
  const a=this.frame(index)
  this.apply(a,this.source)
  this.frames.truncate(index+1)
  this.parcels.truncate(a[col.parcels])
  this.seedEmitter(index,this.emitter)
  this.schedule(this.source)
 }
 seedEmitter(index:number,emitter:ParcelEmitter){
  const frame=this.frame(index)
  if(!frame[col.emitting])return emitter.reset()
  const a=this.parcels.at(frame[col.parcels]-1)
  emitter.seed(a[0],a[1],a[2],a[3])
 }
 trail(index:number,emit:Parcel){
  const frame=this.frame(index),end=frame[col.parcels],since=frame[col.time]-37
  let start=end
  while(start&&this.parcels.time(start-1)>=since)start--
  for(let i=start;i<end;i++){
   const page=this.parcels.page(i),offset=i%pageSize*4
   emit(page[offset],page[offset+1],page[offset+2],page[offset+3])
  }
 }
 dispose(){
  if(this.source.onSubstep===this.afterStep)this.source.onSubstep=undefined
  this.frames.truncate(0);this.parcels.truncate(0)
  this.disposed=true
 }
}
