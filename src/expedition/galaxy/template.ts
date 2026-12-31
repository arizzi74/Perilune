import {clouds,cloudIds} from '../environment/routes'
import {icon,Icon} from '../../ui/icons'
import {filterNames,galaxyFilters} from './model'

export function tool(key:string,glyph:Icon,title:string){
 return '<button type="button" class="gx-tool" data-gx="'+key+'" title="'+title+'" aria-label="'+title+'">'+icon(glyph,18)+'</button>'
}
export function template(){
 return `
 <header class="gx-head">
  <div class="gx-brand">
   <svg width="37" height="37" viewBox="0 0 42 42" fill="none" aria-hidden="true">
   <g transform="rotate(-27 21 21)" stroke="currentColor">
    <path d="M3 19 C7 7 28 5 38 14 S26 34 15 29 C4 25 12 16 22 17 C30 17 29 24 21 24" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M39 23 C35 35 14 37 4 28 S16 8 27 13 C38 17 30 26 20 25 C12 25 13 18 21 18" stroke-width="1.7" stroke-linecap="round"/>
    <ellipse cx="21" cy="21" rx="3.3" ry="1.9" fill="currentColor"/>
   </g></svg>
   <div><h1 id="gx-title">Milky Way</h1><span>100 billion simulated systems</span></div>
  </div>
  <div class="gx-search">
   <form autocomplete="off" role="search">
    ${icon('Search',18)}
    <input type="search" role="combobox" aria-controls="gx-search-results" aria-expanded="false" aria-autocomplete="list" aria-label="Find a system by name, address or coordinates" placeholder="Name, MW address or X, Y, Z" spellcheck="false" maxlength="260" autocapitalize="off">
    <button class="gx-enter" aria-label="Search galaxy">${icon('ArrowRight',16)}</button>
   </form>
   <div id="gx-search-results" class="gx-results" role="listbox" aria-label="Matching destinations" hidden></div>
  </div>
  <div class="gx-head-tools">
   <button class="gx-log gx-nebulae" data-gx="clouds" title="Explore nebulae" aria-label="Explore nebulae" aria-pressed="false">${icon('Sparkles',18)}<span>Nebulae</span></button>
   <button class="gx-log" data-gx="log" title="Discoveries" aria-label="Discoveries">${icon('BookOpen',18)}<span>Discoveries</span><em>0</em></button>
   ${tool('info','Info','How this model works')}${tool('close','X','Close galaxy')}
  </div>
 </header>
 <main class="gx-body">
  <section class="gx-stage" aria-label="Interactive star chart">
   <canvas class="gx-space" aria-hidden="true"></canvas>
   <canvas class="gx-overlay" tabindex="0" autofocus aria-label="3D map. Drag or use arrow keys to rotate. Shift and drag to pan. Plus or minus zooms, Home fits, Enter switches views."></canvas>
   <div class="gx-tools">
    <div class="gx-views"><button data-gx="disk" aria-pressed="true">${icon('Radar',16)}Galaxy</button>
     <button data-gx="orbits" aria-pressed="false">${icon('Orbit',16)}System</button></div>
    <label class="gx-filter">${icon('Layers',16)}<select aria-label="Filter systems">${galaxyFilters.map(k=>'<option value="'+k+'">'+filterNames[k]+'</option>').join('')}</select>${icon('ChevronDown',14)}</label>
   </div>
   <div class="gx-zoom">
    ${tool('focus','Crosshair','Center on selected system')}${tool('in','Plus','Zoom in')}${tool('out','Minus','Zoom out')}${tool('fit','Scan','Fit chart')}
   </div>
   <div class="gx-help">Drag to rotate <i></i> Shift-drag to pan <i></i> Scroll to zoom</div>
   <div class="gx-alert" hidden role="status"></div>
  </section>
  <aside class="gx-side" aria-label="Selected system">
   <section class="gx-cloud-panel">
    <div class="gx-row"><h2>Nebulae</h2>${tool('dismiss','X','Close nebulae')}</div>
    <p>Explore 3D models at the approximate positions of three Messier objects. Flight time stays paused.</p>
    <div class="gx-routes">
     ${cloudIds.map(id=>{
      const c=clouds[id]
      return '<button data-gx="cloud/'+id+'" style="--gx-cloud:'+c.tint+'"><i>'+icon('Sparkles',22)+'</i><span><strong>'+c.name+'</strong><em>'+c.messier+' · '+c.distance.toLocaleString('en-US')+' ly from Sol</em></span>'+icon('ChevronRight',16)+'</button>'
     }).join('')}
    </div>
    <button class="gx-paths" data-gx="cloud/paths">${icon('Orbit',18)} All scenic flights</button>
   </section>
   <div class="gx-readout"></div>
   <div class="gx-confirm"></div>
  </aside>
 </main>
 <section class="gx-drawer" hidden></section>
 `
}
export const about=`
 <div class="gx-drawer-head"><h2>About the galaxy</h2>${tool('dismiss','X','Close model information')}</div>
 <div class="gx-notes">
 <h3>One hundred billion addresses</h3>
 <p>This is a procedural model. All MW names, locations, planets, orbits and weather are hypothetical. Use the flight Atlas to visit observed systems. Star symbols show a sample at wide scales.</p>
 <p>The stellar disk, bulge and bar follow the approximate scale of the <a target="_blank" rel="noopener" href="https://www.esa.int/ga/articles/about-us/directorates/science/gaia/guide-to-our-galaxy">ESA Milky Way guide</a>. Spiral arms, interstellar clouds and the central bar are illustrative. Most stars are red dwarfs, following <a target="_blank" rel="noopener" href="https://science.nasa.gov/universe/stars/types/">NASA’s stellar demographics</a>.</p>
 <h3>Find a star</h3>
 <p>Drag to rotate. Shift-drag or move with two fingers to pan. Scroll or pinch to zoom. Pick a star, choose a filter or search a name on this chart or in your discoveries. Earth and other catalog names open the Star atlas.</p>
 <p>Use an MW address for an exact match. Try <b>MW 1</b> for the recommended planet, <b>MW 1 B</b> for the second star or <b>MW 1 b</b> for the first planet. Tap the displayed address to copy it. The link next to the bookmark opens the same destination without moving your ship.</p>
 <p>For a custom arrival, paste the MW address into the flight map. Choose Explore on the interstellar chart, then pick a point in the system or local orbit. Close approaches are more precise on a local chart.</p>
 <p>Coordinates use light-years from the center. X points toward Sol, Y toward galactic longitude 90°, Z toward galactic north. Try <b>26500, 0, 57</b> for the neighborhood of Sol.</p>
 <h3>Flight and weather</h3>
 <p>The system view compresses orbital spacing and enlarges bodies for clarity. Flight uses physical distances and <a target="_blank" rel="noopener" href="https://science.nasa.gov/solar-system/orbits-and-keplers-laws/">Keplerian orbits</a>. Adjacent planets have a spacing guard inspired by the <a target="_blank" rel="noopener" href="https://arxiv.org/abs/1706.06204">California-Kepler Survey</a>. Long-term orbital stability is untested.</p>
 <p>Temperate prospects receive 0.41 to 1.35 times Earth’s starlight and have a modeled atmosphere. Even a prospect can be cold. The temperature estimate uses absorbed starlight and a hypothetical greenhouse adjustment. <a target="_blank" rel="noopener" href="https://science.nasa.gov/exoplanets/habitable-zone/">Surface water needs suitable conditions</a>. The filter cannot establish habitability or life.</p>
 <p>Bookmarks and visits stay in this browser. Jumping uses the active ship and keeps its remaining fuel. Check the return estimate before landing.</p>
 </div>
`
