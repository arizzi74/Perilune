import {icon as i,esc,type Icon} from '../../ui/icons'
import {journeys,journeyPicture} from '../../imperium/journeys'
import {imperiumWorlds} from '../../imperium/worlds'
import {deepName,findGalaxy,galaxies} from './model'
import {plate} from './chart'

export const itinerary=['andromeda','choir','midpoint','void','milkyway','triangulum','whirlpool','sombrero','m87','centaurus','lmc','smc']
const captions:Record<string,string>={midpoint:'Midpoint',void:'The void',choir:'Choir Gate',lmc:'Large Cloud',smc:'Small Cloud',m87:'M87'}
export const caption=(id:string)=>captions[id]||deepName(id)
// The gallery can include playable stories. Plotting a jump still uses
// only real chart coordinates and the original deep-space itinerary.
const short:Record<string,string>={crossing:'Heighliner',sandstorm:'Sandstorm',palace:'Arrakeen',vernii:'Vernii',coast:'Caladan',harko:'Harko'}
export const voyages=itinerary.flatMap((id,n)=>{
 const j=n%2===0&&journeys[n/2]
 return j?['visit/'+id,'journey/'+j.id]:['visit/'+id]
})
function voyage(key:string){
 const [kind,id]=key.split('/'),j=kind==='journey'?journeys.find(trip=>trip.id===id):undefined
 const name=esc(j?j.title+' · Dune · Preview flight':arrayTitle(id))
 return '<button data-by="'+key+'" title="'+name+'" aria-label="'+name+'"><img src="'+
  (j?import.meta.env.BASE_URL+journeyPicture(j):plate(id))+'" alt=""><span>'+esc(j?short[id]??j.title:caption(id))+'</span></button>'
}
const control=(key:string,icon:Icon,label:string,cls='')=>'<button type="button" class="by-tool '+cls+'" data-by="'+key+'" title="'+label+'" aria-label="'+label+'">'+i(icon,18)+'</button>'
export const arrayTitle=(id:string)=>findGalaxy(id)?.name||deepName(id)
export function atlasMarkup(){
 return `
 <header class="by-head">
  <div class="by-label"><img src="${import.meta.env.BASE_URL}mark.svg" alt=""><span>Perilune</span><em></em><h1>Intergalactic atlas</h1></div>
  <div class="by-modes" role="group" aria-label="Atlas view">
   <button data-by="gallery" aria-pressed="true">${i('Aperture',16)}Voyages</button>
   <button data-by="map" aria-pressed="false">${i('Waypoints',17)}Plot a jump</button>
  </div>
  <div class="by-tools"><button class="by-home" data-by="earth" title="Jump to Earth orbit">${i('Earth',16)}<span>Earth orbit</span></button>
  ${control('close','X','Back to flight','by-close')}</div>
 </header>
 <main>
  <div class="by-stage" role="group" aria-label="Live destination preview">
   <img id="by-plate" alt="">
   <div class="by-spin" hidden>${i('Orbit',15)}<span>Drag to orbit</span></div>
   <div class="by-calibration"><span></span><span></span><span></span><span></span></div>
   <div class="by-look"><b></b><span></span></div>
   <div class="by-lens">
    ${control('zoom-out','Minus','Zoom out')}<button data-by="zoom-fit" title="Reset zoom">1×</button>${control('zoom-in','Plus','Zoom in')}
   </div>
   <canvas class="by-chart" tabindex="0" hidden aria-label="Logarithmic map of right ascension and distance. Select a galaxy, tap an empty point, or use arrow keys and Enter. Set declination in the coordinates."></canvas>
   <div class="by-chart-key"><span>Ship</span><span>Arrival</span><span>Log distance from Sol</span></div>
  </div>
  <section class="by-info" aria-label="Jump plan">
   <div class="by-inner">
    <div class="by-lead"><div id="by-kicker"></div>${control('copy','Share2','Copy a link to this arrival')}</div>
    <h2 id="by-title" aria-live="polite"></h2>
    <div id="by-brief"></div>
    <div class="by-coordinates" hidden>
     <form id="by-form">
      <label>RA <span>°</span><input aria-label="Right ascension in degrees" name="ra" min="0" max="360" type="number" step="any" inputmode="decimal" required></label>
      <label>Dec <span>°</span><input aria-label="Declination in degrees" name="dec" min="-90" max="90" type="number" step="any" required></label>
      <label>Range <span>ly</span><input aria-label="Distance from Sol in light-years" name="range" min="10000" max="100000000" type="number" step="any" inputmode="decimal" required></label>
      <button title="Set coordinates" aria-label="Set coordinates" type="submit">${i('Check',18)}</button>
     </form>
     <label class="by-slides">Declination <input type="range" min="-90" max="90" step=".1" aria-label="Declination"></label>
     <div class="by-coordinate-tools">
      <button data-by="random">${i('Shuffle',15)}Random void</button><button data-by="gallery">Preview${i('ArrowUpRight',14)}</button>
     </div>
    </div>
    <div id="by-pose" role="group" aria-label="Arrival view"></div>
    <div id="by-system"></div>
   </div>
   <div class="by-route">
    <div class="by-length"><span>Jump distance</span><b id="by-length"></b></div>
    <div class="by-drive"><span>Jump factor</span><div id="by-factor" role="group" aria-label="Jump factor, controls passage duration">
     <button data-by="warp/1" title="Slow opening · 9.5 seconds">1</button>
     <button data-by="warp/5" title="Standard opening · 5.8 seconds">5</button>
     <button data-by="warp/9.9" title="Rapid opening · 2.45 seconds">9.9</button>
    </div></div>
    <button class="by-jump" data-by="jump">${i('ChevronsRight',20)}<span>Engage warp</span><b></b></button>
    <output id="by-result" role="status" hidden></output>
   </div>
   <div class="by-flight">
    <button class="by-jump" data-by="start-flight">${i('Rocket',19)}Start new flight</button>
    <button data-by="journeys">${i('Search',16)}All journeys · ${imperiumWorlds.length} worlds</button>
   </div>
  </section>
 </main>
 <div class="by-tray">
  ${control('prev','ArrowLeft','Previous destination')}
  <nav aria-label="Destinations">${voyages.map(voyage).join('')}</nav>
  ${control('next','ArrowRight','Next destination')}
 </div>`
}
export const intro:Record<string,string>={
 choir:'A ring city on the outskirts of Andromeda. Send three pulses and listen for a reply from its inhabitants.',
 gate:'Approach the open annulus between the city and its suspended core.',
 resonator:'A close approach to the city’s central transmitter and the vessels tending it.',
 midpoint:'Drift halfway between the Sun and the centre of Andromeda. Turn the telescope around to find the Milky Way.',
 void:'Coast beyond the bright discs of the Local Group. Look back at our galaxy across more than a million light-years.',
 point:'Coast at your chosen coordinates. The telescope starts on the nearest catalogued galaxy.'
}
export const sightOptions=galaxies.map(g=>'<option value="'+g.id+'">'+g.name+'</option>').join('')
