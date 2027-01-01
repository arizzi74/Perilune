import {vehicleNames,previewVehicle,explorationModes,explorationIntent,starbaseModes,mentionsStarbase} from './exploration.mjs'
import {flights,systemTargets} from './destinations.mjs'
import {decodeBeyond,mentionsBeyond} from './beyond.mjs'
import {driveIntent,driveVehicle} from './drive-commands.mjs'
import {validDriveLevel} from './drive-ranges.mjs'
import {parseCourse} from './course-commands.mjs'
// Shared by the browser’s local command reader, Luna and the voice planner.
// Keep this module pure so it is safe to include in a public build.
const frontier=['miller','mann','edmunds']
export const ids=flights.map(([id])=>id)
const airNames=new Set(flights.filter(([,,kind])=>['air','giant','candidate'].includes(kind)).map(([id])=>id))
const viperActions=['launchViper','returnViper','recoverViper']
export const specialFlightActions=[...viperActions,'landAtSelene']
const fleetActions=['hangar','deployLander','recoverLander','rendezvous',...viperActions]
const fleetModes=Object.keys(vehicleNames)
const viewActions=['horizon','randomPoint','watchOrbit','stopOrbit']
const massive=['quasar','gargantua']
const holes=[...massive,'cygnus']
export const operations=['answer','explore','select','orbit','transfer','return','land','entry','jump','launch','cancel','attitude','throttle','drive','rate','pause','resume','gear','shield','chute','camera','map','interstellar','flight','telemetry','entryData','atlas','clocks','landAtSelene',...viewActions,...fleetActions]
export const modes=['hold','free','retrograde','prograde','target','radial','nadir','normal','antinormal','chase','orbit','cockpit','weather','inside','outside','projection','sky','on','off',...fleetModes,...explorationModes]
export function clean(value,n=350){return typeof value==='string'?value.trim().slice(0,n):''}
export function validate(data){
 if(!data||data.propulsion!=null||data.district!=null||!operations.includes(data.action)||data.target!=null&&!ids.includes(data.target)||data.mode!=null&&!modes.includes(data.mode))throw new Error('Invalid command')
 const {action,target=null,mode=null}=data
 if(action==='explore'){
  const allowed=mode==='giantAurora'||mode==='southernAurora'?['jupiter','saturn','uranus','neptune'].includes(target):
    mode==='footprint'?['io','europa','ganymede','callisto'].includes(target):
    target==null||holes.includes(target)&&['probe','kerr'].includes(mode)
  if(!explorationModes.includes(mode)||data.amount!=null||data.inclination!=null||data.radiusRs!=null||!allowed)throw Error('Unexpected exploration parameters')
  if(mode==='beyond'&&(target!==null||!decodeBeyond(data.message)))throw Error('Invalid intergalactic route')
 }else if(explorationModes.includes(mode)&&!(action==='hangar'&&fleetModes.includes(mode)))throw Error('Exploration mode is only valid for a view or local report')
 if(fleetActions.includes(action)){
  if(target!==null||data.amount!=null||data.inclination!=null||data.radiusRs!=null||mode!==null&&(action!=='hangar'||!fleetModes.includes(mode)))
   throw Error('Unexpected vehicle parameters')
 }else if(action==='landAtSelene'){
  if(target!==null&&target!=='moon'||mode!==null||data.amount!=null||data.inclination!=null||data.inclinationSource!=null||data.radiusRs!=null)
   throw Error('Unexpected Selene approach parameters')
 }else if(action==='drive'){
  if(!driveVehicle(mode)||target!==null||!validDriveLevel(data.amount)||
    data.inclination!=null||data.inclinationSource!=null||data.radiusRs!=null)throw Error('Invalid drive selection')
 }else if(fleetModes.includes(mode)&&!(action==='explore'&&explorationModes.includes(mode)))throw Error('Unexpected vehicle mode')
 if(action==='horizon'&&!holes.includes(target))throw Error('Choose a black hole')
 if(viewActions.includes(action)){
  if(mode!=null||data.amount!=null||data.inclination!=null||
    (action==='watchOrbit'||action==='stopOrbit')&&target!=null)throw Error('Unexpected flight parameters')
 }
 const amount=Number.isFinite(data.amount)?Math.max(0,Math.min(massive.includes(target)?1.5e12:['cygnus','hde','lich','k16dwarf','k16a'].includes(target)?1e7:1800000,data.amount)):null
 const inclination=data.inclination??null
 if(inclination!=null&&(!['orbit','jump','launch'].includes(action)||!Number.isFinite(inclination)||inclination<0||inclination>180))throw Error('Invalid inclination')
 return {action,target,mode,amount,inclination,message:clean(data.message,500)}
}
// Resolve complete, unqualified commands here. The caller handles measured
// orbits and questions, using either the local parser or the voice model.
const callSigns=new Map(ids.map(id=>[id,id]))
function addName(name,id){
 const plain=name.toLowerCase().replace(/[-‑–—]/g,' ')
 for(const n of [plain,plain.replace(/[’'ʻ]/g,"'"),plain.replace(/[’'ʻ]/g,''),plain.replace(/([0-9]) ([a-h])$/,'$1$2')]){
  if(!callSigns.has(n))callSigns.set(n,id)
 }
}
for(const [id,name] of flights)addName(name,id)
for(const [name,id] of Object.entries(systemTargets))addName(name,id)
for(const [id,names] of Object.entries({
 proximab:['proxima b','proxima cen b'],proximad:['proxima d','proxima cen d'],
 trappiste:['trappist e','trappist one e'],trappistf:['trappist f','trappist one f'],trappistg:['trappist g','trappist one g'],
 cancrie:['55 cnc e','janssen','lava planet'],alphaa:['alpha cen a'],alphab:['alpha cen b'],
 siriusb:['white dwarf'],europa52:['52 europa','asteroid europa']
}))for(const name of names)addName(name,id)
for(const [id,names] of Object.entries({
 moon:['luna'],io:['i o','eye oh'],
 kepler16b:['kepler 16','kepler 16 b','kepler 16b','kepler sixteen','kepler sixteen b','kepler sixteen bee','twin suns planet','planet orbiting the two suns','planet orbiting two suns','planet orbiting the twin suns'],
 k16a:['kepler 16 a','kepler 16a'],k16dwarf:['kepler 16 red dwarf','kepler 16 b star','red dwarf'],
 cygnus:['cygnus','cygnus x 1','cygnus x one','cygnus x1','black hole'],
 hde:['hde 226868','blue supergiant'],lich:['pulsar','psr b1257+12'],
 quasar:['quasar','3c 273','3c273'],
 gargantua:['gargantua system','gargantua black hole','black hole gargantua','interstellar system','interstellar black hole','gargantua’s black hole',"gargantua's black hole"],
 miller:["miller's planet",'miller’s planet','millers planet','miller planet','ocean planet','water planet'],
 mann:["mann's planet",'mann’s planet','manns planet','mann planet','man','ice planet',"man's planet",'man’s planet'],
 edmunds:["edmunds' planet",'edmunds’ planet',"edmunds's planet",'edmunds’s planet',"edmund's planet",'edmund’s planet','edmunds planet','edmund','desert planet']
}))for(const name of names)callSigns.set(name,id)
export const namedBody=name=>callSigns.get(name)
export const nearestHole=(primary,selected)=>frontier.includes(primary)?'gargantua':[primary,selected].find(id=>holes.includes(id))||'cygnus'
export const courseIntent=(text,state={})=>parseCourse(text,state,namedBody,nearestHole)
const hold=()=>validate({action:'answer',message:'No flight changes made. Give a direct flight order to start a maneuver.'})
const viperName='(?:colonial )?viper(?: (?:mark |mk ?)?(?:vii|7|seven) ?b?)?'
const carrierName='(?:carrier|(?:battle ?star )?galactica)'
const seleneName='(?:selene(?: terminal)?(?: (?:pad )?10 ?b)?|(?:landing )?pad 10 ?b(?: at selene(?: terminal)?)?)'
const viperLaunch=new RegExp(`^(?:launch|deploy|catapult|release) (?:my |the )?${viperName}(?: from (?:the )?${carrierName})?$`)
const viperReturn=new RegExp(`^(?:return|guide|fly) (?:my |the )?${viperName}(?: back)? to (?:the )?${carrierName}$`)
const viperRecover=new RegExp(`^(?:recover|dock|capture|bring aboard) (?:my |the )?${viperName}(?: (?:at|aboard|with) (?:the )?${carrierName})?$`)
const returnCarrier=new RegExp(`^(?:return|fly back|head back) to (?:the )?${carrierName}$`)
const boardCarrier=new RegExp(`^(?:board|(?:re)?dock(?: with| at)?) (?:the )?${carrierName}$`)
const landSelene=new RegExp(`^(?:land|touch down) (?:at|on) (?:the )?${seleneName}(?: on (?:the )?moon)?$`)
const jumpSelene=new RegExp(`^(?:dimensional )?jump to (?:the )?moon,? (?:then|and(?: then)?) (?:land|touch down) (?:at|on) (?:the )?${seleneName}$`)
const jumpDirect=new RegExp(`^(?:dimensional )?jump to (?:the )?${seleneName},? (?:then|and(?: then)?) (?:land(?: there)?|touch down)$`)

export function specialFlightIntent(text,state={}){
 if(state.phase==='Tesseract')return
 const q=clean(text,600).normalize('NFKC').toLowerCase().replace(/[-‑–—]/g,' ').replace(/\s+/g,' ')
  .replace(/^(?:perilune|computer)[, ]+/,'').replace(/^please /,'').replace(/[.!]+$/,'').replace(/,? please$/,'')
 if(viperLaunch.test(q))return validate({action:'launchViper',message:'Requesting Viper launch.'})
 if(viperReturn.test(q)||state.vehicle==='viper'&&(returnCarrier.test(q)||/^(?:start|engage|enable) (?:the )?(?:viper )?recovery assist$/.test(q)))
  return validate({action:'returnViper',message:'Requesting Viper recovery assist.'})
 if(viperRecover.test(q)||state.vehicle==='viper'&&(boardCarrier.test(q)||q==='dock'||q==='redock'))
  return validate({action:'recoverViper',message:'Requesting Viper capture.'})
 if(jumpSelene.test(q)||jumpDirect.test(q))return validate({action:'landAtSelene',target:'moon',message:'Requesting a lunar jump and Selene approach.'})
 if(landSelene.test(q))return state.primary&&state.primary!=='moon'?
  validate({action:'answer',message:'From here, say “Jump to the Moon and land at Selene Terminal” to request both steps.'}):
  validate({action:'landAtSelene',message:'Requesting a Selene approach.'})
}
const viewOrder=(action,target=null)=>validate({action,target,message:{
 horizon:'Opening the one-way crossing preview.',randomPoint:'Previewing a random jump point.',
 watchOrbit:'One orbit time-lapse requested.',stopOrbit:'End of orbit time-lapse requested.'
}[action]})
function explicitViewOrder(text,localHole){
 const order=text.replace(/\b(?:quasar )?(?:3 ?c ?(?:273|2 7 3)|three (?:c|see) (?:273|two (?:seven three|seventy three|hundred (?:and )?seventy three)))\b/g,'quasar')
  .replace(/\bcygnus x ?(?:1|one)\b/g,'cygnus').replace(/\bevent horizon\b/g,'horizon')
  .replace(/\btime lapse\b/g,'timelapse').replace(/\bfree fall\b/g,'freefall')
 const orbital=order.replace(/ (?:of|around|at|for) (?:the )?(?:quasar|gargantua)$/,'').replace(/\b(?:quasar|gargantua)(?:['’]s)? orbit(?:al)?\b/,'orbit')
 const play=orbital.match(/^(watch|play|show(?: me)?|start|run|begin|timelapse|speed up for) (?:the |my |an? )?(.+)$/)
 if(play){
  const [,verb,subject]=play
  const single=/^(?:(?:one|1) (?:full |complete )?|full |complete |single )orbit$/.test(subject)
  const timed=/^(?:orbit(?:al)? timelapse|timelapse of (?:an?|one) orbit)$/.test(subject)||subject==='timelapse'&&massive.includes(localHole)
  if(single||timed||subject==='orbit'&&['watch','play','timelapse'].includes(verb))return viewOrder('watchOrbit')
 }
 if(/^(?:stop|cancel|end|exit) (?:watching )?(?:the |my )?(?:orbit|(?:orbit(?:al)? )?timelapse|lapse)$/.test(orbital))return viewOrder('stopOrbit')

 const map=order.replace(/ (?:on|using|from|in) (?:the )?(?:orbit(?:al)? )?map\b/,'')
  .replace(/^(?:choose|pick|find|preview|plot|select|set|show(?: me)?|(?:jump|warp) (?:to|in)|take (?:me|us) to) (?:a |the |another )?/,'')
 const point=map.match(/^(?:random (?:jump )?(?:spot|point|position|location|destination|place)|random jump|random|somewhere random)(?: (?:around|at|near|for|above|orbiting) (?:the )?(.+))?$/)
 if(point){
  if(point[1]&&!callSigns.has(point[1]))return hold()
  return viewOrder('randomPoint',callSigns.get(point[1])??null)
 }
 if(/^(?:jump|warp) somewhere random$|^randomi[sz]e (?:the )?(?:jump )?(?:point|destination)$/.test(map))return viewOrder('randomPoint')

 // "Jump to" a black hole keeps the orbital insertion. "Jump into" opens
 // the separate one-way preview. The pilot confirms on the flight deck.
 const dive=order.match(/^(?:enter|cross|(?:fly|fall|dive|plunge|jump|warp|go|pass|descend|take (?:me|us)) (?:into|through|past|inside)) (?:the |an? )?(.+)$/)
 const preview=order.match(/^(?:preview|fly to|jump to|go to|warp to) (?:the )?(.+\bhorizon|horizon(?: of .+)?)$/)
 const begin=order.match(/^(?:start|begin|preview) (?:an? |the )?(?:freefall|plunge|one way descent|horizon crossing)(?: (?:at|into|for) (?:the )?(.+))?$/)
 if(dive||preview||begin){
  const subject=dive?.[1]||preview?.[1]||begin?.[1]||'horizon'
  const name=subject.replace(/^horizon (?:of|at|around) (?:the )?/,'').replace(/(?:['’]s)? horizon$/,'').replace(/^(quasar|cygnus|gargantua) black hole$/,'$1')
  if(name==='horizon'||name==='black hole')return viewOrder('horizon',localHole)
  if(holes.includes(name))return viewOrder('horizon',name)
  if(/\bhorizon\b/.test(subject))return hold()
 }
}
/**
 * @param {string|null} [primary] Current gravity reference from flight telemetry.
 * @param {string|null} [selected] Selected target from flight telemetry.
 * @param {string} [vehicle] Current flight configuration.
 * @param {boolean} [inTesseract] Projection controls are active after the fall.
 */
export function pilotIntent(data,text,primary=null,selected=null,inTesseract=false,vehicle=''){
 // Short, unambiguous English imperatives are also common voice requests.
 // Keep the command model's safety boundary for questions, conditionals,
 // negation, requests for help, partial transcripts and compound statements.
 const request=clean(text,600).toLowerCase().replace(/^(?:computer|perilune)[, ]+/,'').replace(/^please /,'').replace(/[, ]*please[.!]*$/,'').replace(/[.!]+$/,'').trim()
 const normalized=request.replace(/[-–‑—]/g,' ').replace(/\s+/g,' ')
 if(!data||!operations.includes(data.action))throw Error('Invalid command')
 const special=specialFlightIntent(text,{primary,phase:inTesseract?'Tesseract':undefined,vehicle})
 if(special)return special
 if(specialFlightActions.includes(data.action))return hold()
 const explicit=!inTesseract&&courseIntent(text,{primary,target:selected})
 if(explicit)return explicit
 // Vehicle selection is a preview only. A flight is replaced only by
 // pressing one of the visible start buttons. Boarding is independent of
 // the approach jump, even when both are possible in quick succession.
 if(!inTesseract&&primary==='moon'&&vehicle==='nuclear'&&/^(?:return|take (?:me|us) back|transfer|fly back) to (?:the )?earth(?: orbit)?(?: without (?:warp|jump))?$/.test(normalized))return validate({action:'return',target:'earth'})
 const requestView=!inTesseract&&explorationIntent(text,nearestHole(primary,selected))
 if(requestView)return validate(requestView)
 if(data.action!=='answer'&&/\b(?:viper|selene|pad 10 ?b)\b/.test(normalized))return hold()
 // Literal Heighliner commands bypass the model. An incomplete route
 // must never become a planetary jump or an unrelated model action.
 if(data.action!=='answer'&&/\b(?:(?:heigh|high|hi) ?liners?|gate)\b/.test(normalized))return hold()
 const drive=driveIntent(text,{vehicle,phase:inTesseract?'Tesseract':undefined})
 if(drive)return validate(drive)
 if(data.action==='drive')return hold()
 if(data.action!=='answer'&&(mentionsStarbase(normalized)||mentionsBeyond(normalized)&&!previewVehicle(normalized)))return hold()
 const fleet=fleetActions.includes(data.action)
 const suspended=/[?？]|\b(?:never|not|don['’]?t|shouldn['’]?t|if|unless|whether|without|instead|then|and|or)\b/.test(normalized)||
   /^(?:who|when|where|why|how|what|which|can|could|will|would|do|does|did|should|is|are|explain|tell me|imagine|suppose|no)\b/.test(normalized)
 // Valid previews were resolved from the transcript above. A rejected
 // or partial plan must never fall through to a model-suggested burn,
 // jump or other flight action. Keep direct orders such as “burn prograde”.
 const maneuver=/\b(?:burn(?:s|ing)?|man(?:euver|oeuvre)s?)\b/.test(normalized)
 const planning=/\b(?:plan(?:s|ner|ning)?|plot|preview|prepare|set up|simulat(?:e|ion)|calculate|estimate|review)\b/.test(normalized)
 const mixed=/\b(?:no|cannot|can['’]?t|won['’]?t|wouldn['’]?t|couldn['’]?t|avoid|except|but|also|followed by|rather than)\b|[;；]|[.,](?=\s|[a-z])/.test(normalized)
 const speed=/(?:\s|\d)(?:m\/s|mps|met(?:er|re)s? (?:a|per) second)\b/.test(normalized)
 if(maneuver&&(planning||suspended||mixed)||planning&&speed)return data.action==='answer'?validate(data):hold()
 if(fleet&&suspended)return hold()
 if(data.action==='explore'){
  // Specific verbal consent is required for marking a journal and checkpoints.
  if(inTesseract||suspended||['checkpoint','writeNote','beyond',...starbaseModes].includes(data.mode))return hold()
  if(data.mode==='burnPlanner')return validate({action:'explore',mode:'burnPlanner'})
  return validate(data)
 }
 // Never let a model paraphrase an observation, a negated order, or a request
 // for an unpowered assist into a powered jump or a one-way crewed descent.
 if(data.action!=='answer'&&/\b(?:gravity assist|slingshot|probe|downlink|eclipse|kilonova|supernova|journal|last discovery|auroras?|aurorae|auroral|footprints?)\b/.test(normalized))return hold()
 if(!suspended){
  const preview=previewVehicle(normalized)
  if(preview||/^(?:(?:open|view|show(?: me)?|go to) (?:the )?)?(?:(?:3d|vehicle|ship) )?hangar$/.test(normalized)||
     /^(?:change|choose|switch|select|show|compare) (?:my |a |the )?(?:ships?|spacecraft|vehicles?)$/.test(normalized)){
   const mode=preview??null
   return validate({action:'hangar',mode,message:'Opening the vehicle hangar.'})
  }
  if(/^(?:deploy|launch|release|undock) (?:my |the )?(?:lander|shuttle|pl ?0 ?1|pl zero one)(?: from (?:the )?(?:carrier|galactica))?$/.test(normalized))
   return validate({action:'deployLander',message:'Requesting lander release.'})
  if(/^(?:recover (?:my |the )?(?:lander|pl ?0 ?1|shuttle)|board (?:the )?(?:carrier|(?:battle ?star )?galactica)|(?:re)?dock(?: (?:with|at) (?:the )?(?:carrier|galactica))?)$/.test(normalized))
   return validate({action:'recoverLander',message:'Requesting recovery.'})
  if(/^(?:(?:(?:start|begin|engage) (?:a |the )?)?rendezvous(?: jump)?(?: (?:at|with) (?:the )?(?:carrier|galactica))?|(?:jump|return|warp) to (?:the )?(?:carrier|(?:battle ?star )?galactica))$/.test(normalized))
   return validate({action:'rendezvous',message:'Requesting a rendezvous jump.'})
 }
 const directed=['select','orbit','jump','land','entry','launch','transfer','return',...viewActions]
 const compact=inTesseract||data.action==='camera'&&data.mode==='sky'||viewActions.includes(data.action)||/\b(?:horizon|black hole|quasar|3 ?c ?273|cygnus|gargantua|miller|mann|edmunds|random|time ?lapse|watch (?:one |the )?orbit)\b/.test(normalized)
 if(compact&&(/[?？]|\b(?:never|not|don['’]?t|shouldn['’]?t|wouldn['’]?t|if|unless|whether|without)\b/.test(normalized)||
   /^(?:who|when|where|why|how|what|which|can|could|will|would|do|does|did|should|is|are|explain|tell me|imagine|suppose|no)\b/.test(normalized))){
  return data.action==='answer'?validate(data):hold()
 }
 if(directed.includes(data.action)&&(/^(?:do not\b|don['’]t\b|never\b|if |what |how |would (?!you\b)|(?:can|could) (?:we|i) )/.test(normalized)||/\?$/.test(normalized)&&!/^(?:can|could|would) you\b/.test(normalized))){
  return hold()
 }
 if(inTesseract){
  const passage=normalized.match(/^(?:(?:go|take (?:me|us)|look|switch to|move) )?(inside|outside)(?: (?:the )?tesseract)?$/)
  if(passage)return validate({action:'camera',mode:passage[1],message:'Changing tesseract view.'})
  const request=normalized.match(/^(?:show(?: me)?|view|look at|project|select|choose) (?:the )?(?:projection of )?(.+)$/)
  const target=request&&callSigns.get(request[1])
  if(target&&(target==='earth'||frontier.includes(target)))return validate({action:'camera',mode:'projection',target,message:'Changing projection.'})
 }
 if(primary==='mann'&&/^(?:(?:show(?: me)?|look at|view|open|switch to) (?:the )?)?(?:frozen sky|sky view|ice clouds|frozen clouds)$/.test(normalized)){
  return validate({action:'camera',mode:'sky',message:'Opening the frozen sky view.'})
 }
 const localHole=nearestHole(primary,selected)
 if(primary==='gargantua'||frontier.includes(primary)){
  const clocks=normalized.match(/^(?:show (?:me )?(?:the )?|compare (?:the )?)clocks(?: (?:on|at|for) (miller|mann|edmunds))?$/)
  if(clocks)return validate({action:'clocks',target:clocks[1]??null,message:'Showing the clock comparison.'})
 }
 if(frontier.includes(primary)&&/^(?:look at|show me|track) (?:the )?(?:gargantua|black hole)$/.test(normalized)){
  return validate({action:'camera',mode:'target',target:'gargantua',message:'Tracking Gargantua.'})
 }
 if(/^(?:(?:show(?: me)?|open|view|switch to) (?:the )?)?(?:interstellar map|star map|galaxy map|map of (?:the )?stars)$/.test(normalized))return validate({action:'interstellar',message:'Opening the interstellar map.'})
 const control=explicitViewOrder(normalized,localHole)
 if(control)return control
 // A partly understood propulsion request must not be reinterpreted as
 // another mode by a fallback parser or a model response.
 if(['jump','orbit','transfer','land','entry','return','launch'].includes(data.action)&&
    /\b(?:warp|alcubierre|conventional|impulse|jump drive)\b/.test(normalized)&&
    !/ without (?:warp|jump|ftl)$/.test(normalized))return hold()
 // Match whole orders only. In particular a named gas giant must never
 // fall through to the previously selected (possibly airless) target.
 const phrase=normalized.match(/^(?:enter|descend into|dive into|fly into) (?:the )?atmosphere of (?:the )?(.+)$/)
  ||normalized.match(/^(?:enter|descend into|dive into|fly into) (?:the )?(.+?)(?:['’]s)? atmosphere$/)
  ||normalized.match(/^(?:begin|start) (?:an? )?(?:atmospheric )?entry (?:at|on|for|into) (?:the )?(.+)$/)
 const world=phrase&&callSigns.get(phrase[1])
 if(world)return validate({action:'entry',target:world,message:'Atmospheric entry requested.'})
 if(/^(?:enter the atmosphere|begin atmospheric entry|start atmospheric entry)$/.test(normalized)&&airNames.has(primary)){
  return validate({action:'entry',target:primary,message:'Local atmospheric entry requested.'})
 }
 const order=normalized.match(/^(set (?:a )?course (?:for|to)|fly to|go to|take (?:me|us) to|enter orbit around|orbit(?: around)?|land on|splash ?down on|jump to|target|select) (?:the )?(.+)$/)
 const target=order&&(order[2]==='black hole'?localHole:callSigns.get(order[2]))
 if(target&&['answer','select','orbit','jump','land','entry',...viewActions].includes(data.action)){
  const verb=order[1]
  const action=verb==='target'||verb==='select'?'select':verb==='jump to'?'jump':verb==='land on'||verb.startsWith('splash')?'land':'orbit'
  data={...data,action,target,amount:null,mode:null,inclination:null}
 }
 // Resolve read-only transcript commands like "Compare clocks" first.
 // A question about a maneuver does not authorize a model-suggested burn.
 // Keep direct requests such as "Could you orbit the Moon?" available.
 const explanation=/^(?:(?:can|could|would|will) you (?:please )?)?(?:(?:briefly|just|also) )?(?:explain|describe|discuss|compare|recommend|suggest|tell me|advise|clarify|estimate|calculate|predict|check (?:if|whether)|give me (?:advice|instructions|an? (?:example|explanation|overview)))\b/.test(normalized)
 const negative=/\b(?:do not|don['’]?t|never|avoid|should not|shouldn['’]?t|please no|not yet)\b/.test(normalized)
 const changesFlight=directed.includes(data.action)||['throttle','rate','gear','shield','chute','attitude','cancel','resume','pause'].includes(data.action)
 if(changesFlight&&(explanation||negative||/^(?:why|who|where|when|which|is it|should (?:we|i)|would it|do (?:we|i))\b/.test(normalized)))return hold()
 if(viewActions.includes(data.action)){
  // The model handles equivalent requests in the pilot's language.
  if(data.action==='horizon')return viewOrder('horizon',data.target??localHole)
  return viewOrder(data.action,data.action==='randomPoint'?data.target:null)
 }
 if(['jump','orbit'].includes(data.action)){
  const body=data.target||primary
  if([...holes,'lich'].includes(body)&&/schwarzschild|\br[_ ]?s\b|rₛ/iu.test(request)){
   const specified=request.match(/(\d+(?:[.,]\d+)?)\s*(?:schwarzschild|r[_ ]?s\b|rₛ)/iu)
   const factor=specified?Number(specified[1].replace(',','.')):data.radiusRs
   if(Number.isFinite(factor)&&factor>1){
    const mass=body==='quasar'?10**9.06:body==='gargantua'?1e8:body==='cygnus'?21.2:1.4
    const radiusKm=2*132712440041.3e6*mass/299792458**2
    data={...data,target:body,amount:(factor-1)*radiusKm}
   }
  }
 }
 if(data.inclination!=null&&['orbit','jump','launch'].includes(data.action)){
  const normal=value=>clean(value,600).normalize('NFKC').toLowerCase().replace(/\s+/g,' ')
  const input=normal(text),quote=normal(data.inclinationSource)
  const cited=quote.length>0&&input.includes(quote)
  const direction=/polar|equator|geostation|geostazion|ecuatori|géostation|äquatorial|geostationär|полярн|экватори|極軌道|极轨道|赤道/u
  const angle=/[°º]|degr|gr[aâ]d|inclina|inclinaz|tilt|orbital plane|same plane|same angle|same inclination|neigung|winkel|наклон|傾斜|倾角|度/u
  // A low/high orbit is a radius request. Prefer an unconstrained plane
  // if no requested angle or plane can be located in the current message.
  const explicit=direction.test(input)||angle.test(input)
  const specified=cited&&(explicit||/[^\p{Script=Latin}\s\p{N}\p{P}]/u.test(quote))
  if(!specified&&!explicit)data={...data,inclination:null}
 }
 return validate(data)
}
// When the pilot asks about apparent motion, keep the numbers tied to the
// current orbit. A hand-picked point can be far from the default 38 Rs.
export function orbitExplanation(input,state){
 if(!massive.includes(state.primary)||state.phase!=='Orbit'||state.insideHorizon!=null||
   !Number.isFinite(state.orbitPeriodS)||state.orbitPeriodS<=0||
   !Number.isFinite(state.speedKmS)||state.speedKmS<=0)return
 const text=input.toLowerCase().replace(/[-–‑—]/g,' ').replace(/\s+/g,' ')
 if(!/\b(why|am i|are we|does it|is the ship|is my ship|seem|appear|looks?|feels?)\b/.test(text)||
   !/\b(stationary|still|frozen|stuck|slow(?:ly)?|not mov\w*|not orbit\w*|motionless|barely mov\w*|moving|no motion|no movement|move at all)\b/.test(text))return
 if((state.primary==='gargantua'?/\b(quasar|3 ?c ?273)\b/:/\bgargantua\b/).test(text))return
 if(/\b(cygnus|pulsar|earth|moon|io|jupiter|miller|mann|edmunds|time dilation|event horizon|accretion|jet|parachute)\b/.test(text))return
 const days=(state.orbitPeriodS/86400).toFixed(1),speed=Math.round(state.speedKmS).toLocaleString('en-US')
 const degrees=(360*3600/state.orbitPeriodS).toPrecision(2)
 const rate=state.timeFactor
 const first=state.paused?'Flight is paused. Resume to move. ':''
 const motion=state.watchingOrbit&&rate>1?'At this setting you sweep '+(360*rate/state.orbitPeriodS).toFixed(1)+'° per second.':'At 1× you cover just '+degrees+'° per hour.'
 const camera=state.camera==='chase'?' Chase keeps the black hole centered.':''
 const hint=state.watchingOrbit?' Open Map to follow the arc.':' Select Watch orbit to see the motion.'
 return validate({action:'answer',message:first+'At '+speed+' km/s, a full orbit of '+(state.primary==='gargantua'?'Gargantua':'3C 273')+' takes '+days+' days. '+motion+camera+hint})
}
