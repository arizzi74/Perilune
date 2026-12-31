import type {Flight} from '../../sim/flight'
import {elapsed,icon,fmt,type Icon} from '../../ui/icons'
import {phasingPlan} from './sortie'

type Command=(action:string,label:string,i:Icon,primary?:boolean,disabled?:boolean)=>string
export function lunarState(f:Flight){
 const {s}=f,m=s.sortie
 if(!m||m.phase==='complete'||s.destroyed)return 'ready'
 if(m.phase==='stack')return 'joined'
 if(s.station?.id==='csm')return s.station.docked?'captured':'approach'
 if(s.onGround)return 'landed'
 if(m.transfer)return m.transfer.stage
 if(s.descent||m.phase==='return')return 'orbit'
 return 'released'
}
export function lunarTools(f:Flight,btn:Command){
 const {s}=f,state=lunarState(f),ph=s.sortie?.transfer
 switch(state){
  case 'joined':return {title:'Apollo + Eagle',hint:'100 km orbit',buttons:btn('release','Release Eagle','ArrowUpRight',true)}
  case 'released':return {title:'Eagle',hint:'Descent ready',buttons:btn('land','Land','ArrowDownToLine',true)+btn('jump','Rejoin','Orbit')}
  case 'landed':return {title:'Lunar surface',hint:'Ascent stage ready',buttons:btn('walk','Walk','Footprints')+btn('stage','Lift off','ArrowUpFromLine',true)}
  case 'wait':case 'transfer':case 'brake':{
   const countdown=ph!.stage==='wait'?ph!.wait:Math.max(0,ph!.arrival-f.time)
   return {title:state==='wait'?'Phasing orbit':state==='transfer'?'Transfer arc':'Braking',hint:elapsed(countdown,false)+' left',buttons:btn('cancel-phase','Stop','X')}
  }
  case 'orbit':return {title:'Ascent stage',hint:'Δv '+fmt(s.deltaV)+' m/s',buttons:btn('lunar','Rendezvous','Orbit',true)}
  case 'approach':return {title:'Final approach',hint:'Match velocities',buttons:btn('active','Docking controls','Crosshair',true)}
  case 'captured':return {title:'Crew transfer',hint:'Docked to Apollo',buttons:btn('crew','Board Apollo','LogOut',true)}
  default:return {title:'Lunar sortie',hint:'Lunar orbit',buttons:btn('lunar-start','Start lunar sortie','Rocket',true)}
 }
}
export function lunarConsole(f:Flight,btn:Command){
 const state=lunarState(f),tools=lunarTools(f,btn)
 const plan=state==='orbit'?phasingPlan(f):undefined
 const stage=['joined','released','landed','orbit','approach','captured'].indexOf(state)
 const labels=['Separate','Descend','Lift off','Rendezvous','Dock','Transfer']
 const steps=labels.map((label,j)=>'<li class="'+(j===stage?'now':stage>j?'done':'')+'">'+
  '<span>'+(stage>j?icon('Check',13):j+1)+'</span>'+label+'</li>').join('')
 const body=state==='orbit'&&plan?
  '<p>Coast in the lower orbit until Eagle catches Apollo. The flight computer plans a transfer and fires the engines to match velocities. Dock manually or engage assist at the end.</p>'+
  (plan.ready?'<section class="st-telemetry"><div><small>Coast</small><b>'+elapsed(plan.wait,false)+'</b></div><div><small>Transfer</small><b>'+elapsed(plan.duration,false)+'</b></div>'+
  '<div><small>Est. Δv</small><b>'+fmt(plan.cost)+' m/s</b></div><div><small>Reserve now</small><b>'+fmt(f.s.deltaV)+' m/s</b></div></section>':'<p>For a powered rendezvous, enter a circular equatorial orbit between 30 and 65 km.</p>')+
  '<p>The jump drive can also match the orbit and deliver you about 100 m from Apollo.</p>':
  '<p>Take the crew from Apollo to the lunar surface. Eagle carries two separate fuel supplies. Leave the descent stage on the Moon when you lift off.</p>'+
  '<p>Return via a 45 km parking orbit. Choose a powered rendezvous with time acceleration or a short jump, then dock and board the command module.</p>'
 const buttons=plan?btn('jump','Rendezvous jump','ChevronsRight')+btn('phase','Fly transfer','Orbit',true,!plan.ready||plan.cost+32>f.s.deltaV):tools.buttons
 return '<section class="st-deck"><div class="st-art" style="background-image:url('+import.meta.env.BASE_URL+'vehicles/eagle.webp)"></div>'+
  '<div><small>Moon · Apollo CSM / LM</small><h3>'+tools.title+'</h3><p>'+(state==='ready'?'Starting replaces the current flight.':tools.hint)+'</p></div></section>'+
  '<ol class="st-steps">'+steps+'</ol><div class="st-copy">'+body+'</div>'+
  '<div class="st-row">'+buttons+'</div>'+
  '<footer>'+btn('select','All stations','Orbit')+'<a target="_blank" rel="noopener" href="https://www.nasa.gov/wp-content/uploads/static/history/alsj/LM04_Lunar_Module_ppLV1-17.pdf">NASA · Lunar module</a></footer>'+
  '<details class="st-help"><summary>About this mission</summary><p>This fictional sortie borrows Apollo-era dimensions and propulsion. The command module is kept on an ideal circular orbit. Eagle uses the local gravity model, a throttling descent engine and a simplified ascent motor. The landing site, burn sequence and docking limits are for this simulation.</p></details>'
}
