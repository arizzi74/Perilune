// Optional crew systems. Units are simulation values for a representative
// occupied pressure module per ship. Radiation is an exposure index, not dose.
import type {Flight} from '../sim/flight'
import type {Craft} from '../sim/ship'
import {clamp} from '../sim/math'
import {isCompact} from '../sim/world'
import {starlight,powerBudget} from './power'
import {compactReadings} from '../sim/telemetry'
import {isCarrier,vehicles} from '../sim/vehicles'

export const systemsList=['engine','power','hull','avionics','radiator','life support'] as const
export type Component=typeof systemsList[number]
export const positions=['stern','port','starboard','bow','dorsal','ventral']
export const componentNames=['Propulsion','Power bus','Pressure hull','Guidance','Radiators','Life support']
export const incidents=[
 {id:'hull',name:'Cabin leak',help:'Isolate the damaged compartment before going outside.'},
 {id:'power',name:'Power loss',help:'Shed loads, then repair the port power bus.'},
 {id:'engine',name:'Engine failure',help:'The main drive is offline. The maneuvering jets still work.'},
 {id:'radiator',name:'Coolant leak',help:'Stop the engines and reduce the heat load.'},
 {id:'avionics',name:'Computer trip',help:'Guidance is offline. Use manual control or reset the guidance bus.'},
 {id:'life support',name:'Scrubber loss',help:'Repair the ventral life support unit to restore CO₂ removal.'},
 {id:'solar',name:'Particle storm',help:'Use the storm shelter. The burst passes after ten minutes.'}
] as const
export type Incident=typeof incidents[number]['id']
export type Habitat={
 enabled:boolean
 health:number[]
 pressure:number
 co2:number
 temp:number
 battery:number
 capacity:number
 oxygen:number
 supply:number
 parts:number
 lowPower:boolean
 isolated:boolean
 shelter:boolean
 storm:number
 exposure:number
 danger:number
 age:number
 next:number
 count:number
 alarms:number
 lastAlarm:string
 energyRate:number
 oxygenRate:number
 crew:number
}
function moduleFor(s:Craft):Habitat{
 // Resource values model the crew compartment, not an entire fleet.
 const carrier=isCarrier(s.vehicle),upper=s.vehicle==='starship'
 const crew=s.vehicle==='viper'?vehicles.viper.crew:carrier?12:upper?6:2
 const capacity=carrier?2200:upper?360:72
 const supply=crew*(carrier?540:upper?105:18)*.84
 return {enabled:true,health:systemsList.map(()=>1),pressure:101.3,co2:.06,temp:294,battery:capacity,capacity,
  oxygen:supply,supply,parts:carrier?24:upper?8:4,lowPower:false,isolated:false,shelter:false,storm:0,exposure:0,
  danger:0,age:0,next:36*3600,count:0,alarms:0,lastAlarm:'',energyRate:0,oxygenRate:0,crew}
}
export function configure(s:Craft,on:boolean){
 if(!s.services&&on)s.services=moduleFor(s)
 if(s.services)s.services.enabled=on
 return s.services
}
export function survival(f:Flight){return f.s.services?.enabled?f.s.services:undefined}
export function damage(f:Flight){
 const h=survival(f)
 if(!h)return []
 return systemsList.map((system,i)=>({system,health:h.health[i],location:positions[i]})).filter(x=>x.health<.99999)
}
export function repair(f:Flight,system:string,amount:number){
 const h=survival(f),i=systemsList.indexOf(system as Component)
 if(!h||i<0||!Number.isFinite(amount)||amount<=0||h.health[i]>=1||h.parts<=0||f.s.destroyed)return false
 // Charge a kit when the repair completes so hold-to-repair works per frame.
 h.health[i]=clamp(h.health[i]+amount)
 if(h.health[i]>=.99999){
  h.health[i]=1;h.parts--
  if(system==='hull')h.isolated=false
  f.note(componentNames[i]+' restored · '+h.parts+' kits left','good')
 }
 return true
}
export function emergency(f:Flight,kind:Incident){
 const h=survival(f),item=incidents.find(i=>i.id===kind)
 if(!h||!item||f.s.destroyed||f.plunge||f.jump)return false
 const i=systemsList.indexOf(kind as Component)
 if(kind==='solar')h.storm=600
 else if(i>=0)h.health[i]=0
 if(kind==='engine'||kind==='avionics'){
  f.cancel(true);f.setThrottle(0)
  if(kind==='avionics')f.s.control='free'
 }
 h.count++;h.lastAlarm=item.name
 const paused=f.paused
 f.setRate(1);f.paused=paused
 f.note(item.name+' · '+item.help,'warn')
 return true
}
export function setService(f:Flight,key:string){
 const h=survival(f)
 if(!h)return
 if(key==='isolate')h.isolated=!h.isolated
 if(key==='power')h.lowPower=!h.lowPower
 if(key==='shelter')h.shelter=!h.shelter
 if(key==='backup'&&h.health[3]<.25&&h.battery>=1){
  h.battery-=1;h.health[3]=.55
  f.note('Backup navigation computer online','good')
 }
}
export function serviceShip(s:Craft){
 const h=s.services
 if(!h)return
 h.health.fill(1);h.oxygen=h.supply;h.battery=h.capacity;h.pressure=101.3;h.co2=.06;h.temp=294
 h.parts=moduleFor(s).parts;h.danger=0;h.isolated=false;h.lastAlarm=''
}
export const avionicsDown=(s:Craft)=>!!(s.services?.enabled&&(s.services.health[3]<.25||s.services.battery<=0))
export function irradiance(f:Flight){
 return starlight(f).received
}
export function alarm(h:Habitat){
 if(h.pressure<52)return 'Cabin pressure critical'
 if(h.co2>1.3)return 'CO₂ rising'
 if(h.oxygen<=0)return 'Oxygen exhausted'
 if(h.temp>=325)return 'Cabin overheated'
 if(h.exposure>=95)return 'Exposure critical'
 if(h.battery<=0)return 'Emergency cells only'
 if(h.health[2]<.9&&!h.isolated)return 'Cabin leak'
 if(h.storm>0&&!h.shelter)return 'Take shelter'
 if(h.battery<h.capacity*.14)return 'Power reserve low'
 if(h.oxygen<h.supply*.12)return 'Oxygen reserve low'
 if(h.temp>=313)return 'Cabin warming'
 const i=h.health.findIndex(x=>x<.95)
 return i<0?'':componentNames[i]+(h.health[i]<.25?' offline':' degraded')
}
// Integrate against crew proper time. Large coasts use the same orbit and
// environment snapshots as the live CPU forecast. Air and energy stores
// never increase by toggling the mode or switching to the PL-01.
export function updateServices(f:Flight,delta:number):string{
 const h=survival(f),s=f.s,d=f.d
 if(!h||!Number.isFinite(delta)||delta<=0||s.destroyed||f.plunge)return ''
 const dt=delta*(isCompact(d.id)?compactReadings(d).clockRatio:1)
 if(!(dt>0))return ''
 const [engine,,hull,avionics,radiator,life]=h.health
 const budget=powerBudget(f,h)
 const sun=clamp(budget.light.received,0,20),burn=clamp(s.burn)
 const storm=Math.min(dt,h.storm)
 h.storm=Math.max(0,h.storm-dt);h.age+=dt
 h.energyRate=budget.net
 h.battery=clamp(h.battery+h.energyRate*dt/3600,0,h.capacity)
 const running=h.battery>0
 const support=running?life:0
 const leak=(1-hull)**2*(h.isolated?.001:1)
 const rate=h.crew*.84/86400
 // A fraction of consumed oxygen is recovered by the powered system.
 h.oxygenRate=rate*(1-support*.55)+leak*.003*h.crew
 h.oxygen=Math.max(0,h.oxygen-h.oxygenRate*dt)
 const fill=running&&h.oxygen>0&&leak<.01?dt*.15:0
 h.pressure=clamp(h.pressure*Math.exp(-dt*leak/245)+fill,0,101.3)
 h.co2=clamp(h.co2+dt*(.000065-support*.00018),.06,5)
 const waste=(h.lowPower?.52:1)+burn*1.6+Math.min(.9,Math.max(0,s.skin-600)/1500)
 const cooling=radiator*(running?1:.05)
 const rise=.020*waste
 const k=.0019*cooling
 h.temp=k>1e-8?284+rise/k+(h.temp-284-rise/k)*Math.exp(-k*dt):h.temp+rise*dt
 const ion=d.id==='io'||d.id==='europa'||d.id==='jupiter'?1.8:0
 const shield=h.shelter?.08:1
 h.exposure=Math.max(0,h.exposure+(storm*.21+dt*(ion+Math.max(0,sun-3)*.07)/3600)*shield-dt*.17/3600)
 if(s.load>9)h.health[2]=Math.max(0,hull-dt*clamp((s.load-9)/145)*.004)
 if(burn>.6&&s.skin>1100)h.health[0]=Math.max(0,engine-dt*.001)
 if(s.skin>1200&&h.health[4]<.3)s.ablation+=dt*.00012
 const risk=h.oxygen<=0||h.pressure<35||h.co2>2||h.temp>334||h.exposure>=100
 h.danger=clamp(h.danger+dt*(risk?1:-2),0,100)
 if(h.danger>=90)return 'Crew incapacitated · '+(alarm(h)||'Life support lost')
 if(s.ablation>=1)return 'Heat shield exhausted'
 if((!running||avionics<.25)&&f.ap&&!f.jump){f.cancel(true);s.throttle=0;f.note('Autopilot disconnected · Avionics offline','warn')}
 const warning=alarm(h)
 if(warning!==h.lastAlarm){
  h.lastAlarm=warning
  if(warning){f.note(warning+' · Check crew systems','warn');f.setRate(1)}
 }
 // A reproducible schedule for training. Failure times are not reliability estimates.
 if(h.age>=h.next&&!warning&&!f.ap&&!f.jump&&!s.onGround&&d.alt>d.b.atmos+10000){
  const cycle:Incident[]=['power','solar','hull','radiator','avionics','engine','life support']
  h.next=h.age+(44+(h.count*31)%56)*3600
  emergency(f,cycle[h.count%cycle.length])
 }
 return ''
}
