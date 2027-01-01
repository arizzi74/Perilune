import {Id,Key,B,regions,systems,regionOf,Region,ids,destinations,exotic,farVector,parentOf,isGiant,isAdded,solar,isCompact,luminous} from '../sim/world'
import {candidate,isSurveyPlanet,planetData,isSurveyStar,surveyTemperatures} from '../sim/survey'
import {icon,fmt,dist,esc} from './icons'
import {imperialBody,imperialBodies,imperialIds,isImperial,isImperialStar,isImperialRegion,worldOf} from '../imperium/orbits'
import {gateMatches} from './heighliner-search'
import {isPort,type PortId} from '../sim/heighliner'
import {searchSorties} from '../selene/flights'
import {flightPicks,journeyTile,odysseyTile,sortieTile} from './flight-picks'
import {matchingJourneys} from '../expedition/journey'
import {searchOdyssey} from '../odyssey/catalog'
import {featuredSystems,imperialMatches,searchKey as norm} from './map-imperium'
import {fluxLabel,surveyProfile} from './survey-profile'
import {thumb} from './layout'
import {knownPlanet,knownStar,galaxyPlanets,galaxyStars} from '../expedition/galaxy/registry'
import {bodyKind} from '../expedition/galaxy/model'
import './catalog.css'

const category=(id:Id)=>isAdded(id)?solar[id].kind:id==='earth'||id==='jupiter'?'planet':exotic(id)?isCompact(id)?'compact':luminous(id)?'star':'exoplanet':'moon'
const groupNames={planet:'Planets',moon:'Moons',dwarf:'Dwarf planets',tno:'Trans-Neptunian objects',asteroid:'Asteroids'}
const planetOrder:Id[]=['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune']
const groups=Object.entries(groupNames).map(([key,name])=>({key,name,items:key==='planet'?planetOrder:ids.filter(id=>category(id)===key).sort((a,b)=>B[a].name.localeCompare(B[b].name))}))
const filters={all:'Systems',sol:'Solar System',temperate:'Temperate',giants:'Giants',exotic:'Exotic',fiction:'Fiction'}
type Filter=keyof typeof filters
function range(to:Id,from:Key){
 const local=regionOf(from),code=regionOf(to)
 if(code===local)return 'Current system'
 if(code==='gargantua'||isImperialRegion(code))return 'Fictional'
 if(local==='gargantua'||isImperialRegion(local))return 'Jump'
 return dist(farVector(to,from).length())
}
function systemCard(code:Region,local:Key,eager:boolean){
 const s=systems[code],imperial=isImperialRegion(code)
 const src=imperial?thumb(s.main):import.meta.env.BASE_URL+'thumbs/'+code+'-sky.webp'
 return `<button data-action="system/${code}" class="region-card ${code===regionOf(local)?'here':''} ${imperial?'atlas-imperial':''}">
   <img loading="${eager?'eager':'lazy'}" src="${src}" alt="">
   <span class="atlas-copy"><strong>${imperial?esc(B[s.main].name):s.name}</strong><span>${imperial?esc(s.name)+' · '+esc(worldOf(s.main as typeof imperialIds[number]).site):s.caption}</span></span>
   <small>${range(s.main,local)}</small>${icon('ChevronRight',16)}</button>`
}
function family(id:Id){
 const parent=parentOf(id)
 if(isImperialStar(id))return 'Imperium'
 if(isImperial(id))return B[parent].name
 return exotic(id)?systems[regionOf(id)].short:parent==='sun'?'Solar System':B[parent].name
}
function className(id:Id){
 if(isImperialStar(id))return 'Fictional star'
 if(isImperial(id))return 'Fictional '+(worldOf(id).parent?'moon':worldOf(id).gasGiant?'gas giant':'planet')
 if(knownPlanet(id))return bodyKind(galaxyPlanets.get(id)!)
 if(knownStar(id))return bodyKind(galaxyStars.get(id)!)
 if(id==='lich')return 'Pulsar'
 if(isCompact(id))return 'Black hole'
 if(isGiant(id))return id==='uranus'||id==='neptune'?'Ice giant':'Gas giant'
 if(id==='siriusb')return 'White dwarf'
 if(id==='betelgeuse')return 'Red supergiant'
 if(luminous(id))return 'Star'
 if(candidate(id))return 'Temperate candidate'
 const key=category(id)
 return key==='dwarf'?'Dwarf planet':key==='tno'?'Trans-Neptunian object':key[0].toUpperCase()+key.slice(1)
}
function bodyCard(id:Id,start=false,eager=false,alias?:string){
 const action=start?isImperial(id)?'imperium-orbit':'start':'browse'
 return `<button data-action="${action}/${id}" class="catalog-body${imperialBody(id)?' atlas-imperial':''}">
  <img loading="${eager?'eager':'lazy'}" src="${thumb(id)}" alt="">
  <span><strong>${B[id].name}${alias?' · '+esc(alias):''}</strong><span>${family(id)} · ${className(id)}</span></span>
  ${icon(start?'Orbit':'ChevronRight',16)}</button>`
}
function gateCard(id:PortId){
 return '<button data-action="gate-target/'+id+'" class="catalog-body gate-catalog">'+icon('Orbit',28)+
  '<span><strong>'+esc(B[id].name)+' Heighliner</strong><span>Orbital station · Autopilot approach</span></span>'+icon('ChevronRight',16)+'</button>'
}
function searchResults(q:string,start=false){
 const query=norm(q)
 const gates=!start&&gateMatches(q)
 if(gates)return gates.length?'<div class="catalog-list">'+gates.map(gateCard).join('')+'</div>':cards([])
 const scores=destinations.map(id=>{
  const name=norm(B[id].name)
  const score=id===query||name===query?0:name.startsWith(query)?1:name.includes(query)||id.includes(query)?2:
   norm([className(id),family(id),systems[regionOf(id)].name].join(' ')).includes(query)?3:9
  return {id,score}
 })
 const matches=imperialMatches(q)
 for(const {id,rank} of matches)scores.push({id,score:rank})
 const all=query==='dune'||query==='imperium'
 const ids=all?imperialIds:scores.filter(x=>x.score<9).sort((a,b)=>a.score-b.score).map(x=>x.id)
 const trips=query.length>=2?matchingJourneys(q).trips.map(journeyTile):[]
 const chapters=query.length>=2?[...searchSorties(q).map(sortieTile),...searchOdyssey(q).map(odysseyTile)]:[]
 const options=trips.length||chapters.length?'<div class="eyebrow">Start a journey</div><div class="journey-match">'+chapters.join('')+trips.join('')+'</div>':''
 const first=ids[0]
 if(!ids.length)return options||cards([])
 const exact=norm(B[first].name)===query||first===query||matches[0]?.rank===0
 const aliases=new Map<Id,string|undefined>(matches.map(m=>[m.id,m.alias]))
 // Keep exact destinations and gate approaches first. A chapter name
 // like “nova” should still precede unrelated partial world matches.
 if(!all&&(trips.length||exact&&(isPort(first)||chapters.length)))return '<div class="catalog-list">'+bodyCard(first,start,true,aliases.get(first))+
  (!start&&isPort(first)?gateCard(first):'')+'</div>'+options+(ids.length>1?cards(ids.slice(1),start,aliases):'')
 return options+cards(ids,start,aliases)
}
function cards(list:readonly Id[],start=false,aliases?:ReadonlyMap<Id,string|undefined>){
 if(!list.length)return '<p class="catalog-empty">No destinations match. Try a planet, moon or star name.</p>'
 return '<div class="catalog-list">'+list.map((id,i)=>bodyCard(id,start,i<12,aliases?.get(id))).join('')+'</div>'
}
export function lookup(start:boolean){
 return `<label class="catalog-search">${icon('Search',18)}<input type="search" autocapitalize="off" autocomplete="off" spellcheck="false" maxlength="70" id="catalog-search" aria-label="Search destinations" placeholder="${start?'Find an orbit or journey':'World, gate or journey'}"><span>${destinations.length+imperialBodies.length}</span></label>`
}
export class Atlas{
 filter:Filter='all'
 solarGroup=''
 html(local:Key){
  return `<div class="catalog-top">${lookup(false)}<button data-action="map-stars" class="secondary">${icon('Orbit',18)} Interstellar map</button></div>
   <div class="atlas-deep">
    <button class="secondary" data-action="galaxy">${icon('Sparkles',17)}Galaxy</button>
    <button class="secondary" data-action="events">${icon('Telescope',17)}Events</button>
    <button class="secondary" data-action="events/paths">${icon('Route',17)}Flight paths</button>
   </div>
   ${flightPicks(this.filter!=='all')}
   <div class="catalog-tabs">${Object.entries(filters).map(([id,name])=>`<button data-action="filter/${id}" aria-label="${name}" aria-pressed="${this.filter===id}">${id==='sol'?'Solar<span> System</span>':name}</button>`).join('')}</div>
   <div id="catalog-results">${this.results(local,'')}</div>`
 }
 results(local:Key,q:string){
  const filter=this.filter
  if(q.trim())return searchResults(q)
  if(filter==='sol'){
   const sel=this.solarGroup
   return '<div class="catalog-sub">'+groups.map(({key,name})=>`<button aria-pressed="${key===sel}" data-action="family/${key}">${key==='tno'?'Beyond Neptune':name}</button>`).join('')+'</div>'+
    groups.filter(g=>!sel||g.key===sel).map(g=>`<div class="eyebrow">${g.name} · ${g.items.length}</div>${cards(g.items)}`).join('')
  }
  if(filter==='temperate')return '<p>These planets may receive enough starlight for liquid water under some conditions. Their surfaces, clouds and climates are hypothetical. Habitability remains unknown.</p>'+cards(destinations.filter(candidate))
  if(filter==='giants')return '<p>Choose Entry to fly in from orbit. For a new flight in the clouds, choose Entry → Storm descent.</p>'+cards([...planetOrder,...destinations.filter(exotic)].filter(isGiant))
  if(filter==='fiction')return cards([...systems.gargantua.members,...imperialIds])
  const codes:Region[]=filter==='all'?[...regions]:regions.filter(r=>r!=='sol'&&!systems[r].members.some(candidate))
  for(const [n,code] of featuredSystems.entries())codes.splice(1+n*3,0,code)
  const here=regionOf(local)
  if(isImperialRegion(here)&&!codes.includes(here))codes.unshift(here)
  return '<div class="atlas-grid">'+codes.map((code,i)=>systemCard(code,local,i<8)).join('')+'</div>'
 }
 select(target:HTMLElement,action:string,value:string,local:Key){
  if(action==='filter'&&Object.hasOwn(filters,value)){this.filter=value as Filter;this.solarGroup=''}
  if(action==='family')this.solarGroup=this.solarGroup===value?'':value
  target.querySelector<HTMLInputElement>('#catalog-search')!.value=''
  target.querySelector<HTMLElement>('.flight-picks')!.hidden=this.filter!=='all'
  target.querySelectorAll<HTMLButtonElement>('.catalog-tabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.action==='filter/'+this.filter)))
  target.querySelector('#catalog-results')!.innerHTML=this.results(local,'')
  target.scrollTop=0
 }
 search(target:HTMLElement,local:Key,query:string,start:boolean){
  if(start){
   target.querySelector<HTMLElement>('#start-options')!.hidden=!!query.trim()
   target.querySelector('#start-results')!.innerHTML=query.trim()?searchResults(query,true):''
  }else{
   target.querySelector<HTMLElement>('.catalog-tabs')!.hidden=!!query.trim()
   target.querySelector<HTMLElement>('.flight-picks')!.hidden=!!query.trim()||this.filter!=='all'
   target.querySelector('#catalog-results')!.innerHTML=this.results(local,query)
  }
  target.scrollTop=0
 }
}
export function worldPicker(id:Id){
 const region=regionOf(id),sys=systems[region]
 const solar=region==='sol'
 const row=(items:readonly Id[],label='')=>`<div class="world-row${label?'':' outer'} ${items.length>4&&!label?'many':''}">
  ${label?'<small>'+label+'</small>':''}
  ${items.map(key=>`<button data-action="choose/${key}" aria-label="${B[key].name}" class="world ${key===id?'selected':''}"><img src="${thumb(key)}" alt=""><span>${B[key].name}</span></button>`).join('')}</div>`
 const select=solar?`<label class="planet-select">${icon('Globe',16)}<strong>${B[id].name}</strong><select id="solar-choice" aria-label="Solar System destinations">
   ${groups.map(g=>`<optgroup label="${g.name}">${g.items.map(key=>`<option value="${key}" ${key===id?'selected':''}>${B[key].name}${parentOf(key)!=='sun'?' · '+family(key):''}</option>`).join('')}</optgroup>`).join('')}
   </select><span>${ids.length} destinations</span>${icon('ChevronDown',15)}</label>`:
  isImperialRegion(region)?`<label class="planet-select">${icon('Globe',16)}<strong>${esc(B[id].name)}</strong><select id="solar-choice" aria-label="Fictional worlds">
   ${isImperialStar(id)?'<option value="'+id+'" selected>'+esc(B[id].name)+'</option>':''}
   ${[...imperialIds].sort((a,b)=>B[a].name.localeCompare(B[b].name)).map(key=>`<option value="${key}" ${key===id?'selected':''}>${esc(B[key].name)} · ${esc(B[parentOf(key)].name)}</option>`).join('')}
   </select><span>${imperialIds.length} worlds</span>${icon('ChevronDown',15)}</label>`:''
 const sysRow=()=>{
  if(!isAdded(id))return row(['earth','moon'],'Earth system')+row(['jupiter','io','europa','ganymede','callisto'],'Jupiter system')
  const parent=parentOf(id),root=parent==='sun'?id:parent
  const children=ids.filter(key=>parentOf(key)===root)
  if(!children.length)return category(id)==='planet'?row(planetOrder):''
  return row([root,...children])
 }
 return `<button class="system-picker" data-action="atlas">${icon('Telescope',17)}<strong>${sys.name}</strong><span>Change system</span>${icon('ChevronRight',15)}</button>
  ${select}<div class="destination-list">${solar?sysRow():sys.members.length>1?row(sys.members):''}</div>`
}
export function characteristics(id:Id){
 const properties:string[]=[]
 if(isImperial(id)){
  const w=worldOf(id)
  properties.push(className(id),fmt(w.gravity,2)+' g',w.temperature+' K',fmt(w.dayHours,1)+' h day')
 }else if(isSurveyPlanet(id)){
  const a=planetData(id)
  if(knownPlanet(id))properties.push(className(id))
  else if(candidate(id))properties.push('Temperate candidate')
  properties.push(fmt(a.r,2)+' R⊕',fmt(a.days,a.days<10?2:1)+' d orbit')
  if(a.flux!=null)properties.push(fluxLabel(a.flux)+' Earth flux · mean')
 }else if(isSurveyStar(id))properties.push(className(id),fmt(surveyTemperatures[id])+' K')
 else if(isAdded(id))properties.push(className(id),dist(B[id].r)+' radius')
 if(!properties.length)return ''
 return '<div class="catalog-spec">'+properties.map(text=>'<span>'+text+'</span>').join('')+'</div>'+surveyProfile(id)
}
