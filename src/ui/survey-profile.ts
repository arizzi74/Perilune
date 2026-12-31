import raw from '../sim/survey-data.json'
import {surveyElements,modeledPlanets} from '../sim/survey-paths'
import {surveyStarData,surveyState} from '../sim/survey'
import {AU} from '../sim/catalog'
import {TAU} from '../sim/math'
import {fmt,icon,esc} from './icons'
import {imperialRegion,imperialSystems,isImperial,isImperialStar,worldOf} from '../imperium/orbits'

type Id=keyof typeof raw.planets

// Keep faint cold giants legible at a fraction of a percent of Earth flux.
export const fluxLabel=(x:number)=>fmt(x,x>=100?0:x>=10?1:x>=.1?2:x>=.01?3:4)+'×'
const distance=(au:number)=>fmt(au,au>=10?2:au>=1?3:au>=.1?4:5)
const starFor=(id:Id)=>surveyStarData(raw.planets[id].host as keyof typeof raw.stars)

// This inspector varies phase on the same ellipse that sets the ephemeris.
// It never changes the active flight, time scale or destination.
function orbitSampler(id:Id){
 const o=surveyElements[id],star=starFor(id)
 const luminosity=star.radius**2*(star.temperature/5772)**4
 return (phase:number)=>{
  const t=o.period*(phase-o.phase/TAU)
  const au=surveyState(id,t).p.length()/AU
  return {au,flux:luminosity/(au*au)}
 }
}

export function surveyProfile(key:string){
 if(isImperialStar(key)){
  const sys=imperialSystems[imperialRegion[key]]
  return `<button class="imperial-atlas-link" data-action="imperium/${sys.main}">${icon('MapPin',16)} Imperium · View landings ${icon('ChevronRight',15)}</button>`
 }
 if(isImperial(key)){
  const w=worldOf(key)
  return `<section class="imperial-atlas-site" aria-label="Imperium flight options">
   <button class="imperial-atlas-link" data-action="imperium/${key}">${icon('MapPin',17)}
    <span><strong>${esc(w.site)}</strong><small>Imperium${w.aliases.length?' · Also known as '+w.aliases.map(esc).join(', '):' · Landing guide'}</small></span>${icon('ChevronRight',15)}
   </button>
   <button data-action="imperium-orbit/${key}">${icon('Orbit',15)} Start in orbit</button>
   <button data-action="imperium-descent/${key}">${icon('ArrowDownToLine',15)} Fly approach</button>
  </section>`
 }
 if(!Object.hasOwn(raw.planets,key))return ''
 const id=key as Id
 const chart=modeledPlanets[id],archive=raw.planets[id]
 const bound='limit' in archive?archive.limit===1?'≤':'≥':''
 const ecc=archive.e==null?'—':bound+fmt(archive.e,3)
 const sample=orbitSampler(id),per=sample(0).flux,ap=sample(.5).flux
 // Start the vertical scale at zero. Tiny seasonal changes should look tiny.
 const y=(f:number)=>58-46*f/per
 const line=Array.from({length:97},(_,i)=>(i?'L':'M')+(3*i)+' '+y(sample(i/96).flux).toFixed(2)).join('')
 const row=(name:string,a:string,b:string)=>'<tr><th scope="row">'+name+'</th><td>'+a+'</td><td>'+b+'</td></tr>'
 const min=fluxLabel(ap),max=fluxLabel(per)
 return `<details id="survey-profile" data-planet="${id}">
  <summary>${icon('ChartNoAxesCombined',16)} Orbit &amp; starlight ${icon('ChevronDown',14)}</summary>
  <div class="sp-content">
   <div class="sp-label"><b>Starlight over one orbit</b><span>${min===max?max:min+' – '+max}</span></div>
   <svg viewBox="-4 0 296 63" role="img" aria-label="Starlight from closest approach to the next, from ${min} to ${max} Earth flux">
    <defs><linearGradient id="sp-glow" x1="0" x2="0" y1="0" y2="1">
     <stop offset="0" stop-color="#6de9ff" stop-opacity=".35"/><stop offset="1" stop-color="#6de9ff" stop-opacity=".03"/>
    </linearGradient></defs>
    <path d="M0 58H288 M0 35H288 M0 12H288 M72 58V6 M144 58V6 M216 58V6" stroke="#859aaf" stroke-opacity=".23" fill="none"/>
    <path d="${line}L288 58H0Z" fill="url(#sp-glow)"/>
    <path d="${line}" stroke="#87eafa" stroke-width="1.5" fill="none"/>
    <line id="sp-rule" x1="0" y1="5" x2="0" y2="58" stroke="#ffca7b" stroke-dasharray="2 2"/>
    <circle id="sp-dot" cx="0" cy="${y(per)}" r="3.5" fill="#ffca7b"/>
   </svg>
   <div class="sp-label"><span>Day 0</span><span>${fmt(chart.days,chart.days<10?2:1)} days</span></div>
   <input type="range" min="0" max="1000" value="0" id="sp-phase" aria-label="Time through the orbit">
   <output for="sp-phase" id="sp-reading"></output>
   <table><thead><tr><th scope="col">Orbit</th><th scope="col">Archive</th><th scope="col">Flight</th></tr></thead><tbody>
   ${row('Semimajor axis (AU)',distance(archive.au),distance(chart.au))}
   ${row('Eccentricity',ecc,fmt(chart.e,3))}
   ${row('Earth flux',archive.flux==null?'—':fluxLabel(archive.flux),fluxLabel(chart.flux))}
   </tbody></table>
   <p>${chart.e?'Day 0 marks the closest approach to '+starFor(id).name+'.':'Day 0 is an arbitrary point on this circular orbit around '+starFor(id).name+'.'} Flight uses the archive period and one set of masses. Its flux is an orbit average before eclipses. Your ship measures the light at its current position.</p>
   ${bound||archive.e==null?'<p>The archive gives '+(bound==='≤'?'an upper limit':bound?'a lower limit':'no value')+' for eccentricity. The flight value is an estimate.</p>':''}
   <a target="_blank" rel="noopener" href="${import.meta.env.BASE_URL}sources.html#survey">How we use the NASA archive ${icon('ArrowUpRight',14)}</a>
  </div>
 </details>`
}

export function bindSurvey(panel:HTMLElement){
 const info=panel.querySelector<HTMLElement>('#survey-profile')
 if(!info)return
 const id=info.dataset.planet as Id
 const field=info.querySelector<HTMLInputElement>('#sp-phase')!
 const dot=info.querySelector<SVGCircleElement>('#sp-dot')!
 const rule=info.querySelector<SVGLineElement>('#sp-rule')!
 const reading=info.querySelector<HTMLOutputElement>('#sp-reading')!
 const sample=orbitSampler(id),max=sample(0).flux
 const update=()=>{
  const phase=field.valueAsNumber/1000
  const {au,flux}=sample(phase)
  const x=String(288*phase)
  rule.setAttribute('x1',x);rule.setAttribute('x2',x)
  dot.setAttribute('cx',x);dot.setAttribute('cy',String(58-46*flux/max))
  const t=modeledPlanets[id].days*phase
  const day=fmt(t,t>=1000?0:t>=10?1:2)
  reading.textContent='Day '+day+' · '+distance(au)+' AU · '+fluxLabel(flux)+' Earth'
  field.setAttribute('aria-valuetext','Day '+day+', '+distance(au)+' astronomical units, '+fluxLabel(flux)+' Earth flux')
 }
 field.addEventListener('input',update)
 update()
}
