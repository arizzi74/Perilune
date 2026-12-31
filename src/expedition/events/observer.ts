import {Flight,type Snapshot} from '../../sim/flight'
import {B,type Key,type State,luminous,regionOf,systems,parentOf} from '../../sim/world'
import {v,cross} from '../../sim/math'
import {elements} from '../../sim/orbit'
import {advanceSample,coastReason,observationStep} from './coast'
import {anglesAt,contacts,forecastHorizon,measure,predictAlignments,type Alignment,type AlignmentEvent,type Segment,type EphemerisSeed} from './geometry'

// Use the local stellar sources and a few of the largest apparent
// neighboring disks. We do not present a sunset on the ground as an
// eclipse. Remote planetary-center predictions are a separate list.
function sightLines(f:Flight){
 const observer=f.s.primary,region=regionOf(observer),surface=f.s.onGround
 const members=systems[region].members
 const lights:Key[]=region==='sol'?['sun']:members.filter(luminous)
 if(!lights.length||luminous(observer))return []
 const pairs:Alignment[]=[]
 const add=(source:Key,screen:Key)=>{
  if(source!==screen&&source!==observer)pairs.push({observer,source,screen,local:surface?'site':'ship'})
 }
 const moons=members.filter(key=>key!==observer&&!luminous(key)&&
  (region!=='sol'||parentOf(key)===observer||parentOf(observer)===key))
  .map(key=>({key,size:B[key].r/f.s.relative(f.e,key).length()}))
  .filter(q=>q.size>.00002).sort((a,b)=>b.size-a.size).slice(0,3)
 for(const lamp of lights){
  if(!surface)add(lamp,observer)
  for(const other of lights)add(lamp,other)
  for(const {key,size} of moons)if(size>.0004)add(lamp,key)
 }
 if(!surface)for(const {key} of moons)add(key,observer)
 return pairs
}

class Track{
 private frames:Segment[]=[]
 private last=false
 private entry=-1
 private exit=-1
 private obstructed=false
 constructor(readonly line:Alignment){}
 add(frame:Segment,eye:State,origin:State,step:number){
  const frames=this.frames,a=this.line
  const source=v().fromArray(frame.source),screen=v().fromArray(frame.screen)
  const hit=anglesAt(a,source,screen).outer<=0
  if(hit&&!this.last&&frames.length){
   this.entry=frames.length
   this.obstructed=false
  }
  if(hit&&a.screen!==a.observer&&!this.obstructed){
   // Do not invite a pilot to observe a conjunction through the ground,
   // or a second disk which the host planet hides from the spacecraft.
   const host=origin.p.clone().sub(eye.p)
   this.obstructed=a.local==='site'?
    source.dot(host)>=-B[a.source].r*host.length():
    anglesAt({...a,screen:a.observer},source,host).outer<=0
  }
  if(!hit&&this.last&&this.entry>=0)this.exit=frames.length
  frames.push(frame)
  this.last=hit
  const pad=12
  if(this.exit>=0&&frames.length>=this.exit+pad){
   const event=this.obstructed?undefined:contacts(a,frames.slice(),this.entry,this.exit,step)
   this.entry=this.exit=-1
   this.frames=frames.slice(-pad)
   if(event&&event.obscured>.001)return event
  }
  if(this.entry===-1&&frames.length>pad)frames.shift()
 }
}

// A fixed site rotates on its actual planetary pole. A free observer
// instead follows a copy of the active flight including tides, J2 and
// the moving central body. Do not extrapolate a fast orbit for a week.
export function predictObserver(seed:Snapshot){
 const f=Flight.branch(seed),{s,e}=f,start=f.time,ground=s.onGround,primary=s.primary
 const step=ground?90:observationStep(f)
 // Incidents always interrupt a live coast. They are not sky events and
 // must not change which alignments are listed for the observer.
 if(s.services)s.services.enabled=false
 if(coastReason(f,start+60))return []
 const tracks=sightLines(f).map(a=>new Track(a))
 if(!tracks.length)return []
 const horizon=ground?forecastHorizon:Math.min(step*1800,elements(f.d.b,s.p,s.u).period*2.25)
 const events:AlignmentEvent[]=[]
 const pole=B[primary].pole,spin=B[primary].spin
 samples:for(let i=0;i*step<=horizon;i++){
  const t=start+i*step
  if(ground)e.at(t)
  else if(i){
   // Near a small body the ordinary flight speed limit can be 20×.
   // A sixty-second sample then needs six separate half-second frames.
   for(let part=0;part<8&&t-f.time>.0001;part++){
    const before=f.time
    advanceSample(f,t-before)
    if(f.time<=before||s.primary!==primary||coastReason(f,t+60))break samples
   }
   if(Math.abs(f.time-t)>.0001)break
  }
  const origin=e.get(primary)
  const local=ground?s.p.clone().applyAxisAngle(pole,spin*(t-start)):s.p
  const velocity=ground?cross(pole,local).multiplyScalar(spin):s.u
  const eye={p:origin.p.clone().add(local),v:origin.v.clone().add(velocity)}
  for(const track of tracks){
   const event=track.add(measure(e,track.line,eye),eye,origin,step)
   if(event){
    const meridian=e.axes(event.screen).x.applyAxisAngle(B[event.screen].pole,(event.peak-t)*B[event.screen].spin)
    events.push({...event,meridian:meridian.toArray()})
   }
  }
 }
 return events.sort((a,b)=>a.peak-b.peak)
}

export type SkyRequest={seed:EphemerisSeed,observer?:Snapshot}
export function predictSky({seed,observer}:SkyRequest){
 const local=observer?predictObserver(observer):[]
 return [...local,...predictAlignments(seed)]
}
