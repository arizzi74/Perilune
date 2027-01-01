import {icon as i,esc,fmt,elapsed,dist,type Icon} from '../ui/icons'
import {imperialPortrait} from '../imperium/portraits'
import {thumb} from '../ui/layout'
import {B,regionOf} from '../sim/world'
import {poles,type PolarId} from './optics/polar'
import {alarm,survival,incidents,positions,componentNames,type Habitat} from './survival'
import {powerBudget,solarFlux} from './power'
import {duration} from './events/model'
import {cues,type Score} from './score'
import {sites,otherSites,siteAt,fieldKey} from './sites'
import {isGalaxyBody} from './galaxy/ids'
import {galaxyThumbnail} from './galaxy/portrait'
import {vistas} from './galaxy/vistas'
import {moreJourneys,quickFlights,odysseyCards} from './journey-list'
import type {Flight} from '../sim/flight'
import type {Journal,Memory} from './journal'

export const tabs=[
 ['home','Compass','Explore'],['surface','MapPin','Surface'],['crew','HeartPulse','Crew'],
 ['lab','SatelliteDish','Science'],['director','Clapperboard','Director'],['journal','BookOpen','Journal']
] as const
export type Section=typeof tabs[number][0]

const dir=import.meta.env.BASE_URL+'explore/'
export const art=(photo:string)=>'style="--image:url('+dir+photo+'.webp)"'
export const button=(act:string,label:string,name:Icon,primary=false,disable=false)=>
 '<button class="ex-button'+(primary?' main':'')+'" data-ex="'+act+'"'+(disable?' disabled':'')+'>'+i(name,17)+esc(label)+'</button>'
export const group=(title:string,meta='')=>'<div class="ex-group"><h3>'+esc(title)+'</h3>'+(meta?'<small>'+esc(meta)+'</small>':'')+'</div>'
export const stack=(...rows:string[])=>'<div class="ex-stack">'+rows.join('')+'</div>'
export const row=(action:string,name:Icon,title:string,detail:string,on?:boolean,disabled=false)=>
 '<button class="ex-row" data-ex="'+action+'"'+(disabled?' disabled':'')+(on!==undefined?' aria-pressed="'+on+'"':'')+'>'+
 i(name,20)+'<span><strong>'+esc(title)+'</strong><em>'+esc(detail)+'</em></span>'+(on===undefined?i('ChevronRight',16):'<b class="ex-toggle"></b>')+'</button>'
export const card=(action:string,photo:string,sub:string,title:string)=>
 '<button class="ex-card" data-ex="'+action+'" '+art(photo)+'><small>'+esc(sub)+'</small><strong>'+esc(title)+'</strong>'+i('ArrowUpRight',18)+'</button>'
export const hero=(photo:string,tag:string,title:string,detail:string,actions:string,extra='',globe='')=>
 '<section class="ex-hero '+extra+'" '+(globe?'style="--image:url('+esc(globe)+')"':art(photo))+'><div><small>'+esc(tag)+'</small><h2>'+esc(title)+'</h2><p>'+esc(detail)+'</p><div class="ex-actions">'+actions+'</div></div></section>'
export const readout=(label:string,value:string,suffix:string='',warn=false)=>
 '<div class="ex-value'+(warn?' low':'')+'"><small>'+esc(label)+'</small><b>'+esc(value)+'</b> '+esc(suffix)+'</div>'
export const head=(title:string,details:string)=>'<div class="ex-title"><h2>'+esc(title)+'</h2><p>'+esc(details)+'</p></div>'
export function home(f:Flight){
 const ship=f.s.vehicle==='galactica'&&!f.s.destroyed&&!f.plunge
 const blocked=!!(f.s.destroyed||f.plunge||f.jump)
 return '<div class="ex-opening">'+hero('bridge',ship?'Galactica   /   '+f.d.b.name:'New flight   /   Lunar orbit','Walk the ship',
  'Watch the horizon from Galactica’s bridge. Follow the passage to the flight pod, or suit up at the airlock.',
  button(ship?'go/eva':'board',ship?'Visit bridge':'Board Galactica','Footprints',true)+button('go/spacewalk',f.s.onGround?'Exit lander':'Start EVA','LogOut',false,blocked))+
 '<a href="'+import.meta.env.BASE_URL+'tour.html" target="_blank" rel="noopener" aria-label="Watch the expedition film in a new tab, 1 minute 24 seconds">'+
 i('PlayCircle',17)+'Watch film <time datetime="PT1M24S">1:24</time></a></div>'+
 '<div class="ex-quick"><button class="ex-card ex-launch" data-ex="go/ascent" '+art('launch')+'>'+
 '<small>Starbase &nbsp; / &nbsp; Texas</small><strong>Launch Starship</strong>'+
 '<span>Fly to Earth orbit</span>'+i('ArrowUpRight',17)+'</button>'+quickFlights('crossing','sandstorm')+'</div>'+
 group('A Space Odyssey','Fiction · Three starting points')+
 '<div class="ex-quick">'+odysseyCards(undefined,true)+'</div>'+
 moreJourneys()+
 group('Choose an expedition','Free exploration')+
 row('go/beyond','Waypoints','Intergalactic atlas','Nine galaxies, Choir Gate and the space between.')+
 '<div class="ex-tiles">'+
 card('go/galaxy','galaxy','Procedural galaxy','Milky Way')+
 card('tab/surface','io','Field trips','Surface sites')+
 card('tab/lab','spinning','Instruments','Extreme gravity')+
 card('go/hangar','pod','Spacecraft','Vehicle hangar')+'</div>'+
 group('Your flight',f.phase)+
 '<div class="ex-two">'+
 stack(row('go/atlas','Telescope','Star atlas','Visit a named system or select a moon.'),row('go/map','Orbit','Orbital map','Choose a transfer or a jump point.'),row('go/stations','Satellite','Orbital stations','Approach, dock and resupply.'),row('go/lunar-sortie','Moon','Lunar sortie','Separate Eagle, land and return to orbit.'))+
 stack(row('tab/journal','NotebookPen','Flight journal','Save your position or leave a note.'),row('go/events','Sparkles','Astronomical events','Eclipses, solar storms and stellar explosions.'),row('go/computer','AudioLines','Onboard computer','Request a course or ask about the flight.'),row('tab/director','Video','Director','Revisit a maneuver or record the view.'))+'</div>'
}
export function surfaces(f:Flight,weather=''){
 const active=f.s.onGround&&!f.s.destroyed
 const site=active?siteAt(f):undefined,id=f.d.id
 const port=active?f.port:undefined,ride=port?.lift
 const globe=active&&!site?(isGalaxyBody(id)?galaxyThumbnail(id,300):import.meta.env.BASE_URL+'globes/'+imperialPortrait(id)+'.webp'):''
 return (active?
  hero('sites/'+site?.id,f.s.spec.name+' / '+f.phase,f.d.b.name,
   (site?site.label+' · ':'')+(ride?.moving?'Wait for the freight deck to lock before leaving the ship.':ride?.bottom?'Vernii · Step onto the freight deck and find the viewfinder.':port?port.site+' · Step outside to inspect the recovered artefact.':f.d.water?'Open the airlock to explore the water around your ship.':'Step through the airlock and survey the terrain around your ship.'),
   button('go/spacewalk','Open airlock','Footprints',true,ride?.moving)+button('go/camera','Camera','Camera')+
   (port?.id==='ix'?button('go/port/vernii',ride?.bottom?'Return to surface':'Descend to Vernii','Waypoints',false,ride?.moving):!port&&weather?button('weather',weather,'Wind'):''),globe?'ex-globe':'',globe) :
  hero('ice','Surface operations','Beyond the landing',
   'Explore on foot. Start on the ground in a PL-01, follow a guided landing or ride the freight lift on Ix.',
   button('go/galaxy/landable','Find a world','Search',true)+button('go/route','Plan a landing','Navigation')))+
 (active&&fieldKey(f)?stack(row('copy-site','MapPin','Copy landing link','Start a new PL-01 flight here. For the exact time and ship state, save a checkpoint.'))+
  '<input readonly hidden aria-label="Landing link" id="ex-landing-link">':'')+
 group('Field trips','New flight · PL-01')+
 '<div class="ex-sites">'+sites.map(s=>
 '<button class="ex-site" data-ex="site/'+s.id+'"><img loading="lazy" src="'+dir+'sites/'+s.id+'.webp" alt=""><span><small>'+(B[s.world]?.name??'Finisio d')+
 '</small><strong>'+s.label+'</strong><em>'+s.detail+'</em></span>'+i('ChevronRight',16)+'</button>').join('')+'</div>'+
 group('Fly in and explore','New flight · Dune')+
 '<div class="ex-quick">'+quickFlights('vernii','palace','coast')+'</div>'+moreJourneys()+
 group('Beyond the Solar System','Generated worlds · PL-01')+
 '<div class="ex-sites">'+otherSites.map(s=>
 '<button class="ex-site" data-ex="site/'+s.world+','+s.lat+','+s.lon+'"><img loading="lazy" src="'+dir+'sites/'+s.id+'.webp" alt=""><span><small>'+s.name+
 '</small><strong>'+s.label+'</strong><em>'+s.detail+'</em></span>'+i('ChevronRight',16)+'</button>').join('')+
 '<button class="ex-site" data-ex="site/random"><img loading="lazy" src="'+dir+'binary.webp" alt=""><span><small>New flight</small>'+
 '<strong>Surprise me</strong><em>Land on the day side of a random world</em></span>'+i('Sparkles',16)+'</button></div>'+
 group('Atmospheric soundings','New flight')+
 '<div class="ex-tiles">'+(['jupiter','saturn','uranus','neptune'] as const).map(id=>
 '<button class="ex-gas" data-ex="go/start/'+id+'-storm"><img src="'+thumb(id)+'" alt="">'+B[id].name+i('ArrowDown',15)+'</button>').join('')+'</div>'
}
function powerPanel(f:Flight,h:Habitat){
 const {array,auxiliary,load,net,hours,light,stowed}=powerBudget(f,h)
 const rate=(v:number)=>fmt(v,Math.abs(v)<.095&&v!==0?3:2)+' kW'
 const supply=array+auxiliary,max=Math.max(supply,load,1e-6)
 const limit=hours===0?(net<0?'Battery empty':'Battery full'):!Number.isFinite(hours)?'Balanced load':
   (net<0?'Empty in about ':'Full in about ')+duration(3600*hours,true)+' at this rate'
 const fraction=light.received*solarFlux
 const sky=fraction>1e6?fmt(fraction/1e6,1)+' MW/m²':fraction>=1e4?fmt(fraction/1e3,1)+' kW/m²':fmt(fraction,fraction<10&&fraction>0?2:0)+' W/m²'
 const band=(name:string,width:number,label:string)=>
  '<div class="ex-bus"><span>'+name+'</span><i><b style="width:'+100*width+'%"></b></i><strong>'+esc(label)+'</strong></div>'
 return group('Electrical power',fmt(h.battery,1)+' / '+fmt(h.capacity)+' kWh')+
 '<div class="ex-two ex-energy"><section class="ex-stack"><div class="ex-dial"><small>Battery balance</small>'+
 '<b class="'+(net<0?'low':'')+'">'+(net>0?'+':'')+rate(net)+'</b><p>'+esc(limit)+'</p>'+
 band('Supply',supply/max,rate(supply))+band('Demand',load/max,rate(load))+
 '<p class="ex-caption">Auxiliary '+rate(auxiliary)+' · Arrays '+(stowed?'stowed for entry':rate(array))+'</p></div></section>'+
 '<section class="ex-stack"><div class="ex-dial"><small>Direct starlight</small><b>'+esc(sky)+'</b><p>Before atmospheric losses</p>'+
 (light.lamps.length?light.lamps.map(star=>band(esc(B[star.id].name),star.visible,fmt(star.visible*100,1)+'% visible')).join(''):'<p>No stellar collector source here.</p>')+
 '</div>'+row('go/events/here','Orbit','View local forecast','Look for eclipses from here.')+'</section></div>'
}
export function crew(f:Flight){
 const h=survival(f),blocked=!!(f.s.destroyed||f.jump||f.plunge)
 if(!h)return hero('orbiter','Optional flight mode','Crew survival',
  'Monitor cabin pressure, electrical power, temperature and oxygen. Isolate a leak, ride out a particle storm or make a repair outside.',
  button('survival','Enable for this flight','HeartPulse',true,blocked))+
  group('Inside the module')+
  '<div class="ex-two">'+stack(row('go/spacewalk','Footprints','Practice an EVA','Take the suit out before a repair is urgent.',undefined,blocked),
   row('go/rescue','LifeBuoy','Crew rescue','Learn to transfer to a rescue capsule.',undefined,blocked),
   row('tab/journal','BookOpen','Save a checkpoint','Keep a coast or a landing to practice from.'))+
  '<aside class="ex-aside"><strong>Training conditions</strong><p>Runs on ship time. The first scheduled fault can occur after 36 hours in orbit. Alarms return time to 1×. Your flight can end if the crew loses life support.</p></aside></div>'
 const warning=alarm(h)
 return '<div class="ex-title ex-status"><div><small>'+h.crew+' crew  /  '+h.parts+' repair kits</small><h2 class="'+(warning?'low':'')+'">'+esc(warning||'Systems nominal')+'</h2></div>'+
 button('survival','Disable','Power')+'</div>'+
 '<div class="ex-stats">'+
 readout('Pressure',fmt(h.pressure,1),'kPa',h.pressure<60)+
 readout('Battery',fmt(100*h.battery/h.capacity),'%',h.battery<h.capacity*.14)+
 readout('Oxygen',fmt(h.oxygen,1),'kg',h.oxygen<h.supply*.12)+
 readout('Cabin',fmt(h.temp-273.15,1),'°C',h.temp>=313)+
 readout('CO₂',fmt(h.co2,2),'kPa',h.co2>1.3)+
 readout('Exposure',fmt(h.exposure,1),'/ 100',h.exposure>=70)+'</div>'+
 '<div class="ex-two"><section>'+group('Crew actions',h.storm?'Storm · '+Math.ceil(h.storm)+' s':'On watch')+stack(
  row('service/isolate','Shield','Isolate leak','Close the damaged compartment.',h.isolated),
  row('service/power','Power','Power saving','Reduce the cabin load and waste heat.',h.lowPower),
  row('service/shelter','LifeBuoy','Storm shelter','Reduce crew exposure.',h.shelter),
  row('service/backup','Activity','Restart guidance','Use 1 kWh to boot the spare computer.',undefined,h.health[3]>=.25||h.battery<1),
  row('go/rescue','LifeBuoy','Crew rescue','Arrange an evacuation to a rescue capsule.',undefined,blocked),
  row('go/spacewalk','Wrench','Repair outside','Approach the marked component in your suit.',undefined,blocked))+
 '</section><section>'+group('Component health','Access point')+
 '<div class="ex-stack">'+h.health.map((n,j)=>'<div class="ex-component"><span>'+componentNames[j]+'</span><b class="'+(n<.95?'low':'')+'">'+fmt(n*100)+'%</b><em>'+positions[j]+'</em></div>').join('')+'</div>'+
 '<p class="ex-caption">Oxygen draw '+fmt(h.oxygenRate*3600,2)+' kg/h. Exposure is a simulation index.</p></section></div>'+
 powerPanel(f,h)+
 group('Emergency drills','Live consequences')+'<div class="ex-sites">'+incidents.map(item=>
 row('incident/'+item.id,'TriangleAlert',item.name,item.help,undefined,blocked)).join('')+'</div>'
}
export function lab(f:Flight,stellar:{spinning:boolean,motion:boolean}){
 return hero('spinning','Relativity','Gravity & time','Trace light around a spinning black hole, or watch a falling probe’s signal fade and shift toward red.',
  button('go/gravity','Kerr observatory','Telescope',true)+button('go/downlink','Send probe','Satellite'))+
 group('Atmospheres','Simulated transits')+
 stack(row('spectra','ChartNoAxesCombined','Transmission spectrometer','Test for water, methane and oxygen. Compare worlds and save your results.'))+
 (regionOf(f.d.id)==='sol'?group('Giant planet auroras','False color')+
  '<div class="ex-tiles">'+(Object.keys(poles) as PolarId[]).map(id=>card('go/giant-aurora/'+id,'lights/'+id,poles[id].band+' · '+poles[id].title,B[id].name)).join('')+'</div>'+
  '<p class="ex-caption">Open while coasting with autopilot off. The wind control advances the view independently of your flight.</p>':'')+
 group('Observatory')+
 '<div class="ex-two">'+stack(row('go/events/calendar','Orbit','Event calendar','Predict eclipses and occultations for the next seven days.'),row('go/events/solar','Sun','Solar watch','Explore flares and coronal mass ejections.'))+stack(
 row('go/events','Sparkles','Astronomical events','See cosmic encounters and stellar explosions.'),row('go/events/flyby','Waypoints','Near-Earth flyby','Track a close approach.'))+'</div>'+
 group('Flight paths')+
 stack(row('go/burn','Flame','Plan a burn','Set the velocity change and ignition time. Check the predicted orbit and fuel cost.'),
  '<a class="ex-row" target="_blank" rel="noopener" href="'+import.meta.env.BASE_URL+'tour.html?lesson=launch">'+i('PlayCircle',20)+
  '<span><strong>Liftoff</strong><em>Watch Starship reach orbit in 36 seconds. Take the controls at any chapter.</em></span>'+i('ArrowUpRight',16)+'</a>',
  '<a class="ex-row" target="_blank" rel="noopener" href="'+import.meta.env.BASE_URL+'tour.html?lesson=return">'+i('PlayCircle',20)+
  '<span><strong>Coming home</strong><em>Watch the 40-second lesson or take over at any stage of the descent.</em></span>'+i('ArrowUpRight',16)+'</a>')+
 '<div class="ex-two">'+stack(row('go/assist','Waypoints','Jupiter gravity assist','Plan a slingshot without using the jump drive.'),row('go/ring-pass','Orbit','Through the A ring','Review a jump into the ice around Saturn.'))+
 stack(row('go/events/paths','Telescope','Nebulae and comets','Explore the Orion Nebula, the Pillars of Creation and the Crab.'),row('go/events/belt','Sparkles','Asteroid belt','Fly past fragments in the main belt.'))+'</div>'+
 group('Earth from orbit','Review a jump')+
 '<div class="ex-tiles">'+card('go/earth-pass/aurora','aurora','Night side','Auroral oval')+
 card('go/earth-pass/sunrise','sunrise','Dawn','Orbital sunrise')+
 card('go/earth-pass/polar','polar','Day side','Sunlit pole')+
 card('site/city','sites/city','New surface flight','Riverfront')+'</div>'+
 group('Across the Milky Way','New flight')+
 '<div class="ex-tiles">'+vistas.map(v=>card('go/vista/'+v.id,v.photo,v.name,v.title)).join('')+'</div>'+
 '<p class="ex-caption">Each view starts in orbit around a generated planet. Drag to look around or take the controls and fly.</p>'+
 group('Compact objects','New flight')+
 '<div class="ex-tiles">'+card('go/start/cygnus','cygnus','X-ray binary','Cygnus X-1')+
 card('go/start/gargantua','gargantua','Fictional system','Gargantua')+
 card('go/start/quasar','flare','Quasar','3C 273')+
 card('go/start/lich','pulsar','Pulsar','Lich')+'</div>'+
 group('Flight instruments')+
 '<div class="ex-two">'+stack(
 row('spin','Magnet','Kerr rendering','Trace spinning black holes during orbital flight. GPU intensive.',stellar.spinning),
 row('boost','Wind','Relativistic camera','Aberration and a color illustration of the frequency shift near compact objects.',stellar.motion))+
 stack(row('go/clocks','Timer','Compare clocks','Reference worlds near Gargantua.'),
 row('go/record','ChartNoAxesCombined','Entry record','Review a recorded atmospheric descent.',undefined,!f.record.count))+'</div>'+
 group('Field research')+stack(
  row('go/galaxy/habitable','Globe','Temperate candidates','Find a modeled world in the liquid-water flux range.'),
  row('go/galaxy/binary','Orbit','Binary systems','Look for a second sun.'),
  row('go/science','FlaskConical','Flight model','Physics, limitations and scientific sources.'))
}
export function music(s:Score){
 const subtitles=['Earth orbit','Wide spaces','Compact objects','Atmospheric entry','Interdimensional jump','Intergalactic flight','Jovian ignition','Selene · Pad 10B']
 return group('Soundtrack',s.enabled?'Music on':'Music off')+
 '<div class="ex-two"><section>'+stack(row('music','Music2','Flight music','Crossfades during flight. Voice mode lowers the mix.',s.enabled),
 '<label class="ex-fader">Music volume<input type="range" min="0" max="100" step="1" value="'+Math.round(s.level*100)+'" id="ex-volume"><output>'+Math.round(s.level*100)+'%</output></label>')+
 '<p class="ex-caption" id="ex-playing" role="status"></p>'+
 '<details><summary>Selene approach music</summary><p class="ex-caption">Choose a 27–35 second audio clip. It stays in this browser and plays during final approach with Follow flight.</p>'+
 '<input style="max-width:100%" type="file" accept="audio/*" aria-label="Selene approach music" id="ex-selene-audio">'+
 '<button data-ex="restore-selene">Restore default music</button></details></section><section class="ex-stack ex-tracks">'+
 ['Follow flight',...cues].map((name,n)=>'<button data-ex="cue/'+n+'" aria-pressed="'+(s.manual===cues[n-1])+'">'+
 i(n?'Play':'AudioWaveform',16)+'<strong>'+name+'</strong><em>'+(subtitles[n-1]||'Dynamic')+'</em></button>').join('')+'</section></div>'
}
export function director(f:Flight,s:Score,duration:number){
 return hero('entry','Director','Reframe the flight',
  'Fly the camera around your ship. Save up to 4K photos or record a clip. Replay keeps your last 90 seconds of flight in memory.',
  button('go/studio','Open studio','Camera',true)+button('go/replay',duration>=.3?'Replay · '+Math.ceil(duration)+' s':'Replay','Film',false,duration<.3))+
  music(s)+group('Flight display')+stack(row('go/camera','Camera','Viewpoint','Choose a flight view.'),row('go/hud','EyeOff','Hide instruments','Show the entire scene.'),row('go/settings','SlidersHorizontal','Display & sound','Set rendering quality, cabin effects and speech.'),
   '<a class="ex-row" target="_blank" rel="noopener" href="'+import.meta.env.BASE_URL+'tour.html">'+i('PlayCircle',20)+
   '<span><strong>Expedition film</strong><em>Watch 18 scenes and open their flights.</em></span>'+i('ArrowUpRight',16)+'</a>')
}
const icons:Record<Memory['kind'],Icon>={discovery:'Sparkles',note:'NotebookPen',flight:'Rocket',walk:'Footprints',science:'SatelliteDish',crew:'HeartPulse',capture:'Camera'}
export function logbook(j:Journal,filter='all'){
 const {f}=j
 const preview=j.pending
 const list=j.rows.filter(r=>filter==='all'||r.kind===filter)
 return '<div class="ex-title ex-status"><div><small>'+j.visited+(j.visited===1?' location':' locations')+'  /  '+j.rows.length+(j.rows.length===1?' record':' records')+'</small><h2>Flight journal</h2></div>'+
 button('export','Export','Download',false,!j.rows.length)+'</div>'+
 '<form class="ex-write" id="ex-entry"><input placeholder="Add a note at '+esc(f.d.b.name)+'…" autocomplete="off" maxlength="600" required aria-label="Flight note" name="entry"><button aria-label="Save note">'+i('NotebookPen',19)+'</button></form>'+
 (j.persistent?'':'<p class="ex-caption low">Storage unavailable. New records last only for this session.</p>')+
 (preview?'<section class="ex-transfer" aria-label="Flight file preview" aria-live="polite"><small>Flight file</small><h3>'+
  esc(preview.vehicle+' · '+preview.location+' · '+preview.phase)+'</h3><p>'+
  esc(elapsed(preview.at)+' elapsed  /  '+dist(preview.alt)+' altitude  /  '+Math.round(preview.propellant*100)+'% propellant')+'</p>'+
  (preview.plan?'<p>'+esc(preview.plan)+' objectives</p>':'')+
  '<p>Opening replaces your current flight. Your saved checkpoints and journal will stay here.</p><div class="ex-actions">'+
  button('open-file','Open paused','Play',true)+button('cancel-file','Cancel','X')+'</div></section>':'')+
 '<input id="ex-flight-file" type="file" accept=".json,application/json" hidden>'+
 '<div class="ex-two ex-column"><section>'+group('Checkpoints','On this device')+
 '<div class="ex-stack">'+row('save','Flag','Save flight here',j.canSave?'Keep up to five recent positions on this device.':
  j.f.port&&!j.f.s.onGround?'Land on the pad before saving a local flight.':j.f.liners.pilot?'Complete the Heighliner crossing before saving.':'End autopilot and cut thrust before saving.',undefined,!j.canSave)+
 row('pick-file','ArrowUpFromLine','Open flight file','Preview a checkpoint from another browser or device.')+
 j.saves.map(s=>'<div class="ex-save">'+row('restore/'+s.id,'Play',s.location+' · '+s.phase,s.vehicle+' · '+elapsed(s.at))+
 '<button data-ex="file/'+s.id+'" title="Download flight file" aria-label="Download flight file for '+esc(s.location)+'">'+i('Download',16)+'</button>'+
 '<button data-ex="forget/'+s.id+'" aria-label="Forget checkpoint">'+i('Trash2',16)+'</button></div>').join('')+'</div>'+
 '<p class="ex-caption">Download a checkpoint to carry the ship, orbit, crew systems and mission to another device. Flight files exclude journal notes and voice data. Each checkpoint opens paused.</p></section>'+
 '<section>'+group('Records',list.length+' entries')+
 '<div class="ex-filters">'+[['all','All'],['note','Notes'],['discovery','Discoveries'],['walk','EVA'],['science','Science']].map(([value,label])=>
 '<button data-ex="filter/'+value+'" aria-pressed="'+(filter===value)+'">'+label+'</button>').join('')+'</div>'+
 '<div class="ex-log">'+list.slice(0,100).map(e=>
 '<article>'+i(icons[e.kind],17)+'<div><small>'+esc(e.location)+'   /   '+elapsed(e.at)+'</small><p>'+esc(e.text)+'</p><em>'+esc(e.vehicle)+' · '+esc(e.phase)+' · '+dist(e.alt)+'</em></div>'+
 (e.kind==='note'?'<button data-ex="erase/'+e.id+'" aria-label="Delete note">'+i('Trash2',16)+'</button>':
 '<button data-ex="return/'+e.id+'" title="Plan a return" aria-label="Plan a return to '+esc(e.location)+'">'+i('Route',18)+'</button>')+'</article>').join('')+
 (list.length===0?'<p class="ex-caption">No matching records yet.</p>':list.length>100?'<p class="ex-caption">Showing the 100 newest. Export includes older records.</p>':'')+'</div></section></div>'
}
