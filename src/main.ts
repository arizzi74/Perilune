import {keepScreenAwake} from './screen-wake'
import {deepFromQuery} from './expedition/deep/model'
import {startDeep} from './expedition/deep/flight'
import {availableDestination} from './sim/catalog'
import {isScenicPass} from './expedition/optics/routes'
import {polarTarget,footprintIds} from './expedition/optics/polar'
import {vistas} from './expedition/galaxy/vistas'
import {sortieFor} from './selene/flights'
import {odysseyFor} from './odyssey/catalog'
import {journeyFor} from './expedition/journey'
import './ui/style.css'
import './ui/panels.css'
import './ui/map.css'
import './ui/horizon.css'
import './ui/frontier.css'
import './ui/fleet.css'
import './expedition/expedition.css'
import {startingVehicle,capsuleSelected} from './ui/fleet'
import {Controls} from './ui/controls'
import {Hud} from './ui/hud'
import {stagePort,stageVernii} from './imperium/approach'
import {districtFor} from './imperium/districts'
import {isLocalLight} from './imperium/sun'
import {isImperial} from './imperium/orbits'
import {isDuneVehicle} from './sim/vehicles'
import {Flight,startingScenario} from './sim/flight'
import {isPort} from './sim/heighliner'
import {driveLimits,fieldLock,validDrive} from './sim/drive'
import {CompatibilityDisplayError,View} from './view/view'
import {initialDevice,initialOptics} from './webgpu/device'
import {placeSite} from './expedition/sites'
import {configure} from './expedition/survival'
import {practiceAt,practiceStages,practiceStart,rehearse} from './expedition/burn/practice'

const canvas=document.querySelector<HTMLCanvasElement>('#space')!
function displayFailure(title:string,details:string,retry?:()=>void){
 document.querySelector('#display-error')?.remove()
 const dialog=document.createElement('dialog')
 dialog.id='display-error'
 dialog.setAttribute('role','alertdialog')
 dialog.setAttribute('aria-labelledby','display-title')
 dialog.setAttribute('aria-describedby','display-reason')
 dialog.addEventListener('cancel',e=>e.preventDefault())
 const base=import.meta.env.BASE_URL
 // A pilot may be holding Space for thrust. Focus descriptive text so
 // releasing or repeating that key cannot trigger a destructive reload.
 dialog.innerHTML='<img src="'+base+'mark.svg" alt=""><h1 id="display-title" tabindex="-1" autofocus></h1><p id="display-reason"></p><button>Reload flight</button>'+
  '<nav><a href="'+base+'tour.html">Watch the film</a><a href="'+base+'pilot-guide.pdf">Pilot guide</a></nav>'
 dialog.querySelector('h1')!.textContent=title
 dialog.querySelector('p')!.textContent=details
 const button=dialog.querySelector('button')!
 if(retry){
  button.textContent='Retry display'
  button.addEventListener('click',()=>{dialog.close();dialog.remove();retry()})
  const reload=document.createElement('a')
  reload.href=location.href
  reload.textContent='Reload flight'
  reload.addEventListener('click',event=>{event.preventDefault();location.reload()})
  dialog.querySelector('nav')!.prepend(reload)
 }else button.addEventListener('click',()=>location.reload())
 document.body.append(dialog)
 dialog.showModal()
 dialog.querySelector('h1')!.focus({preventScroll:true})
}
// Keep global flight and voice shortcuts out of a display failure notice.
window.addEventListener('keydown',e=>{
 const alert=document.querySelector('#display-error[open]')
 if(!alert)return
 e.stopImmediatePropagation()
 if((e.code==='Space'||e.code==='Enter')&&(e.repeat||!(e.target instanceof Element&&e.target.closest('button,a'))))e.preventDefault()
},true)
async function initialize(){
 keepScreenAwake()
 const query=new URLSearchParams(location.search)
 const phase=query.get('practice')
 const practice=practiceAt(phase)?phase:undefined
 const params=practice?new URLSearchParams():query
 const seed=practice?practiceStart(practice):undefined
 const deep=deepFromQuery(params)
 const selectedVehicle=seed?.vehicle??(deep&&!params.has('vehicle')?'aurora':startingVehicle(location.search))
 const flight=new Flight(seed?.scenario??startingScenario(location.search),selectedVehicle)
 if(!seed&&!deep&&selectedVehicle==='pl01')flight.seleneLander=capsuleSelected(location.search)
 if(deep)startDeep(flight,deep)
 const dune=params.get('imperium')
 if(!deep&&isImperial(dune)&&!params.has('heighliner')){
  const light=params.get('light')
  const district=districtFor(dune,params.get('district')).id
  const vernii=params.get('vernii')
  if(dune==='ix'&&(vernii==='1'||vernii==='city')){
   stageVernii(flight,isDuneVehicle(selectedVehicle)?selectedVehicle:undefined,vernii==='city',isLocalLight(light)?light:'day')
  }else if(params.get('descent')==='1')stagePort(flight,dune,isDuneVehicle(selectedVehicle)?selectedVehicle:undefined,isLocalLight(light)?light:'day',district)
  else{
   flight.reset(dune,params.has('vehicle')?selectedVehicle:'ornithopter')
   flight.arrakisSite=district
  }
 }
 // A flight link can select the top range, but can never engage it.
 // Practice scenarios use their own settings and locked drives stay off.
 const topRange=driveLimits.length-1
 if(params.get('drive')==='max'&&validDrive(flight.s.vehicle,topRange)&&!fieldLock(flight.s))flight.setDrive(topRange)
 let view:View
 const optics=initialOptics()
 try{view=new View(canvas,optics,await initialDevice(optics))}
 catch{
  displayFailure('WebGL 2 is unavailable','Enable hardware acceleration or open this page in a current browser with WebGL 2 support.')
  return
 }
 const hud=new Hud(flight,view)
 const controls=new Controls(hud)
 if(import.meta.env.DEV)Object.assign(window,{flight,view,hud,controls})
 let lost=false,resumeInit:(()=>void)|undefined
 function pauseDisplay(){
  lost=true
  controls.spacetime.close()
  controls.imperium.close()
  controls.release()
  controls.events.interrupt()
  controls.exp.beyond.close()
  controls.galaxy.interrupt()
  flight.paused=true;controls.computer.cancel();controls.sound.fadeCabin()
  void controls.sound.ctx?.suspend().catch(()=>{})
 }
 canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault()
  pauseDisplay()
  displayFailure('Display interrupted','Flight is paused while the browser restores the 3D display. Reloading will start a new flight.')
  view.interruptDisplay()
 })
 canvas.addEventListener('webglcontextrestored',()=>{
  try{view.restoreDisplay()}
  catch{
   displayFailure('The display could not restart','Flight remains paused. Close other graphics apps to free some memory and reload to try again.')
   return
  }
  lost=false
  const notice=document.querySelector<HTMLDialogElement>('#display-error')
  notice?.close();notice?.remove()
  if(!document.hidden)void controls.sound.ctx?.resume().catch(()=>{})
  hud.update(true)
  hud.toast('Display restored in Performance mode. Resume when ready.')
  resumeInit?.();resumeInit=undefined
 })
 await view.init()
 // A slow texture request can finish during a loss. Wait for the restored
 // display before opening a deep-linked panel over the recovery message.
 if(lost)await new Promise<void>(resolve=>{resumeInit=resolve})
 let practiceReady=false
 if(practice){
  // The planet maps include the water mask. They have to be ready before
  // propagating the approach so the altimeter can distinguish land and sea.
  const label=document.getElementById('boot-phase')
  if(label)label.textContent='Preparing flight school · '+practiceStages[practice]
  const notify=flight.event
  flight.event=undefined
  try{
   practiceReady=await rehearse(flight,practice,()=>new Promise(resolve=>window.setTimeout(resolve,0)))
  }catch{practiceReady=false}
  finally{flight.event=notify}
  if(lost)await new Promise<void>(resolve=>{resumeInit=resolve})
  if(practiceReady){
   hud.practice={title:practiceStages[practice],serial:flight.startCount}
  }else flight.reset('earth',selectedVehicle)
  hud.update(true)
 }
 const site=params.get('site'),plan=params.get('plan')
 const gate=params.get('gate'),destination=params.get('exit')
 const chapter=params.get('journey')??''
 const journey=!site&&!deep&&!dune&&!params.has('heighliner')&&(sortieFor(chapter)??odysseyFor(chapter)??journeyFor(chapter))
 if(journey)controls.action('journey/'+journey.id)
 const missingSite=site&&!placeSite(flight,site,selectedVehicle)
 if(params.get('survival')==='1')configure(flight.s,true)
 // Settle the initial vehicle change before selecting the bridge. This
 // keeps a linked cockpit shot intact through the first GPU warm-up.
 if((deep||flight.port||flight.odyssey?.chapter==='jupiter')&&params.get('camera')==='cockpit'){
  view.rig.update(flight,0)
  view.rig.change('cockpit')
  view.rig.pitch=flight.odyssey?0:.12
 }
 if(flight.port&&params.get('camera')==='horizon'){
  view.rig.update(flight,0);flight.port.panorama=true;view.rig.change('orbit')
 }
 if(flight.port&&params.get('camera')==='flyby'){
  view.rig.update(flight,0)
  view.rig.change('orbit')
  view.rig.trackingApproach=true
 }
 if(flight.port&&params.get('autoland')==='1')flight.port.guide()
 const startLiner=isPort(params.get('heighliner'))
 if(startLiner)controls.heighliner.start(params)
 controls.imperium.update(true)
 if(flight.s.onGround&&(flight.d.id==='moon'||flight.d.id==='europa'))await view.ground.preload()
 await view.optics.warm(()=>view.draw(flight,0))
 hud.ready()
 if(practice&&!practiceReady)hud.toast('This lesson could not start. Returned to Earth orbit.','warn')
 else if(missingSite)hud.toast('This landing site is unavailable. Using the selected starting flight.')
 else if(!journey&&!isImperial(dune)&&flight.s.vehicle!==selectedVehicle)hud.toast('This starting flight uses the PL-01.')
 const launch=params.get('launch')
 if(journey)hud.update(true)
 else if(params.has('heighliner')){if(!startLiner)controls.heighliner.start(params)}
 else if(isPort(gate))controls.panels.show('route',gate,{id:gate,to:isPort(destination)?destination:undefined})
 else if(dune==='all'||dune===''||params.get('atlas')==='imperium')controls.imperium.open(params.get('world')||undefined)
 else if(params.has('spacetime'))controls.spacetime.open(params.get('spacetime')||'all',params)
 else if(params.has('beyond')||params.get('deep')==='map'||params.get('deep')==='atlas')controls.action('beyond/'+(params.get('beyond')||(params.get('deep')==='map'?'map':'')))
 else if(launch!==null)controls.exp.launch.open(params.get('window')||launch,params.get('step')||'')
 else if(params.get('hangar')==='1'){
  controls.panels.show('hangar')
  if(flight.s.vehicle!==selectedVehicle)controls.panels.pickVehicle(selectedVehicle)
 }else if(params.get('eva')==='1')controls.action('eva')
 else if(params.get('eva')==='suit')controls.action('spacewalk')
 else if(params.has('continue')&&controls.panels.book.stops.length)controls.action('continue/0')
 else if(params.has('roam')||params.has('continue'))controls.action('roam')
 else if(plan&&availableDestination(plan)){
  const propulsion=params.get('propulsion')||''
  const arrival=params.get('arrival')
  controls.action('plot/'+plan+'/'+(arrival==='entry'||arrival==='land'?arrival:'orbit')+'/'+propulsion)
  if(propulsion==='heighliner'&&params.get('refuel')==='1')controls.action('fuel-stop')
 }
 else if(params.get('weather')==='1'&&flight.s.primary==='jupiter'){
  controls.action('weather/jupiter')
  if(view.rig.weather){
   view.rig.weatherSpeed=43200
   hud.update(true)
  }
 }
 else if(vistas.some(v=>v.id===params.get('vista')))controls.action('vista/'+params.get('vista'))
 else if(params.has('galaxy'))controls.action('galaxy/'+(params.get('galaxy')||'all'))
 else if(['iss','gateway','wheel'].includes(params.get('station')||''))controls.action('station-start/'+params.get('station'))
 else if(isScenicPass(params.get('pass')||''))controls.action('earth-pass/'+params.get('pass'))
 else if(polarTarget(params.get('aurora')||'')){
  controls.action('giant-aurora/'+params.get('aurora'))
  const polar=view.rig.polar
  if(polar){
   polar.south=params.get('pole')==='south'
   if(polar.id==='jupiter')polar.selection=footprintIds.findIndex(m=>m===params.get('moon'))
  }
 }
 else if(params.has('burn'))controls.action('burn/'+(params.get('burn')||''))
 else if(params.get('trace')==='1'){
  controls.action('map')
  controls.map.coast.set(true)
 }
 else if(params.has('assist'))controls.action('assist/'+(params.get('assist')||''))
 else if(params.has('gravity'))controls.action('gravity/'+(params.get('gravity')||''))
 else if(params.has('downlink'))controls.action('downlink/'+(params.get('downlink')||''))
 else if(params.get('sortie')==='1')controls.action('lunar-start')
 else if(params.get('rings')==='1')controls.action('ring-pass')
 else if(params.has('events'))controls.action('events/'+(params.get('events')||'all'))
 else if(params.has('studio'))controls.action('studio')
 else if(params.has('spectrum'))controls.action('spectra/'+(params.get('spectrum')||''))
 else if(params.has('mission'))controls.action('mission/'+(params.get('mission')||''))
 else if(params.has('expedition'))controls.action('expedition/'+(params.get('expedition')||'home'))
 let start=performance.now(),lastDraw=0
 let cameraKey='',settle=0
 function animate(t:number){
  try{updateFlight(t)}
  catch(error){
   if(!(error instanceof CompatibilityDisplayError))throw error
   // A GPU-only browser can reach this path after flying for some time.
   // Retain the flight and let the pilot retry after freeing GPU resources.
   pauseDisplay()
   displayFailure('Display interrupted','Flight is paused. WebGL 2 could not open this view. Close other graphics apps or wait for WebGPU, then retry.',()=>{
    lost=false;start=performance.now();cameraKey=''
    if(!document.hidden)void controls.sound.ctx?.resume().catch(()=>{})
    hud.update(true)
   })
  }
  requestAnimationFrame(animate)
 }
 function updateFlight(t:number){
  const dt=Math.max(.001,Math.min(.5,(t-start)/1000))
  start=t
  if(!document.hidden&&!lost&&!controls.computer.access.shown){
   if(controls.imperium.shown){cameraKey='';return}
   if(controls.spacetime.shown){
    try{controls.spacetime.frame(dt)}
    catch(error){
     if(error instanceof CompatibilityDisplayError)throw error
     if(import.meta.env.DEV)console.warn('Spacetime display interrupted',error)
     controls.spacetime.close()
     flight.paused=true
     hud.update(true)
     hud.toast('Could not draw this journey. Flight paused.','warn')
    }
    cameraKey=''
    return
   }
   controls.exp.tick(dt)
   if(controls.galaxy.shown||controls.events.shown||controls.exp.exclusive||controls.eva.active){
    if(controls.eva.active)controls.eva.frame(dt)
    else if(controls.events.shown)controls.events.frame(dt)
    cameraKey=''
    return
   }
   controls.galaxy.tick()
   if(view.hangar.open){
    view.inspect(t)
    controls.sound.previewEngine(view.hangar.vehicle,view.hangar.power,controls.computer.active,view.hangar.fieldPower)
    cameraKey=''
    return
   }
   controls.frame(dt)
   if(!hud.map){
    const rig=view.rig
    const key=[flight.s.vehicle,rig.trackingCarrier,rig.mode,rig.linerAngle,rig.linerExterior,rig.weatherId,rig.polar?.south,rig.polar?.selection,rig.iceSky,rig.pitch,rig.yaw,rig.zoom,rig.odysseyDetail,
     flight.tesseract?.angle,flight.tesseract?.travel,hud.clean,flight.target,flight.gateTarget,view.quality,view.sky.stellar.motion,canvas.width,canvas.height].join()
    if(!flight.paused||key!==cameraKey||controls.exp.equipment.gyro.enabled)settle=t+1000
    cameraKey=key
    if(!flight.paused||t<settle||t-lastDraw>600){
     if(!flight.paused)view.adapt(dt)
     view.draw(flight,dt)
     lastDraw=t
    }
   }
   hud.update()
  }
 }
 document.addEventListener('visibilitychange',()=>start=performance.now())
 requestAnimationFrame(animate)
}
initialize().catch(()=>{
 displayFailure('Unable to initialize flight','Check the connection and reload to try again.')
})
