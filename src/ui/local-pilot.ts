import {explorationIntent} from '../shared/exploration.mjs'
import {imperialIntent} from '../shared/imperial-commands.mjs'
import {driveIntent,driveOverview,driveStatus,driveVehicle} from '../shared/drive-commands.mjs'
import {echoes} from '../sim/tesseract'
import {isPort} from '../sim/heighliner'
import {courseIntent,ids,namedBody,nearestHole,orbitExplanation,pilotIntent,specialFlightIntent,validate} from '../shared/pilot.mjs'
import {B,Id,Key,isHole,isGiant,canLand,hasAir,limits} from '../sim/world'

// The local computer returns proposals to the same executor as voice. It
// never changes flight state, opens a socket or sends the conversation away.
type State={primary:Key,target?:Id,[field:string]:unknown}
type Command={action:string,target?:Id|null,mode?:string|null,propulsion?:string|null,district?:string|null,amount?:number|null,inclination?:number|null,message:string}
const answer=(message:string):Command=>({action:'answer',message})
const help='Try “Orbit the Moon”, “Fly to Mars on conventional engines”, “Warp to Proxima b”, “Jump to Ix”, “Take a Heighliner to Arrakis then land”, “Open intergalactic atlas”, “Next event”, “Send a probe into Gargantua” or “Recap my journey”. Give one command at a time.'
const fmt=(n:number,d=2)=>n.toLocaleString('en-US',{maximumFractionDigits:d})
const body=(text:string):Id|undefined=>namedBody(text.replace(/^the /,'').replace(/[-‑–—]/g,' ')) as Id|undefined

function readout(q:string,s:State){
 const primary=B[s.primary].name
 if(s.phase==='Tesseract'){
  const name=echoes.find(id=>id===s.echoWorld)??'earth'
  return 'Fictional tesseract · '+B[name].name+' · '+Math.round(Number(s.rotation4D)||0)+'°. The physical fall has ended. Try “Show Mann” or “Go inside”. The 4D slider freezes the projection.'
 }
 if(s.primary==='mann'&&/\b(?:frozen|ice clouds|sky view)\b/.test(q))return 'The frozen clouds are passable. After landing on Mann, tap Sky or say “Show frozen sky”. Tap the eye to restore flight controls.'
 if(/\btesseract\b/.test(q))return 'Confirm Enter horizon at Gargantua. At the end of the fall, explore a rotating four-dimensional cube. You can also skip ahead in Playback speed.'
 const metric=(key:string,unit:string,d=2)=>typeof s[key]==='number'?fmt(s[key],d)+' '+unit:'unavailable'
 const fuel=typeof s.deltaVMS==='number'?'Remaining delta-v is '+fmt(s.deltaVMS/1000,3)+' km/s.':''
 const timing=typeof s.toHorizonS==='number'?(s.insideHorizon?'Horizon crossed '+fmt(-s.toHorizonS,4)+' s ago.':'Horizon in '+fmt(s.toHorizonS,4)+' s.'):''
 if(/\b(?:selene|pad 10 ?b)\b/.test(q))return s.primary==='moon'?
  'Selene Terminal uses pad 10B. In lunar orbit with a lunar-capable vehicle, say “Land at Selene Terminal”.':
  'Selene Terminal uses pad 10B on the Moon. With a lunar-capable vehicle, say “Jump to the Moon and land at Selene Terminal” to request both steps.'
 if(/\bviper\b/.test(q)||s.vehicle==='viper'&&/\b(?:return|recover|dock|carrier|galactica)\b/.test(q)){
  if(s.canRecoverViper)return 'The Viper is aligned for the starboard capture. Say “Recover the Viper” to board Galactica.'
  if(s.viperReturning)return 'Recovery assist is matching position, speed and attitude on reaction jets.'
  if(s.vehicle==='viper')return 'Coast in clear starboard space near Galactica and say “Return to Galactica” for reaction-jet assist. Capture is a separate command.'
  return 'The single-seat Viper Mark VIIb launches from Galactica’s starboard catapult. When aboard Galactica in a safe orbit, say “Launch the Viper”.'
 }
 if(/\b(?:rendezvous|flight pod|dock|docking|deploy|lander|carrier|recover)\b/.test(q)){
  if(s.canDeploy)return 'The PL-01 is ready. Say “Deploy the lander” to leave '+String(s.vehicleName)+' in orbit.'
  if(s.canRecover)return 'The starboard pod is '+metric('podDistanceM','m')+' away. Say “Board the carrier” for recovery.'
  if(s.carrierPrimary)return String(s.carrierName||'The carrier')+' is in orbit around '+B[s.carrierPrimary as Id].name+'. Coast clear of the surface and say “Rendezvous jump”, then “Board the carrier”.'
  if(s.vehicle==='galactica'||s.vehicle==='aurora')return 'Coast in a stable planetary orbit at least 5 km clear of the surface and atmosphere. Stop the engines and autopilot to deploy the PL-01.'
 }
 if(/\b(?:ship|spacecraft|vehicle|fleet|starship|galactica|aurora|lyra|hangar)\b/.test(q)&&!/\b(?:speed|position|fuel|status|pressure|altitude|orbit|gravity|tide|tides)\b/.test(q)){
  if(/\b(?:choose|change|fleet|hangar|available|other|vehicles|ships)\b/.test(q))return 'Open the vehicle hangar to compare the fleet and choose an orbit for a new flight.'
  if(s.vehicle==='starship')return 'You are flying SpaceX Starship, a 52 m upper stage. It has six engines, belly tiles and a simulated powered landing system.'
  if(s.vehicle==='galactica')return 'You are flying Battlestar Galactica, a fictional 1,440 m orbital carrier with a PL-01 lander and a Viper Mark VIIb.'
  if(driveVehicle(s.vehicle))return driveOverview(s.vehicle,s.fieldLevel)
  if(s.vehicle&&s.vehicle!=='pl01')return 'You are flying '+String(s.vehicleName||s.vehicle)+'. Open the hangar to inspect its propulsion and flight limits.'
  return 'You are flying the PL-01, a 20 m orbital lander with a heat shield and parachutes.'+(s.carrierPrimary?' '+String(s.carrierName||'The carrier')+' is in orbit.':'')
 }
 const status=()=>{
  const header=primary+(s.phase?' · '+s.phase:'')+(s.paused?' · Paused':'')+'. '
  if(timing)return header+timing+' Proper time '+metric('properTimeS','s',4)+'.'+(s.observerOnly?' Virtual observer active.':'')
  const route=typeof s.autopilot==='string'&&s.autopilot!=='off'?' Autopilot · '+s.autopilot+'.':''
  const propulsion=driveStatus(s.vehicle,s.fieldLevel)
  return header+'Altitude '+metric('altitudeKm','km')+'. Speed '+metric('speedKmS','km/s',3)+'. '+fuel+route+(propulsion?' '+propulsion:'')
 }
 if(/^(?:(?:report|check|give me|tell me|show me) (?:my |our |the )?)?(?:(?:flight|ship|mission|current) )?(?:status|status report|position|current orbit)$/.test(q)||/^where (?:am i|are we)$/.test(q))return status()
 if(/^(?:help|commands|what can you do|list commands)$/.test(q))return driveVehicle(s.vehicle)?driveOverview(s.vehicle,s.fieldLevel)+' '+help:help
 if(/\b(?:tides?|tidal forces?|tidal acceleration)\b/.test(q)){
  const value=typeof s.tideMS2==='number'?' The difference across the '+fmt(typeof s.hullLengthM==='number'?s.hullLengthM:20)+' m hull is '+s.tideMS2.toPrecision(3)+' m/s².':''
  return 'Gravity pulls more strongly on the near end of the ship than the far end. The difference grows as the distance to the center shrinks.'+value
 }
 if(/\b(?:fuel|propellant|delta ?v|delta-v|δv)\b/.test(q))return fuel?'Propellant '+metric('propellantKg','kg')+'. '+fuel:'Fuel readings are unavailable in free fall.'
 if(/\b(?:next (?:wave|crest)|wave crest)\b/.test(q))return typeof s.nextCrestS==='number'?'Next crest in '+fmt(Math.ceil(s.nextCrestS))+' s.':'The next crest is tracked after splashdown on Miller.'
 if(/\b(?:heat flux|heating|peak heat|temperature)\b/.test(q))return 'Heat flux '+metric('heatFluxKW','kW/m²')+'. Peak '+metric('peakHeatFluxKW','kW/m²')+'. Hull '+metric('hullK','K')+'.'
 if(/\b(?:habitable|inhabitable|temperate|habitable zone|life elsewhere)\b/.test(q))return 'Open Atlas and choose Temperate. Proxima Centauri b, TRAPPIST-1 e and TOI-700 d are candidates. Their climates are speculative and no life is known there.'
 if(/\b(?:hull limit|crush|pressure limit|how deep)\b/.test(q))return s.vehicle&&s.vehicle!=='pl01'?'Deep gas giant descents require a PL-01. Use the storm preset in Start a flight.':'The reinforced pressure hull is rated to 1,000 bar. On giant planets the depth datum is the 1-bar level. A high-energy entry may exhaust the heat shield first.'
 if(/\b(?:winds?|wind speed)\b/.test(q)){
  if(typeof s.eastWindMS!=='number')return 'No local atmospheric wind reading.'
  return Math.abs(s.eastWindMS)<.05?'No modeled east–west wind here.':'Local wind '+fmt(Math.abs(s.eastWindMS),1)+' m/s '+(s.eastWindMS>0?'east':'west')+' relative to the rotating planet.'
 }
 if(/\b(?:pressure|atmosphere|mach|airspeed)\b/.test(q)&&typeof s.pressurePa==='number')return s.pressurePa>0?'Static pressure '+(s.pressurePa>=1e5?fmt(s.pressurePa/1e5,2)+' bar':metric('pressurePa','Pa'))+'. Airspeed '+metric('airspeedMS','m/s')+'. Mach '+s.mach+'.':'No atmospheric pressure detected.'
 if(/\b(?:throttle|engine output)\b/.test(q))return 'Throttle '+metric('throttlePct','%')+'. Engine output '+metric('enginePct','%')+'.'
 if(/\b(?:g load|g force|load|peak g)\b/.test(q))return 'Current load '+metric('loadG','g')+'. Peak '+metric('peakLoadG','g')+'.'
 if(/\b(?:orbit period|orbital period|one orbit take)\b/.test(q)&&typeof s.orbitPeriodS==='number'){
  const interval=s.orbitPeriodS<86400?fmt(s.orbitPeriodS/60)+' minutes':fmt(s.orbitPeriodS/86400)+' days'
  return 'One orbit around '+primary+' takes '+interval+'.'
 }
 if(/\b(?:horizon|proper time)\b/.test(q)&&timing)return timing+' Proper time '+metric('properTimeS','s',4)+'.'
 if(/\b(?:time dilation|compare clocks|seven years|7 years)\b/.test(q))return 'In the Gargantua system, “Compare clocks” shows the playable orbits alongside an extreme-spin example. The seven-year comparison uses that separate example.'
 if(/\b(?:target|destination|how far)\b/.test(q)&&s.target){
  const distance=typeof s.distanceLY==='number'?fmt(s.distanceLY)+' light years':typeof s.distanceKm==='number'?fmt(s.distanceKm)+' km':''
  return 'Selected target · '+B[s.target].name+(s.gateTarget===s.target?' Heighliner':'')+(distance?' · '+distance:'')+'.'
 }
 if(/\b(?:inclination|periapsis|apoapsis)\b/.test(q))return 'Inclination '+metric('inclinationDeg','°')+'. Periapsis '+metric('periapsisKm','km')+'. Apoapsis '+metric('apoapsisKm','km')+'.'
 if(/\b(?:altitude|speed|velocity|orbit|status|how fast|how high)\b/.test(q))return status()
 return help
}

function route(q:string,s:State):Command|undefined{
 // First isolate the verb, then consume any plane and height. The entire
 // remainder must be one catalog name. This keeps 273 in 3C 273 intact.
 const local=s.primary==='sun'?undefined:s.primary
 const flight=q.replace(/^(?:take (?:me|us) into|put (?:me|us) in(?:to)?|place (?:me|us) in(?:to)?|set|enter|establish) (?:an? )?(?=(?:(?:polar|equatorial|geostationary|low) )?orbit\b)/,'')
 const match=flight.match(/^(?:(polar|equatorial|geostationary|low) )?(orbit|jump to|transfer to|fly to|go to|set (?:a )?course (?:for|to)|launch|take off|lift off|set (?:the )?inclination to)(?: (.+))?$/)
 if(!match)return
 const [,plane,verb]=match
 if(plane&&verb!=='orbit')return
 let rest=match[3]||''
 const launch=/^(?:launch|take off|lift off)$/.test(verb)
 const transfer=verb==='transfer to'||/ without (?:warp|jump|ftl)$/.test(rest)
 if(transfer){
  if(launch||plane||/^(?:jump|warp) /.test(verb))return
  rest=rest.replace(/ without (?:warp|jump|ftl)$/,'')
 }
 const action=launch?'launch':transfer?'transfer':/^(?:jump|warp) /.test(verb)?'jump':'orbit'
 const changePlane=verb.endsWith('inclination to')
 let inclination=plane==='polar'?90:plane==='equatorial'||plane==='geostationary'?0:undefined
 const tilt=rest.match(/(?:^| (?:with |at )?)(?:an? )?(?:inclination (?:of )?)?(\d+(?:\.\d+)?)\s*(?:°|degrees?|deg)(?: inclination)?$/)
 if(tilt){
  if(plane||transfer||Number(tilt[1])>180)return answer('Choose one inclination between 0 and 180 degrees.')
  inclination=Number(tilt[1])
  rest=rest.slice(0,tilt.index).replace(/,$/,'')
 }
 if(changePlane&&(!tilt||rest))return
 let height:number|undefined
 const sized=rest.match(/^(?:at )?(\d+(?:\.\d+)?)\s*(?:km|kilomet(?:er|re)s?) (?:above|over|around) (.+)$/)
 const altitude=rest.match(/(?:^| (?:at |to )?)(\d+(?:\.\d+)?)\s*(km|kilomet(?:er|re)s?|schwarzschild radii|rs)$/)
 if(sized){height=Number(sized[1]);rest=sized[2]}
 else if(altitude){height=Number(altitude[1]);rest=rest.slice(0,altitude.index)}
 if(plane==='geostationary'&&height!=null)return
 const useLocal=launch||changePlane||verb==='orbit'&&(plane||height!=null||tilt)
 const name=rest.replace(/^around /,'').replace(/^the /,'')
 const target:Id|undefined=name==='black hole'?nearestHole(s.primary,s.target):name?body(name):
  plane==='geostationary'?'earth':useLocal?local:undefined
 if(!target||launch&&target!==local||plane==='geostationary'&&target!=='earth')return
 if(!ids.includes(target))return answer('Choose an orbit and height on the navigation map.')
 if(plane==='geostationary')height=35786
 if(changePlane&&typeof s.altitudeKm==='number')height=s.altitudeKm
 if(height!=null){
  if(altitude&&/^(?:schwarzschild radii|rs)$/.test(altitude[2])){
   if(!isHole(target))return answer('Use Schwarzschild radii only for a black hole.')
   height=(height-1)*B[target].r/1000
  }
  const {min,max}=limits(target)
  if(height<min||height>max)return answer('Choose an altitude between '+fmt(min)+' and '+fmt(max)+' km for '+B[target].name+'.')
 }
 return validate({action,target,amount:height,inclination})
}

export function localPilot(text:string,s:State):Command{
 if(!text.trim()||text.length>600)return answer(help)
 // Kepler-16 B and Kepler-16 b share a name except for the case of B.
 const q=text.normalize('NFKC').replace(/\b[Kk]epler[-‑ ]16 B\b/g,'Kepler 16 red dwarf').toLowerCase().trim().replace(/\s+/g,' ')
  .replace(/^(?:perilune|computer)[, ]+/,'').replace(/^please /,'').replace(/[.!]+$/,'').replace(/,? please$/,'')
  .replace(/(\d),(?=\d{3}\b)/g,'$1')
 const special=specialFlightIntent(text,s)
 if(special)return special
 const course=courseIntent(text,s)
 if(course)return course
 const imperial=s.phase!=='Tesseract'&&imperialIntent(text,s.primary,s.target,s)
 if(imperial)return imperial.action==='hangar'?validate(imperial):imperial
 const task=s.phase!=='Tesseract'&&explorationIntent(text,nearestHole(s.primary,s.target))
 if(task)return validate(task)
 const drive=driveIntent(text,s)
 if(drive)return validate(drive)
 const explanation=orbitExplanation(q,s)
 if(explanation)return explanation
 const question=/[?？]|^(?:who|when|where|why|how|what|which|can|could|will|would|do|does|did|should|is|are|explain|tell me|report|help|status|commands)\b/.test(q)
 if(question||/^(?:fuel|propellant|delta[- ]?v|altitude|speed|current orbit|status report|mission status|flight status|ship status|next crest|next wave|pressure|winds?|wind speed|mach|airspeed|orbital period)$/.test(q))return answer(readout(q.replace(/[?？]+$/,''),s))
 if(/\b(?:never|not|don['’]?t|if|unless|whether|imagine|suppose|except|instead|then|and|or)\b/.test(q))return answer('No flight changes made. '+help)
 const heighliner=q.match(/^(?:open (?:the )?)?heighliners?(?: routes)? to ([a-z]+)$/)
 if(heighliner||/^open (?:the )?heighliners?(?: routes)?$/.test(q)){
  const target=heighliner?.[1]??null
  if(target!==null&&!isPort(target))return answer('No Heighliner found there. Say “Open Heighliner routes” to search by world or alias.')
  return {action:'heighliner',target,message:target?'Heighliner routes open with '+B[target].name+' selected.':'Heighliner routes open.'}
 }
 const direct=pilotIntent({action:'answer',message:''},q,s.primary,s.target,s.phase==='Tesseract',typeof s.vehicle==='string'?s.vehicle:undefined)
 if(direct.action!=='answer'){
  if(direct.action==='land'&&!canLand(direct.target))return answer(isGiant(direct.target)?'A gas giant has no landing site. Request atmospheric entry to descend.':'No accessible landing site. Choose an orbit instead.')
  if(direct.action==='entry'&&!hasAir(direct.target))return answer('That body has no modeled atmosphere.')
  return direct
 }
 if(direct.message)return direct
 if(s.primary==='moon'&&s.vehicle==='nuclear'&&/^(?:return|take (?:me|us) back|transfer|fly back) to (?:the )?earth(?: orbit)?(?: without (?:warp|jump))?$/.test(q))return validate({action:'return',target:'earth'})
 const path=route(q,s)
 if(path)return path
 const action=(a:string,mode?:string,target?:Id,amount?:number):Command=>validate({action:a,mode,target,amount})
 if(/^pause(?: (?:the )?(?:flight|simulation))?$/.test(q))return action('pause')
 if(/^(?:resume|unpause|continue)(?: (?:the )?(?:flight|simulation))?$/.test(q))return action('resume')
 if(/^(?:cancel|disengage|abort|stop)(?: (?:the )?(?:autopilot|maneuver|route|flight plan))?$/.test(q))return action('cancel')
 if(/^(?:return|take me back) to (?:the )?earth$/.test(q))return action(s.primary==='moon'?'return':'orbit',undefined,'earth')
 if(/^(?:land here|begin landing|land|splash ?down)$/.test(q)&&s.primary!=='sun'&&canLand(s.primary)){
  if(q==='land'&&s.target&&s.primary!==s.target)return answer('Choose “Land here” or name a destination, such as “Land on Io”.')
  if(q.startsWith('splash')&&s.primary!=='earth'&&s.primary!=='miller'&&s.primary!=='titan')return answer('Splashdown is available on Earth, Miller and the lakes of Titan.')
  return ids.includes(s.primary)?action('land',undefined,s.primary):answer('Use the navigation map to select a landing site.')
 }
 if(/^(?:engage autopilot|orbit (?:the )?(?:selected )?target)$/.test(q)&&s.target&&ids.includes(s.target))return action('orbit',undefined,s.target)
 const view=q.replace(/^(?:show(?: me)?|open|review|switch to|view) (?:my |the )?/,'')
 if(/^(?:map|orbital map)$/.test(view))return action('map')
 if(/^(?:atlas|star atlas)$/.test(view))return action('atlas')
 if(/^(?:flight|flight view)$/.test(view))return action('flight')
 if(/^(?:telemetry|flight data|instruments|flight instruments)$/.test(view))return action('telemetry')
 if(/^(?:entry (?:chart|log|data|graph)|reentry data|heat chart)$/.test(view))return action('entryData')
 if(/^(?:cockpit|chase|free camera|orbit camera|target view|cockpit view|chase view)$/.test(view))return action('camera',view==='free camera'?'orbit':view.split(' ')[0])
 if(/^(?:weather|weather camera|clouds|watch (?:the )?clouds|great red spot)$/.test(view))return action('camera','weather',view==='great red spot'?'jupiter':undefined)
 const weather=view.match(/^(.+?)(?:['’]s)? (?:weather|clouds)$/)||view.match(/^(?:clouds|weather) (?:on|of|at) (.+)$/)
 if(weather&&body(weather[1]))return action('camera','weather',body(weather[1]))
 const track=q.match(/^(?:watch|track|look at|show me) (.+)$/)
 if(track&&body(track[1]))return action('camera','target',body(track[1]))
 const face=q.replace(/^(?:point|face|set attitude to|lock|lock to) /,'').replace('anti-normal','antinormal')
 if(q!=='target'&&/^(?:hold|free|normal|antinormal|prograde|retrograde|nadir|radial|target)$/.test(face))return action('attitude',face)
 if(face==='hold attitude'||face==='stabilize')return action('attitude','hold')
 const gear=q.match(/^(lower|extend|deploy|raise|retract) (?:the )?(?:landing )?gear$/)||q.match(/^(?:landing )?gear (down|up)$/)
 if(gear)return action('gear',/^(?:raise|retract|up)$/.test(gear[1])?'off':'on')
 const shield=q.match(/^(deploy|open|extend|retract|close) (?:the )?(?:heat )?shield$/)||q.match(/^(?:heat )?shield (on|off)$/)
 if(shield)return action('shield',/^(?:retract|close|off)$/.test(shield[1])?'off':'on')
 const chute=q.match(/^(deploy|open|release|cut|jettison) (?:the )?(?:para)?chutes?$/)
 if(chute)return action('chute',/^(?:deploy|open)$/.test(chute[1])?'on':'off')
 if(/^(?:cut (?:the )?(?:engines?|thrust|throttle)|engine cutoff|zero throttle)$/.test(q))return action('throttle',undefined,undefined,0)
 if(/^(?:full throttle|full thrust)$/.test(q))return action('throttle',undefined,undefined,100)
 const throttle=q.match(/^(?:set )?(?:the )?throttle (?:to )?(\d+(?:\.\d+)?)\s*(?:%|percent)?$/)
 if(throttle&&Number(throttle[1])<=100)return action('throttle',undefined,undefined,Number(throttle[1]))
 const rate=q.match(/^(?:(?:set )?(?:(?:simulation |time )?speed|rate|playback|time warp) (?:to )?|back to )?(\d+(?:\.\d+)?)\s*(?:x|×)$/)
 if(rate){
  const n=Number(rate[1])
  if(s.playback!=null?![.25,.5,1,2,4].includes(n):n<1||n>50000)return answer('That playback speed is unavailable.')
  return action('rate',undefined,undefined,n)
 }
 return answer(help)
}
