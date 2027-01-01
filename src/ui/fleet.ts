import {vehicleIds,vehicles,canLandVehicle,isCarrier,carrierName,hasDedicatedDrive,isDuneVehicle,type VehicleId} from '../sim/vehicles'
import {vehicleForScenario,type Flight,type Scenario} from '../sim/flight'
import {B,type Id} from '../sim/world'
import {G0} from '../sim/math'
import {icon,iconBtn,fmt,dist,type Icon} from './icons'
import {withinReach} from './docking'

export function knownVehicle(id:unknown):id is VehicleId{
 return vehicleIds.includes(id as VehicleId)
}
export function startingVehicle(query:string):VehicleId{
 const id=new URLSearchParams(query).get('vehicle')?.toLowerCase()
 if(capsuleSelected(query))return 'pl01'
 if(knownVehicle(id))return id
 try{
  const saved=localStorage.getItem('perilune.vehicle')
  if(knownVehicle(saved))return saved
 }catch{}
 return 'pl01'
}
export const shortVehicle={
 pl01:'PL-01',asterion:'Asterion',enterprise:'Enterprise',ornithopter:'Kite',lighter:'Lighter',ixian:'Courier',aurora:'Aurora',lyra:'Lyra',starship:'Starship',galactica:'Galactica',viper:'Viper',apollo:'Apollo',eagle:'Eagle',shuttle:'Shuttle',dragon:'Dragon',soyuz:'Soyuz',nuclear:'Kestrel',modular:'Meridian'
} as const
type InventoryId=VehicleId|'selene'
const fleetOrder:InventoryId[]=[...Object.keys(shortVehicle) as VehicleId[],'selene']
const inventoryName=(id:InventoryId)=>id==='selene'?'Selene capsule':vehicles[id].name
export function capsuleSelected(query:string){
 const key=new URLSearchParams(query).get('vehicle')
 if(key)return key==='selene'
 try{return localStorage.getItem('perilune.vehicle')==='selene'}catch{return false}
}
const manifest={
 ornithopter:{type:'Imperium · Scout',body:'Fly a spacefaring ornithopter over Arrakis. Eight wings beat in dense air and sweep back as the skids settle on the sand.',note:'Fictional performance · Engines cycle the wings. Fold them for a closer look at the hinges.',cap:'Suspensors · Variable sweep'},
 lighter:{type:'Imperium · Freight',body:'Bring six sealed spice holds from orbit to the surface. Deploy the outriggers to shift thrust from the stern to four ventral suspensors.',note:'Fictional performance · Allow room to turn. The loaded hull responds slowly to attitude changes.',cap:'Heavy lift · Powered landing'},
 ixian:{type:'Imperium · Courier',body:'Fly to the workshops of Ix. The navigation rings turn in opposite directions and separate as the drive powers up.',note:'Fictional performance · Use the long-range drive for orbital burns and suspensors for touchdown.',cap:'Ixian drive · Powered landing'},
 pl01:{type:'Orbital lander',body:'Land on rocky worlds or explore gas giants with a deployable heat shield and parachutes.',note:'Experimental craft',cap:'Deep atmosphere'},
 starship:{type:'Reusable upper stage',body:'Use six Raptor engines. Enter belly first, then flip for a powered landing.',note:'SpaceX dimensions · Estimated flight model',cap:'Powered landing'},
 asterion:{type:'Alcubierre explorer',body:'Steer a bubble between twin field rings at up to 1,000,000 c. Switch to trim for precise orbital burns.',note:'Experimental simulation · Vacuum only. Watch the field temperature during sustained use.',cap:'Alcubierre drive'},
 enterprise:{type:'Galaxy-class explorer',body:'Pilot NCC-1701-D on impulse in orbit. In open space, engage the twin warp nacelles for speeds up to 1,000,000 c.',note:'Fictional flight model · Vacuum only. Mass and sublight performance are simulation estimates.',cap:'Impulse engines · Warp drive'},
 aurora:{type:'Deep survey flagship',body:'Survey distant systems from a panoramic bridge. Cross space on split fold coils, trim the orbit with hydrogen-fueled fusion torches and send the PL-01 to the surface.',note:'Long burns heat the drive and reduce thrust. Coast to cool the radiators.',cap:'Fusion propulsion · Fold drive'},
 lyra:{type:'Choir expedition vessel',body:'Pilot a Choir vessel with swept field sails and a ring-shaped magnetic nozzle. The sails change shape during a dimensional jump.',note:'The plasma drive expels ionized hydrogen. Use the maneuvering jets for small orbit corrections.',cap:'Magnetic plasma propulsion'},
 viper:{type:'Single-seat interceptor',body:'Turn on reaction jets. Thrust in any direction while your momentum carries you downrange. Deploy from Galactica to practise recovery.',note:'Fictional craft · Estimated performance',cap:'Three sublight engines'},
 galactica:{type:'Fleet carrier',body:'Launch a Viper from the starboard tube or deploy a PL-01 for surface trips.',note:'Original design · Fictional performance',cap:'Orbital operations'},
 apollo:{type:'Command and service modules',body:'Trim a lunar orbit with the service propulsion engine, or practice a precision rendezvous.',note:'Apollo 11 era · Combined orbital stack',cap:'Orbital operations'},
 eagle:{type:'Lunar module',body:'Land on an airless world, then separate the ascent stage to return to orbit.',note:'Separate ascent tank · Simplified lunar lander',cap:'Airless landing'},
 shuttle:{type:'Winged orbiter',body:'Maneuver on two orbital engines. Align the docking collar above the cargo bay for capture.',note:'Orbiter only · No runway or atmospheric phase',cap:'Orbital operations'},
 dragon:{type:'Commercial crew capsule',body:'Use short Draco pulses to refine your approach. The trunk stays attached throughout the flight.',note:'SpaceX dimensions · Estimated maneuvering model',cap:'Orbital operations'},
 soyuz:{type:'Crew transport',body:'Move between orbital waypoints with the three-module Soyuz and its wing-mounted solar arrays.',note:'TMA configuration · No stage separation',cap:'Orbital operations'},
 nuclear:{type:'Nuclear thermal cruiser',body:'Trade acceleration for range with three high-efficiency hydrogen engines and a long shielded spine.',note:'Original concept · Estimated thermal rocket performance',cap:'Nuclear propulsion'},
 modular:{type:'Interplanetary transport',body:'Fly a modular stack of laboratories, cargo pods and cryogenic tanks between worlds.',note:'Original concept · Hydrolox propulsion',cap:'Interplanetary operations'}
}
const currentBody=(f:Flight):Id=>f.d.id==='sun'?'earth':f.d.id
const stats=(label:string,value:string,unit:string)=>`<div><small>${label}</small><span>${value} <em>${unit}</em></span></div>`
function strip(selected:InventoryId){
 const n=fleetOrder.indexOf(selected)
 const page=Math.min(fleetOrder.length-3,Math.floor(n/3)*3)
 const prev=fleetOrder[(n+fleetOrder.length-1)%fleetOrder.length],next=fleetOrder[(n+1)%fleetOrder.length]
 return `<div class="fleet-index">
  <button type="button" aria-label="Previous vehicle" data-action="pick-vehicle/${prev}/previous">${icon('ArrowLeft',16)}</button>
  <select id="fleet-select" aria-label="All vehicles">${fleetOrder.map((id,i)=>'<option value="'+id+'" '+(id===selected?'selected':'')+'>'+String(i+1).padStart(2,'0')+' · '+inventoryName(id)+'</option>').join('')}</select>
  <button type="button" aria-label="Next vehicle" data-action="pick-vehicle/${next}/next">${icon('ArrowRight',16)}</button>
 </div><div class="fleet-options" role="group" aria-label="Select vehicle">${fleetOrder.slice(page,page+3).map(id=>
 `<button data-action="pick-vehicle/${id}" type="button" aria-label="${inventoryName(id)}" aria-pressed="${id===selected}">
   <img alt="" src="${import.meta.env.BASE_URL}vehicles/${id}.webp"><span>${id==='selene'?'Selene':shortVehicle[id]}</span>
   ${id===selected?icon('Check',14):''}
  </button>`).join('')}</div>`
}
function launch(f:Flight,id:VehicleId){
 const start=currentBody(f)
 const allowed=vehicleForScenario(start,id)===id
 return allowed?`<button data-action="start/${start}" class="primary bay-launch">${icon('Rocket',18)}Start in ${B[start].name} orbit</button>`:
  '<p class="bay-warning">This orbit has too little clearance for '+vehicles[id].name+'. Choose another starting orbit.</p>'
}
// Each example is an ordinary starting preset. Opening a bookmark or
// inspecting a model leaves the active flight untouched until a pilot taps.
function exampleFlight(f:Flight,id:VehicleId){
 if(id==='viper'||id==='galactica')return '<button data-action="journey/viper" class="secondary example-flight">'+icon('Rocket',16)+'Launch Viper from Galactica</button>'
 if(isDuneVehicle(id)){
  const [world,name]=id==='ornithopter'?['arrakis','Arrakis']:id==='ixian'?['ix','Ix']:['caladan','Caladan']
  return '<button data-action="imperium-descent/'+world+'/'+id+'" class="secondary example-flight">'+icon('ArrowDownToLine',16)+name+' descent</button>'
 }
 const [scenario,label,symbol]:[Scenario,string,Icon]=
  id==='pl01'?['jupiter-storm','Jupiter storm','Wind']:
  id==='starship'?['earth-entry','Earth entry','Flame']:
  f.d.id==='moon'?['io','Io orbit','Orbit']:['moon','Moon orbit','Orbit']
 return `<button data-action="start/${scenario}" class="secondary example-flight" aria-label="Start ${label}">${icon(symbol,16)}${label}</button>`
}
export function vehiclePicker(f:Flight,id:VehicleId,capsule=false){
 return `<div class="vehicle-picker">
    <div><small>Vehicle</small><button data-action="hangar">${icon('Rocket',16)}3D hangar ${icon('ChevronRight',15)}</button></div>
    ${strip(capsule?'selene':id)}
    ${id!==f.s.vehicle||capsule!==f.seleneLander?launch(f,id):''}
   </div>`
}
export function hangar(f:Flight,id:VehicleId,capsule=false){
 const ship=vehicles[id],copy=capsule?{type:'Lunar capsule',cap:'Selene · Pad 10B',body:'Fly the tapered PL-01 capsule with four landing legs and a docking seal for the Selene arrivals bridge.',note:'PL-01 flight systems · Lunar configuration'}:manifest[id],selected=fleetOrder.indexOf(capsule?'selene':id)+1
 const inspectionZoom=isDuneVehicle(id)||hasDedicatedDrive(id)||id==='aurora'||id==='lyra'
 const prop=ship.propellant/1000,dv=Math.log1p(ship.propellant/ship.dry)*G0*ship.isp
 return `<div id="hangar-stage" tabindex="0" role="group" aria-label="Rotate the 3D ${ship.name} with the arrow keys. Use plus and minus to zoom.">
   <div class="bay-label"><span>${String(selected).padStart(2,'0')}</span> / ${fleetOrder.length} <i></i> ${copy.type}</div>
   ${inspectionZoom?`<div class="bay-zoom" role="group" aria-label="Inspection zoom">
    ${iconBtn('inspect-zoom-out','Minus','Zoom out', '',17)}
    ${iconBtn('inspect-zoom-in','Plus','Zoom in', '',17)}
   </div>`:''}
   <div class="bay-tools">
    <div>
     <button type="button" data-action="turntable" aria-pressed="false" title="Toggle automatic rotation">${icon('RotateCw',17)}Rotate</button>
     <button type="button" data-action="test-engine" aria-pressed="false" title="Preview the engines">${icon('Flame',17)}${id==='enterprise'?'Impulse':id==='asterion'?'Trim':'Engines'}</button>
     ${id==='ornithopter'?'<button type="button" class="tool" data-action="test-fold" aria-pressed="false" aria-label="Fold wings" title="Fold wings">'+icon('Wind',17)+'</button>':''}
     ${id==='aurora'?'<button type="button" data-action="test-fold" aria-pressed="false" title="Deploy the split fold coils">'+icon('Orbit',17)+'Fold coils</button>':''}
     ${hasDedicatedDrive(id)?'<button type="button" data-action="test-fold" aria-pressed="false" title="Preview the field drive">'+icon('Orbit',17)+(id==='asterion'?'Bubble':'Warp')+'</button>':''}
     ${id==='lyra'?'<button type="button" data-action="test-fold" aria-pressed="false" title="Deploy the field sails">'+icon('Wind',17)+'Field sails</button>':''}
     ${!canLandVehicle(id)&&id!=='viper'?'':'<button type="button" class="tool" data-action="inspect-gear" title="Preview landing gear" aria-label="Preview landing gear" aria-pressed="false">'+icon('ArrowDownToLine',18)+'</button>'}
     <button type="button" class="tool" data-action="inspect-belly" title="Inspect underside" aria-label="Inspect underside" aria-pressed="false">${icon('FlipVertical2',18)}</button>
     ${iconBtn('inspect-reset','Focus','Recenter vehicle')}
    </div>
    <p>Drag to rotate · Pinch or scroll to zoom</p>
   </div>
  </div>
  <div class="bay-manifest">
   <div class="bay-details" tabindex="0" role="region" aria-label="Vehicle specifications">
    ${strip(capsule?'selene':id)}
    <div class="bay-heading">
     <small>${copy.cap}</small>
     <button type="button" class="bay-specs" aria-label="Scroll to vehicle specifications" hidden>Specs ${icon('ChevronDown',14)}</button>
     <h3>${capsule?'Selene capsule':ship.name}</h3>
     <p>${copy.body}</p>
    </div>
    <div class="bay-stats">
     ${stats('Length',fmt(ship.length,Number.isInteger(ship.length)?0:ship.length<12?2:1),'m')}
     ${stats(id==='starship'?'Diameter':'Beam',fmt(ship.beam,Number.isInteger(ship.beam)?0:ship.beam<10?2:1),'m')}
     ${stats(id==='asterion'?'Trim thrust':id==='enterprise'?'Impulse thrust':'Thrust',ship.thrust>=1e9?fmt(ship.thrust/1e9,1):ship.thrust<1e5?fmt(ship.thrust/1e3,1):fmt(ship.thrust/1e6,2),ship.thrust>=1e9?'GN':ship.thrust<1e5?'kN':'MN')}
     ${stats('Propellant',prop>=1e6?fmt(prop/1e6,1):fmt(prop,prop<20?2:0),prop>=1e6?'Mt':'t')}
     ${stats('Ideal Δv',fmt(dv/1000,2),'km/s')}
     ${stats('Specific impulse',fmt(ship.isp),'s')}
    </div>
    <div class="bay-note">${icon('Info',15)}${copy.note}</div>
   </div>
   <div class="bay-actions">
    ${launch(f,id)}
    <div class="bay-presets">
     ${canLandVehicle(id)?'<button data-action="journey/moonbase" class="secondary example-flight">'+icon('ArrowDownToLine',16)+'Selene descent</button>':exampleFlight(f,id)}
     ${canLandVehicle(id)&&id!=='starship'&&!capsule?exampleFlight(f,id):id==='starship'?'<button data-action="ascent" class="secondary">'+icon('Rocket',16)+'Launch pad</button>':'<button data-action="scenario" class="secondary">'+icon('Globe',16)+'Other orbits</button>'}
    </div>
    <p>Starting a flight replaces your current flight.</p>
   </div>
  </div>`
}
function fighterControls(f:Flight,guide:boolean){
 const countdown=f.viperLaunchCountdown
 const underway=countdown!==undefined
 const range=f.viperRecoveryDistance,speed=f.carrierSpeed
 const capture=f.canRecoverViper,waiting=f.viperReturnUnavailable
 const action=f.viperReturning?'stop-return':capture?'recover-viper':'return-viper'
 const title=f.viperReturning?'Cancel recovery assist':capture?'Recover aboard Galactica':'Return to Galactica'
 const description=underway?'Hold for rail release. Your flight controls will unlock as you exit the pod.':
  f.viperReturning?'Aligning to the recovery cradle on reaction jets.':capture?'Ready to board.':waiting||'Recovery assist matches speed and lowers the skids. Capture when aligned.'
 return '<div class="pod-controls"><div><small>Galactica · Starboard pod</small>'+
  (!underway&&f.carrierDistance<=150000?'<button data-action="watch-carrier">'+icon('Camera',16)+'View</button>':'')+'</div>'+
  '<p class="pod-nav">'+(underway?(countdown>0?'T − '+countdown.toFixed(1)+' s':'On rail'):Number.isFinite(range)?dist(range)+' · '+fmt(speed,speed<5?2:0)+' m/s relative':'Galactica in '+B[f.carrier!.primary].name+' orbit')+'</p>'+
  '<p>'+description+'</p>'+(underway?'':'<button data-action="'+action+'" class="secondary expand" '+(!f.viperReturning&&!capture&&waiting?'disabled':'')+'>'+icon('ArrowDownToLine',17)+title+'</button>')+
  (!underway&&withinReach(f)?'<button data-action="dock-guide" aria-pressed="'+guide+'" class="secondary expand">'+icon('Radar',17)+(guide?'Restore attitude display':'Recovery display')+'</button>':'')+'</div>'
}
export function carrierControls(f:Flight,compact=false,guide=false){
 if(f.s.vehicle==='viper'&&f.carrier)return fighterControls(f,guide)
 const docked=isCarrier(f.s.vehicle)
 if(!docked&&!f.carrier)return ''
 const name=carrierName(docked?f.s.vehicle:f.carrier!.vehicle)
 const why=docked?f.landerUnavailable:f.recoveryUnavailable
 const range=f.carrierPortDistance,speed=f.carrierSpeed
 const rendezvous=!docked&&!f.canRecoverLander
 return `<div class="pod-controls">
  <div><small>${docked?'Starboard flight pod':f.carrier!.spec.name}</small>
    ${!docked&&f.carrierDistance<=150000?'<button data-action="watch-carrier" title="Follow '+name+'">'+icon('Camera',16)+'View</button>':''}
  </div>
  ${f.s.vehicle==='galactica'?'<button data-action="launch-viper" class="primary expand" '+(f.canLaunchViper?'':'disabled')+'>'+icon('Rocket',17)+'Launch Viper Mark VIIb</button>'+(f.viperLaunchUnavailable?'<p>'+f.viperLaunchUnavailable+'</p>':''):''}
  ${docked?(compact?'':'<p>Deploy a PL-01 for surface operations. '+name+' will coast in its present orbit.</p>'):
    '<p class="pod-nav">'+(Number.isFinite(range)?'Pod '+dist(range)+' · '+fmt(speed,speed<5?2:0)+' m/s relative':'Carrier in '+B[f.carrier!.primary].name+' orbit')+'</p>'+
    (compact?'':'<p>Coast within 100 m of the starboard approach point at 1 m/s or less. Use the translation jets for fine control.</p>')}
  ${rendezvous?`<button data-action="rendezvous" class="secondary expand" ${f.canRendezvous?'':'disabled'}>${icon('ChevronsRight',17)}Rendezvous jump</button>`:
    `<button data-action="${docked?'deploy-lander':'recover-lander'}" class="secondary expand" ${why?'disabled':''}>${icon(docked?'ArrowUpFromLine':'ArrowDownToLine',17)}${docked?'Deploy PL-01':'Return to '+name}</button>`}
  ${rendezvous?'<p>'+(f.rendezvousUnavailable||'Match the carrier’s orbit and approach the pod. Board when ready.')+'</p>':why?'<p>'+why+'</p>':''}
  ${!compact&&withinReach(f)?`<button data-action="dock-guide" aria-pressed="${guide}" class="secondary expand">${icon('Radar',17)}${guide?'Restore attitude display':'Docking display'}</button>
    <p>Use RCS to move toward the cyan diamond. The amber arrow shows 30 seconds of drift. Read forward or aft offset above and speed below. Tap the dial to return here.</p>`:''}
 </div>`
}
