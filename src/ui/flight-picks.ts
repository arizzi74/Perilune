import {sorties} from '../selene/flights'
import {odysseyChapters} from '../odyssey/catalog'
import {journeys,journeyPicture,type Journey} from '../imperium/journeys'
import {worldOf} from '../imperium/orbits'
import {esc,icon} from './icons'
import './flight-picks.css'

const tile=(action:string,image:string,place:string,title:string,hint:string)=>
 '<button class="flight-pick" data-action="'+action+'" aria-label="Start flight · '+esc(title)+' · '+esc(hint)+'" title="'+esc(hint)+'">'+
 '<img loading="lazy" decoding="async" alt="" src="'+import.meta.env.BASE_URL+image+'">'+
 '<span>'+esc(place)+'</span><strong>'+esc(title)+'</strong>'+icon('ArrowUpRight',15)+'</button>'
export const journeyTile=(j:Journey)=>tile('journey/'+j.id,journeyPicture(j),
 (j.from?worldOf(j.from).name+' → ':'')+worldOf(j.world).name,j.title,j.description)
export const sortieTile=(j:typeof sorties[number])=>tile('journey/'+j.id,j.image,j.place+' · '+j.label,j.title,j.description)
export const odysseyTile=(c:typeof odysseyChapters[number])=>
 tile('journey/'+c.id,c.image,c.place+' · Fiction',c.title,c.description)
export function flightPicks(hidden=false){
 const odyssey=(index:number)=>odysseyTile(odysseyChapters[index])
 const flight=(key:string)=>journeyTile(journeys.find(j=>j.id===key)!)
 return '<section '+(hidden?'hidden ':'')+'class="flight-picks" aria-label="Featured flights">'+
  '<header><h3>Start a journey</h3><button data-action="expedition/journeys">Landing sites '+icon('ChevronRight',13)+'</button>'+
  '<button class="rail-step" aria-label="Previous journeys" data-action="show-picks/previous">'+icon('ChevronLeft',15)+'</button>'+
  '<button class="rail-step" aria-label="Next journeys" data-action="show-picks/next">'+icon('ChevronRight',15)+'</button></header>'+
  '<div class="journey-scroll">'+sorties.map(sortieTile).join('')+odyssey(0)+odyssey(1)+flight('sandstorm')+
  tile('vista/finisio','explore/sky/finisio.webp','Finisio d','The dust lanes','Look toward the galactic center from a binary system.')+
  flight('wormsign')+odyssey(2)+flight('vernii')+tile('spacetime/bridge','spacetime/bridge.webp','Spacetime','Wormhole','Explore a bridge through spacetime.')+
  flight('crossing')+tile('vista/halo','explore/sky/halo.webp','Shaisyn d','Above the disk','Look down on the Milky Way from the halo.')+
  flight('coast')+flight('palace')+flight('harko')+'</div></section>'
}
