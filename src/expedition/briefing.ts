import type {Flight} from '../sim/flight'
import {B,luminous,type Id} from '../sim/world'
import {LIGHT} from '../sim/math'
import {clockRate} from './gravity/model'
import {survival,damage,alarm,incidents} from './survival'
import {type AlignmentEvent} from './events/geometry'
import {predictSky} from './events/observer'
import {coastReason} from './events/coast'
import {powerBudget,starlight,solarFlux} from './power'
import {type AstroEvent,activityEvents,alignmentEvent,clock,dateLabel,duration} from './events/model'
import {systemAt,bodyAt} from './galaxy/model'
import type {Journal} from './journal'

const number=(n:number,d=1)=>n.toLocaleString('en-US',{maximumFractionDigits:d})
const briefTime=(n:number)=>n>=1?duration(n):n>=.001?number(n*1000,3)+' ms':number(n*1e6,3)+' µs'
export function flightStatus(f:Flight){
 const h=survival(f)
 return {shipTimeS:f.shipTime,clockLagS:f.clockLag,crewSystems:!!h,
  ...h?{oxygenPct:100*h.oxygen/h.supply,batteryPct:100*h.battery/h.capacity,cabinKPa:h.pressure,crewCount:h.crew,warningCount:damage(f).length+(alarm(h)?1:0)}:{}}
}
function report(f:Flight,check:boolean){
 const h=survival(f)
 if(f.s.destroyed)return 'Flight ended. '+f.s.destroyed
 const issues=h?damage(f):[]
 const weather=f.d.pressure>1e5?'High dynamic pressure. Watch the load and heat flux. ':''
 if(!h)return weather+'Crew simulation is off. Open Crew to enable oxygen use, power draw, radiation and failures.'
 const active=alarm(h)
 const issue=issues[0],instructions=incidents.find(item=>item.id===issue?.system)?.help||''
 const status=active?active+'. ':issues.length?'Hull service required. ':check?'No crew alarms. ':''
 if(check&&issue)return weather+status+issue.location+' '+issue.system+' at '+number(100*issue.health,0)+'%. '+instructions+' Repair kits left, '+h.parts+'.'
 return weather+status+h.crew+' aboard. Oxygen '+number(100*h.oxygen/h.supply)+'%, battery '+number(100*h.battery/h.capacity)+'%, pressure '+number(h.pressure)+' kPa, cabin '+number(h.temp-273.15)+' °C.'+
  (active&&h.storm>0&&!h.shelter?' Move into the storm shelter.':issue?' Check the '+issue.location+' '+issue.system+'.':'')
}
function reportPower(f:Flight){
 const h=survival(f)
 const power=h?powerBudget(f,h):undefined
 const light=power?.light??starlight(f)
 const sky=light.lamps.length?
  'Direct starlight '+number(solarFlux*light.received)+' watts per square meter before atmospheric losses. '+
  (light.fraction<.999?number(100*(1-light.fraction))+' percent blocked. ':''):'No stellar collector input here. '
 if(!power||!h)return sky+'Enable Crew to monitor battery charge and power draw.'
 const charge=power.net<0?'Drawing '+number(-power.net,2)+' kilowatts from the battery. About '+duration(power.hours*3600,true)+' left at this load.':
  power.net===0?'Balanced load. ':h.battery>=h.capacity?'Battery full. ':'Charging at '+number(power.net,2)+' kilowatts. '
 return 'Battery '+number(h.battery*100/h.capacity)+' percent. '+charge+(power.stowed?'Arrays stowed for entry. ':'')+sky.trim()
}
function remember(f:Flight,j:Journal,mode:string){
 // Never pass a private note to a voice model. Read the simulator's timeline
 // only. Reconstruct the route from the stable body references in the log.
 const rows=j.rows.filter(r=>r.kind!=='note')
 if(mode==='memory'){
  const recent=new Set<string>([f.d.b.name])
  for(const entry of rows){recent.add(entry.location);if(recent.size>=4)break}
  const landings=new Set(rows.filter(r=>r.phase==='Landed'||r.phase==='Splashdown').map(r=>r.body))
  return 'Your local journal covers '+recentText(j.visited,'location')+' and '+recentText(landings.size,'landing site')+'. Latest route, '+Array.from(recent).reverse().join(' to ')+'.'+
   (j.saves.length?' Last checkpoint at '+j.saves[0].location+'.':'')
 }
 const last=rows.find(r=>mode==='lastDiscovery'?r.kind==='discovery':mode==='lastScience'?r.kind==='science':r.body!==f.d.id)
 if(!last)return mode==='lastScience'?'No observations yet. Save a reading from the observatory.':mode==='lastDiscovery'?'No new systems in the journal. Try “Find a habitable planet with two suns”.':'No earlier stop in this journal.'
 return last.location+' aboard '+last.vehicle+'. '+last.text+'. Mission time '+duration(last.at)+'.'
}
const recentText=(x:number,word:string)=>x+' '+word+(x===1?'':'s')
export function recommendation(f:Flight,j:Journal){
 const h=survival(f)
 if(h&&alarm(h))return report(f,true)
 if(f.s.destroyed)return 'Start in the vehicle hangar. Try a lunar sortie, then bring the lander back to the command module.'
 if(f.falling)return 'Watch the tidal load and proper time in the free fall instruments. The descent is one-way.'
 if(f.s.onGround)return 'Open the airlock and explore the surface. Survey a marked location to add it to the journal.'
 if(f.s.vehicle==='galactica'&&!j.rows.some(r=>r.kind==='walk'))return 'Visit the observation deck. Follow the corridor to the hangar to release your lander.'
 if(['cygnus','gargantua','quasar'].includes(f.d.id))return 'Send a probe. Watch its carrier frequency fall as each successive pulse takes longer to reach the receiver.'
 const visited=new Set(j.rows.map(r=>r.body))
 if(!visited.has('saturn'))return 'Try “Show Saturn’s rings”. Preview an equatorial orbit through the A ring at 65,000 km altitude.'
 if(!visited.has('mw51705241857w3'))return 'Find a habitable planet with two suns. Finisio d is a temperate candidate in the generated galaxy.'
 if(!visited.has('titan'))return 'Try the northern lakes on Titan. Open Landing sites to explore a hydrocarbon sea.'
 return 'Try “Show a neutron star merger”. Scrub from the final orbit to the kilonova and save an observation.'
}
export const binaryId='mw51705241857w3' as Id
export function binaryReport(){
 const system=systemAt(51705241857),p=bodyAt(system,binaryId)
 if(!p||!('flux' in p))return 'Open Galaxy to search for temperate worlds.'
 return p.name+' is a generated temperate world with two suns receiving '+number(p.flux*100)+'% of Earth’s starlight. Surface conditions are hypothetical. Review the system, then choose Jump to orbit.'
}
export function localReport(f:Flight,j:Journal,mode:string){
 if(['memory','lastScience','lastDiscovery','lastStop'].includes(mode))return remember(f,j,mode)
 switch(mode){
  case 'crewReport':case 'alertReport':return report(f,mode==='alertReport')
  case 'powerReport':return reportPower(f)
  case 'suggestion':return recommendation(f,j)
  case 'clockReport':return f.falling?'Free fall proper time is '+briefTime(f.falling.properTime)+'. The far observer loses the signal approaching the horizon.':
   'Time aboard '+briefTime(f.shipTime)+'. Lag '+briefTime(f.clockLag)+' relative to the successive local references. The ship clock currently runs at '+number(100*clockRate(f.d),8)+'% of the distant rate.'
  case 'explainRedshift':return 'As the probe falls away, motion and gravity reduce the frequency reaching the receiver. Successive signals arrive farther apart. The receiver loses lock outside the horizon. No message from inside can escape.'
  case 'explainAssist':return 'As you coast around Jupiter, gravity turns your velocity. Your speed far from Jupiter is nearly unchanged in its frame. Pass behind its orbit to gain energy relative to the Sun, or ahead to give some back.'
  case 'explainPressure':return 'The gas overhead weighs on each deeper layer. Pressure here is '+number(f.d.air.pressure/1e5,5)+' bar. Ram pressure adds '+number(f.d.pressure/1e5,4)+' bar while moving through the air.'
  case 'explainSky':return 'At '+number(f.d.speed/1000,2)+' km/s it takes '+(f.d.speed>0?number(LIGHT/f.d.speed,2)+' years':'an unlimited time')+' to cover a light-year at this speed. Nearby objects move across the view. Fast motion of the whole sky usually comes from camera or ship rotation.'
 }
}
// Predict only on request. The time series of a seven-day ephemeris is
// computed away from the render loop, then reduced to compact event records.
export class Predictions{
 private cache?:{start:number,flight:number,track:string,events:AstroEvent[]}
 private pending?:Promise<void>
 constructor(private f:Flight){}
 private get track(){
  const {s,ap,jump}=this.f
  return [s.primary,s.vehicle,s.onGround,s.impulse,s.prop,!!ap,!!jump].join('/')
 }
 get current(){return this.cache&&this.f.startCount===this.cache.flight&&this.cache.track===this.track&&this.f.time>=this.cache.start&&this.f.time-this.cache.start<1800?this.cache:undefined}
 prepare(){
  if(this.current)return
  if(this.pending)return this.pending
  const {f,track}=this,seed=f.e.snapshot(),flight=f.startCount
  const input={seed,observer:coastReason(f,f.time+60)?undefined:f.snapshot()}
  this.pending=new Promise<void>(resolve=>{
   let worker:Worker|undefined,id:ReturnType<typeof setTimeout>,done=false
   const complete=(data:AlignmentEvent[])=>{
    if(done)return
    done=true;clearTimeout(id);worker?.terminate()
    const events=data.map(alignmentEvent).concat(activityEvents(seed.time)).sort((a,b)=>a.peak-b.peak)
    this.cache={start:seed.time,flight,track,events};resolve()
   }
   const fallback=()=>{
    if(done)return
    try{complete(predictSky(input))}catch{complete([])}
   }
   if(typeof Worker==='undefined'){fallback();return}
   try{
    worker=new Worker(new URL('./events/predict.worker.ts',import.meta.url),{type:'module'})
    worker.onmessage=({data})=>complete(data)
    worker.onerror=fallback
    id=setTimeout(fallback,10000);worker.postMessage(input)
   }catch{fallback()}
  }).finally(()=>{this.pending=undefined})
  return this.pending
 }
 next(eclipse=false,here=false){
  return this.current?.events.find(e=>e.peak>=this.f.time&&(here?
   e.alignment?.local&&luminous(e.alignment.source):!eclipse||e.id==='eclipse'&&!e.alignment?.local))
 }
 read(eclipse=false,here=false){
  if(!this.current)return 'The flight changed while I calculated the forecast. Ask for the next event again.'
  const e=this.next(eclipse,here)
  if(!e&&here)return coastReason(this.f,this.f.time+60)||'No complete eclipse of a star was found from this location in the forecast window.'
  if(!e)return 'No matching event in this seven-day forecast. Check the event calendar.'
  if(e.alignment?.local)return 'From your '+(e.alignment.local==='site'?'landing site':'orbit')+', '+e.title+
   ' peaks in '+duration(e.peak-this.f.time,true)+'. '+number(100*e.alignment.obscured,2)+' percent of '+B[e.alignment.source].name+
   ' is hidden at maximum. Say “Show eclipses from here” for the local forecast.'
  const desc=e.kind==='Simulated'?'Synthetic solar activity. ':e.alignment?B[e.alignment.screen].name+' blocks '+number(e.alignment.obscured*100)+'% of the visible disk. ':''
  return e.title+' peaks in '+duration(e.peak-this.f.time,true)+' on '+dateLabel(e.peak,true)+' at '+clock(e.peak)+' simulation time. '+desc+'Say “Show '+(e.id==='eclipse'?'the next eclipse':e.id==='occultation'?'an occultation':e.title)+'” to preview.'
 }
}
