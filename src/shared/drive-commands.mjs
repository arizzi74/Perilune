import {previewVehicle,vehicleNames} from './exploration.mjs'
import {driveMarks,driveMultiples,validDriveLevel} from './drive-ranges.mjs'

export const driveVehicle=id=>id==='enterprise'||id==='asterion'
const labels=driveMarks
const setting='(?:(warp|alcubierre)(?: drive)?|field|propulsion|drive)'
const speedCommand=new RegExp('^(?:(?:set|select|choose) (?:the )?)?'+setting+' (?:to )?(speed|preset)(?: to)? (.+)$')
const setRange=new RegExp('^(?:set|select|choose) (?:the )?'+setting+' to (?:(?:a|the) )?(?=\\d|\\.|zero|point|one|ten|twenty|light|speed of light|maximum|max|fastest|preset\\b)(.+)$')
const driveWords=/\b(?:impulse (?:drive|engines?|mode|speed)|alcubierre (?:drive|rings?|field|range|speed)|trim (?:engine|thruster|mode)s?|(?:warp|field) (?:drive|speed|mode|preset)|(?:drive|propulsion) (?:selection|speed|mode|preset|status))\b/
const read=/^(?:what|which|how|explain|describe|report|check|tell me|show me)\b/
const unsafe=/[?？;；]|\b(?:no|never|not|don['’]?t|can['’]?t|if|unless|whether|instead|then|and|or|but|without)\b/
const clean=text=>text.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ')
 .replace(/^(?:computer|perilune)[, ]+/,'').replace(/^please /,'').replace(/,? please[.!]*$/,'').replace(/[.!]+$/,'').trim()
const drivePreviewQ=q=>previewVehicle(q.replace(/[-‑–—]/g,' '))
export const drivePreview=text=>driveVehicle(drivePreviewQ(clean(text)))
const answer=message=>({action:'answer',message})

function driveLabel(vehicle,level){
 const name=vehicle==='enterprise'?(level?'Warp':'Impulse'):(level?'Alcubierre':'Trim')
 return level?name+' · '+labels[level]:name+' engines'
}
export function driveStatus(vehicle,level){
 return driveVehicle(vehicle)&&validDriveLevel(level)
  ?'Selected propulsion: '+driveLabel(vehicle,level)+'.':''
}
export function driveOverview(vehicle,level){
 if(!driveVehicle(vehicle))return 'Drive selection is available on Asterion and USS Enterprise-D. Preview either ship in the vehicle hangar.'
 const local=vehicle==='enterprise'?'impulse':'trim',field=vehicle==='enterprise'?'Warp':'Alcubierre'
 const selected=driveStatus(vehicle,level)
 return (selected?selected+' ':'')+vehicleNames[vehicle]+' uses '+local+' for local thrust. '+field+' presets are '+labels.slice(1).join(', ')+
  '. Try “Select '+local+'” or “Set '+(vehicle==='enterprise'?'warp':field)+' speed to 1 c”. Apply throttle separately to move.'
}

function speedLevel(text){
 const p=text.replace(/twenty[-‑ ]five/g,'25')
  .replace(/^\d{1,3}(?:(?:,\d{3})+|(?: \d{3})+)(?=\b|c$)/,number=>number.replace(/[ ,]/g,''))
  .replace(/\b(\d+|one|ten|a) (thousand|million)\b/g,(_,count,unit)=>{
   const amount=count==='one'||count==='a'?1:count==='ten'?10:Number(count)
   return String(amount*(unit==='thousand'?1000:1000000))
  })
  .replace(/\bmillion\b/g,'1000000')
  .replace(/\b(?:(?:one|a) )?hundred\b(?! thousand)/g,'100').replace(/\bten\b/g,'10').replace(/\bone\b/g,'1')
  .replace(/\b(?:zero|oh)\b/g,'0').replace(/\bpoint\b/g,'.').replace(/\s*\.\s*/g,'.').replace(/(?<=\.\d) (?=\d)/g,'')
  .replace(/(kilomet(?:er|re)s?) (?:per|a) second/g,'km/s').replace(/km\s*\/\s*s/g,'km/s')
 if(/^25\s*km\/s$/.test(p))return 1
 if(/^(?:0?\.01\s*c|1\s*(?:%|percent) (?:of )?(?:the )?(?:speed of light|light ?speed))$/.test(p))return 2
 if(/^(?:1\s*c|(?:1 (?:times? )?)?(?:the )?(?:speed of light|light ?speed))$/.test(p))return 3
 // Accept the compact readout on the flight display, including 1K c
 // and 1M c. Only exact multiples with a selectable range are valid.
 const scaled=p.match(/^(\d+)\s*(?:([km])?\s*c|times? (?:the )?(?:speed of light|light ?speed))$/)
 if(scaled){
  const scale=scaled[2]==='m'?1e6:scaled[2]==='k'?1e3:1
  const level=driveMultiples.indexOf(Number(scaled[1])*scale)
  if(level>1&&validDriveLevel(level))return level
 }
}
function driveLevel(value,preset){
 if(preset){
  const valueText=value.replace(/^preset /,'').replace(/^level /,'')
  const n=['zero','one','two','three','four','five','six','seven','eight'].indexOf(valueText)
  if(validDriveLevel(n))return n
  if(/^\d+$/.test(valueText)){
   const index=Number(valueText)
   if(validDriveLevel(index))return index
  }
 }
 const p=value.replace(/^(?:the )?(?:maximum|max|fastest)$/,'maximum')
 const maximum=driveMarks.length-1
 return p==='maximum'?(validDriveLevel(maximum)?maximum:undefined):speedLevel(value)
}

// Drives are armed from a whole transcript. A speed, a question or a
// suggestion on its own cannot become a thrust or navigation order.
export function driveIntent(text,state={}){
 if(typeof text!=='string'||text.length>600)return
 const q=clean(text)
 const mode=q.match(/^(?:(?:set|select|choose|use|switch to|arm|engage|enable) (?:the )?|set (?:the )?(?:drive|propulsion)(?: mode)? to (?:the )?)(impulse|trim|warp|alcubierre)(?: (?:drive|engines?|thrusters?|mode|bubble))?$/)
 const speed=q.match(speedCommand),range=q.match(setRange)
 // Short speed orders have no second capture for the word "speed".
 const short=q.match(/^(?:(?:set|select|choose|use|switch to|arm|engage|enable) (?:the )?)?(warp|alcubierre)(?: drive)?(?: to| at)? ((?:the )?(?:maximum|max|fastest)\b.*|[\d.]\S*(?: .+)?|(?:zero|point|one|ten|twenty[-‑ ]five|hundred|thousand|million|a (?:hundred|thousand|million)|light(?: ?speed)|speed of light)\b.*)$/)
 const maxFirst=q.match(/^(?:(?:set|select|choose) (?:the )?)?(?:the )?(maximum|max|fastest) (warp|alcubierre)(?: (?:speed|drive))?$/)
 const targeted=/\b(?:set|select|choose|switch to|use|engage|arm|enable) (?:the )?(?:propulsion|drive|field (?:preset|speed)|impulse|trim|alcubierre|warp)\b/.test(q)
 const driveAttempt=/\b(?:set|select|choose|switch to|use|engage|arm|enable|maximum|max|fastest|preset|speed|factor)\b/.test(q)&&
  /\b(?:warp|alcubierre|impulse|trim|drive|propulsion|field)\b/.test(q)
 const namedDrive=/^(?:the )?(?:warp drive|trim engines?|impulse engines?)$/.test(q)
 const overview=/^(?:(?:report|check|show(?: me)?) (?:the |our |my )?)?(?:propulsion|propulsion status|drive status|engine selection|drive settings?)$/.test(q)
 const description=read.test(q)&&(driveWords.test(q)||/\b(?:what (?:drive|propulsion)|which (?:drive|engines?)|(?:enterprise|asterion) (?:engines|propulsion))\b/.test(q))
 if(!mode&&!speed&&!range&&!short&&!maxFirst&&!overview&&!description&&!targeted&&!namedDrive&&!driveAttempt)return
 // Preserve the bare hangar alias, including "preview Alcubierre drive".
 if(!mode&&!speed&&!range&&!short&&driveVehicle(drivePreviewQ(q)))return
 if(state.phase==='Tesseract')return answer('Drive controls are unavailable in the Tesseract.')
 if(overview||description)return answer(driveOverview(state.vehicle,state.fieldLevel))
 if(unsafe.test(q))return answer('No flight changes made. Give one direct drive selection.')
 if(!driveVehicle(state.vehicle))return answer(driveOverview(state.vehicle))
 const name=mode?.[1]||speed?.[1]||range?.[1]||short?.[1]||maxFirst?.[2]
 const ship=name==='warp'||name==='impulse'?'enterprise':name==='alcubierre'||name==='trim'?'asterion':state.vehicle
 if(ship!==state.vehicle)return answer(vehicleNames[ship]+' uses that drive. '+driveOverview(state.vehicle,state.fieldLevel))
 const level=mode?['impulse','trim'].includes(name)?0:1:speed?driveLevel(speed[3],speed[2]==='preset'):range?driveLevel(range[2],/^preset\b/.test(range[2])):short?driveLevel(short[2],false):maxFirst?driveLevel('maximum',false):undefined
 if(level==null)return answer(driveOverview(state.vehicle,state.fieldLevel))
 return {action:'drive',mode:ship,amount:level,message:'Selecting '+driveLabel(ship,level)+'.'}
}
