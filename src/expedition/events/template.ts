import {icon,Icon,esc} from '../../ui/icons'
import {AstroEvent,dateLabel,dateAt,duration,clock,EventId,progress} from './model'
import {timelinePath} from './meters'
import {geometryAt} from './geometry'
import {clouds,isCloud} from '../environment/routes'
import {apophisAltitude} from './apophis'

export const tool=(cmd:string,glyph:Icon,title:string,size=18)=>'<button type="button" class="ev-tool" data-ev="'+cmd+'" title="'+title+'" aria-label="'+title+'">'+icon(glyph,size)+'</button>'
const symbols:Record<EventId,Icon>={
 orion:'Sparkles',eagle:'Cloud',crab:'Aperture',belt:'Orbit','67p':'Wind',eclipse:'Globe',occultation:'Orbit',flare:'Sun',cme:'Wind',meteors:'Sparkles',
 flyby:'Route',comet:'Waypoints',collision:'Flame',supernova:'Aperture',kilonova:'Activity',disruption:'Radar'
}

export function shell(){
 return `
  <header class="ev-head">
   <div class="ev-brand">${icon('Telescope',27)}<h1 id="ev-title">Observatory</h1></div>
   <div class="ev-clock"><span>Flight time</span><strong></strong><small>TDB</small></div>
   <div class="ev-tools">${tool('library','Layers','Browse events')}${tool('focus','Maximize','Hide controls')}${tool('close','X','Close observatory',21)}</div>
  </header>
  <div class="ev-work">
   <aside class="ev-index">
    <div class="ev-tabs">
     <button data-ev="tab/all" aria-pressed="true">Explore</button>
     <button data-ev="tab/here">From here</button>
     <button data-ev="tab/calendar">Calendar</button>
     <button data-ev="tab/paths">Paths</button>
    </div>
    <div class="ev-index-caption"></div>
    <nav class="ev-events" aria-label="Select an event"></nav>
    <div class="ev-model">Dates use simulation time. <button data-ev="guide">How it works</button></div>
   </aside>
   <section class="ev-player">
    <div class="ev-frame">
     <canvas class="ev-canvas" tabindex="0" aria-label="Event view. Drag to rotate and pinch to zoom."></canvas>
     <div class="ev-shadow"></div>
     <div class="ev-title"></div>
     <div class="ev-modes"></div>
     <div class="ev-focal">${tool('in','Plus','Zoom in')}${tool('out','Minus','Zoom out')}${tool('reset','Scan','Reset view')}</div>
     <div class="ev-metric"><small></small><strong></strong></div>
     <div class="ev-status"></div>
     <div class="ev-loading" hidden role="status">Calculating alignments…</div>
     <div class="ev-toast" hidden role="status"></div>
    </div>
    <div class="ev-controls">
     <div class="ev-seek"></div>
     <div class="ev-transport">
      <div class="ev-playback">
       ${tool('rewind','RotateCcw','Restart preview')}
       <button class="ev-play" data-ev="play" aria-label="Play preview"></button>
       <button class="ev-speed" data-ev="speed" title="Playback speed">1×</button>
      </div>
      <div class="ev-preview"><span></span><time></time></div>
      <div class="ev-actions">
       ${tool('info','Info','About this event')}
       ${tool('log','NotebookPen','Record observation')}
       <button class="ev-coast" data-ev="coast">${icon('Timer',17)}<span>Coast to peak</span></button>
      </div>
     </div>
     <div class="ev-chapters"></div>
    </div>
    <section class="ev-sheet" hidden></section>
   </section>
  </div>
  <div class="ev-restore">${tool('focus','Minimize','Show controls')}${tool('close','X','Close observatory')}</div>
 `
}
export function eventRow(e:AstroEvent,active:boolean,dated:boolean){
 const where=e.alignment?.local
 const when=dated?clock(e.peak)+' · '+(where==='ship'?'Your orbit':where==='site'?'Your site':e.alignment?'Body center':'Simulated Sun'):e.subtitle
 return `<button data-ev="pick/${e.uid}" aria-pressed="${active}" class="ev-row" style="--ev-tint:${e.accent}">
  <i class="ev-symbol">${icon(symbols[e.id],19)}</i>
  <span><b>${e.title}</b><small>${when}</small></span>${icon('ChevronRight',15)}</button>`
}
export function eventHeading(e:AstroEvent){
 const tag=e.alignment?e.alignment.local?'From here · '+e.kind:'Body center · '+e.kind:e.kind
 return `<span class="ev-kind"><i></i>${tag}</span><h2>${e.title}</h2><p>${e.subtitle}</p>`
}
export const cameraModes=(e:AstroEvent,other:boolean)=>e.views.map((label,j)=>'<button data-ev="lens/'+j+'" aria-pressed="'+(!!j===other)+'">'+label+'</button>').join('')
export function seek(e:AstroEvent){
 const ticks=e.marks.map(([time,name])=>'<i title="'+name+'" style="left:'+100*progress(e,time)+'%"></i>').join('')
 return timelinePath(e)+'<div class="ev-line">'+ticks+'</div><input type="range" min="0" max="10000" value="0" aria-label="Preview time">'
}
export function chapters(e:AstroEvent){
 return e.marks.map(([,label],i)=>'<button data-ev="chapter/'+i+'">'+label+'</button>').join('')
}
export function readTime(e:AstroEvent,time:number){
 if(e.kind==='Scenic flight')return Math.round(time*100)+'% of path'
 const a=e.alignment
 if(a?.local&&a.second!==undefined&&a.second-a.start<3)return dateAt(time).toISOString().slice(11,23)+' TDB'
 if(e.dated)return clock(time)+' TDB'
 const seconds=Math.abs(time)
 const sign=time<-.00001?'−':'+'
 return sign+(seconds<1&&e.id==='kilonova'?(seconds*1000).toFixed(1)+' ms':duration(seconds,true))
}
export function observation(e:AstroEvent,time:number,flightTime?:number){
 const elapsed=(e.dated?dateLabel(time,true)+' · ':'')+readTime(e,time)
 if(e.alignment){
  const observed=e.alignment.local&&flightTime!==undefined&&Math.abs(time-flightTime)<.0005
  const fraction=(100*geometryAt(e.alignment,time).angles.obscured).toFixed(1)
  return e.title+' · '+e.subtitle+' · '+(observed?'Observed':'Prediction')+' · '+fraction+'% obscured · '+elapsed
 }
 return e.title+' · '+e.kind+' · '+elapsed
}
export function infoHead(name:string){
 return '<header><h2>'+esc(name)+'</h2>'+tool('dismiss','X','Close details')+'</header>'
}
export function details(e:AstroEvent){
 const extra=isCloud(e.id)?'<p>Distance and direction use the nominal Messier location. The <a href="https://esahubble.org/images/'+clouds[e.id].field+'/" target="_blank" rel="noopener">ESA/Hubble field center</a> anchors the view. Drag to turn, pinch to zoom, or use W A S D to move the camera. The flight clock stays paused.</p>':e.id==='67p'?'<p><a href="https://www.esa.int/ESA_Multimedia/Images/2014/10/Measuring_Comet_67P_C-G" target="_blank" rel="noopener">ESA · Measuring 67P</a></p><p>Shape by R. Gaskell, L. Jorda, C. Capanna, S. Hviid and P. Gutierrez, <a href="https://pds.nasa.gov/ds-view/pds/viewDataset.jsp?dsid=RO-C-MULTI-5-67P-SHAPE-V2.0" target="_blank" rel="noopener">SPC SHAP5 50K</a>, NASA Planetary Data System and ESA Planetary Science Archive (2017).</p>':e.id==='belt'?'<p>The blue rock is also available as a live asteroid flyby. The <a href="https://science.nasa.gov/learn/basics-of-space-flight/chapter1-3/" target="_blank" rel="noopener">Kirkwood gaps</a> model depletion around orbital resonances with Jupiter. The scene uses exaggerated symbols and illustrative gap widths.</p>':e.id==='flyby'?'<p>Closest approach is about '+Math.round(apophisAltitude(e.peak)).toLocaleString('en-US')+
  ' km above Earth’s equatorial radius. The path uses <a href="https://ssd-api.jpl.nasa.gov/doc/horizons.html" target="_blank" rel="noopener">JPL Horizons</a> solution 220 and cubic interpolation.</p>':
  e.alignment?.local?'<p>Overview traces the smaller disk’s path in the projected sky. Eyepiece centers the distant disk and magnifies contact with the foreground limb. Colors and textures are illustrative. Playback slows through brief contacts.</p><p>Select a contact below to preview it. You can then coast there in your current flight.</p>':
  e.alignment?'<p>Orbit view enlarges the moon. The two amber lines bound the shadow or sight line. Eyepiece view shows relative angular sizes from the observer.</p><p>Choose From here for predictions at your ship or landing site.</p>':''
 return infoHead(e.title)+'<p class="ev-em">'+e.kind+' · '+e.subtitle+'</p><p>'+esc(e.detail)+'</p>'+extra+
  '<div class="ev-dates">'+e.marks.map(([t,label],i)=>'<button data-ev="chapter/'+i+'"><span>'+label+'</span><b>'+
   (e.dated?dateLabel(t)+' · ':'')+readTime(e,t)+'</b></button>').join('')+
  '</div><a href="'+e.url+'" target="_blank" rel="noopener">'+e.source+icon('ArrowUpRight',15)+'</a>'
}
export function coastSheet(e:AstroEvent,time:number,mark?:[number,string]){
 const [target,name]=mark??[e.peak,'Peak']
 const where=e.alignment?.local==='site'?'The prediction follows your rotating landing site.':
  e.alignment?.local?'The prediction follows your ship on its current trajectory.':
  e.alignment?'This prediction is for a body center. Your local sky may differ. Coasting does not move your ship to the observer.':
  'The telescope follows the Sun. Your ship remains on its current trajectory.'
 return infoHead('Advance this flight?')+'<p class="ev-em">'+e.title+' · '+name+' · '+dateLabel(target,true)+' · '+readTime(e,target)+'</p>'+
  '<p>'+where+'</p><p>Coasting will advance the flight by '+duration(target-time)+
  '. Flight systems and optional crew supplies remain active. The flight pauses at the selected time or an earlier crew alert. Elapsed flight time cannot be undone.</p>'+
  '<p>Normal flight speed limits apply. Use Stop coast to pause early.</p>'+
  '<button class="ev-primary" data-ev="start-coast">'+icon('Timer',17)+'Advance flight</button>'
}
export const guide=infoHead('About the observatory')+`
 <p>From here follows your landing site for seven days or your coasting ship for about two orbits, with a shorter window for long orbits. It checks the local stars and selected nearby bodies. An eclipse of one star may leave a second star visible.</p>
 <p>The calendar combines those contacts with seven days of Solar System events. Body-center predictions follow the Sun seen from selected moons and Earth, plus the Galilean moons seen from Earth as Jupiter passes in front. Their times can differ from your local view.</p>
 <p>Dates use the flight clock in Barycentric Dynamical Time (TDB). The simulator samples the sky, then refines contact times. Brief grazing events, events crossing the horizon and events already underway can be missed.</p>
 <p>Solar activity uses a fictional cycle. Historical reconstructions and illustrative scenes have separate clocks. All scenes are rendered models.</p>
 <p>Drag the view, scroll to zoom, or use the on-screen controls. Select a marker or scrub the timeline to preview an event. Press Space to pause playback, V to change angle and F to hide controls.</p>
 <p>Previewing leaves your flight paused. Choose Coast to peak to advance an eligible flight. Select a contact below the timeline or in the information panel to coast to that contact instead.</p>
`
