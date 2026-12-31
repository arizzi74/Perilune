import {imperialIntent} from './imperial-commands.mjs'

// A whole-transcript grammar shared by the offline console, speech service
// and cockpit recheck. The language model cannot supply a propulsion method.
const means='(?:(?:conventional|normal|chemical|standard|regular|main|rocket|impulse|trim)(?: engines?| drive| power| propulsion| thrust)?|engines?|under power|warp(?: drive| field| speed)?|alcubierre(?: drive| field| warp)?|(?:dimensional |junction )?jump(?: drive)?|(?:heigh|hi|high) ?liner)'
const article='(?:(?:a|the|our|my) )?'
const suffix=new RegExp('^(.+?)(?:,)? (?:on|under|with|using|via|at|through|aboard|by|in) '+article+'('+means+')$')
const prefix=new RegExp('^(?:use|engage|take|ride|go by|via) '+article+'('+means+') (?:to )?(.+)$')
const move=/^(?:(?:take|bring) (?:me|us) (?:to|into)|(?:fly|travel|go|navigate|get|transfer|head|autopilot) to|set (?:a )?course (?:to|for)|(?:enter |establish )?(?:an? )?orbit(?: around| of| over| at)?|land (?:on|at|in)|descend to|enter (?:the )?atmosphere of|approach|intercept|rendezvous with|visit) (?:the )?(.+)$/
const direct=/^((?:dimensional )?jump|warp) (?:to |into (?=orbit ))(?:the )?(.+)$/
const next=/(?:,)? (?:and then|then|and) (land(?: there)?|enter (?:the )?atmosphere|enter orbit|orbit)$/
const namedGate=/(?:^| )(?:(?:heigh|high|hi) ?liner|gate)(?: |$)/
const rejected=/[?？;；]|\b(?:never|not|don['’]?t|unless|if|without|whether|instead|except|or|but)\b/
const method=key=>/^(?:warp|alcubierre)/.test(key)?'warp':/jump/.test(key)?'jump':/liner$/.test(key)?'heighliner':'conventional'
const noAction=()=>({action:'answer',mode:null,target:null,amount:null,inclination:null,message:'No flight changes made. Name one destination and one propulsion method.'})

export function parseCourse(text,state,namedBody,nearestHole){
 if(typeof text!=='string'||text.length>600||state.phase==='Tesseract')return
 let q=text.normalize('NFKC').replace(/\b[Kk]epler[-‑ ]16 B\b/g,'Kepler 16 red dwarf')
  .trim().toLowerCase().replace(/[-‑–—](?=[a-z])/g,' ').replace(/\s+/g,' ')
  .replace(/^(?:perilune|computer)[, ]+/,'').replace(/^please /,'').replace(/[.!]+$/,'').replace(/,? please$/,'')
  .replace(/(\d),(?=\d{3}\b)/g,'$1')
 if(rejected.test(q))return
 const arrival=q.match(next)
 if(arrival)q=q.slice(0,arrival.index)
 const lead=q.match(prefix),tail=q.match(suffix),verb=q.match(direct)
 if(!lead&&!tail&&!verb)return
 if(lead&&tail||verb&&tail)return noAction()
 const propulsion=method(lead?.[1]??tail?.[2]??verb[1])
 const instruction=tail?.[1]??lead?.[2]??verb[2]
 const request=instruction.match(move)
 if(!request&&tail)return
 const command=request?instruction.slice(0,instruction.length-request[1].length).trim():''
 let place=(request?.[1]??instruction).replace(/^(?:to )?(?:the )?/,'').replace(/^orbit (?:around|of) (?:the )?/,'')
 if(!place||/\b(?:then|and)\b/.test(place))return
 const landing=/^(?:land|descend)/.test(command),entry=command.startsWith('enter the atmosphere')||command.startsWith('enter atmosphere')
 let mode=landing?'land':entry?'entry':'orbit'
 if(arrival){
  if(landing||entry)return noAction()
  mode=arrival[1].startsWith('land')?'land':arrival[1].includes('atmosphere')?'entry':'orbit'
 }
 let amount=null,inclination=null,district=null
 const tilt=place.match(/ (?:with |at )?(?:an? )?(?:inclination (?:of )?)?(\d+(?:\.\d+)?)\s*(?:°|degrees?|deg)(?: inclination)?$/)
 if(tilt){inclination=Number(tilt[1]);place=place.slice(0,tilt.index).replace(/,$/,'')}
 const height=place.match(/ (?:at |to )?(\d+(?:\.\d+)?)\s*(?:km|kilomet(?:er|re)s?)$/)
 const sized=place.match(/^(?:at )?(\d+(?:\.\d+)?)\s*(?:km|kilomet(?:er|re)s?) (?:above|over|around) (?:the )?(.+)$/)
 if(height){amount=Number(height[1]);place=place.slice(0,height.index)}
 else if(sized){amount=Number(sized[1]);place=sized[2]}
 if(inclination!=null&&inclination>180||amount!=null&&(!(amount>0)||!Number.isFinite(amount))||
    mode!=='orbit'&&(amount!=null||inclination!=null))return noAction()
 let imperial=false
 let target=place==='black hole'?nearestHole(state.primary,state.target):namedBody(place.replace(/[-‑–—]/g,' '))
 if(!target){
  const world=imperialIntent('Land at '+place)
  if(world?.action==='imperium-descent'){
   target=world.target;imperial=true
   if(world.mode)district=world.mode
  }else if(namedGate.test(place)){
   const gate=imperialIntent('Approach '+place,state.primary,state.target,state)
   if(gate?.action!=='gate-order')return
   if(arrival||mode!=='orbit'||amount!=null||inclination!=null||propulsion==='heighliner')return noAction()
   if(verb?.[1]==='jump')return
   target=gate.target;mode='heighliner'
  }
 }
 if(!target)return
 if(district&&mode!=='land')return noAction()
 // Keep the established short jump order and explicitly selected gate.
 if(verb?.[1]==='jump'&&!request&&!arrival&&amount==null&&inclination==null&&mode==='orbit')
  return imperial?undefined:{action:'jump',target,mode:null,amount:null,inclination:null,message:''}
 return {action:'course',target,mode,propulsion,amount,inclination,district,message:'Course requested.'}
}
