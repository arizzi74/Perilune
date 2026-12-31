import {type Controls} from '../../ui/controls'
import {icon as i,dist,esc} from '../../ui/icons'
import {type Id,regionOf,systems} from '../../sim/world'
import {v} from '../../sim/math'
import {lightYear} from '../galaxy/spatial'
import {installGalaxy} from '../galaxy/install'
import {type GalaxySystem,bodyKind} from '../galaxy/model'
import {isGalaxyPlanet} from '../galaxy/ids'
import {isBeyondWorld} from '../../shared/beyond-worlds.mjs'
import {externalSystem} from './systems'
import {deepPreset,deepName,findGalaxy,direction,freeView,isContact,lyLabel,foldDuration,copyDeep,factors,maxDeepLY,
 type DeepState,type WarpFactor} from './model'
import {signal,alignPassage} from './encounter'
import {bookmark,emptyView,freeCoordinates,minDeepLY,orbitView,arrivalSide} from './plot'
import {atlasWarpDistance,flyDeep} from './flight'
import {DeepChart} from './chart'
import {itinerary,voyages,atlasMarkup,intro} from './markup'
import {journeyFor,tripModes} from '../journey'
import {journeyPicture,type Journey} from '../../imperium/journeys'
import {worldOf} from '../../imperium/orbits'
import {vehicles} from '../../sim/vehicles'
import {Preview,skyRoll} from './preview'
import {attachOrbit} from './gestures'
import {DeepDeck} from './deck'
import './screen.css'

export class Beyond{
 private panel=document.createElement('dialog')
 private chart?:DeepChart
 private preview?:Preview
 private selection=deepPreset('andromeda')!
 private side='portrait'
 private factor:WarpFactor=5
 private map=false
 private journey?:Journey
 private focusSystem?:GalaxySystem
 private planet?:Id
 private dirty=false
 private releaseOrbit?:()=>void
 private deadline=0
 readonly deck:DeepDeck
 constructor(private c:Controls){
  this.deck=new DeepDeck(c)
 }
 get shown(){return this.panel.open}
 private find<T extends HTMLElement=HTMLElement>(s:string){return this.panel.querySelector<T>(s)!}
 private initialize(){
  const p=this.panel
  p.id='beyond';p.setAttribute('aria-label','Intergalactic atlas')
  p.innerHTML=atlasMarkup()
  document.body.append(p)
  this.chart=new DeepChart(this.find<HTMLCanvasElement>('.by-chart'),d=>this.pick(d))
  p.addEventListener('cancel',e=>{e.preventDefault();this.close()})
  p.addEventListener('click',e=>{
   const button=(e.target as Element).closest<HTMLButtonElement>('[data-by]')
   if(!button||button.disabled)return
   this.c.sound.tick()
   this.act(button.dataset.by!)
  })
  p.addEventListener('keydown',e=>{
   if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||e.target instanceof HTMLCanvasElement)return
   if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
    e.stopPropagation();e.preventDefault();this.act(e.key==='ArrowRight'?'next':'prev')
   }
  })
  const form=this.find<HTMLFormElement>('#by-form')
  form.addEventListener('submit',e=>{e.preventDefault();this.applyPosition()})
  form.addEventListener('input',()=>{this.dirty=true})
  form.addEventListener('change',()=>{if(form.checkValidity())this.applyPosition()})
  const slider=this.find<HTMLInputElement>('.by-slides input')
  slider.addEventListener('input',()=>{
   this.find<HTMLInputElement>('input[name="dec"]').value=slider.value
   this.applyPosition()
  })
  p.addEventListener('change',e=>{
   const select=e.target as HTMLSelectElement
   if(select.id==='by-world'){
    this.planet=this.focusSystem?.planets.find(b=>b.id===select.value)?.id
    this.planOrbit()
   }
  })
  this.releaseOrbit=attachOrbit(this.find('.by-stage'),{
   map:()=>this.map,orbit:()=>this.canOrbit(),turn:(x,y)=>this.turn(x,y),
   zoom:k=>this.zoom(k),swipe:right=>this.act(right?'prev':'next'),
   center:()=>this.planet?this.planOrbit():this.act('pose/portrait')
  })
  const tray=this.find('nav')
  tray.addEventListener('wheel',e=>{
   if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){e.preventDefault();tray.scrollLeft+=e.deltaY}
  },{passive:false})
 }
 private canOrbit(){
  return !this.map&&!this.journey&&!!findGalaxy(this.selection.id)
 }
 private orbitControls(){
  const pad=this.find('.by-stage'),able=this.canOrbit()
  pad.classList.toggle('by-orbit',able)
  pad.tabIndex=able?0:-1
  pad.setAttribute('aria-label',able?'Live preview. Drag or use arrow keys to orbit. Press Home to reset.':'Live destination preview')
  this.find('.by-spin').hidden=!able
  this.find('.by-spin span').textContent=this.planet?'Drag to inspect':this.side==='custom'?'Custom arrival':'Drag to orbit'
 }
 private turn(x:number,y:number){
  if(this.planet){this.preview!.orbit(x,y);return}
  const pad=this.find('.by-stage')
  const roll=skyRoll(this.selection.id,pad.clientWidth<pad.clientHeight)
  const d=orbitView(this.selection,x,y,roll)
  if(!d)return
  this.selection=d
  this.preview!.set(d,false,true)
  if(this.side!=='custom'){
   this.side='custom'
   this.orbitControls()
   this.find('#by-result').hidden=true
   for(const option of this.panel.querySelectorAll('#by-pose button'))option.setAttribute('aria-pressed','false')
  }
  this.directionLabel(d)
  this.route()
 }
 private directionLabel(d:DeepState){
  const scope=direction(v(...d.focus))
  const view=d.look==='choir'?'The Choir':deepName(d.look)
  this.find('.by-look b').textContent=this.map?'Intergalactic map':'Telescope · '+view
  this.find('.by-look span').textContent=this.map?'Select a galaxy or an empty point':'RA '+scope.ra.toFixed(2)+'°   /   DEC '+scope.dec.toFixed(2)+'°'
 }
 open(id?:string){
  const c=this.c,f=c.f
  if(f.jump||f.falling||f.plunge||f.s.destroyed){c.hud.toast('Return to flight before plotting a new jump.');return}
  if(!this.chart)this.initialize()
  if(!this.shown){
   c.prepareOverlay(false)
   this.panel.showModal()
   document.body.classList.add('in-beyond')
   this.preview=new Preview(c.hud.view,f,this.find('.by-stage'))
  }
  this.map=id==='map'||id==='random'
  const here=f.s.deep
  const preset=id==='random'?emptyView():id&&deepPreset(id)
  if(preset)this.pick(preset)
  else if(here&&here.id==='point')this.pick(freeView(v(...here.eye),here.look))
  else if(here&&isContact(here.id))this.pick(deepPreset('choir')!)
  else if(here&&deepPreset(here.id)){
   const side=arrivalSide(here)
   this.pick(side==='custom'?freeView(v(...here.eye),here.id,here.id):deepPreset(here.id,side)!,side)
  }else this.pick(this.selection,this.side)
  this.panel.focus({preventScroll:true})
  this.frame(0)
 }
 close(){
  if(!this.shown)return
  this.releaseOrbit?.()
  this.preview?.close();this.preview=undefined
  this.panel.close();document.body.classList.remove('in-beyond')
  this.c.release();this.c.hud.update(true)
 }
 frame(dt:number){
  if(!this.journey)this.preview?.frame(dt)
  if(this.map)this.chart?.draw()
  if(this.deadline&&performance.now()>this.deadline){this.find('#by-result').hidden=true;this.deadline=0}
 }
 private say(text:string){
  const out=this.find('#by-result')
  out.textContent=text;out.hidden=false;this.deadline=performance.now()+4600
 }
 private zoom(scale:number){
  this.preview?.adjust(scale?(this.preview.zoom*scale):1)
  this.find('[data-by="zoom-fit"]').textContent=Number((this.preview?.zoom||1).toFixed(1))+'×'
 }
 private applyPosition(){
  const form=this.find<HTMLFormElement>('#by-form')
  if(!form.reportValidity())return false
  const val=(name:string)=>{
   const field=form.elements.namedItem(name) as HTMLInputElement
   // Preserve the unrounded bearing when only another axis was edited.
   return field.value===field.dataset.number&&field.dataset.precise?Number(field.dataset.precise):field.valueAsNumber
  }
  const d=freeCoordinates(val('ra'),val('dec'),val('range'))
  if(!d){this.say('Choose a range from 10,000 to 100,000,000 light-years.');return false}
  this.pick(d,'portrait',true)
  return true
 }
 private highlight(key:string){
  for(const b of this.panel.querySelectorAll<HTMLButtonElement>('nav button')){
   const active=b.dataset.by===key
   b.setAttribute('aria-pressed',String(active))
   if(active&&!this.map)b.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
  }
 }
 private previewJourney(id:string){
  const j=journeyFor(id)
  if(!j||this.map)return
  this.releaseOrbit?.()
  this.journey=j
  this.panel.classList.remove('by-planet')
  this.panel.classList.add('by-journey')
  this.orbitControls()
  this.find('.by-stage').setAttribute('aria-label',j.title+' · Flight preview')
  this.find<HTMLImageElement>('#by-plate').src=import.meta.env.BASE_URL+journeyPicture(j)
  this.find('.by-info').setAttribute('aria-label','New flight')
  this.find('#by-kicker').textContent='Dune   /   '+(j.from?worldOf(j.from).name+' → ':'')+worldOf(j.world).name
  this.find('#by-title').textContent=j.title
  this.find('#by-brief').textContent=j.description
  this.find('.by-look b').textContent=vehicles[j.vehicle].name
  this.find('.by-look span').textContent=j.mode==='pilot'?'Manual flight':tripModes[j.mode]
  this.find('.by-inner').scrollTop=0
  this.highlight('journey/'+id)
 }
 private pick(d:DeepState,side='portrait',keepInputs=false){
  const {f}=this.c,galaxy=findGalaxy(d.id)
  this.releaseOrbit?.()
  this.selection=copyDeep(d);this.side=side;this.dirty=false
  this.focusSystem=externalSystem(d.id);this.planet=undefined
  this.find('#by-result').hidden=true
  this.journey=undefined
  this.panel.classList.remove('by-planet','by-journey')
  this.find('.by-info').setAttribute('aria-label','Jump plan')
  this.panel.classList.toggle('by-map',this.map)
  this.find('.by-chart').hidden=!this.map
  this.find('.by-coordinates').hidden=!this.map
  this.find('.by-inner').scrollTop=0
  this.preview!.set(d,this.map)
  this.zoom(0)
  const origin=f.s.absolute(f.e).add(systems[regionOf(f.s.primary)].offset).multiplyScalar(1/lightYear)
  this.chart!.set(d,origin)
  const eye=v(...d.eye),coords=direction(eye)
  this.directionLabel(d)
  this.orbitControls()
  this.find('#by-title').textContent=d.id==='point'?'Open space':d.id==='midpoint'?'Midpoint':deepName(d.id)
  this.find('#by-kicker').textContent=galaxy?galaxy.number+'   /   '+(galaxy.kind==='barred'?'Barred spiral':galaxy.kind)+' galaxy':
   isContact(d.id)?'First contact   /   Andromeda':d.id==='point'?'Coordinates   /   Sol':'Local Group   /   Free drift'
  this.find('#by-brief').textContent=intro[d.id]||galaxy?.about||''
  const option=(id:string,label:string)=>'<button data-by="pose/'+id+'" aria-pressed="'+(id===side)+'">'+label+'</button>'
  const camera=this.find('#by-pose')
  camera.innerHTML=galaxy?option('portrait','Wide')+option('edge','Edge-on')+option('pole','Polar'):
   isContact(d.id)?['choir','resonator','gate'].map((id,n)=>'<button data-by="visit/'+id+'" aria-pressed="'+(d.id===id)+'">'+['City','Core','Passage'][n]+'</button>').join(''):
   '<button data-by="random">'+i('Shuffle',16)+' Random void</button><button data-by="map">'+i('Waypoints',15)+' Set point</button>'
  const sub=this.find('#by-system')
  if(this.focusSystem){
   const sys=this.focusSystem
   sub.innerHTML='<button data-by="system" aria-expanded="false">'+i('Orbit',19)+'<span><b>'+esc(sys.name)+'</b><small>Simulated · '+sys.stars.length+(sys.stars.length===1?' star':' stars')+' · '+sys.planets.length+' planets</small></span>'+i('ChevronDown',16)+'</button>'+
    '<select aria-label="Planet to orbit" id="by-world" hidden>'+sys.planets.map(body=>'<option value="'+body.id+'" '+(body.id===sys.main.id?'selected':'')+'>'+esc(body.name)+' · '+esc(bodyKind(body))+'</option>').join('')+'</select>'
  }else if(d.id==='milkyway')sub.innerHTML='<button data-by="local">'+i('Sparkles',17)+'Explore Milky Way systems'+i('ArrowUpRight',16)+'</button>'
  else sub.innerHTML=''
  for(const button of this.panel.querySelectorAll<HTMLButtonElement>('.by-modes button')){
   button.setAttribute('aria-pressed',String((button.dataset.by==='map')===this.map))
  }
  this.highlight('visit/'+(isContact(d.id)?'choir':d.id))
  if(!keepInputs){
   const input=(key:string,num:number)=>{
    const field=this.find<HTMLInputElement>('input[name="'+key+'"]')
    field.value=String(num)
    field.dataset.number=field.value
    field.dataset.precise=String(key==='ra'?coords.ra:key==='dec'?coords.dec:Math.max(minDeepLY,Math.min(maxDeepLY,eye.length())))
   }
   input('ra',+coords.ra.toFixed(4));input('dec',+coords.dec.toFixed(4))
   input('range',clampRange(eye.length()))
  }
  this.find<HTMLInputElement>('.by-slides input').value=String(coords.dec)
  this.route()
 }
 private planOrbit(){
  const planet=this.focusSystem?.planets.find(p=>p.id===this.planet)
  this.panel.classList.toggle('by-planet',!!planet)
  const g=findGalaxy(this.selection.id)
  if(planet&&g&&this.focusSystem){
   installGalaxy(this.focusSystem)
   this.preview!.world(planet)
   const diameter=Math.round(planet.radius/500).toLocaleString('en-US')+' km'
   this.find('.by-look b').textContent=planet.name+' · '+bodyKind(planet)
   this.find('.by-look span').textContent='DIAMETER '+diameter
   this.find('#by-kicker').textContent=g.name+'   /   '+this.focusSystem.name
   this.find('#by-title').textContent=planet.name
   this.find('#by-brief').textContent=bodyKind(planet)+' · '+Number(planet.mass.toPrecision(3))+' M⊕ · '+Number(planet.days.toPrecision(3))+' days per orbit'
  }else{
   this.preview!.set(this.selection,false)
   this.directionLabel(this.selection)
   this.find('#by-kicker').textContent=g?g.number+'   /   '+(g.kind==='barred'?'Barred spiral':g.kind)+' galaxy':''
   this.find('#by-title').textContent=deepName(this.selection.id)
   this.find('#by-brief').textContent=g?.about||''
  }
  this.zoom(0)
  this.orbitControls()
  this.route()
 }
 private route(){
  const d=this.selection,sys=this.focusSystem
  const world=sys?.planets.find(b=>b.id===this.planet)
  if(sys&&world)installGalaxy(sys)
  const distance=atlasWarpDistance(this.c.f,world?.id??d,this.factor)
  this.find('#by-length').textContent=distance<lightYear*.1?dist(distance):lyLabel(distance/lightYear)
  for(const button of this.panel.querySelectorAll<HTMLButtonElement>('#by-factor button')){
   button.setAttribute('aria-pressed',String(button.dataset.by==='warp/'+this.factor))
  }
  const main=this.find('.by-jump')
  main.querySelector('span')!.textContent=world?'Orbit '+world.name:'Engage warp'
  main.querySelector('b')!.textContent=Number(foldDuration(this.factor).toFixed(2))+' s'
 }
 private async share(){
  const url=new URL(location.pathname,location.origin)
  url.search=this.planet?new URLSearchParams({start:this.planet,vehicle:this.c.f.s.vehicle}).toString():
   bookmark(this.selection,this.c.f.s.vehicle,this.side).toString()
  try{await navigator.clipboard.writeText(url.href);this.say('Arrival link copied')}
  catch{
   const output=this.find('#by-result')
   this.say('');this.deadline=0
   const input=document.createElement('input')
   input.readOnly=true;input.setAttribute('aria-label','Arrival link')
   input.value=url.href;output.append(input);input.select()
  }
 }
 private act(key:string){
  const [action,arg]=key.split('/')
  if(action==='close')this.close()
  if(action==='visit')this.pick(deepPreset(arg)!)
  if(action==='pose')this.pick(deepPreset(this.selection.id,arg)!,arg)
  if(action==='map'||action==='gallery'){
   if(action==='gallery'&&this.journey)return
   if(this.dirty&&!this.applyPosition())return
   this.map=action==='map';this.pick(this.selection,this.side)
  }
  if(action==='prev'||action==='next'){
   const list=this.map?itinerary.map(id=>'visit/'+id):voyages
   const key=this.journey?'journey/'+this.journey.id:'visit/'+(isContact(this.selection.id)?'choir':this.selection.id)
   const at=list.indexOf(key)
   this.act(list[(list.length+at+(action==='next'?1:-1))%list.length])
  }
  if(action==='zoom-in'||action==='zoom-out'||action==='zoom-fit')this.zoom(action==='zoom-in'?1.26:action==='zoom-out'?1/1.26:0)
  if(action==='warp'){
   const n=factors.find(n=>n===+arg)
   if(n)this.factor=n
   this.route()
  }
  if(action==='random')this.pick(emptyView())
  if(action==='copy'&&(!this.dirty||this.applyPosition()))void this.share()
  if(action==='local'){this.close();this.c.action('galaxy')}
  if(action==='journey')this.previewJourney(arg)
  if(action==='start-flight'&&this.journey){this.close();this.c.action('journey/'+this.journey.id)}
  if(action==='journeys'){this.close();this.c.action('expedition/journeys')}
  if(action==='system'&&this.focusSystem){
   const select=this.find<HTMLSelectElement>('#by-world')
   select.hidden=!select.hidden
   this.find('[data-by="system"]').setAttribute('aria-expanded',String(!select.hidden))
   this.planet=select.hidden?undefined:this.focusSystem.planets.find(b=>b.id===select.value)?.id
   this.planOrbit()
   if(!select.hidden)select.scrollIntoView({block:'nearest'})
  }
  if(action==='earth'||action==='jump'){
   if(action==='jump'&&this.dirty&&!this.applyPosition())return
   const f=this.c.f
   const previous=f.pending
   const id=action==='earth'?'earth':this.planet
   const result=id?f.navigate('warp',id,undefined,undefined,undefined,this.factor):flyDeep(f,this.selection,this.factor)
   if(f.jump||f.pending&&f.pending!==previous){
    this.close();this.c.hud.view.rig.change('chase')
   }else this.say(result)
  }
 }
 command(id:string,side?:string,factor?:number):string{
  const c=this.c,f=c.f
  if(this.shown)this.close()
  if(f.jump||f.falling||f.plunge||f.s.destroyed)return 'Return to normal flight before selecting a destination.'
  if(id==='signal')return signal(f)
  if(id==='passage')return alignPassage(f,true)
  if(id.startsWith('look:'))return this.deck.look(id.slice(5))
  const speed=factors.find(n=>n===factor)??this.factor
  if(side===undefined&&isBeyondWorld(id)&&isGalaxyPlanet(id)){
   if(f.s.onGround)return 'Launch into orbit before engaging the intergalactic drive.'
   c.prepareOverlay(false)
   const result=f.navigate('warp',id,undefined,undefined,undefined,speed)
   if(f.jump)c.hud.view.rig.change('chase')
   return result
  }
  const d=id==='random'?emptyView():deepPreset(id,side)
  if(!d)return 'Choose a destination in the intergalactic atlas.'
  c.prepareOverlay(false)
  const result=flyDeep(f,d,speed)
  if(f.jump)c.hud.view.rig.change('chase')
  return result
 }
}
function clampRange(dist:number){return Math.max(minDeepLY,Math.min(maxDeepLY,+dist.toFixed(1)))}
