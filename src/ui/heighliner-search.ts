import {imperiumById} from '../imperium/worlds'
import {imperialQuery,imperialTerms} from '../imperium/places'
import {ports,type PortId} from '../sim/heighliner'
import {B} from '../sim/world'

export type LinerRegion='all'|'imperium'|'solar'
const normalise=(text:string)=>text.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'')

// Order by exact name or alias, then prefix, then substring. An empty
// query keeps the curated order, including the familiar Solar System row.
const index=ports.map(id=>{
 const w=imperiumById.get(id)
 const names=[B[id].name,id,...w?[...w.aliases,...imperialTerms(w)]:[]].map(normalise)
 const region:LinerRegion=w?'imperium':'solar'
 return {id,names,region}
})

export function matchingPorts(text:string,scope:LinerRegion='all'){
 const exact:PortId[]=[],starts:PortId[]=[],others:PortId[]=[]
 const phrase=imperialQuery(text),query=phrase==='imperium'?'':normalise(phrase)
 for(const {id,names,region} of index){
  if(phrase==='imperium'&&region!=='imperium')continue
  if(scope!=='all'&&scope!==region)continue
  if(!query||names.includes(query))exact.push(id)
  else if(names.some(k=>k.startsWith(query)))starts.push(id)
  else if(names.some(k=>k.includes(query)))others.push(id)
 }
 return exact.concat(starts,others)
}

// A named orbital station is distinct from its parent world and from
// the intergalactic Choir Gate. Preserve ordinary world and place matches.
export function gateMatches(text:string){
 if(/\bchoir\b/i.test(text))return
 const request=/\b(?:heigh?\s*liners?|high\s*liners?|gates?|orbital\s+stations?)\b/i
 if(!request.test(text))return
 const place=text.replace(request,' ').replace(/\b(at|over|of|orbiting|near|the)\b/gi,' ').trim()
 return matchingPorts(place)
}
