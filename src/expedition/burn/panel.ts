import {icon,esc,fmt,type Icon} from '../../ui/icons'
import type {Flight} from '../../sim/flight'
import {componentNames,entryExample,velocityAxes,type Component} from './inputs'

const smallButton=(key:string,glyph:Icon,title:string)=>
 '<button data-burn="'+key+'" title="'+esc(title)+'" aria-label="'+esc(title)+'">'+icon(glyph,17)+'</button>'
const reading=(key:string,label:string)=>'<div><dt>'+label+'</dt><dd data-value="'+key+'">—</dd></div>'
const field=(key:string,label:string,unit:string)=>
 '<span class="bn-number"><input type="text" inputmode="decimal" autocomplete="off" spellcheck="false" maxlength="14" id="bn-'+key+'" '+
 'aria-label="'+label+'" data-quantity="'+key+'"><span>'+unit+'</span></span>'
const directions={along:['Back','Ahead'],radial:['In','Out'],normal:['−N','+N']}
const axis=(key:Component)=>{
 const title=componentNames[key],ends=directions[key]
 return '<div class="bn-axis"><div class="bn-pair"><label for="bn-'+key+'">'+title+'</label><div>'+
   '<button class="bn-sign" data-burn="reverse/'+key+'" aria-label="Reverse '+title.toLowerCase()+' direction" title="Reverse direction">±</button>'+
   field(key,title+' in meters per second','m/s')+'</div></div>'+
   '<div class="bn-track"><span>'+ends[0]+'</span><input type="range" min="-1000" max="1000" value="0" data-slider="'+key+'" aria-label="'+title+' adjustment"><span>'+ends[1]+'</span></div></div>'
}
const compare=(key:string,title:string)=>'<div><dt>'+title+'</dt><dd><span data-value="pre-'+key+'">—</span>'+
 icon('ArrowRight',13)+'<strong data-value="post-'+key+'">—</strong></dd></div>'
export function burnPanel(f:Flight){
 return '<header><div class="bn-heading"><div>'+icon('Orbit',25)+'</div><div><h2 id="bn-title">Plan a burn</h2>'+
  '<p>'+esc(f.s.spec.name)+' · '+esc(f.d.b.name)+' · Δv '+fmt(f.s.deltaV,f.s.deltaV<50?2:0)+' m/s</p></div></div>'+
  '<div class="bn-options"><button data-burn="move">Edit burn</button><button data-burn="explain" title="How to fly" aria-label="How to fly" aria-expanded="false" aria-controls="bn-help">'+icon('Info',17)+'<span>How to fly</span></button>'+
  smallButton('close','X','Close planner')+'</div></header>'+
  '<main><aside id="bn-help" hidden><strong>One main-engine burn</strong>'+
  '<p>Set the velocity change in meters per second. Along track points sideways in the direction of orbital travel. A positive burn usually raises the opposite side of the orbit. Radial points away from the body. Normal points out of the orbital plane along the angular momentum vector.</p>'+
  '<p>Ignition can be delayed by up to one orbit or 24 hours, whichever comes first. The ship takes extra time to turn if needed. The computer uses the local directions at ignition and holds the resulting direction in space while burning.</p>'+
  '<p>Periapsis (Pe) and apoapsis (Ap) are two-body estimates at engine cutoff. The computer checks close passes through the next orbit for up to 48 hours. Longer or very low passes can use the two-body approximation. Check the warning before starting.</p>'+
  '<p>Choose Disengage to stop a burn. Fuel already spent remains spent. Entry guidance, when selected, starts after cutoff and may use extra fuel. With guidance off you control the heat shield, descent and parachute.</p>'+
  '<a href="'+import.meta.env.BASE_URL+'tour.html?lesson=return" rel="noopener" target="_blank">'+icon('PlayCircle',18)+'Coming home · 40 s flight lesson'+icon('ArrowUpRight',16)+'</a></aside>'+
  '<div class="bn-layout"><section class="bn-left" aria-label="Trajectory forecast">'+
   '<div class="bn-chart"><div class="bn-plot-tools"><div class="bn-tabs" role="group" aria-label="Orbit projection">'+
   '<button data-burn="plane" aria-pressed="false">Plane</button><button data-burn="oblique" aria-pressed="true">3D</button>'+
   '<button data-burn="side" aria-pressed="false">Edge</button></div><div class="bn-tabs">'+
   smallButton('out','Minus','Zoom out')+smallButton('fit','Scan','Fit orbits')+smallButton('in','Plus','Zoom in')+'</div></div>'+
   '<div class="bn-graph"><canvas id="bn-plot" role="img" aria-label="Current and predicted orbits. Values below."></canvas>'+
   '<div class="bn-message" hidden></div></div>'+
   '<div class="bn-key"><span>Current</span><span>After burn</span></div></div>'+
   '<dl class="bn-changes">'+compare('pe','Periapsis')+compare('ap','Apoapsis')+compare('inc','Inclination')+'</dl></section>'+
   '<section class="bn-edit" aria-label="Maneuver settings">'+
   '<div class="bn-pair"><label for="bn-delay">'+icon('Timer',17)+'Ignition delay</label>'+field('delay','Ignition delay in seconds','s')+'</div>'+
   '<nav aria-label="Burn timing" class="bn-samples bn-times"><button data-burn="time/now">Now</button><button data-burn="time/minute">1 min</button>'+
   '<button data-burn="time/pe" title="Estimated next periapsis">At Pe</button><button data-burn="time/ap" title="Estimated next apoapsis">At Ap</button>'+
   '<button data-burn="time/half">½ orbit</button></nav>'+
   '<div class="bn-pair bn-title"><h3>Velocity change</h3><button data-burn="reset">'+icon('RotateCcw',14)+'Reset</button></div>'+
   '<nav aria-label="Example burns" class="bn-samples bn-starters"><button data-burn="preset/raise">Raise orbit</button>'+
   '<button data-burn="preset/lower">Lower orbit</button><button data-burn="preset/tilt">Tilt plane</button>'+
   (entryExample(f)?'<button data-burn="preset/entry">Entry</button>':'')+'</nav>'+
   velocityAxes.map(axis).join('')+
   '<dl class="bn-data">'+reading('delay','Ignition in')+reading('duration','Burn time')+
     reading('mass','Fuel used')+reading('left','Δv left')+'</dl></section></div></main>'+
  '<footer><div class="bn-detail"><div><small>Planned Δv</small><strong data-value="total">—</strong></div>'+
   '<div class="bn-feedback"><p role="status" aria-live="polite" id="bn-status"></p>'+
   '<label hidden id="bn-entry"><input type="checkbox">Guide entry after cutoff</label></div></div><button data-burn="execute" disabled>'+icon('Flame',19)+
   '<span>Start maneuver</span></button></footer>'
}
