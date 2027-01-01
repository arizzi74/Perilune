import {driveName,driveMarks,driveLimits,fieldLock} from '../sim/drive'
import {deepName,deepView,isContact,direction,lyLabel} from '../expedition/deep/model'
import {entryGuide} from '../expedition/deep/encounter'
import {breakUp} from '../expedition/gravity/tide'
import {polarTarget,poles,footprintIds} from '../expedition/optics/polar'
import {onPad} from '../selene/approach'
import {canLandVehicle,isCarrier,carrierName,hasDedicatedDrive,vehicles} from '../sim/vehicles'
import {greatDistance} from './icons'
import {Flight} from '../sim/flight'
import {HULL_LIMIT,HULL_BAR} from '../sim/columns'
import {compactReadings} from '../sim/telemetry'
import {View} from '../view/view'
import {bridgeSight,fieldSpeedReadout} from '../view/cabin-displays'
import {Attitude} from '../sim/ship'
import {isGiant,B,Id,isCompact,isHole,regionOf,systems,exotic,solid,isFrontier,fictionalLink} from '../sim/world'
import {V,clamp,smooth,delta,LIGHT} from '../sim/math'
import {elements} from '../sim/orbit'
import {icon,$,fmt,elapsed,dist,esc} from './icons'
import {layout,thumb} from './layout'
import {jovianIcon,jovianPortrait} from '../odyssey/portrait'
import {Planning} from './planning'
import {Navball} from './navball'
import {approach,drawApproach,podStatus,impactTime} from './docking'
import {PilotDisplay} from './pilot'
import {ocean,secondsToCrest} from '../sim/terrain'
import {blackHoleDisplay,interval,pace,rateLabel,radiusLabel,tide,azimuth} from './horizon'
export const modeNames:Record<Attitude,string>={
 prograde:'Prograde',retrograde:'Retrograde',hold:'Hold attitude',free:'Free rotation',target:'Face target',radial:'Radial out',nadir:'Radial in',normal:'Normal',antinormal:'Anti-normal'
}
function text(id:string,s:string){
 const e=document.getElementById(id)!
 if(e.textContent!==s)e.textContent=s
}
function bar(id:string,progress:number){
 const group=document.getElementById(id)!
 const n=Math.round(progress*26)
 if(group.dataset.value!==String(n)){
  group.querySelectorAll('i').forEach((el,i)=>el.classList.toggle('lit',i<n))
  group.dataset.value=String(n)
 }
 const amount=Math.round(progress*100)+'%'
 if(group.style.getPropertyValue('--progress')!==amount)group.style.setProperty('--progress',amount)
}
const extra=(l:string,val:string)=>'<div class="read"><small>'+l+'</small><span>'+val+'</span></div>'
export function telemetry(f:Flight){
 const deep=f.s.deep
 const field=hasDedicatedDrive(f.s.vehicle)?extra('Drive heat',fmt(100*f.s.driveHeat,0)+'%')+
  (f.s.fieldSpeed?extra('Field speed',fieldSpeedReadout(f.s.fieldSpeed,false).join(' '))+extra('Field distance',dist(f.fieldDistance)):''):''
 if(deep){
  const pos=deepView(f)!.eye,angles=direction(pos),local=entryGuide(deep)
  return '<div class="eyebrow">'+deepName(deep.id)+'</div>'+
   extra('From Sol',lyLabel(pos.length()))+extra('Right ascension',angles.ra.toFixed(3)+'°')+extra('Declination',angles.dec.toFixed(3)+'°')+
   field+extra('Inertial speed',fmt(f.s.u.length(),2)+' m/s')+extra('Drift',dist(Math.hypot(...deep.local)))+
   (isContact(deep.id)?extra('To gate plane',fmt(Math.abs(local.z))+' m')+extra('Guide offset',fmt(local.offset)+' m'):'')+
   extra('Mass',fmt(f.s.mass/1000,1)+' t')+extra('Delta-v',fmt(f.s.deltaV/1000,2)+' km/s')+extra('Exposure',fmt(deep.gain,2)+'×')
 }
 const plunge=f.falling
 if(plunge)return '<div class="eyebrow">'+f.d.b.name+' · Free fall</div>'+
  extra('Radius',radiusLabel(plunge))+extra('Proper time elapsed',interval(plunge.properTime))+
  extra(plunge.crossed?'Past horizon':'To horizon',interval(plunge.toHorizon))+
  extra('To center',interval(plunge.remaining))+extra('Tide across hull',tide(plunge))+
  extra('Observer',plunge.hullLost?'Virtual':'Onboard')+
  (plunge.hullLost?extra('Radial separation',fmt(breakUp(plunge.tideMS2).radial,2)+'×')+extra('Transverse separation',fmt(breakUp(plunge.tideMS2).lateral,3)+'×'):'')
 const {s,d}=f,el=elements(d.b,s.p,s.u)
 const rel=isCompact(d.id)?compactReadings(d):null
 const perturbed=d.r>=.30*d.b.soi&&!rel
 const signed=(n:number,dd=0)=>(n>0?'+':'')+fmt(n,dd)
 const pitch=Math.asin(clamp(s.forward.dot(d.n),-1,1))*180/Math.PI
 const axis=f.e.axes(d.id)
 const lon=Math.atan2(d.n.dot(axis.z),d.n.dot(axis.x))*180/Math.PI
 const lat=Math.asin(d.n.dot(d.b.pole))*180/Math.PI
 return '<div class="eyebrow">'+d.b.name+' frame</div>'+
 extra('Vehicle',s.spec.name)+field+
 (s.vehicle==='aurora'?extra('Drive heat',fmt(100*s.driveHeat,0)+'%'):'')+
 (f.carrier?extra('Carrier',B[f.carrier.primary].name+' orbit')+
   (Number.isFinite(f.carrierPortDistance)?extra('Starboard pod',dist(f.carrierPortDistance))+extra('Relative speed',fmt(f.carrierSpeed,2)+' m/s'):''):'')+
 (exotic(d.id)?extra('System',systems[regionOf(d.id)].name):'')+
 (rel?extra('Radius',fmt(rel.radiusRs,2)+' Rₛ')+
 extra('Clock rate',fmt(rel.clockRatio,6)+' s/s')+
 extra('Tide across hull',fmt(rel.tideMS2,3)+' m/s²'):'')+
 extra('Radial speed',signed(d.vr,1)+' m/s')+
  (isHole(d.id)?extra('Orbit phase',azimuth(f)):'')+
 extra('Horizontal',fmt(d.horizontal,1)+' m/s')+
 (d.b.atmos&&d.alt<d.b.atmos?extra('Airspeed',fmt(d.airspeed,1)+' m/s')+
 (isGiant(d.id)||Math.abs(d.wind)>.05?extra('Zonal wind',fmt(Math.abs(d.wind),1)+' m/s'+(Math.abs(d.wind)<.05?'':d.wind>0?' east':' west')):'')+
 extra('Air temperature',fmt(d.air.temperature,1)+' K')+
 extra('Static pressure',d.air.pressure>=1e5?fmt(d.air.pressure/1e5,2)+' bar':fmt(d.air.pressure/1000,3)+' kPa')+
 (isGiant(d.id)?extra('Hull limit',fmt(HULL_BAR)+' bar'):'')+
 extra('Dynamic pressure',fmt(d.pressure/1000,2)+' kPa')+
 extra('Shield remaining',fmt(100*(1-s.ablation),1)+'%'):'')+
 extra('Pitch',signed(pitch,1)+'°')+
 extra('Rotation',fmt(s.omega.length()*180/Math.PI,1)+' °/s')+
 extra('Load',fmt(s.load,2)+' g')+extra('Peak load',fmt(s.peakG,2)+' g')+
 (s.onGround?'':extra(perturbed?'Two-body Ap':'Apoapsis',Number.isFinite(el.ap)?dist(el.ap):'Escape')+
 extra(perturbed?'Two-body Pe':'Periapsis',dist(el.pe))+
 extra('Inclination',fmt(el.inc*180/Math.PI,2)+'°')+
 extra(perturbed?'Two-body period':'Period',Number.isFinite(el.period)?elapsed(el.period):'Open orbit'))+
 extra('Propellant',fmt(s.prop)+' kg')+
 extra('Remaining Δv',fmt(s.deltaV/1000,3)+' km/s')+
 extra('Latitude',fmt(Math.abs(lat),3)+'° '+(lat<0?'S':'N'))+
 extra('Longitude',fmt(Math.abs(lon),3)+'° '+(lon<0?'W':'E'))
}
export class Hud{
 ball:Navball
 pilot:PilotDisplay
 planning:Planning
 toastTimer=0
 uiTime=-10
 private sampleStart=0
 private sampleFrames=0
 private sampleMode=''
 private graphics(now:number){
  const o=this.view.optics
  const panel=document.getElementById('graphics-stats') as HTMLDetailsElement|null
  const measuring=!!panel?.open&&panel.isConnected&&panel.getClientRects().length!==0&&!this.map
  o.timing=measuring
  if(!measuring){this.sampleStart=0;return}
  const {width,height,status,frames,timing,ms}=o.diagnostics
  text('render-api',status)
  text('render-size',width+' × '+height)
  $('#render-time-row').hidden=!timing
  text('render-time',ms===undefined?'Measuring…':ms.toFixed(1)+' ms')
  const reset=!this.sampleStart||this.sampleMode!==status||this.f.paused
  if(reset||now-this.sampleStart>=750){
   const rate=(frames-this.sampleFrames)*1000/(now-this.sampleStart)
   text('render-fps',this.f.paused?'Paused':reset?'Measuring…':rate.toFixed(1)+' fps')
   this.sampleFrames=frames;this.sampleStart=now;this.sampleMode=status
  }
 }
 lastTarget=''
 map=false
 translationMode=false
 practice?:{title:string,serial:number}
 dockingMode=false
 showTags=true
 showMarker=true
 showData=false
 clean=false
 constructor(public f:Flight,public view:View){
  $('#app').innerHTML=layout()
  this.ball=new Navball($('#ball'))
  this.pilot=new PilotDisplay($('#pilot'))
  this.planning=new Planning(f)
  f.event=n=>this.toast(n.text,n.kind)
  const progress=$('#progress')
  const fill=$('#progress div')
  text('boot-phase','Loading maps and terrain')
  view.maps.onprogress=p=>{
   const percent=Math.round(100*p)
   progress.setAttribute('aria-valuenow',String(percent))
   fill.style.width=Math.max(3,percent)+'%'
   if(p===1)text('boot-phase','Preparing flight controls')
  }
  this.update(true)
 }
 ready(){
  // Keep the splash until the first orbital frame or a selected panel has
  // had a chance to paint. Shader compilation can outlast the CSS fade.
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   const boot=document.getElementById('boot')
   if(!boot)return
   boot.classList.add('done')
   boot.inert=true
   setTimeout(()=>boot.remove(),590)
  }))
 }
 toast(str:string,kind='info'){
  const box=$('#toast')
  box.className=kind;box.hidden=false;box.textContent=str
  clearTimeout(this.toastTimer);this.toastTimer=window.setTimeout(()=>box.hidden=true,kind==='warn'?5400:2850)
 }
 toggle(){
  this.clean=!this.clean
  if(!this.clean&&this.view.rig.iceSky)this.view.rig.change('chase')
  document.body.classList.toggle('clean',this.clean)
 }
 toggleData(){
  this.showData=!this.showData
  $('#data-expanded').hidden=!this.showData
  $('#data-btn').setAttribute('aria-expanded',String(this.showData))
  this.update(true)
 }
 private markers(){
  const {f,view}=this,cam=view.rig.camera
  const w=view.canvas.clientWidth||innerWidth,h=view.canvas.clientHeight||innerHeight
  const project=(a:V)=>a.applyQuaternion(cam.quaternion.clone().invert())
  const rel=f.targetVector().sub(cam.position)
  const p=project(rel.clone().normalize()),factor=h*.5/Math.tan(cam.fov*Math.PI/360)
  const sight=$('#sight')
  this.pilot.canvas.hidden=!(view.rig.first&&this.showMarker&&!f.jump&&!f.s.destroyed)
  if(!this.pilot.canvas.hidden)this.pilot.draw(f,cam)
  const targetSize=2*factor*f.selected.r/Math.max(1,rel.length())
  let visible=!f.gateTarget&&!f.s.deep&&!view.rig.trackingCarrier&&!view.rig.trackingDisk&&this.showTags&&!f.jump&&regionOf(f.target)===regionOf(f.d.id)&&!f.s.destroyed&&f.target!==f.s.primary&&targetSize<Math.min(w,h)*.8
  if(visible){
   const compact=w<=760, landscape=h<=510&&w>h
   const minX=compact?43:73,topHud=landscape?71:compact?170:114
   const minY=Math.min(h*.38,topHud)
   const padBottom=Math.min(h*.39,landscape?123:compact?267:282)
   const left=w*.5-minX,top=h*.5-minY,bottom=h*.5-padBottom
   let dx=p.x*factor/Math.max(.0001,-p.z),dy=-p.y*factor/Math.max(.0001,-p.z)
   const ratio=Math.max(Math.abs(dx)/left,(dy<0?-dy/top:dy/Math.max(1,bottom)))
   let edge=ratio>1||p.z>0
   if(!edge&&f.s.primary!==f.target){
    const toward=rel.clone().normalize(),z=-f.s.p.dot(toward)
    if(z>0&&z<rel.length()&&f.s.p.clone().addScaledVector(toward,z).length()<f.d.base)edge=true
   }
   if(edge){
    const k=1/Math.max(ratio,.00001);dx*=k;dy*=k
    sight.style.setProperty('--arrow',(Math.atan2(dy,dx)+Math.PI/4)+'rad')
   }
   const large=targetSize>60&&!edge
   const diam=edge?24:Math.max(targetSize+16,w<720?31:40)
   const xs=clamp(w*.5+dx,minX,w-minX),ys=clamp(h*.5+dy,Math.min(minY,h*.4),h-padBottom)
   if(large&&ys-diam/2<64)sight.classList.add('cutoff')
   else sight.classList.remove('cutoff')
   const center=Math.abs(xs-w*.5)
   const cockpit=view.rig.first&&!edge
   const nearInstrument=center<(compact?107:138)&&ys+diam/2+45>h-(landscape?134:compact?273:221)
   const above=(nearInstrument||view.rig.mode==='target'||ys+diam/2+49>h-padBottom+12)&&!edge
   const overShip=compact&&large&&center<w*.35&&ys+diam/2>h*.38&&ys+diam/2<h*.63&&view.rig.mode==='chase'
   const crowded=above&&ys-diam/2<(compact?193:142)||overShip
   sight.classList.toggle('edge',edge);sight.classList.toggle('large',large)
   sight.classList.toggle('above',above)
   sight.classList.toggle('quiet',cockpit||crowded||h<420&&edge)

   sight.style.left=xs+'px';sight.style.top=ys+'px';sight.style.setProperty('--diam',diam+'px')
  }
  sight.hidden=!visible
  const aim=$('#nose'),nose=project(f.s.forward)
  aim.hidden=!!f.s.deep&&f.s.control==='hold'&&!f.s.throttle||!this.showMarker||this.view.rig.mode==='target'||!view.rig.first&&(this.f.ap||f.s.onGround)||f.s.destroyed!==''||(!view.rig.first&&!['hold','free','target'].includes(f.s.control)&&!f.s.throttle)||nose.z>-.01
  if(!aim.hidden){
   aim.style.left=(w*.5-nose.x*factor/nose.z)+'px';aim.style.top=(h*.5+nose.y*factor/nose.z)+'px'
  }
 }
 update(force=false){
  const {f}=this,{s,d}=f
  const rig=this.view.rig
  const atmosphere=$('#weather-strip')
  if(atmosphere.hidden===rig.weather){
   atmosphere.hidden=!rig.weather
   document.body.classList.toggle('weather-view',rig.weather)
  }
  const spot=$('#polar-spot'),polar=rig.polar,marker=this.view.sky.polarLight?.marker
  spot.hidden=!(rig.weather&&polar?.focus&&marker)
  if(polar?.focus&&marker&&!spot.hidden){
   spot.style.left=marker.x*100+'%'
   spot.style.top=marker.y*100+'%'
   const label=spot.querySelector('span')!
   if(label.textContent!==B[polar.focus.id].name)label.textContent=B[polar.focus.id].name
   spot.classList.toggle('left',marker.x*innerWidth>innerWidth-130)
  }
  if(rig.weather){
   const id=rig.weatherId,enabled=polarTarget(id)
   $('#polar-tools').hidden=!enabled
   if(enabled){
    const band=$('#polar-band'),side=$('#polar-side'),pick=$('#polar-pick')
    const set=(el:HTMLElement,s:string)=>{const label=el.querySelector('span')!;if(label.textContent!==s)label.textContent=s}
    set(band,polar?'Daylight':poles[id].band+' aurora')
    side.hidden=!polar
    pick.hidden=!polar||id!=='jupiter'
    if(polar){
     set(side,polar.south?'South':'North')
     set(pick,polar.selection<0?'Moons':B[footprintIds[polar.selection]].name)
    }
   }
   text('weather-mode',polar?poles[polar.id].band+' · false color':'Daylight view')
   text('weather-name',B[rig.weatherId].name)
   text('weather-rate',f.paused?'Paused':fmt(Math.max(rig.weatherSpeed,f.actualRate))+'×')
  }else if(!this.map&&!this.clean&&!f.falling)this.markers()
  if(!force&&performance.now()-this.uiTime<60)return
  this.uiTime=performance.now()
  this.graphics(this.uiTime)
  blackHoleDisplay(f,this.showData||this.map)
  const dedicated=hasDedicatedDrive(s.vehicle)
  const selected=dedicated&&(!f.ap||f.guidance?.cruise)?s.fieldLevel:0
  const propulsion=dedicated?driveName(s.vehicle,selected):'Thrust'
  const hold=f.liners.pilot?'Thrust':propulsion==='Alcubierre'?'Bubble':propulsion
  text('power-label',dedicated?hold:'Throttle')
  text('touch-power',hold);text('hold-power',hold)
  text('jump-label','Jump')
  const touch=$('#touch-thrust button'),label=f.liners.pilot?'Hold to fly through the Heighliner':'Hold for '+(dedicated?hold.toLowerCase():'main engine')
  if(touch.getAttribute('aria-label')!==label)touch.setAttribute('aria-label',label)
  const heat=document.getElementById('coil-heat')
  if(heat)text('coil-heat',fmt(100*s.driveHeat,0)+'%')
  const mothership=isCarrier(s.vehicle),pod=this.dockingMode?approach(f):undefined
  const countdown=f.viperLaunchCountdown,ready=s.vehicle==='viper'&&f.canRecoverViper
  $('#carrier-tools').hidden=!!s.deep||!(mothership||f.carrier||dedicated)||this.map||rig.weather||f.ap||this.showData||!!s.destroyed||!!f.falling||!!f.jump||s.onGround||d.alt<d.b.atmos
  const collision=f.carrier&&!$('#carrier-tools').hidden?impactTime(f):undefined
  if(!$('#carrier-tools').hidden){
   const label=dedicated?(selected&&fieldLock(s)?'Field locked · Drives':propulsion+(selected?' · '+driveMarks[selected]:' · Drives')):
    countdown!==undefined?(countdown>0?'Launch · T−'+countdown.toFixed(1)+' s':'Catapult · '+fmt(f.carrierSpeed,0)+' m/s'):
    ready?'Ready to recover':f.viperReturning?'Recovering · '+dist(f.viperRecoveryDistance):
    collision!==undefined?'Hull risk · '+fmt(collision,1)+' s':pod?podStatus(pod):
    mothership?'Flight pod':Number.isFinite(f.carrierPortDistance)?'Pod · '+dist(f.carrierPortDistance):carrierName(f.carrier!.vehicle)
   text('carrier-label',label)
  }
  $('#carrier-tools').classList.toggle('field-active',!!s.fieldSpeed)
  $('#carrier-tools').classList.toggle('can-board',(ready||!!pod?.ready)&&collision===undefined)
  $('#carrier-tools').classList.toggle('hull-warning',collision!==undefined)
  $('#clock-link').hidden=!isFrontier(d.id)||this.map||rig.weather||f.ap||this.showData||!!s.destroyed||f.paused||s.onGround||d.alt<d.b.atmos
  if(!this.map&&!this.clean&&!f.falling){
   if(pod)drawApproach(this.ball.ctx,pod)
   else this.ball.draw(f)
  }
  text('location-name',f.jump?'Jump in progress':s.deep?deepName(s.deep.id):f.interstellar?'Interstellar space':d.id==='sun'?'Solar orbit':f.guidance?.selene?'Selene · Pad 10B':f.seleneLander&&onPad(s,f.e)?'Selene Terminal':f.port?.lift?f.port.lift.bottom?'Ix · Vernii':'Ix · Lift':s.onGround?d.b.name+' surface':f.port?d.b.name+' approach':d.b.atmos>0&&d.alt<d.b.atmos?d.b.name+' entry':d.b.name+' orbit')
  text('elapsed',elapsed(f.elapsed))
  const rate=f.paused?f.lap?.rate??f.rate:f.actualRate
  text('rate',f.jump?'Jump':f.falling?pace(f.playback):rateLabel(rate,innerWidth))
  const pause=$('#pause')
  if(pause.dataset.status!==String(f.paused)){
   pause.dataset.status=String(f.paused)
   pause.innerHTML=icon(f.paused?'Play':'Pause',16)
   pause.title=f.paused?'Resume (P)':'Pause (P)';pause.setAttribute('aria-label',f.paused?'Resume':'Pause')
   document.body.classList.toggle('paused',f.paused)
  }
  if(f.falling){
   text('location-name',d.b.name+(f.tesseract?'':' · Free fall'))
   $('#flight-program').hidden=true
   return
  }
  const low=solid(d.id)&&d.height<15000
  const air=d.b.atmos>0&&d.alt<d.b.atmos&&!f.jump
  const alt=low?Math.max(0,d.height):d.alt
  const speed=s.fieldSpeed||(pod?pod.speed:low?d.rel.length():air?d.airspeed:d.speed)
  const fast=speed>1e6
  text('speed-label',s.fieldSpeed?'Field speed':pod?'Relative speed':s.deep||f.interstellar?'Drift speed':d.id==='sun'?'Solar speed':low?'Surface speed':air?'Airspeed':'Orbital speed')
  const below=isGiant(d.id)&&alt<0
  // In the void, a range in millions of light-years can appear frozen.
  // Show the actual length of this high-speed run. Keep local altitudes
  // on approach and restore the usual ranges as soon as power is cut.
  const odometer=s.fieldSpeed>0&&selected>4&&(d.id==='sun'||f.interstellar)&&!pod
  const deckSight=!odometer&&rig.first&&s.deep&&(s.vehicle==='aurora'||s.vehicle==='lyra'||s.vehicle==='asterion'||s.vehicle==='enterprise')?bridgeSight(f):undefined
  const dataButton=$('#data-btn')
  if(dataButton.hasAttribute('aria-describedby')!==!!deckSight){
   if(deckSight)dataButton.setAttribute('aria-describedby','alt-label alt alt-unit')
   else dataButton.removeAttribute('aria-describedby')
  }
  text('alt-label',odometer?'Field distance':deckSight?deckSight.name+' range'+(deckSight.aft?' · Aft':''):pod?'Pod range':s.deep&&isContact(s.deep.id)?'Choir range':f.interstellar?'From '+d.b.name:d.id==='sun'?'Distance from Sun':below?'Below 1 bar':isGiant(d.id)?'Above 1 bar':low?'Radar altitude':isHole(d.id)?'Above horizon':'Altitude')
  const [speedValue,speedUnit]=s.fieldSpeed?fieldSpeedReadout(s.fieldSpeed):fast?[fmt(speed/LIGHT,4),'c']:
   speed>=1000?[fmt(speed/1000,speed>=1e5?1:2),'km/s']:[fmt(speed,pod&&speed<10?2:1),'m/s']
  text('speed',speedValue)
  text('speed-unit',speedUnit)
  const value=odometer?f.fieldDistance:pod?pod.range:s.deep&&isContact(s.deep.id)?Math.hypot(...s.deep.local):d.id==='sun'?d.r:below?-alt:alt
  const [reading,unit]=deckSight?.range.split(' ')??(Math.abs(value)>=9.46e14?greatDistance(value):Math.abs(value)>1e10?[fmt(value/149597870700,2),'AU']:Math.abs(value)>=1e3?[fmt(value/1000,Math.abs(value)<1e6?1:0),'km']:[fmt(value,1),'m'])
  text('alt',reading)
  text('alt-unit',unit)
  const power=f.ap?s.burn:s.throttle
  const heatLimited=(s.vehicle==='aurora'&&s.driveHeat>.65||s.fieldSpeed>0&&s.driveHeat>.72)&&s.throttle-s.burn>.02&&!f.ap
  const limited=s.fieldSpeed>0&&s.fieldSpeed<driveLimits[selected]*s.throttle*.98
  const powerText=$('#power-text')
  text('power-text',heatLimited?fmt(power*100)+'% · HOT':fmt(power*100)+'%'+(limited?' · LIM':''))
  powerText.classList.toggle('hot',heatLimited)
  text('fuel-text',fmt(s.prop/s.spec.propellant*100)+'%')
  bar('throttle-bar',power);bar('fuel-bar',s.prop/s.spec.propellant)
  const throttle=$<HTMLInputElement>('#throttle')
  if(!throttle.matches(':active'))throttle.value=String(Math.round(power*100))
  text('attitude-mode',pod?'Docking':s.onGround?'Landed':f.ap?'Autopilot':modeNames[s.control])
  const ball=$('.nav-globe')
  if(ball.dataset.action!==(pod?'craft':'attitude')){
   ball.dataset.action=$('#attitude').dataset.action=pod?'craft':'attitude'
   ball.setAttribute('aria-label',pod?'Docking display and flight pod controls':'Attitude control')
  }
  $('#instrument [data-action="gear"]').hidden=!!s.descent||!canLandVehicle(s.vehicle,!!d.b.atmos)
  $('#pod-key').hidden=!mothership
  $('#instrument [data-action="shield"]').hidden=s.vehicle!=='pl01'
  $('#vehicle-key').hidden=s.vehicle==='pl01'
  $('[data-action="gear"]').classList.toggle('lit',s.gearDown)
  $('[data-action="shield"]').classList.toggle('lit',s.shieldOpen)
  $('[data-action="stabilize"]').classList.toggle('lit',s.control!=='free')
  const gate=f.gateTarget,localGate=gate===d.id
  const portrait=f.target==='jupiter'?jovianPortrait(f):undefined
  const targetKey=f.target+(gate?localGate?'/local':'/gate':'')+(portrait?'/'+portrait.frame:'')
  if(this.lastTarget!==targetKey){
   this.lastTarget=targetKey
   const image=$<HTMLImageElement>('#target-img')
   image.style.background=portrait?.phase==='swarm'?'url("'+thumb(f.target)+'") center / contain no-repeat content-box':''
   image.src=portrait?jovianIcon(portrait.frame):thumb(f.target)
   const label=localGate?'Heighliner':B[f.target].name
   text('target-kind',gate&&!localGate?'Heighliner':'Target')
   text('target-name',label);$('#target').classList.toggle('long-name',label.length>=10);text('sight-name',f.targetName)
   $('#target').classList.toggle('gate-target',!!gate)
   $('#target').title=f.targetName
  }
  const range=localGate||f.guidance?.cruise||f.interstellar?dist(f.distance):f.target===d.id?'Local':fictionalLink(f.target,d.id)?'System jump':dist(f.distance)
  text('sight-dist',range);text('distance',range)
  if(this.practice&&(!f.paused||f.startCount!==this.practice.serial||!f.ap))this.practice=undefined
  const final=f.guidance?.selene
  const compactLanding=final?.onFinal&&final.remaining<=9.3&&rig.mode==='chase'&&innerWidth<=760&&innerWidth<innerHeight&&!f.paused
  const show=$('#flight-program')
  show.hidden=!f.ap&&!f.paused&&!s.onGround&&!s.destroyed
  if(!show.hidden){
   const g=f.guidance,j=f.jump,visit=g?.handover,warp=g?.cruise,passage=f.liners.pilot
   const warpText=warp?.engaged?(warp.range<30000?'Matching orbit':'Warp · '+dist(warp.range))+' · '+fmt(s.driveHeat*100,0)+'% heat':warp?.status
   const onMiller=s.onGround&&d.id==='miller'&&!g&&!s.destroyed&&!f.paused
   const wave=onMiller?elapsed(Math.ceil(secondsToCrest(d.n,d.base,f.e.axes('miller'),f.time))).slice(3):''
   text('program-info',compactLanding?'Autopilot · '+(d.vr<0?'↓ ':'↑ ')+fmt(Math.abs(d.vr),1)+' m/s':this.practice?'Flight school · Paused':onMiller?'Miller · Splashdown':f.paused?'Time stopped':s.onGround&&!g?(d.water?'Splashdown':'Touchdown'):j?.deep?'Warp '+(j.factor??5)+' · '+deepName(j.deep.id):s.deep?.approach?'Autopilot · Choir':visit?'Transfer · '+vehicles[visit.to].name:passage?'Heighliner · '+B[passage.to].name:g?.tender?'Orbital service · '+d.b.name:g?'Autopilot · '+(j?.openSpace&&j.frame==='sun'?'Open space':B[f.pending?.target||g.target].name+(g.rendezvous&&!f.pending?' Heighliner':'')):'Flight')
   text('program-stage',this.practice?this.practice.title:onMiller?'Next crest in '+wave:s.destroyed|| (f.paused?'Simulation paused':s.onGround&&!g?(f.result||'Landed on '+d.b.name):j?j.stage:visit?visit.phase+' · '+fmt(visit.range,0)+' m':warpText?warpText:passage?passage.stage+' · '+fmt(passage.speed,0)+' m/s':g?.rendezvous?.leg==='close'?g.label+' · '+dist(Math.max(0,g.rendezvous.range-12000))+' · '+fmt(g.rendezvous.speed,1)+' m/s':s.deep?.approach?(s.burn>.01?'Accelerating through the gate':'Coasting through the gate'):g?.label||''))
   $('#ice-look').hidden=d.id!=='mann'||!s.onGround||!!g||!!s.destroyed
   $('#entry-record').hidden=!f.record.count||!s.onGround&&!!f.ap
   $('#practice-start').hidden=!this.practice
   $('#stop-ap').hidden=!f.ap||!!this.practice
   const progress=j?j.age/j.duration:(visit??g?.tender??warp??passage)?.progress
   $('#flight-program .guide-bar').hidden=progress==null
   $('#flight-program .guide-bar div').style.width=progress==null?'':(clamp(progress)*100).toFixed(2)+'%'
  }
  text('route-label',f.ap?'Disengage':s.onGround?(d.id==='earth'?'Free roam':'Launch'):'Autopilot')
  $('#course-buttons [data-action="route"]').classList.toggle('warning',f.ap)
  const warp=$<HTMLButtonElement>('[data-action="warp"]')
  warp.disabled=!!f.jump||s.onGround&&(d.id==='earth'||f.target===d.id)||s.destroyed!==''
  if(this.showData)$('#data-expanded').innerHTML=telemetry(f)
  // A deployed Viper skid is a capture aid. In formation report speed
  // relative to the cradle rather than speed over the planet below.
  const panel=$('#approach')
  const recovery=s.vehicle==='viper'&&(s.gearDown||f.viperReturning)?pod??approach(f):undefined
  if(recovery){
   panel.hidden=this.showData
   panel.classList.remove('under-chute')
   panel.innerHTML='<div class="eyebrow">Recovery radar</div>'+
    extra('Pod range',dist(recovery.range))+extra('Rel. speed',fmt(recovery.speed,recovery.speed<10?2:1)+' m/s')+
    extra('Skids',s.gear>.99?'Down':s.gearDown?'Extending':'Up')
   return
  }
  const landing=!s.onGround&&solid(d.id)&&(d.height<12000||s.gearDown&&s.vehicle!=='viper'||f.guidance?.mode==='land'&&!d.b.atmos&&!f.jump)
  panel.hidden=!!compactLanding||this.showData||!((air||landing)&&!f.jump&&!s.onGround&&!s.destroyed)
  if(!panel.hidden){
   panel.classList.toggle('under-chute',s.chuteStage>0)
   const flux=s.heat>1e6?fmt(s.heat/1e6,2)+' MW/m²':fmt(s.heat/1000,1)+' kW/m²'
   const detailed=innerWidth>760&&innerHeight>=(matchMedia('(pointer:coarse)').matches?735:710)
   const sounding=air&&isGiant(d.id)&&d.air.pressure>1.5e4&&d.mach<1&&s.heat<500
   const load=clamp(d.air.pressure/HULL_LIMIT)
   const pressure=d.air.pressure>1e4?fmt(d.air.pressure/1e5,2)+' bar':fmt(d.air.pressure,1)+' Pa'
   panel.innerHTML='<div class="eyebrow">'+(air?d.air.layer:'Landing radar')+'</div>'+
    extra('Vertical',fmt(d.vr,1)+' m/s')+
    (sounding?extra('Wind',fmt(Math.abs(d.wind))+' m/s '+(d.wind<0?'W':'E'))+
     extra('Air',fmt(d.air.temperature)+' K')+
     (detailed?extra('Mach',fmt(d.mach,2))+extra('Skin',fmt(s.skin)+' K'):'')+
     extra('Load',fmt(s.load,1)+' g')+extra('Pressure',pressure)+extra('Limit',fmt(HULL_BAR)+' bar')+
     '<div class="hull-gauge" role="meter" aria-label="Hull pressure" aria-valuemin="0" aria-valuemax="'+HULL_BAR+'" aria-valuenow="'+(load*HULL_BAR).toFixed(2)+'" aria-valuetext="'+pressure+'"><span style="width:'+(load*100).toFixed(2)+'%"></span></div>':
     air?extra('Mach',fmt(d.mach,1))+extra('Pressure',pressure)+
    (detailed?extra('Air',fmt(d.air.temperature)+' K')+extra('Dynamic',fmt(d.pressure/1e3,1)+' kPa'):'')+
    extra('Heat flux',flux)+extra(s.vehicle==='starship'?'Tiles':'Shield',fmt(s.skin)+' K')+extra('Load',fmt(s.load,1)+' g'):
    extra('Horizontal',fmt(d.horizontal,1)+' m/s')+extra('Ground',dist(Math.max(0,d.height)))+extra('Gear',s.descent?'Staged':s.gearDown?'Down':'Up'))
  }
 }
}
