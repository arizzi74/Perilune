import {pilotControls} from './pilot'
import {icon,type Icon} from '../../ui/icons'
import {chapters,chapterNumber,families,extraAxis,type Chapter} from './catalog'

export const glyph=(size=22)=>`<svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M3 9 16 2l13 7v14l-13 7-13-7zM10 13l6-3 6 3v6l-6 3-6-3z"/><path d="m3 9 7 4 6 3 6-3 7-4M3 23l7-4m6-17v8m0 6v14m6-11 7 4" opacity=".8"/></svg>`

function control(id:string,symbol:Icon,label:string,copy='',size=18){
 return `<button type="button" class="stx-${id}" data-st="${id}" title="${label}" aria-label="${label}">${icon(symbol,size)}${copy?'<span>'+copy+'</span>':''}</button>`
}
export function stLayout(){
 return `<div class="stx-sky" tabindex="0" role="group" aria-label="Drag to look around. Scroll or pinch to zoom. Double tap to recenter."></div>
 <div class="stx-veil"></div>
 <header class="stx-top">
  <button type="button" class="stx-mark" data-st="index" title="All 16 journeys" aria-haspopup="dialog">
   ${glyph(28)}<b>Spacetime</b>${icon('ChevronDown',16)}
  </button>
  <div class="stx-tools">
   ${control('audio','VolumeX','Enable sound')}
   ${control('ship','Rocket','Show ship')}
   ${control('photo','Camera','Save a photograph')}
   ${control('clean','Scan','Hide controls (H)')}
   ${control('leave','X','Return to flight (Escape)','Flight',20)}
  </div>
 </header>
 <div class="stx-instruments">${pilotControls()}</div>
 <div class="stx-intro">
  <div class="stx-info">
   <div class="stx-overline"><span class="stx-num"></span><span class="stx-dash"></span><span class="stx-family"></span></div>
   <div class="stx-name"><h1 id="stx-title"></h1>${control('science','Info','About the science','',20)}</div>
   <div class="stx-clue"></div>
  </div>
  <div class="stx-choice">${control('pilot','ShipWheel','Pilot this journey','Pilot')}${control('apply','Sparkles','Use for jumps','Use for jumps')}</div>
 </div>
 <footer class="stx-footer">
  <div class="stx-playback">
   ${control('previous','ChevronLeft','Previous journey (Left)','',22)}
   ${control('play','Pause','Pause crossing (Space)','',20)}
   ${control('next','ChevronRight','Next journey (Right)','',22)}
  </div>
  <div class="stx-track">
   <time class="stx-now">00:00</time><input type="range" min="0" max="20000" step="10" value="0" aria-label="Crossing time"><time>00:20</time>
  </div>
  <div class="stx-play-options">
   ${control('reverse','RotateCcw','Reverse time (R)')}
   <button data-st="speed" type="button" title="Change playback speed" aria-label="Playback speed">1×</button>
   ${control('tour','Waypoints','Continue through the collection','Tour')}
   ${control('all','Images','View all journeys','All 16')}
  </div>
 </footer>
 <div class="stx-hint" hidden></div>
 <div class="stx-status" aria-live="polite" role="status" hidden></div>
 <button class="stx-return" type="button" data-st="clean" title="Show controls" aria-label="Show controls">${icon('Eye',18)}</button>
 <div class="stx-drawer" hidden><div class="stx-board" role="dialog" aria-modal="true" aria-labelledby="stx-board-title"></div></div>`
}
export function journeyIndex(c:Chapter,used?:Chapter){
 const cards=chapters.map(entry=>`<button type="button" data-st="open/${entry.id}" class="stx-card" aria-current="${entry===c}">
  <img src="${import.meta.env.BASE_URL}spacetime/${entry.id}.webp" width="544" height="306" alt="">
  <span class="stx-card-number">${chapterNumber(entry)}</span>${entry===used?'<span class="stx-fitted">'+icon('Sparkles',14)+' Jumps</span>':''}
  <strong>${entry.name}</strong><em>${entry.concept}</em>
 </button>`).join('')
 return `<div class="stx-board-head"><div><small>Spacetime</small><h2 id="stx-board-title">All journeys</h2></div>
 ${control('dismiss','X','Close collection','',22)}</div>
 <div class="stx-library">${families.map((f,i)=>`<button type="button" data-st="jump/${i}">${f}</button>`).join('')}</div>
 <div class="stx-cards">${cards}</div>`
}
export function theory(c:Chapter,flying=false){
 return `<div class="stx-board-head"><small>${c.kind}</small>${control('dismiss','X','Close details','',22)}</div>
 <h2 id="stx-board-title">${c.concept}</h2><p>${c.note}</p>
 <a class="stx-reading" target="_blank" rel="noopener" href="${import.meta.env.BASE_URL}sources.html#theory-${c.id}">Science & sources ${icon('ArrowUpRight',15)}</a>
 <div class="stx-manual">${flying?`
 ${extraAxis(c)?`<span>${glyph(17)} ${extraAxis(c)} Drag the Fourth axis slider or hold [ or ].</span>`:''}
 <span>${icon('ShipWheel',17)} Drag to steer or use the stick. W/S pitch down/up, A/D turn, Q/E roll. Slide with two fingers or I/J/K/L to move sideways or vertically.</span>
 <span>${icon('ChevronsUp',17)} Set forward or reverse throttle with the slider or Shift/Ctrl. Hold Space for full thrust. Press X to stop.</span>
 <span>${icon('Waypoints',17)} Follow the chevron to cross into the next scene. Center restores your course. Your original flight is on hold.</span>`:`
 <span>${icon('Move',17)} Drag to look around. Scroll or pinch to zoom. Double tap to recenter.</span>
 <span>${icon('Waypoints',17)} A tour moves through all sixteen scenes. Your flight stays on hold until you return.</span>
 <span>${icon('Sparkles',17)} Use for jumps changes the view between destinations. It leaves your route and speed alone.</span>`}
 </div>
 <div class="stx-note-actions">${control('share','Share2','Copy a link to this moment','Copy link')}
 ${control('center','Focus','Recenter view','Recenter')}</div>`
}
