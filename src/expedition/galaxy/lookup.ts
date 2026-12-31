import type {Selection} from './chart'
import {galaxyAddress,isGalaxyBody} from './ids'
import {bodyAt,isStar,systemAt,validSystemAddress} from './model'
import {addressLabel,parseAddress,parseCoordinates,validAddress} from './spatial'

export const normalize=(value:string)=>value.toLowerCase().replace(/[^a-z0-9]/g,'')

export function fromId(id:string):Selection|undefined{
 const address=galaxyAddress(id)
 if(!address||!validSystemAddress(address))return
 const system=systemAt(address),body=bodyAt(system,id)
 if(body)return {system,body}
}

// A and B label the stars. Lowercase b through h identify planets.
// The space keeps a planet b distinct from the internal ID mw123b.
export function destinationLabel({system,body}:Selection){
 if(system.hostGalaxy)return body.id
 const tag=isStar(body)?body.id.slice(-1).toUpperCase():body.name.slice(-1)
 return addressLabel(system.address)+' '+tag
}
export function locationSyntax(query:string){
 return /^(?:[+\-\d.,\u2212]|mw(?:$|[\s\d-])|https?:\/\/|\?galaxy=)/i.test(query.trim())
}
function target(query:string){
 const text=query.trim().replace(/[\u2212\u2010-\u2014]/g,'-')
 if(!/^(?:https?:\/\/|\?galaxy=)/i.test(text))return text
 try{return new URL(text,'https://localhost/').searchParams.get('galaxy')?.trim()??''}catch{return ''}
}

export function connect(input:string|number):Selection|undefined{
 const text=target(String(input))
 const id=text.toLowerCase()
 if(isGalaxyBody(id))return fromId(id)
 const named=/^((?:mw[ -]?)?\d[\d, -]*)[\s/]+([a-h])$/i.exec(text)
 if(named){
  const n=parseAddress(named[1])
  if(!n)return
  const system=systemAt(n),key=named[2]
  const body=key==='A'||key==='a'?system.stars[0]:key==='B'?system.stars[1]:
   system.planets[key.toLowerCase().charCodeAt(0)-98]
  return body?{system,body}:undefined
 }
 const address=parseAddress(text)??parseCoordinates(text.replace(/\s*ly$/i,''))
 if(!address||!validAddress(address))return
 const system=systemAt(address)
 return {system,body:system.main}
}

// Expand the systems already in scope, including siblings never selected
// before. Generated names are not globally unique. Always show an address.
export function candidates(query:string,pool:Selection[],limit=5){
 const search=query.trim(),q=normalize(search)
 const out:{point:Selection,rank:number}[]=[],seen=new Set<number|string>()
 for(const p of pool){
  const {system:s}=p
  const key=q?s.address:p.body.id
  if(seen.has(key))continue
  seen.add(key)
  if(!q){
   out.push({point:p,rank:0})
   if(out.length>=limit)break
   continue
  }
  for(const body of [p.body,...[...s.stars,...s.planets].filter(b=>b.id!==p.body.id)]){
   const name=normalize(body.name)
   if(!name.includes(q))continue
   const rank=body.name===search?0:name===q?1:name.startsWith(q)?2:3
   out.push({point:{system:s,body},rank})
  }
 }
 return out.sort((a,b)=>a.rank-b.rank).slice(0,limit).map(a=>a.point)
}

export function selectionIndex(deck:Selection[],point:Selection){
 const i=deck.findIndex(v=>v.body.id===point.body.id)
 return i<0?deck.findIndex(v=>v.system.address===point.system.address):i
}

// The flight map also searches catalog names beginning with digits (3C
// 273, 67P, etc.). Require an explicit MW address or link in that field.
// Resolving a search must not install a system until the pilot selects it.
export function mapSelections(value:string,pool:Selection[]){
 const query=value.trim()
 const points:{point:Selection,whole:boolean}[]=[]
 if(/^mw[ -]?\d|^https?:\/\/|^\?galaxy=/i.test(query)){
  const point=connect(query)
  if(point)points.push({point,whole:!!parseAddress(query)})
  return points
 }
 if(query&&locationSyntax(query)&&normalize(query)!=='mw')return points
 const listed=new Set<number>()
 for(const point of candidates(normalize(query)==='mw'?'':query,pool,8)){
  const {system}=point
  if(!listed.has(system.address)&&normalize(query)===normalize(system.name)){
   listed.add(system.address)
   points.push({point:{system,body:system.main},whole:true})
  }
  if(query||!points.some(r=>r.point.body.id===point.body.id))points.push({point,whole:false})
 }
 return points
}
