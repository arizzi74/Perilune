import type {Flight} from '../../sim/flight'
import {vehicles} from '../../sim/vehicles'
import {fmt,elapsed,type Icon} from '../../ui/icons'
import {crewCount,rescueBlock,rescueGap,seats,standOff} from './rescue'

type Button=(action:string,label:string,i:Icon,primary?:boolean,disabled?:boolean)=>string
export function rescueTools(f:Flight,button:Button){
 const {s}=f,t=s.rescue!,standby=t.status==='standby',docked=t.status==='latched'
 const title=docked?'Rescue docked':standby?'Rescue ready':'Dragon inbound'
 const gap=rescueGap(s),closing=-t.u[1]
 const hint=docked?t.crew+' crew · Secure':standby?fmt(gap)+' m · Training':fmt(gap,1)+' m · '+fmt(closing,2)+' m/s'
 const buttons=standby?button('rescue-eva','EVA','Footprints')+button('rescue-dock','Dock','Crosshair',true):
  docked?button('rescue','Transfer crew','LogOut',true):button('rescue-stop','Abort','X')
 return {title,hint,buttons}
}
export function rescueConsole(f:Flight,button:Button){
 const {s}=f,t=s.rescue,m=s.rescued,block=rescueBlock(f)
 const count=t?.crew??crewCount(s),pair=count>seats,docked=t?.status==='latched'
 const controls=t?rescueTools(f,button):undefined
 const summary=controls?.hint??(block||'Ready for formation flight')
 const ship=s.spec.name,pilots=pair?'two Dragons':'Dragon'
 const history=m&&!t?'<div class="st-copy"><p><b>'+m.crew+' rescued from '+vehicles[m.vehicle].name+'</b> · '+
  (m.eva?'Spacewalk':'Docking')+' · '+elapsed(Math.max(0,f.time-m.epoch),false)+' ago. '+
  (m.crew>seats?'Six crew in your capsule. Six departed aboard the second Dragon.':'All crew are aboard this capsule.')+'</p></div>':''
 const training='<p>A training scenario places '+(pair?'two uncrewed Dragons':'an uncrewed Dragon')+
  ' '+standOff+' m above the airlock. Your flight and crew clock continue. The rescue craft can dock under its own power, or you can cross by tether.</p>'
 const steps=t?.status==='standby'?'<p><b>Dock</b> for automatic capture in about 31 seconds. <b>EVA</b> opens the airlock controls. Vent the chamber, go outside, then approach and board the capsule. The rest of the crew follows.</p>':
  docked?'<p><b>Confirm evacuation.</b> Transfer '+count+' crew to '+pilots+' and abandon '+ship+'. This ends your flight in that hull. Your new capsule will separate under spring pressure.</p>':
  t?'<p>Dragon is braking with its maneuvering jets. Return to flight to continue. Transfer requires confirmation after the latches close.</p>':training
 const supplies='<p>Six seats per capsule in this simulation. '+(pair?'You will fly the lead capsule with six crew. The second takes the other six. ':'')+
  'Boarding leaves '+ship+' behind'+(s.sortie&&s.sortie.phase!=='complete'?' and ends the lunar sortie':'')+'. Each Dragon carries 15.1 kg of oxygen, a separate battery and two repair kits. Exposure and medical risk follow the crew.</p>'
 const actions=!t?button('rescue-call','Begin drill','Rocket',true,!!block):docked?
  button('rescue-board','Board Dragon','LogOut',true):controls!.buttons
 return '<section class="st-deck"><div class="st-art" style="background-image:url('+import.meta.env.BASE_URL+'vehicles/dragon.webp)"></div>'+
 '<div><small>Rescue training · '+count+' crew</small><h3>'+(controls?.title??(pair?'Two rescue capsules':'Crew Dragon'))+'</h3><p>'+summary+'</p></div></section>'+
 history+'<div class="st-copy">'+steps+(docked?'':supplies)+'</div><div class="st-row">'+
 (t&&t.status!=='closing'?button('rescue-stop','End drill','X'):button('close','Flight','Eye'))+actions+'</div>'+
 '<footer>'+button('select','All stations','Orbit')+'<a href="https://www.nasa.gov/humans-in-space/spaceships-and-rockets/commercial-crew-spacecraft/" target="_blank" rel="noopener">NASA · Commercial Crew</a></footer>'+
 '<details class="st-help"><summary>About the drill</summary><p>NASA missions carry up to four people on Dragon. The six-seat layout, local arrival, temporary adapters and EVA transfer are fictional. The second capsule mirrors the lead and departs independently. You control the lead module after transfer.</p></details>'
}
