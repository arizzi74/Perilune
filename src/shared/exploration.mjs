import {beyondIntent} from './beyond.mjs'

// Fixed actions shared by the client and voice service. No part of a transcript
// or model reply is ever interpreted as a UI action, URL or JavaScript.
export const vehicleNames=Object.freeze({
 ornithopter:'Kite ornithopter',lighter:'Spice lighter',ixian:'Ixian courier',
 viper:'Viper Mark VIIb',pl01:'PL-01',starship:'SpaceX Starship',galactica:'Battlestar Galactica',aurora:'Aurora',lyra:'Lyra',asterion:'Asterion',enterprise:'USS Enterprise-D',
 eagle:'Apollo LM · Eagle',apollo:'Apollo CSM',dragon:'Crew Dragon',soyuz:'Soyuz TMA',
 shuttle:'Space Shuttle',nuclear:'Kestrel NTR',modular:'Meridian'
})
const profiles=[
 ['ornithopter',/^(?:dune )?(?:kite|(?:kite )?(?:orni ?)?thopter)$/],
 ['lighter',/^(?:dune )?(?:spice )?lighter$/],
 ['ixian',/^(?:dune )?ixian(?: courier)?$/],
 ['viper',/^(?:colonial )?viper(?: (?:mark |mk ?)?(?:vii|7|seven) ?b?)?$/],
 ['pl01',/^pl ?(?:0 ?1|zero one)$/],['starship',/^(?:space ?x )?star ?ship$/],
 ['asterion',/^(?:asterion|alcubierre(?: drive)?(?: ship| spacecraft| explorer)?)$/],
 ['enterprise',/^(?:(?:u\.? ?s\.? ?s\.? )?enterprise(?:[ -]?d| delta)?|(?:n ?c ?c[ -]?)?1701[ -]?d)$/],
 ['galactica',/^(?:battle ?star )?galactica$/],['aurora',/^(?:flagship )?aurora$/],['lyra',/^(?:choir (?:vessel )?)?lyra$/],['eagle',/^(?:apollo )?(?:lm|lunar (?:module|lander)|eagle)$/],
 ['apollo',/^apollo(?: (?:csm|command (?:and service )?module))?$/],
 ['dragon',/^(?:space ?x )?(?:crew )?dragon(?: 2)?$/],['soyuz',/^soyuz(?: tma)?$/],
 ['shuttle',/^(?:space )?shuttle$/],['nuclear',/^(?:kestrel(?: ntr)?|nuclear(?: thermal)? (?:ship|spacecraft|vehicle|rocket|tug))$/],
 ['modular',/^(?:meridian|modular (?:ship|vehicle|craft|spacecraft|cruiser))$/]
]
export function previewVehicle(q){
 const subject=q.replace(/^(?:show(?: me)?|inspect|preview|open|choose|select|fly|switch to|change to|take me to|use|pilot) (?:the )?/,'')
 return profiles.find(([,pattern])=>pattern.test(subject))?.[0]
}
const starbaseByLighting={day:'starbaseDay',dawn:'starbaseDawn',sunset:'starbaseSunset',night:'starbaseNight'}
export const starbaseModes=Object.values(starbaseByLighting)
export function starbaseLighting(mode){
 return Object.keys(starbaseByLighting).find(lighting=>starbaseByLighting[lighting]===mode)
}
const starship='(?:space ?x )?star ?ship'
const starbase='star ?base(?:,? texas)?'
const earthPad=`(?:${starbase}|(?:the )?earth)`
const liftoff=`(?:launch|(?:lift off|take off)(?: with)?) (?:the )?${starship}`
const earthLiftoff=new RegExp(`\\b${liftoff} (?:from|at) (?:the )?earth\\b`)
const padOrders=[
 new RegExp(`^(?:(?:go to|take (?:me|us) to|open|show(?: me)?|visit|preview) (?:the )?)?${starbase}(?: (?:launch )?(?:pad|site|preview))?$`),
 new RegExp(`^${liftoff} (?:from|at) ${earthPad}$`),
 new RegExp(`^(?:get (?:the )?${starship} ready|prepare (?:the )?${starship}(?: for launch)?|(?:prepare|open|preview|show(?: me)?) (?:the )?(?:${starship}|earth) launch(?: preview| pad)?)(?: (?:from|at|on) ${earthPad})?$`)
]
export function mentionsStarbase(q){
 return /\bstar ?base\b/.test(q)||earthLiftoff.test(q)||/\b(?:star ?ship\b.*\bcountdown|countdown\b.*\bstar ?ship)\b/.test(q)
}
function padIntent(q){
 const time=q.match(/,? (?:at |in (?:the )?|during (?:the )?)(day(?:time|light)?|dawn|sunrise|sunset|dusk|night)$/)
 const order=time?q.slice(0,time.index):q
 if(!padOrders.some(pattern=>pattern.test(order)))return
 const lighting=time?.[1]??'day'
 const preset=lighting==='sunrise'?'dawn':lighting==='dusk'?'sunset':lighting.startsWith('day')?'day':lighting
 return direct(starbaseByLighting[preset])
}
export const explorationModes=[
 'expedition','missions','missionStatus','spectra','journal','memory','lastScience','lastDiscovery','lastStop','writeNote','checkpoint',
 'crew','crewReport','alertReport','powerReport','eclipseHere','localSky','stationOps','airlock','bridge','lab','surface','director',
 'clockReport','probe','kerr','nextEvent','nextEclipse','suggestion','eventCalendar','burnPlanner',
 'eclipse','occultation','supernova','kilonova','comet','flyby','meteors','flare','cme','collision','disruption',
 'galaxy','beyond','twoSuns','habitable','binary','aurora','giantAurora','southernAurora','footprint','polar','sunrise','assist','ringPass','paths','orion','crab','eagleCloud','belt','rosetta',
 'musicOn','musicOff','returnView','explainRedshift','explainSky','explainAssist','explainPressure',...starbaseModes
]
const aliases=[
 ['burnPlanner',/^(?:(?:orbital|local|custom|manual) )?(?:(?:burn|man(?:euver|oeuvre)) (?:planner|planning|preview)|burn plan)$/],
 ['localSky',/^(?:(?:the )?(?:next )?(?:eclipses?|occultations?|events?) (?:visible )?from (?:here|my (?:ship|orbit))|(?:my |the )?local (?:sky|eclipse|eclipses|forecast|events|eclipse forecast))$/],
 ['expedition',/^(?:expedition|exploration)(?: menu| deck)?$/],
 ['missions',/^(?:my |the )?(?:guided )?(?:missions?|flight plans|mission (?:menu|board|checklist))$/],
 ['journal',/^(?:expedition |pilot['’]?s? |mission |personal )?(?:journal|diary|logbook)$/],
 ['crew',/^(?:crew|life support|survival|ship safety)(?: panel| systems| console| controls)?$/],
 ['airlock',/^(?:airlock|eva|space ?walk|excursion)$/],
 ['bridge',/^(?:bridge|observation deck|interior)(?: of (?:the )?galactica)?$/],
 ['stationOps',/^(?:station(?:s| operations)?|docking (?:console|controls|station)|iss|international space station|(?:lunar )?gateway|aster)(?: menu)?$/],
 ['spectra',/^(?:transmission |atmospheric |atmosphere |biosignature |planetary )?(?:spectrometer|spectrum|spectra|spectroscopy|biosignatures?|biosignature scanner)$/],
 ['lab',/^(?:science|science lab|laboratory|instruments lab)$/],
 ['surface',/^(?:landing sites?|excursions|surface(?: exploration| vehicles| expeditions| sites)?)$/],
 ['aurora',/^(?:earth |polar |orbital |earth s |earth's )?(?:aurora(?: borealis| australis|s|l oval)?|northern lights|southern lights|polar lights)(?: from (?:orbit|space))?$/],
 ['polar',/^(?:earth s |earth's )?(?:sunlit pole|polar day|midnight sun)$/],
 ['sunrise',/^(?:orbital |earth )?sunrise(?: over earth| from orbit| from space)?$/],
 ['director',/^(?:director|camera studio|photography|film tools)$/],
 ['eventCalendar',/^(?:(?:astronomical |celestial |cosmic |sky |space )?events?(?: calendar)?|calendar|sky calendar|upcoming events)$/],
 ['eclipse',/^(?:next )?(?:solar )?eclipse$/],['occultation',/^(?:next )?occultation$/],
 ['meteors',/^(?:meteor(?:s| shower| storm)?|perseids)$/],['comet',/^(?:comet(?: breakup| break up)?|shoemaker levy (?:9|nine))$/],
 ['flyby',/^(?:apophis(?: flyby)?|asteroid flyby)$/],['collision',/^(?:(?:planetary|planet|asteroid) )?(?:collision|impact)$/],
 ['supernova',/^super ?nova$/],['kilonova',/^(?:kilo ?nova|(?:merging )?neutron stars?(?: (?:merging|merger|collision))?)$/],
 ['disruption',/^tidal disruption(?: event)?$/],['flare',/^(?:next )?(?:solar|sun) flare$/],
 ['cme',/^(?:next )?(?:coronal mass ejection|cme|solar storm)$/],
 ['galaxy',/^(?:milky way|galaxy|galactic (?:survey|explorer)|procedural galaxy)(?: explorer| chart| map)?$/],
 ['binary',/^(?:binary (?:star )?systems?|binary stars|twin stars|double stars)$/],
 ['habitable',/^(?:potentially )?(?:habitable|inhabitable|temperate) (?:planet|world|system|exoplanet)s?$/],
 ['ringPass',/^(?:flight (?:through|inside) (?:the )?)?(?:rings? of saturn|saturn['’]?s? (?:rings?|ring pass)|ring pass)$/],
 ['paths',/^(?:flight paths?|nebulae|nebula voyages?)$/],['orion',/^orion(?: nebula)?$/],
 ['crab',/^crab(?: nebula)?$/],['eagleCloud',/^(?:eagle nebula|pillars of creation)$/],
 ['belt',/^(?:main belt|asteroid belt)$/],['rosetta',/^(?:comet )?(?:67 ?p|rosetta)$/]
]
const questions=[
 ['eclipseHere',/^(?:when (?:is|will) (?:my|our) next (?:solar )?eclipse(?: be)?|when (?:will|can) (?:i|we) see (?:the next|an?) (?:solar )?eclipse(?: from here)?|when (?:is|will) the next eclipse (?:be )?from here)$/],
 ['powerReport',/^(?:(?:check|report|read|give me|tell me|what is|what['’]s|show me) (?:a |the |our |my )?)?(?:power (?:report|budget|reserve|status|balance|draw|output)|solar (?:array|panel|power|irradiance|collector)(?: output| status)?|direct starlight|battery (?:life|time|report))$/],
 ['powerReport',/^(?:how (?:long (?:will|does) (?:my |the |our )?batter(?:y|ies) (?:last|have left)|(?:much|strong is the) (?:direct )?(?:sunlight|starlight|solar power)(?: (?:are we getting|do we have))?)|are (?:we|the batteries|the panels) charging|is (?:my |the |our )?battery charging)$/],
 ['missionStatus',/^(?:(?:what(?: is|['’]s)|read|tell me|report|give me) (?:my |our |the )?)?(?:mission (?:progress|status|objective)|(?:current |next )?objective|next step|what['’]s next)$/],
 ['memory',/^(?:what (?:do you remember|have (?:we|i) (?:seen|done|visited|explored))|where (?:have (?:we|i) been|did (?:we|i) go)|recap (?:my |our )?(?:trip|flight|journey|mission)|summarize (?:my |our |the )?(?:journey|journal|mission))$/],
 ['lastDiscovery',/^(?:(?:what|where) was (?:my |our |the )?last discovery|what did (?:we|i) discover(?: last)?|(?:show(?: me)?|recall) (?:my |our |the )?last discovery)$/],
 ['lastScience',/^(?:(?:what was |recall |read (?:back )?)?(?:my |our |the )?last (?:observation|measurement|survey))$/],
 ['lastStop',/^(?:where (?:was i|were we)(?: last| before(?: this)?)?|(?:what was |recall )?(?:my |our |the )?last stop)$/],
 ['crewReport',/^(?:(?:report|check|give me|tell me|show me) (?:the |our |my )?)?(?:oxygen(?: level| reserve)?|life support status|crew (?:report|status|health)|battery(?: charge| level)?|cabin pressure|survival status)$/],
 ['crewReport',/^(?:how (?:is|are) (?:my |the |our )?(?:crew|supplies|life support)|how much (?:oxygen|power) (?:do (?:we|i) have(?: left)?|remains))$/],
 ['alertReport',/^(?:(?:any |report |check |list )?(?:alarms|alerts|hazards|warnings|emergencies)|what(?: is|['’]s) wrong|are we safe|what needs (?:repair|attention))$/],
 ['nextEvent',/^(?:what(?: is|['’]s) (?:the )?next (?:astronomical |cosmic |sky )?event|when is (?:the )?next event|next event)$/],
 ['nextEclipse',/^(?:(?:when|where)(?: is|['’]s)|when will (?:we|i) see|predict|report) (?:the )?next (?:solar )?eclipse$/],
 ['suggestion',/^(?:recommend (?:a |an |the )?(?:next )?(?:event|destination|adventure|observation)|what should (?:we|i) (?:see|do|visit)(?: next)?|where should (?:we|i) go(?: next)?|suggest (?:a |an |the )?(?:next )?(?:destination|mission|event))$/],
 ['clockReport',/^(?:clock report|report (?:the )?clocks|(?:how much )?time dilation|how much time (?:has )?passed (?:on (?:the )?ship|on board|aboard)|how much time (?:have (?:i|we)|did (?:i|we)) (?:lose|lost))$/],
 ['explainRedshift',/^(?:explain (?:the )?(?:red ?shift|signal loss|probe|downlink)|why (?:does|did) (?:the )?(?:signal|probe) (?:fade|disappear|turn red))$/],
 ['explainSky',/^(?:why (?:are|do|don['’]?t|aren['’]?t) (?:the )?stars (?:around me )?(?:moving|move|fixed)(?: so (?:fast|slowly))?|explain (?:stellar )?(?:parallax|aberration|star motion))$/],
 ['explainAssist',/^(?:how does (?:a )?(?:gravity assist|slingshot) work|explain (?:a |the )?(?:gravity assist|slingshot))$/],
 ['explainPressure',/^(?:why (?:is|does) (?:the )?pressure (?:so high|rise|increase)|explain (?:the )?(?:atmospheric )?pressure)$/]
]
const direct=(mode,target=null,message='')=>({action:'explore',mode,target,message})
// The computer may fill out the planner. The pilot has to start the burn
// separately after seeing the local prediction. Match a single, explicit
// direction, positive magnitude and optional delay. Never infer a sign.
export function burnPreview(text){
 const t=text.toLowerCase().trim().replace(/,? please[.!]*$/,'').replace(/[.!]+$/,'')
  .replace(/along[-‑]track/g,'along track').replace(/anti[-‑ ]normal/g,'antinormal').replace(/\s+/g,' ')
 const spec=t.match(/^(?:plan|preview|prepare|plot|set up|simulate) (?:a |an )?([0-9]{1,6}(?:\.\d{1,2})?)\s*(?:m\/s|mps|met(?:er|re)s? (?:a|per) second) (along track|forward|prograde|backward|backwards|retrograde|radial(?:ly)? (?:in|out|inward|outward)|normal|antinormal) (?:burn|man(?:euver|oeuvre))(?: in ([0-9]{1,5}(?:\.\d{1,2})?)\s*(seconds?|secs?|s|minutes?|mins?|hours?|hrs?|h))?$/)
 if(!spec||+spec[1]<=0)return
 const amount=+spec[1],dir=spec[2]
 const delay=(+spec[3]||0)*(/^h/.test(spec[4])?3600:/^m/.test(spec[4])?60:1)
 const o={delay,along:0,radial:0,normal:0}
 if(dir.startsWith('radial'))o.radial=dir.includes(' in')?-amount:amount
 else if(dir.endsWith('normal'))o.normal=dir==='normal'?amount:-amount
 else o.along=dir.startsWith('back')||dir==='retrograde'?-amount:amount
 return o
}
// Read-only questions are kept separate from every command that changes the
// view or writes local state. Freeform text is only accepted after "note".
export function explorationIntent(raw,localHole='cygnus'){
 if(!raw||typeof raw!=='string'||raw.length>600)return
 const input=raw.trim().replace(/^(?:computer|perilune)[, ]+/i,'').replace(/^please /i,'')
 const note=input.match(/^(?:add (?:a )?(?:journal )?note|journal note|make a note|log note|remember that)(?:\s*[:,-]\s*|\s+)(\S[\s\S]*)$/i)
 if(note)return direct('writeNote',null,note[1].slice(0,480))
 if(burnPreview(input))return direct('burnPlanner',null,input)
 const q=input.toLowerCase().replace(/[-‑–—]/g,' ').replace(/\s+/g,' ').replace(/,? please[.!]*$/,'').replace(/[.!]+$/,'').trim()
 const read=q.replace(/[?？]+$/,'').trim()
 const question=questions.find(([,pattern])=>pattern.test(read))
 if(question)return direct(question[0])
 const beyond=beyondIntent(q)
 if(beyond)return beyond
 if(/[?？]|\b(?:never|not|don['’]?t|shouldn['’]?t|if|unless|whether|instead|then|or)\b/.test(q))return
 const pad=padIntent(q)
 if(pad)return pad
 if(/^(?:preview|inspect) (?:flagship )?aurora$/.test(q))return
 if(/^(?:plan|prepare|preview|set up|calculate|plot) (?:a |an |the )?(?:(?:orbital|local|custom|manual) )?(?:burn|man(?:euver|oeuvre))$/.test(q))return direct('burnPlanner')
 if(/^(?:scan|analyze|analyse|search|look|check|test)(?: (?:the |this |our )?(?:atmosphere|planet|world))? for (?:biosignatures?|signs of life|life|oxygen|methane|water vapou?r)$/.test(q))return direct('spectra')
 if(/^(?:save|create|make|store) (?:my |a |the )?(?:flight|checkpoint|position)(?: checkpoint)?$/.test(q))return direct('checkpoint')
 if(/^(?:(?:back|go back|return) to (?:the )?flight(?: view)?|close (?:the )?(?:experiment|observatory|journal|calendar|galaxy|expedition|intergalactic (?:atlas|map)))$/.test(q))return direct('returnView')
 if(/^(?:(?:play|start|enable|turn on|resume) (?:the )?(?:score|music|soundtrack)|(?:score|music|soundtrack) on)$/.test(q))return direct('musicOn')
 if(/^(?:(?:stop|pause|mute|disable|turn off) (?:the )?(?:score|music|soundtrack)|(?:score|music|soundtrack) off)$/.test(q))return direct('musicOff')
 if(/^(?:(?:plan|plot|prepare|show(?: me)?|calculate|set up|start|fly|do|perform|simulate) (?:a |the |an )?)?(?:(?:non warp |unpowered |ballistic )?jupiter (?:gravity assist|slingshot|flyby)|(?:gravity assist|slingshot|flyby) (?:using|of|around|at|with|by|via|past) jupiter)(?: (?:without (?:using )?(?:the )?(?:warp(?: drive)?|jump(?: drive)?|ftl)|no warp))?$/.test(q.replace(/gravity assisted/,'gravity assist')))return direct('assist')
 const passage=q.match(/^(?:plan (?:a )?)?(?:jump|warp|take (?:me|us)|set course|fly) to (?:the )?(aurora(?:l oval)?|polar lights|midnight sun|sunlit pole|orbital sunrise|earth sunrise)$/)
 if(passage)return direct(passage[1].includes('sunrise')?'sunrise':passage[1].endsWith('sun')||passage[1].includes('pole')?'polar':'aurora')
 const focus=q.replace(/^(?:(?:show(?: me)?|look at|explore|watch|view|preview|simulate|demonstrate|plot|find(?: me)?|visit|inspect|observe|open|start|go to|switch to|search for|search|enter|go on|take (?:me|us) to) (?:a |the |an |my |our )?)/,'')
 if(/^(?:(?:(?:potentially )?(?:inhabitable|habitable|earth like|temperate|rocky) )?(?:world|planet|exoplanet|system)(?:s)? (?:in (?:a )?binary(?: star)? system|(?:orbiting|with|around|under) (?:a )?(?:twin|two|double|binary|2) (?:suns?|stars?))|(?:potentially )?(?:habitable|temperate) (?:circumbinary|binary|double sun|twin sun) (?:world|planet|system)s?)$/.test(focus)&&!/^(?:take (?:me|us)|go) to/.test(q))return direct('twoSuns')
 const bands=focus.replace(/^(?:uv|ir|ultraviolet|infrared|false color) /,'')
 const north=bands.match(/^(jupiter|saturn|uranus|neptune)(?:['’]s|['’]| s)? (?:(?:uv|ir|ultraviolet|infrared) )?(?:(?:southern |northern )?(?:auroras?|aurorae)|auroral (?:oval|camera|footprints?)|polar lights|northern lights|southern lights)$/)
 const oval=bands.match(/^(?:(?:southern |northern )?(?:auroras?|aurorae)|auroral (?:oval|camera|footprints?)|polar lights|northern lights|southern lights) (?:at|over|on|of|around|above|near|for) (jupiter|saturn|uranus|neptune)$/)
 if(north||oval)return direct(bands.includes('southern ')?'southernAurora':'giantAurora',(north||oval)[1])
 const moon=bands.match(/^(io|europa|ganymede|callisto)(?:['’]s| s)? (?:auroral |magnetic |uv )?footprint(?: on jupiter)?$/)||bands.match(/^(?:auroral |magnetic )?footprint of (io|europa|ganymede|callisto)(?: on jupiter)?$/)
 if(moon)return direct('footprint',moon[1])
 if(/^(?:the )?jovian (?:auroras?|aurorae|auroral (?:oval|camera|footprints?))$/.test(bands))return direct('giantAurora','jupiter')
 const probe=q.replace(/^(?:launch|release|deploy|send|drop|throw|fire|dispatch|show(?: me)?|open|start|simulate|trace|ray trace) (?:a |an |the |my )?/,'')
 const lab=probe.match(/^(probe|test probe|telemetry probe|free ?fall probe|probe (?:signal|downlink|telemetry)|downlink|kerr(?: (?:observatory|lens|ray tracing|telescope|black hole))?|ray trac(?:ing|er)|black hole (?:lens(?:ing)?|observatory|telescope))(?: (?:at|towards?|to|into|through|around|of|past|from|for) (?:the )?(?:(?:event )?horizon (?:at|of) )?(black hole|event horizon|horizon|gargantua|quasar|3 ?c ?273|cygnus(?: x ?(?:1|one))?)(?:['’]s (?:event )?horizon| black hole)?)?$/)
 if(lab){
  const name=lab[2]||'',hole=/^(?:quasar|3)/.test(name)?'quasar':name.startsWith('cygnus')?'cygnus':name==='gargantua'?'gargantua':localHole
  return direct(/probe|downlink/.test(lab[1])?'probe':'kerr',hole)
 }
 const show=aliases.find(([,pattern])=>pattern.test(focus))
 if(show)return direct(show[0])
}
