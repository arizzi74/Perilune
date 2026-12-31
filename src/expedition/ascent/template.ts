import {icon as i,type Icon} from '../../ui/icons'
import {cameras} from './camera'
import {checkpoints,speeds,windows} from './mission'

const button=(act:string,name:Icon,title:string,text='',style='')=>
 '<button data-pad="'+act+'" aria-label="'+title+'" title="'+title+'" class="'+style+'">'+i(name,18)+(text?'<span>'+text+'</span>':'')+'</button>'
const pick=(key:string,name:Icon,label:string,options:Record<string,string>)=>
 '<label class="as-choice" id="as-'+key+'">'+i(name,17)+'<span></span>'+i('ChevronDown',14)+
 '<select aria-label="'+label+'">'+Object.entries(options).map(([v,text])=>'<option value="'+v+'">'+text+'</option>').join('')+'</select></label>'
const readout=(label:string,key:string,unit:string)=>
 '<div><small>'+label+'</small><div><strong id="as-'+key+'">–</strong> <em>'+unit+'</em></div></div>'
const meter=(text:string,key:string)=>
 '<div class="as-meter"><div><span>'+text+'</span><b id="as-'+key+'"></b></div><div class="as-bar"><i id="as-'+key+'-bar"></i></div></div>'
const thumb=(text:string,key:string,min:number,max:number,value:number)=>
 '<label class="as-slider"><span>'+text+' <b id="as-'+key+'-val"></b></span><input id="as-'+key+'" type="range" min="'+min+'" max="'+max+'" step=".25" value="'+value+'" aria-label="'+text+'"></label>'
const option=(items:string[])=>Object.fromEntries(items.map((s,i)=>[speeds[i],s]))
const schedule=['Liftoff','Max Q','Staging','Ascent','Coast','Insertion','Orbit']
const progress='<ol class="as-path" aria-label="Ascent milestones">'+schedule.map(s=>'<li><i></i><span>'+s+'</span></li>').join('')+'</ol>'
const settings=Object.fromEntries(Object.entries(windows).map(([value,{name}])=>[value,name]))
export const launchMarkup=()=>
 '<div class="as-view" tabindex="-1" role="group" aria-label="Flight view. Drag to orbit, pinch or scroll to zoom. Press I for controls."></div>'+
 '<div class="as-instruments">'+
  '<header><div class="as-brand"><img src="'+import.meta.env.BASE_URL+'mark.svg" alt=""><span><b>Perilune</b><em>Starbase · Texas</em></span></div>'+
  '<div class="as-clock"><time></time><span id="as-stage" role="status"></span></div>'+
  '<div class="as-tools">'+
   pick('lens','Camera','Launch camera',cameras)+
   button('sound','VolumeX','Toggle launch audio')+
   button('help','Info','Flight controls and instrument guide')+
   button('hide','Scan','Hide instruments (H)')+
   button('exit','X','Leave launch and return to flight')+
   button('back','ArrowLeft','Close replay','Back')+
  '</div></header>'+
  '<div id="as-title"><small>Launch from Earth</small><h1>Starship</h1><p>Super Heavy <i></i> 300 km target orbit</p></div>'+
  '<div id="as-readings">'+
   '<div class="as-primary">'+readout('Altitude','alt','<span id="as-alt-unit">km</span>')+readout('Speed','speed','km/s')+'</div>'+
   '<div class="as-secondary">'+readout('Pitch','pitch','°')+readout('Load','load','g')+readout('Dynamic Q','q','kPa')+'</div>'+
   '<div class="as-tanks">'+meter('Super Heavy','booster')+meter('Starship','ship')+'</div>'+
  '</div>'+
  '<div class="as-control">'+
   '<div class="as-flight">'+
    '<div id="as-manual" hidden>'+thumb('Pitch','stick',-90,90,90)+thumb('Throttle','power',0,100,100)+'</div>'+
    '<div class="as-switches">'+
     button('manual','ShipWheel','Switch guidance (M)','Guidance')+
     pick('pace','Timer','Simulation speed',option(speeds.map(v=>v?v+'×':'Auto')))+
     button('pause','Pause','Pause launch (P)')+
     button('again','RotateCcw','Return to the launch pad')+
    '</div>'+
   '</div>'+
   '<div class="as-ready">'+
    pick('light','Sun','Launch time',settings)+
    button('launch','Rocket','Start countdown','Start countdown','as-go')+
   '</div>'+
  '</div>'+
  progress+
  button('review','Activity','Review flight','Review flight','as-log')+
  '<button class="as-detail" data-pad="details" aria-label="Toggle detailed telemetry">'+i('Activity',16)+'<span>Telemetry</span>'+i('ChevronRight',13)+'</button>'+
  '<section class="as-more" aria-label="Flight telemetry" hidden><div class="as-more-head"><small>Starship · Live data</small>'+button('details','X','Close detailed telemetry')+'</div>'+
   '<div class="as-more-data">'+readout('Earth relative','relative','m/s')+readout('Vertical','vertical','m/s')+
    readout('Mach','mach','')+readout('Peak Q','peak','kPa')+readout('Apoapsis','ap','km')+readout('Periapsis','pe','km')+
    readout('Pitch','attitude','°')+readout('Throttle','throttle','%')+readout('Mass','mass','t')+readout('Load','g','g')+
   '</div><div class="as-fuel">'+meter('Super Heavy','booster-extra')+meter('Starship','ship-extra')+'</div></section>'+
  '<section class="as-report" hidden><small id="as-result"></small><h2 tabindex="-1"></h2><p></p><div id="as-outcome"></div>'+
  '<div class="as-after">'+button('orbit','Orbit','Take control in orbit','Take control in orbit','as-go')+
   button('entry','Flame','Begin guided Earth return','Guided return')+button('retry','RotateCcw','Try another launch','Fly again')+
  '</div><em role="status" id="as-commit"></em></section>'+
 '</div>'+
 '<button id="as-restore" data-pad="restore" title="Show instruments (H)" aria-label="Show instruments" hidden>'+i('Scan',19)+'</button>'

export function fieldGuide(practice=false,recovery?:'pl01'|'starship'){
 return '<small>Starbase &nbsp; / &nbsp; Flight controls</small><h2>Flying Starship</h2>'+
 (recovery?'<p>Recovery crews have returned your ship to Starbase for service and refueling. The countdown begins at your current flight time. '+
  (recovery==='pl01'?'A modified Starship carries your 66.1 t PL-01 inside a larger fairing. The launcher carries another 5.8 t of hardware. Release the PL-01 in orbit to resume your flight.':'A new Super Heavy booster carries your Starship back to orbit.')+'</p>':'')+
 '<a class="as-watch" href="'+import.meta.env.BASE_URL+'tour.html?lesson=launch" target="_blank" rel="noopener">'+
 i('PlayCircle',19)+'Liftoff · 36 s flight lesson'+i('ArrowUpRight',15)+'</a>'+
 '<p>Auto guidance aims for a 300 km orbit. Auto speed slows down for liftoff, peak air loads and stage separation. Choose 1× to fly in real time.</p>'+
 (practice?'<h3>Practice a stage</h3><div class="as-practice"><select aria-label="Start at a launch stage" id="as-practice">'+
   Object.entries(checkpoints).map(([id,[,text]])=>'<option value="'+id+'">'+text+'</option>').join('')+
   '</select><button data-pad="practice">Open</button></div><p>Each practice flight opens paused. Choose Resume to fly.</p>':'')+
 '<h3>Fly by hand</h3><p>Switch to Manual to command pitch and throttle. Pitch is measured above the horizon. Start upright at full throttle. The launcher holds vertical until it clears the tower.</p>'+
 '<p>Ease the nose toward the horizon as speed builds. Staging is automatic. Keep power on for separation. In the upper stage, build horizontal speed and watch periapsis, the low point of your orbit. Return to Auto for help.</p>'+
 '<h3>Read the instruments</h3><p>Altitude uses the upper stage’s center above sea level. Speed is Earth-centered inertial speed, including Earth’s rotation on the pad. Telemetry also shows speed relative to the rotating atmosphere and the vertical climb rate.</p>'+
 '<p>Dynamic pressure measures air loads. Max Q marks the peak. The two orbit heights are estimates of where the vehicle would coast with its engines off. A negative periapsis crosses Earth.</p>'+
 '<h3>Review a flight</h3><p>Pause or finish an ascent and choose Review flight. Drag the graph or use the arrow keys to rewind. Choose Events to jump to milestones in your launch. Download the data as CSV, or choose Fly from here to retry from the selected point. Back keeps the full recording.</p>'+
 '<h3>View and sound</h3><p>Drag to orbit the ship and pinch or scroll to zoom. Director automatically switches between pad, ship and booster views. Sound mixes the cameras on Earth with vibrations carried through the vehicle.</p>'+
 '<p class="as-keys"><kbd>P</kbd> Pause &nbsp; <kbd>C</kbd> Camera &nbsp; <kbd>H</kbd> Hide HUD<br><kbd>M</kbd> Guidance &nbsp; <kbd>W</kbd> <kbd>S</kbd> Pitch &nbsp; <kbd>↑</kbd> <kbd>↓</kbd> Throttle</p>'+
 '<p>The previous flight stays on hold until you take control in orbit or start a guided return. The ascent is a game model with estimated performance and a ballistic booster descent.</p>'
}
