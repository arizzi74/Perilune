import type {Flight,Course,Propulsion} from '../sim/flight'
import {B,isGiant,isFrontier} from '../sim/world'
import {isImperial,worldOf} from '../imperium/orbits'
import {isDuneVehicle,hasDedicatedDrive} from '../sim/vehicles'
import {isPort} from '../sim/heighliner'
import {otherGiant} from '../sim/survey'
import {warpLevel} from '../sim/warp-pilot'
import {driveMarks} from '../sim/drive'
import {solarRoute} from '../sim/solar-transfer'
import {lunarRoute,methods,propulsionNames,routeConstraint,exitHeight,defaultMethod,departureGate,networkPort,lunarParking,gateway,parkAtJupiter,viaJupiter,viaEarth} from '../sim/propulsion'
import {icon,fmt,esc,type Icon} from './icons'
import './power-plan.css'

const marks:Record<Propulsion,Icon>={conventional:'Flame',warp:'Wind',jump:'Aperture',heighliner:'Orbit'}
export function fieldPicker(f:Flight,level=warpLevel(f.s)){
 if(!hasDedicatedDrive(f.s.vehicle))return ''
 const options=driveMarks.map((text:string,n:number)=>n?'<option value="'+n+'"'+(n===level?' selected':'')+'>'+text+'</option>':'').join('')
 return '<label class="setting cruise-select">'+icon('Activity',16)+'<span>'+(f.s.vehicle==='asterion'?'Alcubierre field':'Warp field')+
  ' · speed limit</span><select id="cruise-level" aria-label="Warp speed limit">'+options+'</select></label>'
}
export function propulsionPicker(f:Flight,course:Course){
 const method=course.propulsion??defaultMethod(f,course.target,course.mode)
 const options=methods.map(key=>{
  const selected=key===method
  const reason=routeConstraint(f,{...course,propulsion:key,inc:undefined})
  return '<button type="button" class="method-'+key+(reason?' unavailable':'')+'" aria-pressed="'+selected+'" data-action="propulsion/'+key+'"'+
   (reason?' title="'+esc(reason)+'"':'')+'>'+icon(marks[key],18)+'<span>'+propulsionNames[key]+'</span></button>'
 }).join('')
 return '<section class="propulsion" aria-label="Propulsion"><div class="drive-head"><small>Propulsion</small><span>'+esc(f.s.spec.name)+'</span></div>'+
  '<div class="drive-options">'+options+'</div>'+(method==='warp'?fieldPicker(f,course.fieldLevel):'')+'</section>'
}
export function travelDetails(f:Flight,course:Course){
 const {mode,target:id,propulsion:method}=course,{s}=f,b=B[id],remote=s.primary!==id||s.deep
 const land=mode==='land'||mode==='entry',body=esc(b.name)
 const standard=method==='conventional',link=method==='heighliner',warp=method==='warp'
 let label=warp?'Continuous warp':link?'Heighliner passage':standard?'Main engines':'Dimensional jump'
 let detail=''
 let engage=land?mode==='entry'?'Begin entry':id==='miller'?'Begin splashdown':'Begin landing':standard?'Fly to orbit':'Jump to orbit'
 if(link){
  engage='Fly via Heighliner'
  const a=departureGate(f),b=networkPort(id)
  if(a&&b&&a!==b&&!routeConstraint(f,course)){
   const current=esc(B[a].name),port=esc(B[b].name)
   label=(f.liners.pilot?'Tunnel':(a!==s.primary?'Transfer → ':'')+'Approach → Tunnel')+' → '+(id===b?(land?'Descent':'Orbit'):'Transfer')
   const departure=a!==s.primary?'Fly to '+current+' under engine power. ':''
   detail=departure+(f.liners.pilot?'Enter the tunnel.':'Intercept the '+current+' Heighliner and fly through.')+
    ' Exit '+fmt(exitHeight(b),0)+' km above '+port+'.'
   if(course.refuel)detail+=' Meet a tender for a 150 s fuel stop.'
   if(b!==id)detail+=' Use the engines to transfer to '+body+'.'
   const from=f.liners.links[a],to=f.liners.links[b]
   if(from!==b)detail+=' The two previous gates at '+esc(B[from].name)+' and '+esc(B[to].name)+' will link to each other.'
  }else if(!isPort(id)&&gateway(id)&&a!==gateway(id)){
   const near=gateway(id)!
   return {engage,description:'<button data-action="choose/'+near+'" class="gate-alternative">'+icon('Orbit',17)+'Plan to '+esc(B[near].name)+' instead'+icon('ChevronRight',15)+'</button>'}
  }
 }else if(warp){
  engage='Engage warp'
  detail=hasDedicatedDrive(s.vehicle)?'Follow a continuous course. The field slows near bodies and matches your chosen orbit. Steer to take control.':''
 }else if(standard&&remote){
  engage='Start transfer'
  if(lunarRoute(f,id)){
   detail=land?'Leave lunar orbit and target the Earth entry corridor.':'Depart lunar orbit, brake into high Earth orbit and adjust to the requested altitude.'
   engage=land?'Start Earth return':'Return to orbit'
  }else if(solarRoute(s.primary,id)||viaEarth(f,id)||viaJupiter(f,id)){
   label='Solar transfer'
   const first=viaEarth(f,id)?'Return to high Earth orbit first. ':
    viaJupiter(f,id)||parkAtJupiter(f,id)?'Establish a parking orbit 144,000 km above Jupiter. ':''
   detail=first+'Fire the departure burn, coast around the Sun, correct course and brake into '+body+' orbit.'
  }else if(id==='jupiter'){
   label='Jupiter transfer'
   detail='Leave moon orbit on an elliptical path around Jupiter. Set your closest approach above the 1-bar level.'
  }else{
   if(id==='moon')engage='Start lunar transfer'
   detail=(lunarParking(f,id)?'Lower to a 420 km parking orbit. ':'')+'Wait for a launch window, fire the engines and brake into '+body+' orbit.'
  }
 }else if(!standard){
  detail='Jump directly to '+body+' orbit in 3.45 seconds. Arrival velocity is matched by the drive.'
  if(land)engage='Jump and '+(mode==='entry'?'enter':'land')
 }else if(!land)detail='Adjust your orbit with the main engines.'
 if(land){
  let final=mode==='entry'?'Deorbit, deploy the heat shield and descend under parachutes.':'Brake, deploy the landing gear and touch down under power.'
  if(isGiant(id))final='Descend through the clouds toward the 1,000-bar hull limit. No return.'+(otherGiant(id)?' Extreme heating can destroy the shield first.':'')
  else if(isImperial(id)&&isDuneVehicle(s.vehicle))final='Follow the rotating landing corridor to '+esc(worldOf(id).site)+'. Take control at any time.'
  else if(isFrontier(id))final='Deorbit, deploy the heat shield and '+(id==='miller'?'splash down in the ocean':id==='mann'?'land on ice':'touch down in the desert')+'.'
  else if(s.vehicle==='starship'&&b.atmos)final=id==='earth'?'Retain up to 75 t of landing propellant, enter belly first and flip for a powered landing.':'Excess landing propellant is offloaded. Use the flaps and engines for descent.'
  else if((['mars','pluto','triton'].includes(id)||isDuneVehicle(s.vehicle))&&b.atmos)final='Use engine braking for a powered landing.'
  detail+=(detail?' ':'')+final
 }
 if(f.s.onGround&&remote)detail='Launch from '+esc(f.d.b.name)+' first. '+detail
 const refusal=routeConstraint(f,course)
 const description=refusal?'':'<div class="plan-note">'+icon(marks[method??'conventional'],18)+'<div><strong>'+label+'</strong><p class="note">'+detail+'</p></div></div>'
 return {engage,description}
}
