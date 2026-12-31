import type {Flight} from '../sim/flight'
import type {Plunge} from '../sim/plunge'
import {G0} from '../sim/math'
import {isHole,isMassiveHole,B} from '../sim/world'
import {echoes} from '../sim/tesseract'
import {icon,fmt,$,elapsed} from './icons'

// One marker per revolution. The angle is measured from the physical
// insertion point, including a user-selected phase from the orbital map.
export function orbitTools(){
 return `<section class="glass" id="hole-orbit" aria-label="Black hole orbit" hidden>
  <div class="phase-readout">
   <svg viewBox="0 0 42 42" class="phase-ring" aria-hidden="true">
    <circle cx="21" cy="21" r="15" fill="none" stroke="#7991a7" stroke-width="1" stroke-dasharray="1 2.14159"/>
    <circle cx="21" cy="21" r="7" stroke="#f8cb9c" fill="#020304" stroke-width="1.3"/>
    <path d="M7 25l28-8" stroke="#f5bf85" opacity=".8"/>
    <g id="phase-hand"><circle cx="21" cy="6" r="5" fill="#84effe" opacity=".25"/><circle cx="21" cy="6" r="2.8" fill="#89effe"/></g>
   </svg>
   <div><small id="phase-label">Orbit phase</small><span id="phase-value"></span></div>
   <div class="phase-period"><small>Period</small><span id="phase-period"></span></div>
  </div>
  <div class="phase-actions">
   <button id="watch-orbit" data-action="watch-orbit" title="Watch one orbit in time-lapse">${icon('Timer',15)}<span>Watch orbit</span></button>
   <button id="hole-route" data-action="horizon" title="Preview a one-way descent">${icon('Orbit',15)}Enter horizon</button>
  </div>
 </section>`
}
export function plungeTools(){
 return `<section id="fall-hud" hidden aria-label="Black hole free fall">
  <div id="fall-heading"><span class="dot"></span><strong id="fall-status" role="status"></strong>
   <small id="fall-observer"></small></div>
  <div id="fall-deck" class="glass">
   <div id="echo-tools" hidden>
    <div id="echo-stops" aria-label="World projections">${echoes.map((id,i)=>'<button data-action="echo/'+i+'" aria-pressed="false">'+B[id].name+'</button>').join('')}</div>
    <div id="echo-axis"><label for="echo-range">4D rotation</label><input id="echo-range" type="range" min="0" max="360" step=".1" value="0" aria-label="Rotate the fourth dimension in degrees"><output for="echo-range" id="echo-angle"></output></div>
   </div>
   <div class="fall-values">
    <button data-action="fall-info" title="Free-fall data"><small>Radius</small><span id="fall-radius"></span></button>
    <button data-action="fall-info"><small id="fall-clock-label">To horizon</small><span id="fall-clock"></span></button>
    <button data-action="fall-info"><small id="tide-span">Tide · 20 m</small><span id="fall-load"></span></button>
   </div>
   <div class="fall-course"><div id="fall-progress"></div><i id="fall-gate"></i></div>
   <div class="fall-actions">
    <button data-action="time" aria-label="Playback speed" title="Playback speed">${icon('Timer',16)}<span id="fall-tempo">Playback</span></button>
    <button data-action="recenter" aria-label="Recenter" title="Reset viewing direction">${icon('Scan',16)}<span>Recenter</span></button>
    <button data-action="change-camera" id="fall-camera" aria-label="Change camera" title="Change camera (C)">${icon('Camera',16)}<span>Camera</span></button>
    <button data-action="replay-fall" id="echo-replay" title="Replay descent" aria-label="Replay descent" hidden>${icon('RotateCcw',16)}<span>Replay</span></button>
    <button data-action="fall-info" aria-label="Details" title="Observer details">${icon('Info',16)}<span>Details</span></button>
    <button id="fall-mic" data-action="talk" aria-pressed="false" aria-label="Start voice mode" title="Start voice mode (V)">${icon('Mic',16)}<span>Talk</span></button>
    <button data-action="scenario" aria-label="New flight" title="Start a new flight">${icon('Globe',16)}<span>New flight</span></button>
   </div>
  </div>
 </section>`
}
export function interval(t:number){
 const a=Math.abs(t)
 if(a>=86400)return Math.floor(a/86400)+'d '+Math.floor(a/3600)%24+'h '+Math.floor(a/60)%60+'m'
 if(a>=60)return elapsed(a)
 if(a>=1)return fmt(a,2)+' s'
 if(a>=.001)return fmt(a*1e3,2)+' ms'
 if(a>=1e-6)return fmt(a*1e6,2)+' µs'
 if(a>0)return fmt(a*1e9,1)+' ns'
 return '0 s'
}
export function azimuth(f:Flight){
 return fmt(f.orbitPhase,isMassiveHole(f.d.id)&&!f.lap&&f.actualRate<100?5:2)+'°'
}
export function tide(p:Plunge){
 const g=p.tideMS2/G0
 return (g>=10000||g<.001?g.toExponential(2).replace('e+','e'):fmt(g,g<.1?4:g<100?2:0))+' g'
}
export function radiusLabel(p:Plunge){
 return fmt(p.radiusRs,p.radiusRs>=10?2:p.radiusRs>=.01?3:5)+' Rₛ'
}
export function periodLabel(t:number){
 return t>=86400?fmt(t/86400,1)+' d':t>=3600?fmt(t/3600,1)+' h':fmt(t,1)+' s'
}
function write(el:HTMLElement,value:string){
 if(el.textContent!==value)el.textContent=value
}
export function blackHoleDisplay(f:Flight,covered:boolean){
 const normal=$('#hole-orbit'),panel=$('#fall-hud'),p=f.falling
 if(panel.hidden===!!p){
  panel.hidden=!p
  document.body.classList.toggle('free-fall',!!p)
  $('#tempo').title=p?'Playback speed':'Simulation speed'
 }
 normal.hidden=!!(p||f.jump||covered||f.s.destroyed||!isHole(f.d.id))
 if(!normal.hidden){
  const phase=f.orbitPhase,lap=f.lap
  $('#phase-hand').setAttribute('transform','rotate('+phase+' 21 21)')
  write($('#phase-label'),lap?'Time-lapse':'Orbit phase')
  write($('#phase-value'),azimuth(f))
  write($('#phase-period'),periodLabel(f.orbitPeriod))
  const play=$('#watch-orbit')
  play.hidden=!isMassiveHole(f.d.id)
  play.setAttribute('aria-pressed',String(!!lap))
  write($('#watch-orbit span'),lap?'Back to 1×':'Watch orbit')
  play.title=lap?'Return to real time':'Time-lapse one orbit'
 }
 if(!p)return
 const near=Math.abs(p.age-p.horizonAge)<.4
 panel.classList.toggle('inside',p.crossed)
 const echo=f.tesseract
 panel.classList.toggle('tesseract',!!echo)
 $('#echo-tools').hidden=$('#echo-replay').hidden=!echo
 const camera=$('#fall-camera')
 camera.hidden=p.hullLost&&!echo
 if(!camera.hidden){
  const button=echo?.inside?'Outside':echo?'Inside':'Camera'
  const title=echo?.inside?'Return to the outside of the tesseract':echo?'Look inside the tesseract':'Change camera'
  write($('#fall-camera span'),button)
  if(camera.title!==title+' (C)'){camera.title=title+' (C)';camera.setAttribute('aria-label',title)}
 }
 write($('#fall-tempo'),'Playback '+pace(f.playback))
 const radio=$<HTMLButtonElement>('#fall-mic')
 radio.disabled=p.done&&!echo&&!radio.classList.contains('live')
 if(echo){
  write($('#fall-status'),'Tesseract')
  const label=B[echoes[echo.echo]].name
  write($('#fall-observer'),label+' · Fictional projection'+(f.paused?' · Paused':''))
  const range=$<HTMLInputElement>('#echo-range')
  if(Math.abs(range.valueAsNumber-echo.angle)>.06)range.value=echo.angle.toFixed(1)
  range.style.setProperty('--fraction',echo.angle/3.6+'%')
  write($('#echo-angle'),Math.round(echo.angle)+'°')
  let i=0
  for(const button of $('#echo-stops').querySelectorAll('button')){
   const active=String(i++===echo.echo)
   if(button.getAttribute('aria-pressed')!==active)button.setAttribute('aria-pressed',active)
  }
  return
 }
 const phase=p.done?'End of free fall':near&&p.crossed?'Event horizon crossed':p.crossed?'Inside the horizon':'Approaching the horizon'
 write($('#fall-status'),phase)
 write($('#fall-observer'),(p.hullLost?'Hull lost · Virtual observer':'Ship intact · Free fall')+(f.paused&&!p.done?' · Paused':''))
 write($('#fall-radius'),radiusLabel(p))
 write($('#fall-clock-label'),p.crossed?'Past horizon':'To horizon')
 write($('#fall-clock'),interval(p.toHorizon))
 write($('#tide-span'),'Tide · '+p.span.toLocaleString('en-US')+' m')
 write($('#fall-load'),tide(p))
 $('#fall-progress').style.width=p.fraction*100+'%'
 $('#fall-gate').style.left=p.horizonAge/p.duration*100+'%'
}
export function pace(x:number){return x.toLocaleString('en-US',{maximumFractionDigits:2})+'×'}
export function rateLabel(rate:number,width:number){
 // Leave the adjacent Pause target clear even during a quasar time-lapse.
 return width<=520&&rate>=1000&&rate%1000===0?fmt(rate/1000)+'k×':fmt(rate)+'×'
}
