import {imperialNames} from './imperial-names.mjs'
import {previewVehicle} from './exploration.mjs'

// Keep atlas and gate orders separate from generic orbit commands.
// Require a whole name, never a prefix.
const normal=text=>text.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'')
 .replace(/[’'ʻ]/g,'').replace(/[-‑–—·]/g,' ').replace(/\s+/g,' ').trim()
const worlds=new Map(),places=new Map()
for(const [id,name,site,...aliases] of imperialNames){
 const world={id,name,site}
 worlds.set(id,world)
 for(const label of [id,name,...aliases,site,site.split(' · ')[0]]){
  const key=normal(label)
  places.set(key,places.has(key)&&places.get(key)!==world?null:world)
 }
}

const passage=/^(?:(?:open (?:the )?|take (?:a |the )?)?(?:heigh|high|hi) ?liners?(?: routes?)? to|(?:plan |plot )?(?:a )?route to|set (?:a )?course (?:for|to)|go to|fly to|travel to|take (?:me|us) to|visit) (?:the )?(.+)$/
const insertion=/^(?:(?:enter |start )?orbit(?: around| at)?|jump to|warp to) (?:the )?(.+)$/
const descent=/^(?:land (?:on|at|in)|descend to|(?:start |begin )?(?:a )?(?:landing|descent|approach) (?:on|at|to|for)) (?:the )?(.+)$/
const atlas=/^(?:open|view|inspect|show(?: me)?|look up|find|target|select) (?:the )?(?:(?:map|codex entry) (?:for|of) )?(.+?)(?: (?:on|in) (?:the )?(?:imperial )?(?:atlas|map|codex))?$/
const freight='(?:the )?(?:freight )?(?:lift|elevator|deck)'
const lowerDeck=new RegExp('^(?:lower '+freight+'|(?:take|ride) '+freight+' (?:down|(?:down )?to vernii)|(?:go|take (?:me|us)) down to vernii)$')
const raiseDeck=new RegExp('^(?:raise '+freight+'|(?:take|ride) '+freight+' (?:back )?up|(?:return|go(?: back)?|take (?:me|us)(?: back)?) to (?:the )?surface)$')

// These words describe a station, as opposed to a transit destination.
// “Heighliner to Ix” still opens the route picker.
const stations=new Map(worlds)
for(const id of ['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune']){
 stations.set(id,{id,name:id[0].toUpperCase()+id.slice(1)})
}
const gateVerb=/^(target|select|set (?:the )?target to|approach|intercept|rendezvous with|(?:engage )?(?:the )?(?:auto ?pilot|guidance) (?:to|for)|(?:fly|go|navigate) to|set (?:a )?course (?:to|for)|(?:jump|warp) to) (?:the )?(.+)$/
const gateNoun='(?:(?:heigh|high|hi) ?liner|gate)'
const prefix=new RegExp('^(?:(.+) )?'+gateNoun+'$')
const suffix=new RegExp('^'+gateNoun+' (?:at|above|over|around|orbiting|near|of|for|in orbit (?:around|of)) (?:the )?(.+)$')
const through=/^(?:fly|pass|go|travel) through(?: (?:the )?((?:heigh|high|hi) ?liner|gate))?$/
function gateIntent(q,primary,selected,state){
 const transit=q.match(through)
 if(transit){
  // “Fly through the gate” has a distinct meaning at the Choir.
  if(transit[1]==='gate'&&state.phase!=='Heighliner')return
  // The target switches to the far mouth at the midpoint. The destination
  // of the current passage stays the same until the pilot reverses it.
  const to=state.phase==='Heighliner'?stations.get(state.destination??selected):undefined
  return {action:'gate-order',mode:'through',target:to?.id??null,message:'Engaging Heighliner guidance.'}
 }
 const request=q.match(gateVerb)
 if(!request)return
 const [,verb,subject]=request,place=subject.match(prefix)??subject.match(suffix)
 if(!place||place[1]==='choir'||places.has(subject))return
 const label=place[1]
 const chosen=state.gateTarget===selected?stations.get(selected):undefined
 const local=state.phase==='Intergalactic'||state.phase==='First contact'?undefined:stations.get(primary)
 if(subject==='gate'&&!local&&!chosen&&/^(?:jump|warp|fly|go)/.test(verb))return
 const host=!label?chosen??local:label==='selected'?chosen:label==='local'?local:
  stations.get(label)??places.get(label)
 if(!host)return {action:'answer',message:'Name a world with a Heighliner, such as Earth or Ix.'}
 const mode=/^(?:target|select|set (?:the )?target)/.test(verb)?'select':/^jump/.test(verb)?'jump':/^warp/.test(verb)?'warp':'approach'
 return {action:'gate-order',mode,target:host.id,message:host.name+' Heighliner.'}
}

export function imperialIntent(text,primary='',selected='',state={}){
 if(typeof text!=='string'||text.length>600||/[?？]/.test(text))return
 const q=normal(text.replace(/['’ʻ]s (?=(?:(?:heigh|high|hi) ?liner|gate)\b)/i,' ')).replace(/^(?:perilune|computer)[, ]+/,'').replace(/^please /,'')
  .replace(/[.!]+$/,'').replace(/,? please$/,'')
 const gate=gateIntent(q,primary,selected,state)
 if(gate)return gate
 const hull=previewVehicle(q)
 if(hull==='ornithopter'||hull==='lighter'||hull==='ixian'){
  return {action:'hangar',mode:hull,message:'Opening the vehicle hangar.'}
 }
 if(/^(?:open (?:the )?)?(?:heigh|high|hi) ?liners?(?: routes?)?$/.test(q)){
  return {action:'heighliner',target:null,message:'Heighliner routes open.'}
 }
 const here=worlds.get(primary)
 if(here){
  if(primary==='ix'){
   if(lowerDeck.test(q))return {action:'port',mode:'vernii-down',target:'ix',message:'Descending to Vernii.'}
   if(raiseDeck.test(q))return {action:'port',mode:'vernii-up',target:'ix',message:'Raising the freight deck.'}
   // Preserve the usual approach when airborne. Only the executor can
   // tell whether the ship is already parked at the top of the shaft.
   if(/^descend (?:to|into) vernii$/.test(q))return {action:'imperium-descent',mode:'vernii',target:'ix',message:'Approach to Vernii on Ix.'}
  }
  const mode=/^(?:lift off|take off|launch)$/.test(q)?'lift':
   /^(?:return to orbit|back to orbit)$/.test(q)?'orbit':
   /^(?:hover|hold position|brake)$/.test(q)?'brake':
   /^(?:resume |enter |switch to )?free flight$/.test(q)?'free':null
  if(mode)return {action:'port',mode,target:here.id,message:'Local flight at '+here.name+'.'}
 }
 const landing=q.match(descent)
 const district=landing?.[1]??q.match(/^(?:fly to|visit|take me to|go to) (?:the )?(.+)$/)?.[1]
 if(district){
  // The unqualified Imperial Palace is the charted landing on Kaitain.
  const mode=/^(?:(?:new arrakeen(?: imperial basin)?|imperial basin)(?: on arrakis)?|(?:imperial|emperors) palace on arrakis)$/.test(district)?'palace':
   /^(?:fremen ruins(?: windtrap field)?|windtrap field)(?: on arrakis)?$/.test(district)?'ruins':
   /^(?:arrakeen(?: shield wall)?|shield wall)(?: on arrakis)?$/.test(district)?'shield':''
  if(mode)return {action:'imperium-descent',target:'arrakis',mode,
   message:'Approaching '+(mode==='palace'?'New Arrakeen':mode==='ruins'?'the Fremen ruins':'the Shield Wall')+'.'}
 }
 const local=here&&(/^(?:land here|begin landing)$/.test(q)||q==='land'&&(!selected||selected===primary))
 const site=local?here:landing&&places.get(landing[1])
 if(site)return {action:'imperium-descent',target:site.id,message:'Approach to '+site.site.split(' · ')[0]+' on '+site.name+'.'}
 const route=q.match(passage),port=route&&places.get(route[1])
 if(port&&!/(?:heigh|high|hi) ?liners?/.test(q.slice(0,route[0].length-route[1].length)))return {action:'heighliner',mode:'plot',target:port.id,message:'Choose propulsion for '+port.name+'.'}
 if(port)return {action:'heighliner',target:port.id,message:'Heighliner routes open with '+port.name+' selected.'}
 const orbit=q.match(insertion),destination=orbit&&places.get(orbit[1])
 if(destination)return {action:'imperium-orbit',target:destination.id,mode:q.startsWith('jump ')?'jump':q.startsWith('warp ')?'warp':undefined,message:'Entering orbit around '+destination.name+'.'}
 const show=q.match(atlas)
 if(show){
  const label=show[1]
  const world=/^(?:imperium|(?:imperial|imperium|dune) (?:atlas|map|codex))$/.test(label)
   ?here??worlds.get('arrakis'):places.get(label)
  if(world)return {action:'imperium',target:world.id,message:'Showing '+world.name+' in the Imperial atlas.'}
 }
}
