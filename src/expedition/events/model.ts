import {B,epoch} from '../../sim/world'
import {clamp} from '../../sim/math'
import {AlignmentEvent,forecastHorizon,isEclipse} from './geometry'
import {approachStart,approachEnd,approachPeak} from './apophis'
import {solarBursts} from './solar'

export const eventIds=['eclipse','occultation','meteors','comet','flyby','collision','supernova','kilonova','disruption','flare','cme','orion','eagle','crab','belt','67p'] as const
export type EventId=typeof eventIds[number]
export const eventFilters=['all','here','calendar','solar','archive','scenarios'] as const
export type EventFilter=typeof eventFilters[number]
export type Kind='Prediction'|'Simulated'|'Reconstruction'|'Illustration'|'Scenic flight'
export type AstroEvent={
 id:EventId,uid:string,kind:Kind,title:string,subtitle:string,detail:string,source:string,url:string,
 start:number,peak:number,end:number,marks:[number,string][],alignment?:AlignmentEvent,solarPeak?:number,
 dated:boolean,accent:string,views:[string,string]
}
export const hour=3600,day=24*hour
export const dateAt=(time:number)=>new Date(epoch+time*1000)
export function dateLabel(time:number,showYear=false){
 const d=dateAt(time)
 return d.toLocaleString('en-GB',{day:'numeric',month:'short',year:showYear?'numeric':undefined,timeZone:'UTC'})
}
export function clock(time:number){return dateAt(time).toISOString().slice(11,19)}
export function duration(seconds:number,brief=false){
 const dt=Math.abs(seconds)
 if(dt<1)return brief?'0s':dt<.0005?'0 s':dt.toFixed(3)+' s'
 const rounded=Math.round(dt),days=Math.floor(rounded/day),hours=Math.floor(rounded/hour)%24,m=Math.floor(rounded/60)%60,s=rounded%60
 if(brief&&days>0)return days+'d '+hours+'h'
 if(brief&&hours>0)return hours+'h '+m+'m'
 return (days?days+'d ':'')+(hours?hours+'h ':'')+(m||hours?m+'m ':'')+s+'s'
}
export function alignmentEvent(a:AlignmentEvent):AstroEvent{
 const eclipse=isEclipse(a),id=eclipse?'eclipse':'occultation'
 const object=B[eclipse?a.observer:a.source].name,screen=B[a.screen].name
 const total=a.obscured>=1,source=B[a.source].name,observer=B[a.observer].name
 const marks:[number,string][]=[[a.start,'First contact']]
 if(a.second!==undefined)marks.push([a.second,total?'Disappearance':'Fully inside'])
 marks.push([a.peak,'Maximum'])
 if(a.third!==undefined)marks.push([a.third,total?'Reappearance':'Starts to exit'])
 marks.push([a.end,'Last contact'])
 if(a.local){
  const place=a.local==='site'?'Landing site on '+observer:'Ship orbiting '+observer
  const description=a.local==='site'?'Your landing site rotates with the planet or moon.':
   'A copy of your ship coasts under the same simulated gravity, without thrust.'
  return {id,uid:[id,a.local,a.source,a.screen,Math.round(a.peak)].join('-'),kind:'Prediction',
   title:source+' behind '+screen,subtitle:place+' · '+(total?'Total ':'Partial ')+id,
   detail:description+' The percentage is the fraction of '+source+'’s projected disk hidden by '+screen+
    '. A second star can still light the scene. The model omits light travel time, atmospheric refraction and local terrain.',
   source:'NASA · Eclipses',url:'https://science.nasa.gov/eclipses/',
   start:a.frames[0].time,peak:a.peak,end:a.frames[a.frames.length-1].time,marks,alignment:a,dated:true,
   accent:'#8ce8de',views:['Overview','Eyepiece']}
 }
 return {id,uid:id+'-'+Math.round(a.peak)+'-'+object,kind:'Prediction',
  title:eclipse?'Eclipse on '+object:object+' behind '+screen,
  subtitle:(total?'Total ':'Partial ')+id+' · '+observer+' center',
  detail:(eclipse?screen+' passes between '+object+' and the Sun.':screen+' blocks the view of '+object+' from Earth.')+
   ' Calculated from the current flight’s orbital state. Times use geometric positions at the centers of the bodies with an approximate correction for flattening. Light travel time, atmospheric refraction and local terrain are omitted.',
  source:'NASA · Eclipses',url:'https://science.nasa.gov/eclipses/',
  start:a.frames[0].time,peak:a.peak,end:a.frames[a.frames.length-1].time,marks,alignment:a,dated:true,
  accent:eclipse?'#f7bd83':'#8fc5ff',views:['Orbit','Eyepiece']}
}
export function activityEvents(now:number):AstroEvent[]{
 return solarBursts(now,forecastHorizon).flatMap(time=>[false,true].map(cme=>{
  const id=cme?'cme':'flare',peak=time+(cme?2320:0)
  return {
   id,uid:id+'-'+Math.round(time),kind:'Simulated',title:cme?'Coronal mass ejection':'Solar flare',
   subtitle:cme?'Plasma eruption · Sol':'Radiation burst · Sol',dated:true,solarPeak:time,
   detail:(cme?'Magnetized plasma rises and expands into space. This view follows the outward front near the Sun.':
    'Energy released above a magnetic active region brightens the lower solar atmosphere.')+
    ' The flight sky follows this same synthetic cycle. These eruption times are invented and give no real space weather forecast.',
   url:'https://science.nasa.gov/helio-and-you-a-fresh-perspective-on-the-sun/',
   source:'NASA · Solar activity',accent:cme?'#ffa36e':'#ffce87',
   start:time-940,peak,end:time+(cme?7800:3470),views:cme?['Corona','Occulter']:['Active region','Full disk'],
   marks:cme?[[time,'Flare'],[peak,'Expanding front']]:[[time-670,'Rise'],[peak,'Peak emission'],[time+1700,'Decay']]
  } as AstroEvent
 })).filter(a=>a.end>now)
}
type Scene=Pick<AstroEvent,'id'|'title'|'subtitle'|'detail'|'source'|'url'|'accent'|'views'|'marks'|'start'|'peak'|'end'|'kind'>
const scenic:Scene[]=[
 {
  id:'orion',kind:'Scenic flight',title:'Orion Nebula',subtitle:'M42 · About 1,500 light-years away',
  detail:'A camera path through a model of the glowing hydrogen around Orion’s young Trapezium cluster. Stars illuminate the surrounding gas and carve cavities in the cloud. The gas volume and the colors are illustrative.',
  source:'NASA · Orion Nebula',url:'https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-42/',
  start:0,peak:.62,end:1,marks:[[0,'Outer cloud'],[.46,'Bright cavity'],[.83,'Trapezium']],
  views:['Fly through','Orbit'],accent:'#ffae9f'
 },{
  id:'eagle',kind:'Scenic flight',title:'Pillars of Creation',subtitle:'M16 · About 7,000 light-years away',
  detail:'Fly past three pillars of cold dust in the Eagle Nebula. Young stars are eroding the illuminated surfaces. The tallest real pillar is about four to five light-years long. This model illustrates possible three-dimensional structure and narrowband colors.',
  source:'NASA · Eagle Nebula',url:'https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-16/',
  start:0,peak:.55,end:1,marks:[[.06,'Cloud wall'],[.46,'Pillars'],[.89,'Bright rim']],
  views:['Fly past','Orbit'],accent:'#f9c373'
 },{
  id:'crab',kind:'Scenic flight',title:'Crab Nebula',subtitle:'M1 · About 6,500 light-years away',
  detail:'The stellar explosion recorded in 1054 left a spinning neutron star and an expanding network of gas filaments. This six-light-year remnant is shown as a colorized procedural volume. The camera can fly past the central pulsar.',
  source:'NASA · Crab Nebula',url:'https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-1/',
  start:0,peak:.65,end:1,marks:[[0,'Remnant'],[.52,'Outer shell'],[.83,'Pulsar']],
  views:['Fly through','Orbit'],accent:'#9be4ff'
 },{
  id:'belt',kind:'Scenic flight',title:'Main asteroid belt',subtitle:'Solar System · Between Mars and Jupiter',
  detail:'A close pass over a hypothetical main-belt asteroid. The belt map shows a four-year sample on inclined circular orbits. Symbols are enlarged, with the selected rock marked in blue. Kilometer-scale neighbors are generally millions of kilometers apart.',
  source:'NASA · Dawn mission',url:'https://science.nasa.gov/mission/dawn/faq/',
  start:0,peak:.49,end:1,marks:[[.04,'Approach'],[.49,'Closest pass'],[.83,'Departure']],
  views:['Flyby','Belt map'],accent:'#dfbd9e'
 },{
  id:'67p',kind:'Scenic flight',title:'Comet 67P',subtitle:'Churyumov–Gerasimenko · Solar System',
  detail:'The double-lobed nucleus uses the SHAP5 surface measured from Rosetta OSIRIS images. Sunlight drives gas and dust off the surface. The jets, small-scale surface texture, lighting and camera path are illustrative.',
  source:'NASA · Comet 67P',url:'https://science.nasa.gov/solar-system/comets/67p-churyumov-gerasimenko/',
  start:0,peak:.54,end:1,marks:[[.07,'Approach'],[.51,'Neck'],[.81,'Active jets']],
  views:['Flyby','Orbit'],accent:'#9fe9ef'
 }
]
export const paths:AstroEvent[]=scenic.map(s=>({...s,uid:s.id,dated:false}))
const scenes:Scene[]=[
 {
  id:'flyby',kind:'Reconstruction',title:'Apophis flyby',subtitle:'Earth encounter · 13 April 2029',
  detail:'Follow asteroid 99942 along a reconstructed trajectory from JPL Horizons. The geocentric position and velocity samples are 30 minutes apart. Altitude uses Earth’s equatorial radius. The asteroid’s shape and rotation are illustrative and its size is enlarged for visibility.',
  source:'NASA · Apophis',url:'https://science.nasa.gov/solar-system/asteroids/apophis-facts/',
  start:approachStart,peak:approachPeak,end:approachEnd,marks:[[approachPeak,'Closest approach']],
  views:['Trajectory','Chase'],accent:'#8ec9ff'
 },{
  id:'comet',kind:'Reconstruction',title:'Shoemaker–Levy 9',subtitle:'Comet breakup · July 1992',
  detail:'During a close pass by Jupiter, tides pulled the comet into more than 20 pieces. Its fragments struck Jupiter in July 1994. This reconstruction compresses the breakup and the later separation of the fragments. Particle paths and fragment sizes are illustrative.',
  source:'NASA · Shoemaker–Levy 9',url:'https://science.nasa.gov/solar-system/comets/p-shoemaker-levy-9/',
  start:-2*hour,peak:0,end:6*hour,marks:[[0,'Tidal encounter'],[4*hour,'Fragment train']],
  views:['Passage','Fragments'],accent:'#91dfe4'
 },{
  id:'meteors',kind:'Illustration',title:'Geminid meteors',subtitle:'Annual shower · Mid-December',
  detail:'Earth passes through debris from asteroid 3200 Phaethon. Nearly parallel paths appear to radiate from Gemini. Incoming particles travel about 35 km/s. The streak rate is enhanced and the scene is illustrative. It does not predict individual meteors.',
  source:'NASA · Geminids',url:'https://science.nasa.gov/solar-system/meteors-meteorites/geminids/',
  start:-30,peak:0,end:55,marks:[[0,'Shower maximum']],views:['Horizon','Radiant'],accent:'#8ae2cc'
 },{
  id:'collision',kind:'Illustration',title:'Giant impact',subtitle:'Two young rocky planets',
  detail:'A smaller planet hits a molten world at an angle. A shock spreads across its surface as ejecta arc into space. This is an illustration of a giant impact, one mechanism for forming moons. Paths are ballistic approximations and the material response is stylized.',
  source:'NASA · Moon formation',url:'https://science.nasa.gov/moon/formation/',
  start:-2700,peak:0,end:6600,marks:[[0,'First contact'],[1170,'Ejecta curtain'],[5600,'Debris cloud']],
  views:['Encounter','Impact site'],accent:'#ffa174'
 },{
  id:'supernova',kind:'Illustration',title:'Core-collapse supernova',subtitle:'A massive star explodes',
  detail:'A massive star’s core collapses. A shock reaches the surface and ejects the outer layers. Hot filaments expand and cool around a compact remnant. The display compresses the timescale and exaggerates fine structure. No specific star is predicted to explode.',
  source:'NASA · Stellar evolution',url:'https://science.nasa.gov/universe/stars/types/',
  start:-2*day,peak:0,end:9*day,marks:[[0,'Shock breakout'],[4.8*day,'Expanding shell']],
  views:['Remnant','Inner shell'],accent:'#fac386'
 },{
  id:'kilonova',kind:'Illustration',title:'Neutron star merger',subtitle:'Inspiral and kilonova',
  detail:'A pair of neutron stars spirals inward, emitting gravitational waves. After merger, neutron-rich material expands and radioactive decay powers a kilonova. This illustration changes time scale at merger, from fractions of a second to days. Jet and debris scales are exaggerated.',
  source:'NASA · GW170817',url:'https://science.nasa.gov/missions/hubble/nasa-missions-catch-first-light-from-a-gravitational-wave-event/',
  start:-.055,peak:0,end:4*day,marks:[[0,'Merger'],[day,'Kilonova'],[3*day,'Cooling ejecta']],
  views:['Orbital plane','Polar view'],accent:'#beacff'
 },{
  id:'disruption',kind:'Illustration',title:'Tidal disruption',subtitle:'A star passes a massive black hole',
  detail:'A close passage stretches a star into a stream of gas. Some material escapes and some falls back toward the black hole. The winding stream, light bending and eventual disk are schematic. This scene does not calculate relativistic gas dynamics.',
  source:'NASA · Tidal disruption',url:'https://science.nasa.gov/missions/swift/nasas-swift-sees-wandering-mega-black-hole-shredding-star/',
  start:-12*day,peak:0,end:48*day,marks:[[0,'Closest approach'],[12*day,'Returning debris'],[38*day,'Hot disk']],
  views:['Passage','Disk'],accent:'#e9a1d6'
 }
]
export const archive:AstroEvent[]=scenes.map(scene=>({...scene,uid:scene.id,dated:scene.id==='flyby'}))
// In low orbit a limb can cross the entire Sun in a few seconds. Slow
// playback through those contacts without changing the displayed clock.
function pace(event:AstroEvent,value:number,reverse:boolean){
 const a=event.alignment!
 const points=a.second!==undefined&&a.third!==undefined?
  [[0,event.start],[.12,a.start],[.32,a.second],[.68,a.third],[.88,a.end],[1,event.end]]:
  [[0,event.start],[.12,a.start],[.88,a.end],[1,event.end]]
 const i=reverse?1:0,j=1-i
 for(let n=1;n<points.length;n++){
  const p=points[n-1],q=points[n]
  if(q[i]>=value&&q[i]>p[i])return p[j]+(q[j]-p[j])*clamp((value-p[i])/(q[i]-p[i]))
 }
 return points[points.length-1][j]
}
export function progress(event:AstroEvent,time:number){
 if(event.alignment?.local)return pace(event,time,true)
 if(event.id==='kilonova')return time<0?.42*clamp(1-time/event.start):.42+.58*clamp(time/event.end)
 return clamp((time-event.start)/(event.end-event.start))
}
export function eventTime(event:AstroEvent,fraction:number){
 const u=clamp(fraction)
 if(event.alignment?.local)return pace(event,u,false)
 if(event.id==='kilonova')return u<.42?event.start*(1-u/.42):event.end*(u-.42)/.58
 return event.start+(event.end-event.start)*u
}
