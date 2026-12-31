import type {Controls} from './controls'
import {icon,esc,fmt,$,type Icon} from './icons'
import {imperiumWorlds,type ImperiumWorld,type ImperiumId} from '../imperium/worlds'
import {isImperial,worldOf,imperialOrbits,imperialHosts} from '../imperium/orbits'
import {stalk} from '../imperium/worm-path'
import {stormWind} from '../imperium/storm'
import {stagePort,stageVernii,leavePort,defaultDuneShip,canEngageLocal,engageLocal} from '../imperium/approach'
import {shaftDepth} from '../imperium/lift'
import {districts,districtFor,type DistrictId} from '../imperium/districts'
import {searchedDistrict} from '../imperium/places'
import {isLocalLight,lighting,type LocalLight} from '../imperium/sun'
import {collectionLabel,collectionTypes,findWorlds,landingPortraits,type LibraryFilter} from '../imperium/search'
import {duneVehicles,isDuneVehicle,vehicles,type DuneVehicle} from '../sim/vehicles'
import {isPort} from '../sim/heighliner'
import {shortVehicle} from './fleet'
import {ImperialArtifacts} from './imperial-artifacts'
import './imperium.css'
import './imperial-helm.css'

const root=import.meta.env.BASE_URL
const ships=(key?:string):key is DuneVehicle=>duneVehicles.some(id=>id===key)
const thumb=(w:ImperiumWorld)=>root+'thumbs/'+w.id+'.webp'
const title=(w:ImperiumWorld)=>esc(w.name)
const distance=(n:number)=>n>=1000?fmt(n/1000,2)+' km':fmt(n,n>99?0:1)+' m'
const glyph=(name:Icon,n=18)=>icon(name,n)
const label=(id:string,v:string)=>{
 const el=$(id)
 if(el.textContent!==v)el.textContent=v
}
const duneMark='<svg class="icon" aria-hidden="true" viewBox="0 0 32 32" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><circle cx="16" cy="13" r="9.7" opacity=".8"/><path d="M1 24Q7 24 11 18L15 12Q19 22 31 24M2 28H30M10 24Q15 20 15 13M21 19L24 15L31 24"/></svg>'

export class ImperiumControl{
 private selected:ImperiumId='arrakis'
 private vehicle:DuneVehicle='ornithopter'
 private light:LocalLight='day'
 private district:DistrictId='shield'
 private freight=false
 private filter:LibraryFilter='all'
 private choices:readonly ImperiumWorld[]=imperiumWorlds
 private display=document.createElement('dialog')
 private panel=document.createElement('section')
 private here=document.createElement('button')
 private savedPause=false
 private focus?:HTMLElement
 private lastPort?:Controls['f']['port']
 private lastUpdate=0
 private key=''
 private _art?:ImperialArtifacts
 get artifacts(){return this._art??=new ImperialArtifacts()}
 get shown(){return this.display.open||!!this._art?.visible}
 private get local(){
  const {s}=this.c.f
  return !s.deep&&isImperial(s.primary)?s.primary:undefined
 }
 constructor(private c:Controls){
  const here=this.here
  here.id='imperium-here';here.hidden=true
  here.innerHTML=glyph('ArrowDownToLine',16)+'<span></span>'
  const p=this.panel
  p.id='imperium-port';p.hidden=true;p.setAttribute('aria-label','Local approach controls')
  p.innerHTML='<div class="imp-instruments">'+
   '<button data-action="imperium" id="imp-local" aria-label="Worlds of Dune">'+duneMark+'<strong></strong>'+glyph('ChevronDown',14)+'</button>'+
   '<div><small id="imp-slabel">Ground speed</small><span id="imp-speed"></span></div>'+
   '<div><small id="imp-hlabel">Radar altitude</small><span id="imp-height"></span></div>'+
   '<div><small id="imp-rlabel">To pad</small><span id="imp-range"></span></div>'+
   '<button id="imp-track" data-action="port/track" aria-label="Flyby camera" title="Flyby camera" aria-pressed="false">'+glyph('Clapperboard',18)+'<span>Flyby</span></button></div>'+
   '<div class="imp-landing"><div class="imp-beacon" aria-live="polite"><b id="imp-phase"></b><span id="imp-site"></span>'+
   '<button id="imp-noise" data-action="port/noise" aria-label="Make noise on the sand" title="Thump the landing gear to attract a sandworm" hidden>'+glyph('AudioWaveform',17)+'Make noise</button>'+
   '<button id="imp-vernii" data-action="port/vernii" hidden></button>'+
   '<label id="imp-hop" hidden>'+glyph('Waypoints',15)+'<select aria-label="Fly to an Arrakis landing site"><option value="">Fly to…</option>'+districts.map(d=>'<option value="'+d.id+'">'+d.label+'</option>').join('')+'</select></label></div>'+
   '<div id="imp-guidance"></div><div class="imp-keys">'+
   '<button id="imp-land" data-action="port/land"></button>'+
   '<button id="imp-field" data-action="port/field" title="Brake and land here" aria-label="Brake and land here" hidden>'+glyph('MapPin')+'<span>Land here</span></button>'+
   '<button id="imp-hold" data-action="port/brake">'+glyph('Focus')+'<span>Hover</span></button>'+
   '<button id="imp-view" data-action="port/view" aria-label="Cycle approach camera" title="Cycle approach camera">'+glyph('Camera')+'</button>'+
   '<button data-action="port/orbit" id="imp-orbit" aria-label="Return to orbit" title="Return to orbit">'+glyph('Orbit')+'<span>Orbit</span></button>'+
   '<button data-action="spacewalk" id="imp-walk" aria-label="Open airlock to explore the landing site" title="Open airlock to explore the landing site" hidden>'+glyph('Footprints')+'<span>Airlock</span></button>'+
   '<button data-action="port/free" id="imp-free" aria-label="Release suspensors for free flight" title="Release suspensors for free flight">'+glyph('Navigation')+'<span>Free flight</span></button>'+
   '<button data-action="talk" class="imp-voice" aria-label="Toggle voice mode" title="Voice mode">'+glyph('Mic')+'</button>'+
   '</div></div>'
  $('#hud').append(p,here)
  const hop=$<HTMLSelectElement>('#imp-hop select')
  hop.onchange=()=>{
   const value=hop.value
   hop.value='';hop.blur()
   if(value)this.move(value)
  }
  const dialog=this.display
  dialog.id='imperium';dialog.setAttribute('aria-label','Worlds of Dune')
  dialog.addEventListener('keydown',e=>{
   if(!dialog.open)return
   e.stopPropagation()
   if(this._art?.visible)return
   if(e.key==='Escape'){e.preventDefault();this.close();return}
   const target=e.target
   if(target instanceof HTMLSelectElement||e.isComposing)return
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    const item=target instanceof Element?target.closest<HTMLButtonElement>('.imp-item'):null
    e.preventDefault();this.next(e.key==='ArrowDown'?1:-1,item?.dataset.imperial?.split('/')[1])
    if(item)this.find<HTMLButtonElement>('.imp-item[aria-pressed=true]')?.focus({preventScroll:true})
   }
   if(e.key==='Enter'&&target instanceof HTMLInputElement&&this.choices.length){
    e.preventDefault();this.pick(this.selected,true)
    this.find<HTMLButtonElement>('#imp-descent').focus()
   }
  })
  dialog.oncancel=e=>{e.preventDefault();this.close()}
  dialog.addEventListener('pointerdown',e=>e.stopPropagation())
  dialog.addEventListener('click',e=>{
   if(!(e.target instanceof Element))return
   const target=e.target.closest<HTMLButtonElement>('[data-imperial]')
   if(!target||target.disabled)return
   e.stopPropagation()
   this.click(target.dataset.imperial!)
  })
  document.body.append(dialog)
 }
 private find<T extends HTMLElement=HTMLElement>(s:string){return this.display.querySelector<T>(s)!}
 private init(){
  const filters=Object.entries(collectionTypes).map(([v,k])=>'<option value="'+v+'">'+k+'</option>').join('')
  this.display.innerHTML=
   '<header class="imp-head"><div class="imp-logo">'+duneMark+'<div><small>Perilune · Fictional atlas</small><h1>Worlds of Dune</h1></div></div>'+
   '<button class="imp-counter" data-imperial="collection" title="Filter by recovered artefacts">'+glyph('Layers',17)+'<span></span></button>'+
   '<button class="imp-x" data-imperial="close" aria-label="Close Worlds of Dune">'+glyph('X',24)+'</button></header>'+
   '<div class="imp-shell"><aside class="imp-index">'+
   '<label class="imp-search">'+glyph('Search',18)+'<input type="search" id="imp-query" autocomplete="off" placeholder="World, port or artefact" aria-label="Search Dune worlds" aria-controls="imp-worlds" aria-describedby="imp-count"></label>'+
   '<div class="imp-filter"><button id="imp-back" data-imperial="back">'+glyph('ChevronLeft',15)+'Back</button><select id="imp-scope" aria-label="Select a collection">'+filters+'</select><span id="imp-count" role="status"></span></div>'+
   '<div class="imp-worlds" id="imp-worlds" role="group" aria-label="Destinations"></div>'+
   '<nav class="imp-extras" aria-label="Worlds of Dune media">'+
    '<a href="'+root+'tour.html?lesson=imperium" target="_blank" rel="noopener">'+glyph('Play',15)+'Film · 0:32</a>'+
    '<a href="'+root+'imperium-guide.pdf" target="_blank" rel="noopener">'+glyph('BookOpen',16)+'Field guide</a></nav></aside>'+
   '<article class="imp-dossier"><div class="imp-hero"></div>'+
   '<div class="imp-select"><button data-imperial="show-list" class="imp-directory">'+glyph('Search',17)+'<span>Find a world</span></button>'+
    '<label title="Choose light and weather for a new local approach" class="imp-daytime">'+glyph('Sun',16)+'<select id="imp-light" aria-label="Local approach light">'+Object.entries(lighting).map(([v,k])=>'<option value="'+v+'">'+k+'</option>').join('')+'</select></label>'+
   '<button data-imperial="prev" aria-label="Previous world">'+glyph('ChevronLeft')+'</button>'+
    '<button data-imperial="next" aria-label="Next world">'+glyph('ChevronRight')+'</button></div>'+
   '<div class="imp-dossier-body"><section class="imp-story"></section>'+
   '<div class="imp-launch"><div class="imp-ships" role="group" aria-label="Choose local craft">'+duneVehicles.map(id=>
    '<button data-imperial="ship/'+id+'" title="'+vehicles[id].name+'" aria-label="'+vehicles[id].name+'"><img src="'+root+'vehicles/'+id+'.webp" alt=""><span>'+shortVehicle[id]+'</span></button>').join('')+
   '</div><div class="imp-actions">'+
   '<button id="imp-route" data-imperial="gate">'+glyph('Waypoints')+'<span>Heighliner</span></button>'+
   '<button id="imp-start" data-imperial="orbit">'+glyph('Orbit')+'<span>Orbit</span></button>'+
   '<button id="imp-descent" data-imperial="approach">'+glyph('ArrowDownToLine')+'<span>Fly approach</span></button>'+
   '</div></div></div></article></div>'
  const light=this.find<HTMLSelectElement>('#imp-light')
  light.onchange=()=>{if(isLocalLight(light.value)){this.light=light.value;this.preload()}}
  const search=this.find<HTMLInputElement>('#imp-query')
  search.oninput=()=>this.list(true)
  const scope=this.find<HTMLSelectElement>('#imp-scope')
  scope.onchange=()=>{this.filter=scope.value as LibraryFilter;this.list(true)}
 }
 private list(reset=false){
  const search=this.find<HTMLInputElement>('#imp-query')
  const results=findWorlds(search.value,this.filter,w=>this.artifacts.has(w))
  this.choices=results
  const district=searchedDistrict(search.value)
  const site=(w:ImperiumWorld)=>w.id==='arrakis'&&district?districtFor(w.id,district).name:w.site
  const body=this.find('.imp-worlds')
  this.find('.imp-counter').setAttribute('aria-pressed',String(this.filter==='found'))
  this.find('#imp-count').textContent=String(results.length)+' / '+imperiumWorlds.length
  search.removeAttribute('aria-activedescendant')
  body.innerHTML=results.map((w,i)=>
   '<button type="button" id="imp-choice-'+w.id+'" class="imp-item" data-imperial="pick/'+w.id+'" aria-pressed="'+(w.id===this.selected)+'">'+
    '<img width="46" height="46" alt="" loading="'+(i<8?'eager':'lazy')+'" src="'+thumb(w)+'"><span><strong>'+title(w)+'</strong><em>'+esc(site(w))+'</em></span>'+
    (this.artifacts.has(w)?glyph('Check',15):'')+'</button>').join('')||
   '<div class="imp-empty"><b>'+(this.filter==='found'?'No recoveries here':'No matching world')+'</b><p>Try a world name, a landing site, or a wider collection.</p><button data-imperial="reset">Show all worlds</button></div>'
  if(reset){
   body.scrollTop=0
   if(results.length)this.pick(results[0].id,false)
  }
  for(const arrow of this.display.querySelectorAll<HTMLButtonElement>('[data-imperial="next"],[data-imperial="prev"]'))arrow.disabled=results.length<2
 }
 private next(d:number,from:string=this.selected){
  const n=this.choices.length
  if(!n)return
  const pos=this.choices.findIndex(w=>w.id===from)
  const w=this.choices[(Math.max(0,pos)+d+n)%n]
  this.pick(w.id,false)
 }
 private focusItem(){
  const current=this.find('.imp-item[aria-pressed=true]')
  current?.scrollIntoView({block:'nearest',inline:'nearest'})
 }
 private pick(id:string,fromList:boolean){
  if(!isImperial(id))return
  if(id!==this.selected)this.freight=false
  this.selected=id
  const search=this.find<HTMLInputElement>('#imp-query')
  if(id==='arrakis')this.district=searchedDistrict(search.value)??this.district
  this.find('.imp-item[aria-pressed=true]')?.setAttribute('aria-pressed','false')
  this.find('[data-imperial="pick/'+id+'"]')?.setAttribute('aria-pressed','true')
  search.setAttribute('aria-activedescendant','imp-choice-'+id)
  this.paint()
  if(fromList){
   this.display.classList.remove('imperial-list')
   if(!this.find('.imp-index').getClientRects().length)this.find('.imp-directory').focus({preventScroll:true})
  }
  this.focusItem()
 }
 private preload(){
  const view=this.c.hud.view
  if(this.display.open)view.ports.preview(this.selected,view.quality==='low',this.light)
 }
 private paint(){
  const w=worldOf(this.selected),have=this.artifacts.has(w)
  const light=this.find<HTMLSelectElement>('#imp-light')
  const storm=light.querySelector<HTMLOptionElement>('option[value=storm]')!
  storm.disabled=storm.hidden=w.biome!=='desert'
  if(storm.disabled&&this.light==='storm')light.value=this.light='day'
  this.preload()
  const area=w.id==='arrakis'?districtFor(w.id,this.district):undefined
  const lift=w.id==='ix'&&this.freight
  const sceneId=lift?'vernii':area&&area.id!=='shield'?area.id:w.id
  const scene=this.find('.imp-hero')
  // Preserve the last decoded photograph when flicking through the
  // directory. A late response can never cover a more recent selection.
  const landscape=landingPortraits.has(w.id)
  const source=root+(landscape?'imperium/'+sceneId:'globes/'+w.id)+'.webp'
  if(scene.dataset.src!==source){
   scene.dataset.src=source
   const image=new Image()
   image.alt=''
   image.className=landscape?'imp-plate':'imp-globe'
   image.decoding='async'
   image.onload=()=>{
    if(scene.dataset.src!==source)return
    scene.style.setProperty('--swatch',w.color)
    scene.classList.toggle('imp-landscape',landscape&&image.className==='imp-plate')
    const old=scene.lastElementChild
    if(!old||matchMedia('(prefers-reduced-motion: reduce)').matches)scene.replaceChildren(image)
    else{
     scene.replaceChildren(old,image)
     image.animate([{opacity:0},{opacity:1}],{duration:280,easing:'ease-out'}).onfinish=()=>old.remove()
    }
   }
   image.onerror=()=>{
    if(scene.dataset.src!==source)return
    if(image.className==='imp-plate'){
     image.className='imp-globe';image.src=root+'globes/'+w.id+'.webp'
    }else{
     scene.replaceChildren()
     scene.removeAttribute('data-src')
    }
   }
   image.src=source
  }
  const host=imperialHosts[imperialOrbits[this.selected].host]
  this.find('.imp-story').innerHTML=
   '<div class="imp-source"><b>'+esc(host.name)+'</b><span>'+collectionLabel(w)+'</span></div>'+
   '<h2>'+title(w)+'</h2>'+
   (area?'<div class="imp-region imp-district" role="group" aria-label="Arrakis landing site">'+
    districts.map(d=>'<button type="button" data-imperial="district/'+d.id+'" title="'+esc(d.name)+'" aria-pressed="'+(d.id===this.district)+'">'+esc(d.label)+'</button>').join('')+'</div>':
    w.id==='ix'?'<div class="imp-region imp-district" role="group" aria-label="Vernii starting point">'+
     '<button type="button" data-imperial="level/pad" aria-pressed="'+!lift+'">Vent field</button>'+
     '<button type="button" data-imperial="level/city" aria-pressed="'+lift+'">Vernii lift</button></div>':
    '<div class="imp-region">'+glyph('Crosshair',16)+esc(w.site)+'</div>')+
   '<p>'+esc(lift?'Start with the ship secured to a freight deck. Descend '+shaftDepth+' m to the hanging city, then open the airlock to see a Heighliner under construction.':area?.description??w.description)+'</p>'+
   '<div class="imp-stats" title="Fictional flight settings"><span>'+esc(w.gasGiant?'Cloud platform':!w.pressure?'Airless':w.biome)+'</span>'+
    '<span>'+fmt(w.gravity,2)+' g</span><span>'+Math.round(w.temperature-273.15)+' °C</span><span>'+fmt(w.pressure/100000,2)+' bar</span></div>'+
   '<button class="imp-object" data-imperial="artifact" aria-label="Inspect '+esc(w.artifact)+'">'+glyph(have?'Check':'Layers',16)+
   '<span>'+(have?'Recovered':'Site artefact')+'</span><b>'+esc(w.artifact)+'</b>'+glyph('ChevronRight',15)+'</button>'
  this.paintShips()
  this.find('.imp-dossier').scrollTop=0
 }
 private paintShips(){
  for(const btn of this.display.querySelectorAll<HTMLButtonElement>('[data-imperial^="ship/"]')){
   btn.setAttribute('aria-pressed',String(btn.dataset.imperial==='ship/'+this.vehicle))
  }
  const lift=this.selected==='ix'&&this.freight
  const action=this.find('#imp-descent')
  action.querySelector('span')!.textContent=lift?'Ride lift':'Fly approach'
  action.title=(lift?'Descend '+shaftDepth+' m to Vernii with the ':'Begin the final 4.64 km in the ')+vehicles[this.vehicle].name
 }
 private click(key:string){
  const [a,opt]=key.split('/')
  const {f}=this.c
  switch(a){
   case 'close':this.close();break
   case 'back':this.display.classList.remove('imperial-list');this.find<HTMLButtonElement>('.imp-directory').focus();break
   case 'level':case 'district':{
    if(a==='level')this.freight=opt==='city'
    else this.district=districtFor(this.selected,opt).id
    const story=this.find('.imp-dossier'),scroll=story.scrollTop
    this.paint();story.scrollTop=scroll
    this.find<HTMLButtonElement>('.imp-district [aria-pressed=true]').focus({preventScroll:true})
    break
   }
   case 'prev':this.next(-1);break
   case 'next':this.next(1);break
   case 'show-list':
    this.display.classList.add('imperial-list');this.focusItem();this.find('#imp-query').focus();break
   case 'pick':this.pick(opt,true);break
   case 'ship':if(ships(opt)){this.vehicle=opt;this.paintShips()};break
   case 'collection':case 'reset':
    this.filter=a==='collection'&&this.filter!=='found'?'found':'all'
    this.find<HTMLInputElement>('#imp-query').value='';this.find<HTMLSelectElement>('#imp-scope').value=this.filter
    this.display.classList.add('imperial-list');this.list(true);break
   case 'artifact':this.artifacts.open(worldOf(this.selected));break
   case 'approach':
    if(this.selected==='ix'&&this.freight){
     this.prepare();stageVernii(f,this.vehicle,false,this.light);this.complete()
    }else this.approach(this.selected,this.vehicle,this.light,this.district)
    break
   case 'orbit':this.orbit(this.selected,this.vehicle,this.district);break
   case 'gate':{
    const id=this.selected
    this.close()
    const start=isPort(f.s.primary)&&!f.s.deep?f.s.primary:'earth'
    this.c.heighliner.open(id,start,{vehicle:this.vehicle,district:this.district})
   }
  }
 }
 open(id?:string,area?:string){
  if(this.shown)return
  const {f,hud}=this.c
  if(f.falling||f.plunge||f.tesseract||f.jump){hud.toast('Wait until the current flight sequence ends.');return}
  if(!this.display.childElementCount)this.init()
  this.focus=document.activeElement instanceof HTMLElement?document.activeElement:undefined
  this.c.prepareOverlay()
  this.savedPause=f.paused;f.paused=true
  this.selected=isImperial(id)?id:this.local??this.selected
  this.vehicle=isDuneVehicle(f.s.vehicle)?f.s.vehicle:defaultDuneShip(this.selected)
  this.display.classList.remove('imperial-list')
  this.district=area&&id==='arrakis'?districtFor(id,area).id:f.arrakisSite
  this.freight=!!f.port?.lift
  this.light=f.port?.lighting??'day';this.find<HTMLSelectElement>('#imp-light').value=this.light
  this.filter='all';this.find<HTMLInputElement>('#imp-query').value='';this.find<HTMLSelectElement>('#imp-scope').value=this.filter
  const counter=this.find('.imp-counter'),count=imperiumWorlds.filter(w=>this.artifacts.has(w)).length
  counter.dataset.count=count+'/'+imperiumWorlds.length
  counter.setAttribute('aria-label','Filter by recovered artefacts, '+count+' of '+imperiumWorlds.length+' recovered')
  this.find('.imp-counter span').textContent=count+' / '+imperiumWorlds.length+' recovered'
  this.display.showModal();this.list();this.paint();this.focusItem()
  this.find('.imp-x').focus({preventScroll:true})
 }
 close(){
  if(!this.display.open)return
  this._art?.close()
  this.c.hud.view.ports.cancelPreview()
  // A programmatic click can leave keyboard focus inside a just-closed
  // dialog for a frame. Release it before restoring the flight controls.
  const active=document.activeElement
  if(active instanceof HTMLElement&&this.display.contains(active))active.blur()
  this.display.close()
  this.c.f.paused=this.savedPause;this.c.release()
  this.focus?.focus({preventScroll:true});this.focus=undefined
  this.c.hud.update(true)
 }
 private prepare(){
  this.close();this._art?.close()
  this.c.prepareOverlay(false)
  this.c.hud.view.rig.change('chase')
 }
 private complete(){
  this.c.release();this.c.heighliner.update(true)
  this.update(true);this.c.hud.update(true)
  document.getElementById('space')?.focus({preventScroll:true})
 }
 approach(id?:string,craft?:string,light:LocalLight='day',district:DistrictId='shield'){
  if(!isImperial(id))return
  const f=this.c.f
  const ship=ships(craft)?craft:isDuneVehicle(f.s.vehicle)?f.s.vehicle:defaultDuneShip(id)
  this.prepare();stagePort(f,id,ship,light,district);this.complete()
 }
 orbit(id?:string,craft?:string,district:DistrictId='shield'){
  if(!isImperial(id))return
  const f=this.c.f,links=f.liners.links
  const ship=ships(craft)?craft:isDuneVehicle(f.s.vehicle)?f.s.vehicle:defaultDuneShip(id)
  this.prepare();f.reset(id,ship);f.liners.links=links
  f.arrakisSite=districtFor(id,district).id
  this.complete()
 }
 move(value:string){
  const {f,hud}=this.c,p=f.port
  const district=districts.find(d=>d.id===value)
  if(!p||!district||p.id!=='arrakis'||f.s.destroyed)return
  this.c.release()
  if(p.transfer(district.id)){
   f.arrakisSite=district.id
   p.write(f.s,f.e)
   f.paused=false
   if(!hud.view.rig.first){p.panorama=false;hud.view.rig.change('chase')}
   f.note('Flying to '+district.label,'good')
   this.complete()
  }
 }
 descendHere(){
  const {f,hud}=this.c,id=this.local
  if(!id)return
  if(canEngageLocal(f)){
   this.c.release()
   if(engageLocal(f)){
    f.paused=false;this.update(true);hud.update(true)
    hud.toast(f.s.onGround?'Local flight controls on':'Local flight · Hover or choose Land here')
   }else hud.toast('Adjust speed and altitude before engaging local flight.')
   return
  }
  if(!isDuneVehicle(f.s.vehicle)||f.s.onGround){
   this.c.panels.show('route',id);return
  }
  this.c.prepareOverlay(false)
  this.c.release()
  hud.view.rig.change('chase')
  hud.toast(f.navigate('land',id))
  this.complete()
 }
 action(option:string){
  const {f,hud}=this.c,p=f.port
  if(!p)return
  this.c.release()
  if(p.hunt&&(p.hunt.committed||option!=='lift'))return
  switch(option){
   case 'noise':
    if(p.makeNoise()){
     f.paused=false
     this.c.exp.journal.add('Wormsign · '+p.world.name,'science')
    }
    break
   case 'vernii':
    if(p.useLift()){
     f.paused=false
     if(!hud.view.rig.first&&!hud.view.rig.trackingApproach)hud.view.rig.change('chase')
     hud.toast(p.lift?.ascending?'Raising the freight deck':'Deck secured · Descending to Vernii')
    }
    break
   case 'land':if(!p.landed){p.guide();f.paused=false};break
   case 'field':
    if(p.landHere()){f.paused=false;hud.toast('Braking for a field landing')}
    else hud.toast('Use the landing pad here.')
    break
   case 'lift':if(p.lift){hud.toast('Return the freight lift to the surface before launch.');break};p.liftoff();f.paused=false;break
   case 'brake':p.hold();f.s.throttle=0;break
   case 'free':leavePort(f);hud.toast('Inertial flight · Suspensor assist off');break
   case 'orbit':
    hud.view.rig.change('chase')
    hud.toast(f.navigate(p.landed?'launch':'orbit',p.id))
    break
   case 'track':{
    const rig=hud.view.rig
    p.panorama=false
    if(rig.trackingApproach)rig.change('chase')
    else{
     rig.change('orbit');rig.trackingApproach=true
     hud.toast(p.landed?'Flyby camera · Drag to look around':p.moving?'Flyby camera · Drag to look around':'Flyby camera · Fly manually or choose Auto land')
    }
    break
   }
   case 'view':{
    const rig=hud.view.rig
    if(rig.trackingApproach)rig.change('chase')
    else if(rig.mode==='chase'){p.panorama=false;rig.change('cockpit')}
    else if(rig.first){p.panorama=false;rig.change('orbit')}
    else if(!p.panorama){p.panorama=true;rig.change('orbit');hud.toast('Horizon camera · Drag to look around')}
    else{p.panorama=false;rig.change('chase')}
    break
   }
   case 'artifact':if(p.landed&&!p.offPad)this.artifacts.open(p.world);return
  }
  this.update(true);hud.update(true)
 }
 update(force=false){
  const {f,hud}=this.c,p=f.port,local=this.local
  const shown=!!p&&!f.s.destroyed&&!hud.view.rig.weather
  if(this.lastPort!==p||force||this.panel.hidden===shown){
   this.lastPort=p
   this.panel.hidden=!shown
   document.body.classList.toggle('in-imperium-port',shown)
   this.key=''
  }
  const offer=!!local&&!shown&&!f.ap&&!this.c.heighliner.inFlight&&!f.s.destroyed&&!f.jump&&!f.plunge&&!hud.view.rig.weather
  this.here.hidden=!offer
  if(offer&&local){
   const fly=isDuneVehicle(f.s.vehicle)&&!f.s.onGround
   const title=canEngageLocal(f)?'Local flight':(fly?'Land on ':'Plan flight · ')+worldOf(local).name
   if(this.here.title!==title){
    this.here.dataset.action='imperium-land'
    this.here.title=title
    this.here.querySelector('span')!.textContent=title
   }
  }
  if(!shown||!p)return
  const now=performance.now()
  if(this.key&&!force&&now<this.lastUpdate+70&&this.key.startsWith(p.status+'/'))return
  this.lastUpdate=now
  if(p.landed&&!p.offPad&&!this.artifacts.has(p.world)){
   this.artifacts.collect(p.world)
   this.c.exp.journal.add('Recovered '+p.world.artifact+' at '+p.site,'science')
  }
  const ride=p.lift,hunt=p.hunt,sand=p.canHunt
  const code=p.status+'/'+p.id+'/'+Number(p.offPad)+'/'+Number(p.remote)+'/'+Number(p.auto)+'/'+p.district.id+'/'+Number(this.c.computer.active)+'/'+Number(hud.view.rig.trackingApproach)+'/'+Number(sand)
  if(code!==this.key){
   this.key=code
   this.panel.classList.toggle('imp-hunt',!!hunt)
   this.panel.classList.toggle('imp-collapse',!!hunt?.committed)
   $('#imp-noise').hidden=!sand
   label('#imp-local strong',p.world.name)
   $('#imp-track').setAttribute('aria-pressed',String(hud.view.rig.trackingApproach))
   label('#imp-phase',p.status)
   label('#imp-slabel',ride?'Lift speed':'Ground speed')
   label('#imp-hlabel',ride?'Depth':'Radar altitude')
   label('#imp-rlabel',ride?'To stop':'To pad')
   label('#imp-site',p.offPad?'Open terrain':ride?ride.bottom?'Machine works':ride.ascending?'Vent field':'Vernii':p.id==='arrakis'?p.district.label:p.landed?p.world.artifact:p.site)
   const shaft=$('#imp-vernii')
   shaft.hidden=p.id!=='ix'||!p.landed||p.offPad||!!ride?.moving
   if(!shaft.hidden)shaft.innerHTML=ride?glyph('ArrowUpFromLine',16)+'Return to surface':glyph('ArrowDownToLine',16)+'Descend to Vernii'
   this.panel.classList.toggle('imp-freight',!!ride)
   this.panel.classList.toggle('imp-enroute',!!ride?.moving)
   const hop=$('#imp-hop')
   hop.hidden=p.id!=='arrakis'||!!hunt||sand
   if(!hop.hidden)for(const o of hop.querySelectorAll('option'))o.disabled=o.value===p.district.id
   const land=$('#imp-land'),hold=$('#imp-hold')
   $('#imp-field').hidden=p.landed||p.auto||!!p.world.gasGiant
   land.dataset.action=p.offPad&&p.landed?'route':p.landed?'port/artifact':p.auto?'port/brake':'port/land'
   land.innerHTML=p.offPad&&p.landed?glyph('Route')+'Plot course':p.landed?glyph('Layers')+'Inspect artefact':p.auto?glyph('Plane')+'Take control':glyph('ArrowDownToLine')+(p.remote?'To pad':'Auto land')
   hold.dataset.action=p.landed?'port/lift':'port/brake'
   hold.innerHTML=p.landed?glyph('ArrowUpFromLine')+'Lift off':glyph('Focus')+'<span>Hover</span>'
   hold.hidden=p.auto||!!ride||!!hunt?.committed
   $('#imp-orbit').hidden=!!ride
   hold.title=p.landed?'Lift off':'Hover'
   hold.setAttribute('aria-label',hold.title)
   $('#imp-free').hidden=p.landed
   $('#imp-walk').hidden=!p.landed||!!ride?.moving||!!hunt
   $('.imp-voice').classList.toggle('live',this.c.computer.active)
   $('.imp-voice').setAttribute('aria-pressed',String(this.c.computer.active))
   this.panel.classList.toggle('imp-arrival',p.landed)
  }
  label('#imp-speed',fmt(ride?Math.abs(ride.speed):f.d.horizontal,1)+' m/s')
  label('#imp-height',distance(ride?ride.depth:Math.max(0,f.d.height)))
  label('#imp-range',ride?Math.ceil(ride.remaining)+' s':distance(p.range))
  const touch=matchMedia('(pointer:coarse)').matches
  let message=touch?'Thrust to fly · Drag stick to steer and climb':'Space to fly · A D turn · W S descend and climb'
  if(hunt){
   const b=stalk(hunt.age,hunt.diameter)
   label('#imp-site',hunt.committed?'':distance(Math.hypot(b.x,b.z)))
   message=hunt.committed?'':'Lift off within '+fmt(hunt.remaining,1)+' s to escape'
  }else if(sand)message='Noise on open sand attracts worms'
  else if(ride)message=ride.bottom?'Open the airlock to explore the deck':'Freight lift · Drag to look around'
  else if(p.landed)message=p.offPad?'Open the airlock to explore or lift off to continue':'Added to your collection'
  else if(p.settling&&p.surfaceWarning)message='Find open, level ground or fly to the pad'
  else if(p.auto)message='Vertical speed  '+fmt(f.d.vr,1)+' m/s'
  else if(p.moving&&f.d.horizontal<2&&!p.world.gasGiant)message='Land here on open terrain · Auto land returns to the pad'
  else if(p.moving)message=(Math.abs(p.course)<.08?'Pad ahead':p.course>0?'Pad left '+fmt(p.course*180/Math.PI,0)+'°':'Pad right '+fmt(-p.course*180/Math.PI,0)+'°')+'   ·   Vertical  '+fmt(f.d.vr,1)+' m/s'
  if(p.dust>.18&&!p.landed){
   const wind='Sandstorm · '+fmt(stormWind(p.stormClock,p.stormX,p.p.x,p.p.y,p.p.z),0)+' m/s gust'
   message=p.auto?wind+' · Vertical '+fmt(f.d.vr,1)+' m/s':wind+' · '+message.split('   ·   ')[0]
  }
  label('#imp-guidance',message)
 }
}
