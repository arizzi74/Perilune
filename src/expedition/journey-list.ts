import {searchSorties} from '../selene/flights'
import {odysseyChapters,searchOdyssey} from '../odyssey/catalog'
import {icon as i,esc} from '../ui/icons'
import {journeyPicture,type Journey} from '../imperium/journeys'
import {districtFor,type DistrictId} from '../imperium/districts'
import {imperiumWorlds,type ImperiumWorld,type ImperiumId} from '../imperium/worlds'
import {defaultDuneShip} from '../imperium/approach'
import {vehicles} from '../sim/vehicles'
import {journeyFor,matchingJourneys,tripName,tripModes} from './journey'
import {badge} from './missions/insignia'
import './journey-list.css'

const base=import.meta.env.BASE_URL
function tripCard(j:Journey,compact=false){
 const name=esc(tripName(j)),title=esc(j.title),description=esc(j.description),mode=tripModes[j.mode]
 return '<button class="ex-card ex-trip" data-ex="go/journey/'+j.id+'" aria-label="Start new flight · '+title+' · '+mode+' · '+description+'">'+
  '<img src="'+base+journeyPicture(j)+'" loading="lazy" decoding="async" alt="">'+
  '<small>'+name+' · '+mode+'</small><strong>'+title+'</strong>'+(compact?'':'<span>'+description+'</span>')+i('ArrowUpRight',18)+'</button>'
}

type FlightCard={id:string,title:string,description:string,image:string,place:string,label:string}
export function odysseyCards(chapters:readonly FlightCard[]=odysseyChapters,compact=false){
 return chapters.map(c=>'<button class="ex-card ex-trip" data-ex="go/journey/'+c.id+'" aria-label="Start new flight · '+c.title+' · '+c.description+'">'+
  '<img src="'+base+c.image+'" loading="lazy" decoding="async" alt="">'+
  '<small>'+c.place+' · '+c.label+'</small><strong>'+c.title+'</strong>'+(compact?'':'<span>'+c.description+'</span>')+i('ArrowUpRight',18)+'</button>').join('')
}
export function quickFlights(...ids:string[]){
 return ids.map(id=>tripCard(journeyFor(id)!,true)).join('')
}

export function moreJourneys(){
 return '<button class="ex-row ex-search-link" data-ex="tab/journeys">'+i('Search',19)+
  '<span><strong>Interstellar journeys</strong><em>'+imperiumWorlds.length+' Dune worlds · A Space Odyssey</em></span>'+i('ChevronRight',16)+'</button>'
}

function worldCard(w:ImperiumWorld,district:DistrictId|undefined){
 const id=w.id as ImperiumId,name=esc(w.name),d=id==='arrakis'&&district?districtFor(id,district):undefined
 const site=esc(d?.name??w.site),ship=defaultDuneShip(id),vehicle=vehicles[ship].name
 const details='Choose ship and conditions for '+name+' · '+site
 return '<div class="ex-world"><button class="ex-destination" data-ex="go/imperium/'+id+(d?'/'+d.id:'')+'" title="'+details+'" aria-label="'+details+'">'+
  '<img alt="" loading="lazy" decoding="async" width="46" height="46" src="'+base+'thumbs/'+id+'.webp">'+
  '<span><strong>'+name+'</strong><em>'+site+'</em></span>'+i('ChevronRight',15)+'</button>'+
  '<button class="ex-fly" data-ex="go/imperium-descent/'+id+'/'+ship+(d?'/'+d.id:'')+'" aria-label="Fly to '+site+' on '+name+' · '+vehicle+'" title="Fly approach · '+vehicle+'">'+
  'Fly'+i('ArrowUpRight',15)+'</button></div>'
}

export function journeyList(){
 return '<div class="ex-trip-heading"><button class="ex-button" data-ex="tab/home">'+i('ArrowLeft',16)+'Explore</button><small>Space Odyssey · Dune · Fiction</small></div>'+
  '<div class="ex-title"><h2>Interstellar journeys</h2><p>Start a new flight or pick a world to choose your ship and conditions.</p></div>'+
  '<form id="ex-find-trip" role="search">'+i('Search',19)+'<input type="search" aria-label="Search journeys, worlds and landing sites" aria-controls="ex-trip-results" placeholder="World, site or journey" autocomplete="off" spellcheck="false">'+
  '<button type="button" data-ex="jump-sites" aria-label="Jump to all '+imperiumWorlds.length+' worlds">'+imperiumWorlds.length+' worlds '+i('ArrowDown',15)+'</button>'+
  '<button type="button" data-ex="clear-search" aria-label="Clear search" hidden>'+i('X',17)+'</button></form>'+
  '<div id="ex-trip-results"><div class="ex-trips"></div><div class="ex-trip-plans"></div><div class="ex-group"><h3>Landing sites</h3><span role="status"></span></div><div class="ex-worlds"></div></div>'
}

export function filterJourneys(content:HTMLElement,query=''){
 const {trips,missions,worlds,district}=matchingJourneys(query)
 const cards=content.querySelector<HTMLElement>('.ex-trips')!
 const chapters=[...searchSorties(query),...searchOdyssey(query)]
 cards.hidden=!trips.length&&!chapters.length
 cards.innerHTML=odysseyCards(chapters)+trips.map(j=>tripCard(j)).join('')
 content.querySelector<HTMLElement>('.ex-trip-plans')!.innerHTML=missions.map(p=>
  '<button class="ex-row" data-ex="mission/'+p.id+'">'+badge(p)+'<span><small>Guided mission · '+p.steps.length+' steps</small>'+
  '<strong>'+esc(p.title)+'</strong></span>'+i('ChevronRight',16)+'</button>').join('')
 content.querySelector<HTMLElement>('[data-ex="jump-sites"]')!.hidden=!!query
 content.querySelector<HTMLElement>('[data-ex="clear-search"]')!.hidden=!query
 const flights=trips.length+missions.length+chapters.length
 content.querySelector<HTMLElement>('#ex-trip-results [role="status"]')!.textContent=flights+(flights===1?' flight':' flights')+' · '+worlds.length+(worlds.length===1?' world':' worlds')
 content.querySelector<HTMLElement>('.ex-worlds')!.innerHTML=worlds.map(w=>worldCard(w,district)).join('')||
  '<p>'+(flights?'No other landing sites match.':'No matches. Try Ix, thumper or Caladan.')+'</p>'
}
