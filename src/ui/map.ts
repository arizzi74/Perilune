import {scenicPass,passNames,magneticLatitude,type ScenicPass} from '../expedition/optics/routes'
import {shortVehicle} from './fleet'
import {parkingAltitude,vehicleClearance} from '../sim/carrier'
import {Hud} from './hud'
import {travelTime} from './planning'
import {CoastPreview,coastControl,type CoastArc} from './coast'
import {Id,Key,B,ids,exotic,traceSystem,regionOf,regions,systems,farVector,isMassiveHole,parentOf,radius,AU,LIGHT_YEAR,jumpClearance} from '../sim/world'
import {elements,orbitLine} from '../sim/orbit'
import {v,V,tangent,cross,delta,TAU,RAD,clamp,seeded} from '../sim/math'
import {MapJump,mapOffset,spaceJump,minimumRadius,randomMapJump,validMapJump} from '../sim/map-jump'
import {LogRadius} from '../sim/chart-scale'
import {beltPass} from '../expedition/environment/belt'
import {saturnBands,saturnRingRisk} from '../sim/saturn-rings'
import {JUNCTION,slot,tidalParking} from '../sim/warp'
import {isPort,linerFrame} from '../sim/heighliner'
import {$,icon,iconBtn,dist,fmt,elapsed} from './icons'
import {thumb} from './layout'
import {isGalaxyBody} from '../expedition/galaxy/ids'
import {galaxyThumbnail} from '../expedition/galaxy/portrait'
import {imperialBody,imperialOrbits,isImperial,isImperialRegion} from '../imperium/orbits'
import {imperialPortrait} from '../imperium/portraits'
import {chartRegions} from './map-imperium'
import {azimuth,periodLabel,radiusLabel} from './horizon'
import {searchControl,mapSearch,chartDistance,systemRange} from './map-search'
import {Marker,marker,drawNames,hitAt,separate} from './map-labels'
import {ChartImages,chartImageLimits} from './map-images'
import {PositionEditor,coordinates,positionControl} from './map-position'
import {jovianDisc,jovianPortrait} from '../odyssey/portrait'

type Focus='local'|'system'|'solar'|'stars'
const tabs:Record<Focus,string>={local:'Local orbit',system:'System',solar:'Solar',stars:'Interstellar'}
const saturnExtent=saturnBands.at(-1)!.outer*1000
const chartControls=['#top','#map-tabs','#map-caption','#map-tools','#map-find','#map-deep','#map-bottom','#map-watch','#coast-scope']
const controlBox=(sel:string)=>{
 const rect=$(sel).getBoundingClientRect()
 return {left:rect.left,top:rect.top+rect.height/2,width:rect.width,height:rect.height}
}
function locationLegend(p:V){
 const {ra,dec}=coordinates(p)
 return '<span>From Sol <b>'+chartDistance(p.length())+'</b></span><span>RA <b>'+fmt(ra,1)+'°</b></span>'+
  '<span class="declination">Dec <b>'+fmt(Math.abs(dec)<.05?0:dec,1)+'°</b></span>'
}

export class FlightMap{
 coast:CoastPreview
 canvas:HTMLCanvasElement
 ctx:CanvasRenderingContext2D
 images=new ChartImages(chartImageLimits.thumbnail)
 stars:number[][]=[]
 focus:Focus='local'
 private scale=1
 private tilt=.55
 private yaw=.25
 private panX=0
 private panY=0
 private log?:LogRadius
 private drag=new Map<number,[number,number]>()
 private movement=0
 private xx=v()
 private yy=v()
 private zz=v()
 private hit:Marker[]=[]
 private linerMarker?:Marker
 private linerHover=false
 private globes=new ChartImages(chartImageLimits.globe)
 private last=0
 private origin:Key='earth'
 private axis=v()
 private normal=v()
 private lastChoice=''
 private max=1
 private cx=0
 private cy=0
 private factor=1
 private stretchX=1
 private stretchY=1
 private phone=false
 private destination?:Key
 private named?:Id
 private spot?:MapJump
 private earthSpot?:{point:MapJump,pass:ScenicPass}
 private beltSpot?:MapJump
 isBeltPass(point:MapJump){return point===this.beltSpot}
 private stellarPoint?:V
 private pointTime=0
 private randomized=false
 private pointOnly=false
 private previous?:{focus:Focus,origin:Key,scale:number,max:number,yaw:number,tilt:number,panX:number,panY:number,axis:V,normal:V,log?:LogRadius}
 private closeSearch:()=>void
 private editor:PositionEditor
 private cursor?:{x:number,y:number}
 private hover?:Key
 get choosing(){return !!this.destination}
 private get barycentric(){return this.focus==='system'&&exotic(this.origin)}
 constructor(public hud:Hud,public select:(id:Id)=>void,private startJump:(point:MapJump)=>void){
  $('#map-panel').innerHTML=`
  <canvas id="chart" tabindex="0" aria-label="Interactive flight chart. Use the arrow keys to place a point, Enter to review Jump, plus or minus to zoom and Home to fit."></canvas>
  <div id="map-tabs" role="group" aria-label="Map view">${Object.entries(tabs).map(([k,label])=>'<button data-action="map-'+k+'">'+label+'</button>').join('')}</div>
  <section id="map-caption"><small id="map-system"></small><h2 id="map-title">Earth</h2><p id="map-state"></p></section>
  ${searchControl}
  <div id="map-deep">
   <button data-action="burn" title="Plan a local burn (9)">${icon('Flame',15)}Burn</button>
   <button id="map-heighliner" data-action="heighliner" aria-label="Heighliner routes" title="Heighliner routes">${icon('Orbit',15)}<span>Heighliners</span><span class="map-gates-compact">Gates</span></button>
   <button data-action="galaxy" title="Milky Way explorer">${icon('Sparkles',15)}Galaxy</button>
   <button data-action="beyond/map" title="Intergalactic map">${icon('Waypoints',15)}Beyond</button>
   <button data-action="events" title="Astronomical events">${icon('Telescope',15)}Events</button>
   <button data-action="events/paths" title="Scenic flight paths">${icon('Route',15)}Paths</button>
  </div>
  <div id="map-tools">${iconBtn('map-in','Plus','Zoom in')}${iconBtn('map-out','Minus','Zoom out')}${iconBtn('map-fit','Scan','Fit chart')}</div>
  <button id="map-liner-find" data-action="map-liner-find" hidden>${icon('Crosshair',15)}Find gate</button>
  <button id="map-watch" class="secondary" data-action="watch-orbit" hidden></button>
  ${coastControl}
  <div id="map-bottom">
   <div id="map-legend"></div>
   <section id="map-plan" hidden>
    <select id="map-primary" aria-label="Arrival body"></select>
    <div id="map-detail" role="status"><b></b><span></span></div>
    ${positionControl}
   </section>
   <div id="map-scale"></div>
   <div id="map-actions">
    <button id="map-pick" class="secondary" data-action="map-pick" title="Pick any point on the map">${icon('Crosshair',17)} Pick point</button>
    <button id="map-cancel" class="secondary" data-action="map-cancel" title="Cancel jump selection" aria-label="Cancel jump selection" hidden>${icon('X',17)}</button>
    <button id="map-random" class="secondary" data-action="map-random" title="Preview a random jump point">
     <svg class="icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
      <rect x="2.5" y="2.5" width="19" height="19" rx="4"/><path stroke-width="3" stroke-linecap="round" d="M7.5 7.5h0m4.5 4.5h0m4.5 4.5h0M7.5 16.5h0m9-9h0"/>
     </svg> Random
    </button>
    <button id="map-explore" class="secondary" data-action="map-explore" hidden>${icon('Orbit',17)} Explore</button>
    <button id="map-course" class="primary" data-action="route">${icon('Navigation',17)} Navigation</button>
    <button id="map-go" class="primary" data-action="map-go" hidden disabled>${icon('ChevronsRight',18)} Jump</button>
   </div>
  </div>`
  this.coast=new CoastPreview(()=>this.draw(true))
  this.canvas=$<HTMLCanvasElement>('#chart')
  this.ctx=this.canvas.getContext('2d')!
  const rand=seeded(9128)
  for(let i=0;i<1800;i++)this.stars.push([rand(),rand(),rand()**3*.49+.11])
  const primary=$<HTMLSelectElement>('#map-primary')
  for(const system of Object.values(systems)){
   if(isGalaxyBody(system.focus)||imperialBody(system.focus))continue
   const group=document.createElement('optgroup')
   group.label=system.name
   group.append(...system.members.map(id=>new Option(B[id].name,id)))
   primary.append(group)
  }
  primary.addEventListener('change',()=>{
   const id=primary.value as Id,reroll=this.randomized
   primary.blur()
   if(reroll)this.random(id)
   else if(this.named||this.focus==='stars')this.preview(id)
   else this.begin(id)
  })
  this.closeSearch=mapSearch((id,system)=>{
   if((system||imperialBody(id))&&this.focus!=='stars'){this.focus='stars';this.open()}
   this.preview(id)
  },()=>this.hud.f.s.primary)
  this.editor=new PositionEditor(()=>this.spot?this.arrivalPosition(this.spot):this.hud.f.s.primary==='sun'?this.hud.f.s.p:undefined,p=>{
   this.placePoint(p)
   if(p.length()>this.max){this.frame('stars','sun');this.draw(true)}
   this.reveal(p)
  },()=>this.draw(true))
  this.gestures()
 }
 private gestures(){
  const canvas=this.canvas
  canvas.addEventListener('pointerdown',e=>{
   this.movement=this.drag.size?5:0
   this.drag.set(e.pointerId,[e.clientX,e.clientY]);canvas.setPointerCapture(e.pointerId)
   this.cursor=undefined
  })
  const sep=()=>{const [a,b]=this.drag.values();return a&&b?Math.hypot(a[0]-b[0],a[1]-b[1]):0}
  canvas.addEventListener('pointermove',e=>{
   const p=this.drag.get(e.pointerId)
   if(!p){
    const over=hitAt(this.hit,e.clientX,e.clientY)
    this.linerHover=!!over&&over===this.linerMarker
    this.hover=this.linerHover?undefined:over?.id
    canvas.style.cursor=over&&!this.pointOnly?'pointer':''
    return
   }
   const x=e.clientX-p[0],y=e.clientY-p[1]
   const old=sep()
   this.drag.set(e.pointerId,[e.clientX,e.clientY])
   this.movement+=Math.hypot(x,y)
   if(this.movement<5)return
   if(this.drag.size===1){
    if(this.log||e.shiftKey){this.panX+=x;this.panY+=y}
    else{this.yaw+=x*.006;this.tilt=clamp(this.tilt-y*.006,-1.46,1.46)}
   }
   if(this.drag.size===2){
    const [a,b]=this.drag.values()
    this.zoom(sep()/Math.max(1,old),(a[0]+b[0]-x)/2,(a[1]+b[1]-y)/2)
    if(this.log){this.panX+=x/2;this.panY+=y/2}
   }
   this.draw(true)
  })
  canvas.addEventListener('pointerup',e=>{
   if(this.movement>=5||this.drag.size!==1)return
   const x=e.clientX,y=e.clientY
   const hit=hitAt(this.hit,x,y)
   if(hit&&!this.pointOnly){
    if(hit===this.linerMarker)$('#map-heighliner').click()
    else if(this.focus==='stars'&&hit.id!=='sun')this.preview(hit.id)
    else if(hit.id!=='sun')this.select(hit.id)
    else this.pick(x,y)
   }else this.pick(x,y)
  })
  canvas.addEventListener('lostpointercapture',e=>this.drag.delete(e.pointerId))
  canvas.addEventListener('pointerleave',()=>{this.hover=undefined;this.linerHover=false})
  canvas.addEventListener('wheel',e=>{
   e.preventDefault();this.zoom(Math.exp(-e.deltaY*.0017),e.clientX,e.clientY);this.draw(true)
  },{passive:false})
  // Controls also binds arrow keys for the thrusters. Keep navigation
  // inside the visible chart and leave text fields and panels alone.
  window.addEventListener('keydown',e=>{
   if(!this.hud.map||!$('#panel').hidden||e.metaKey||e.altKey||e.ctrlKey)return
   if(e.target!==document.body&&e.target!==canvas){
    if(!(e.target instanceof Element)||!e.target.closest('#map-panel button')||e.key==='Enter'||e.key===' ')return
   }
   if(e.key==='Shift'){e.stopImmediatePropagation();return}
   if(e.key.startsWith('Arrow')){
    const cur=this.cursor??(this.spot?this.point(this.arrivalPosition(this.spot)):{x:innerWidth*.5,y:innerHeight*.53})
    const step=e.shiftKey?1:12
    if(e.key==='ArrowRight')cur.x+=step
    if(e.key==='ArrowLeft')cur.x-=step
    if(e.key==='ArrowUp')cur.y-=step
    if(e.key==='ArrowDown')cur.y+=step
    this.cursor={x:clamp(cur.x,8,innerWidth-8),y:clamp(cur.y,70,innerHeight-70)}
    this.pick(this.cursor.x,this.cursor.y)
   }else if(e.key==='Home')this.action('map-fit')
   else if(e.key==='+'||e.key==='=')this.action('map-in')
   else if(e.key==='-')this.action('map-out')
   else if(e.key==='Enter'&&(this.choosing||e.target===canvas)){
    if(!this.choosing)this.action('map-pick')
    else if(this.spot&&this.valid())$('#map-go').focus()
   }else return
   e.preventDefault();e.stopImmediatePropagation()
  })
 }
 private zoom(amount:number,x=innerWidth*.5,y=innerHeight*.53){
  const next=clamp(this.scale*amount,this.log ? .28 : .025,110)
  if(this.log){
   this.panX+=(x-this.cx)*(1-next/this.scale)
   this.panY+=(y-this.cy)*(1-next/this.scale)
  }
  this.scale=next
 }
 action(a:string,target?:Id){
  if(a==='map-coast'){this.coast.set();return}
  if(a==='map-liner-find'){this.fitLiner();return}
  if(a==='map-pick'||a==='map-random'){
   const reason=this.blocked()
   if(reason){this.hud.toast(reason,'warn');return}
   if(a==='map-random')this.random(target)
   else{
    this.begin(target)
    this.pointOnly=true
    this.canvas.focus({preventScroll:true})
   }
   return
  }
  if(a==='map-go'){
   this.refreshPoint()
   const j=this.spot
   if(j&&!this.editor.active&&!this.blocked()&&this.valid())this.startJump(j)
   else this.draw(true)
   return
  }
  if(a==='map-cancel'){
   if(this.editor.active){this.editor.close();this.draw(true);return}
   const restore=this.previous
   this.clearChoice()
   if(restore)Object.assign(this,restore)
   this.caption()
  }else if(a==='map-explore'&&this.focus==='stars'&&this.destination&&this.destination!=='sun'){
   const id=this.destination
   this.clearChoice()
   this.frame(exotic(id)||parentOf(id)!=='sun'?'system':'solar',id)
  }else if(a==='map-fit'){
   this.frame(this.focus,this.origin)
   if(this.spot&&this.valid()&&this.focus==='local'&&(this.spot.frame??this.spot.target)===this.origin)this.fitPoint(this.spot)
  }else if(a==='map-in'||a==='map-out')this.zoom(a==='map-in'?1.5:1/1.5)
  else if(Object.hasOwn(tabs,a.slice(4))){
   this.focus=a.slice(4) as Focus
   this.open()
  }
  this.draw(true)
 }
 private blocked(){
  const {s,d,jump,plunge}=this.hud.f
  if(s.destroyed)return 'Start a new flight before jumping.'
  if(plunge)return 'Jump unavailable during infall.'
  if(jump)return 'Jump already in progress.'
  if(s.onGround||d.height<jumpClearance(d.id)||d.alt<d.b.atmos)return 'Clear the surface and atmosphere before jumping.'
  return ''
 }
 private valid(){
  const f=this.hud.f
  return !!this.spot&&validMapJump(this.spot,f.e,f.time+JUNCTION,f.s.vehicle)
 }
 private begin(target?:Id){
  this.editor.close()
  this.previous??={focus:this.focus,origin:this.origin,scale:this.scale,max:this.max,yaw:this.yaw,tilt:this.tilt,
   panX:this.panX,panY:this.panY,axis:this.axis.clone(),normal:this.normal.clone(),log:this.log}
  if(target&&(this.focus!=='local'||this.origin!==target))this.frame('local',target)
  this.destination=target??this.origin
  this.spot=undefined
  this.stellarPoint=undefined
  this.named=undefined
  this.randomized=false
  this.selectBody(this.destination)
  this.draw(true)
 }
 private reveal(p:V){
  const {x,y}=this.point(p)
  const top=innerHeight<=520?98:innerWidth<560?166:130
  const bottom=$('#map-bottom').getBoundingClientRect().top-18
  if(x<32||x>innerWidth-32||y<top||y>bottom){
   this.panX+=innerWidth*.5-x;this.panY+=innerHeight*.53-y
   this.draw(true)
  }
 }
 reviewEarthPass(pass:ScenicPass){
  const reason=this.blocked()
  if(reason){this.hud.toast(reason,'warn');return false}
  this.begin('earth')
  const f=this.hud.f
  this.pointTime=f.time
  this.spot=scenicPass(f.e,pass)
  this.earthSpot={point:this.spot,pass}
  this.pointOnly=false
  this.fitPoint(this.spot)
  this.draw(true)
  this.hud.toast(passNames[pass]+' · Review your arrival before jumping.')
  return true
 }
 reviewBeltPass(){
  const reason=this.blocked()
  if(reason){this.hud.toast(reason,'warn');return}
  this.begin()
  this.frame('solar','sun')
  const f=this.hud.f
  this.destination='sun'
  this.pointTime=f.time
  this.spot=this.beltSpot=beltPass(f.time+JUNCTION)
  this.pointOnly=false
  this.draw(true)
  this.reveal(this.arrivalPosition(this.spot))
  this.hud.toast('Main belt · A simulated flyby. Review before jumping.')
 }
 reviewRingPass(){
  const reason=this.blocked()
  if(reason){this.hud.toast(reason,'warn');return}
  this.begin('saturn')
  const f=this.hud.f
  const {p,u}=slot('saturn',65000e3,f.e,f.time+JUNCTION,0)
  this.spot={target:'saturn',p,u}
  this.pointOnly=false
  this.fitPoint(this.spot)
  this.draw(true)
  this.hud.toast('A ring · Simulated ice, no particle impacts. Review before jumping.')
 }
 private preview(id:Id){
  this.begin(this.focus==='stars'?undefined:id)
  const f=this.hud.f
  const {p,u}=slot(id,parkingAltitude(id,f.s.vehicle),f.e,f.time+JUNCTION)
  this.pointOnly=false
  this.named=this.destination=id
  this.spot={target:id,p,u}
  this.selectBody(id)
  this.draw(true)
  if(this.focus==='stars')this.reveal(systems[regionOf(id)].offset)
 }
 private pick(x:number,y:number){
  const reason=this.blocked()
  if(reason){this.hud.toast(reason,'warn');return}
  if(!this.choosing)this.begin()
  const q=mapOffset((x-this.cx)/(this.factor*this.stretchX),(this.cy-y)/(this.factor*this.stretchY),this.xx,this.yy,this.zz,this.normal)
  this.placePoint(this.log?.offset(q)??q)
 }
 private placePoint(p:V){
  this.editor.close()
  this.named=undefined
  this.randomized=false
  this.stellarPoint=this.focus==='stars'?p.clone():undefined
  this.refreshPoint(p)
  this.draw(true)
 }
 // Keep an entered sky coordinate fixed while the bodies near it move.
 // Recheck the frame at confirmation as well as when drawing the preview.
 private refreshPoint(p?:V){
  const f=this.hud.f
  if(!p){
   // Automatic retrograde arrivals move with their parent bodies.
   if(this.spot&&this.named&&this.pointTime!==f.time&&tidalParking(this.named,parkingAltitude(this.named,f.s.vehicle))){
    this.pointTime=f.time
    const id=this.named
    const {p,u}=slot(id,parkingAltitude(id,f.s.vehicle),f.e,f.time+JUNCTION)
    this.spot={target:id,p,u}
    return
   }
   if(this.spot&&this.spot===this.earthSpot?.point&&this.pointTime!==f.time){
    this.pointTime=f.time
    this.spot=this.earthSpot.point=scenicPass(f.e,this.earthSpot.pass)
    return
   }
   if(this.spot&&this.isBeltPass(this.spot)&&this.pointTime!==f.time){
    this.pointTime=f.time
    this.spot=this.beltSpot=beltPass(f.time+JUNCTION)
    return
   }
   if(!this.stellarPoint||this.pointTime===f.time)return
   p=this.stellarPoint
  }
  this.pointTime=f.time
  const j=this.spot=spaceJump(this.origin,p,this.normal,f.e,f.time+JUNCTION,this.barycentric)
  const id=j.frame??j.target
  if(id===this.destination)return
  this.destination=id
  this.selectBody(id)
 }
 private fitPoint(j:MapJump){
  this.scale=1
  this.panX=this.panY=0
  const id=j.frame??j.target
  this.max=Math.max(B[id].r*1.38,j.p.length()*1.19,id==='saturn'?saturnExtent*1.06:0)
 }
 private random(target?:Id){
  const f=this.hud.f
  if(!target&&(this.origin==='sun'||this.destination==='sun')){
   for(let i=0;i<12;i++){
    this.pick(innerWidth*(.13+.74*Math.random()),innerHeight*(.31+.44*Math.random()))
    if(this.valid())return
   }
   return
  }
  const body=this.destination??this.origin
  this.begin(target??(body==='sun'?systems.sol.main:body))
  const id=this.destination as Id
  // Keep the new point clear of the projected disk and the centre label.
  for(let i=0;i<20;i++){
   const j=randomMapJump(id,f.e,f.time+JUNCTION,Math.random,f.s.vehicle)
   if(!j)break
   const separation=Math.hypot(j.p.dot(this.xx),j.p.dot(this.yy))
   if(i<19&&separation<Math.max(j.p.length()*.75,B[j.target].r))continue
   this.randomized=true
   this.spot=j
   this.fitPoint(j)
   this.draw(true)
   return
  }
  this.hud.toast('No clear arrival point. Choose another body.','warn')
 }
 private clearChoice(){
  this.editor.close()
  this.destination=undefined;this.spot=undefined;this.stellarPoint=undefined;this.previous=undefined;this.named=undefined
  this.randomized=false;this.cursor=undefined;this.pointOnly=false
 }
 private selectBody(id:Key){
  const primary=$<HTMLSelectElement>('#map-primary')
  // Keep the arrival picker short after a long search session.
  const region=regionOf(id),home=regionOf(this.hud.f.s.primary)
  for(const g of primary.querySelectorAll<HTMLOptGroupElement>('optgroup[data-generated^="du"]')){
   if(g.dataset.generated!==region&&g.dataset.generated!==home)g.remove()
  }
  if((isGalaxyBody(id)||imperialBody(id))&&!primary.querySelector('option[value="'+id+'"]')){
   const group=document.createElement('optgroup'),system=systems[regionOf(id)]
   group.dataset.generated=region;group.label=system.name+(imperialBody(id)?' · Fictional':'')
   group.append(...system.members.map(id=>new Option(B[id].name,id)))
   primary.prepend(group)
  }
  primary.value=id
 }
 open(){
  $<HTMLSelectElement>('#map-primary').querySelectorAll('optgroup[data-generated]').forEach(g=>g.remove())
  this.selectBody(this.hud.f.s.primary)
  this.closeSearch()
  this.clearChoice()
  this.frame(this.focus,this.hud.f.s.primary)
 }
 private frame(focus:Focus,anchor:Key){
  const {f}=this.hud,{s,e}=f
  const sys=systems[regionOf(anchor)]
  const outer=exotic(anchor)
  const host=parentOf(anchor)
  const center=focus==='stars'||focus==='solar'?'sun':focus==='local'?anchor:
   outer?sys.focus:host!=='sun'?host:ids.some(id=>parentOf(id)===anchor)?anchor:'sun'
  this.origin=center
  this.focus=focus
  this.scale=1;this.yaw=-.24;this.tilt=focus==='local'?.38:.62
  this.panX=this.panY=0
  this.log=undefined;this.hover=undefined;this.cursor=undefined
  this.linerHover=false
  let state={p:v(1),v:v(0,0,-1)}
  if(focus==='stars'){
   const edge=Math.max(...regions.map(r=>systems[r].offset.length()))
   this.max=Math.max(edge,s.primary==='sun'?s.p.length()*1.08:0,(this.stellarPoint?.length()??0)*1.08)
   this.log=new LogRadius(LIGHT_YEAR*.007,this.max,1e4*LIGHT_YEAR)
   this.tilt=0;this.yaw=0
  }else if(focus==='local'){
   const frame=center===s.primary||center==='sun'?s:slot(center,parkingAltitude(center,s.vehicle),e,f.time)
   state={p:frame.p,v:frame.u}
   const el=elements(B[center],frame.p,frame.u)
   this.max=Math.max(B[center].r*1.38,frame.p.length()*1.08,Number.isFinite(el.ap)?Math.min((el.ap+B[center].r)*1.12,frame.p.length()*8):frame.p.length()*1.6)
   if(frame.p.length()>=B[center].soi*.30&&frame.p.length()<B[center].soi)this.max=Math.min(this.max,B[center].soi*1.08)
   if(center==='saturn')this.max=Math.max(this.max,saturnExtent*1.06)
  }else if(this.barycentric){
   this.max=isMassiveHole(s.primary)&&regionOf(center)===regionOf(s.primary)?Math.max(sys.span,s.p.length()*1.14):sys.span
   const inner=Math.min(...sys.members.filter(id=>id!==center).map(id=>e.get(id).p.length()))
   if(sys.members.length>4&&inner>0&&this.max>inner*12){
    this.log=new LogRadius(inner*.5,this.max)
    this.tilt=.34
   }
  }else{
   const moons=ids.filter(id=>parentOf(id)===center)
   const ranges=moons.map(id=>e.get(id).p.distanceTo(e.get(center).p))
   const nearest=Math.min(...ranges),edge=Math.max(...ranges)
   const basis=center==='sun'?'earth':moons.reduce((a,b)=>B[b].mu>B[a].mu?b:a)
   state=e.relative(basis,center,e.time)
   this.max=edge*1.16
   if(focus==='solar'){
    this.log=new LogRadius(.12*AU,edge)
    this.tilt=.24
   }else if(center==='sun'){
    this.max=Math.max(2.2*AU,anchor==='sun'?0:e.get(anchor).p.distanceTo(e.get('sun').p)*1.2)
   }else if(edge>nearest*12){
    this.log=new LogRadius(nearest*1.5,edge)
    this.tilt=.34
   }
  }
  this.normal.copy(cross(state.p,state.v)).normalize()
  if(this.normal.lengthSq()<.5)this.normal.copy(B[center].pole)
  this.axis.copy(tangent(state.p,this.normal))
  this.lastChoice=s.primary+'_'+f.startCount
  this.caption()
 }
 private caption(){
  const center=this.origin,stars=this.focus==='stars',system=this.barycentric
  const sys=systems[regionOf(center)]
  $('#map-title').textContent=stars?'Interstellar':system?sys.name:this.focus==='solar'?'Solar System':B[center].name
  if(!stars)$('#map-system').textContent=(imperialBody(center)?'Fictional · ':'')+(system?'System orbits':this.focus==='local'?'Local reference':center==='sun'?'Heliocentric view':'Satellite orbits')
  $('#map-panel').classList.toggle('stellar',stars)
  document.querySelectorAll('#map-tabs button').forEach(b=>{
   const selected=b.getAttribute('data-action')==='map-'+this.focus
   b.classList.toggle('chosen',selected);b.setAttribute('aria-pressed',String(selected))
  })
 }
 point(pos:V){
  const p=this.log?.position(pos,this.focus==='stars')??pos
  return {x:this.cx+this.xx.dot(p)*this.factor*this.stretchX,y:this.cy-this.yy.dot(p)*this.factor*this.stretchY,depth:this.zz.dot(p)}
 }
 path(points:V[],color:string,thick=1,dash=false,hide=0){
  const c=this.ctx
  c.save();c.beginPath();let line=false
  for(const pt of points){
   const {x,y,depth}=this.point(pt)
   if(hide&&depth<0&&Math.hypot(x-this.cx,y-this.cy)<hide){line=false;continue}
   if(line)c.lineTo(x,y);else c.moveTo(x,y)
   line=true
  }
  if(dash)c.setLineDash([4,6])
  c.lineWidth=thick;c.strokeStyle=color;c.stroke();c.restore()
 }
 world(id:Key,pos:V){
  const b=B[id],c=this.ctx,center=id===this.origin
  const screen=this.point(pos)
  let {x,y}=screen
  const t=this.hud.f.target===id,active=t||this.hud.f.s.primary===id||this.hover===id
  const minor=this.origin==='sun'&&b.r<400000&&!active&&this.scale<2.5
  const min=id==='sun'?15:center?10:minor?2.3:this.origin==='sun'&&b.r<1.6e6?5:7
  const r=Math.max(min,(this.log?.project(b.r)??b.r)*this.factor)
  // Moons and short-period planets can project inside a larger icon.
  // Keep the orbital path at its true radius and attach a fine leader.
  if(this.barycentric&&isImperial(id)){
   const offset=separate(this.hit,x,y,this.phone?26:23)
   x=offset.x;y=offset.y
  }else if(id==='miller'&&this.focus==='system'&&this.origin==='gargantua'){
   const dx=x-this.cx,dy=y-this.cy,sep=Math.hypot(dx,dy)
   if(sep>0&&sep<25){
    const h=(25-sep)/sep
    x+=dx*h;y+=dy*h
   }
  }
  if(x+r<0||y+r<0||x-r>innerWidth||y-r>innerHeight)return r
  if(x!==screen.x||y!==screen.y){
   c.save();c.beginPath();c.moveTo(screen.x,screen.y);c.lineTo(x,y)
   c.strokeStyle='#9dcfe7ca';c.lineWidth=1;c.stroke()
   c.beginPath();c.arc(screen.x,screen.y,1.8,0,TAU);c.fillStyle='#b8e4f7';c.fill();c.restore()
  }
  c.save();c.translate(x,y)
  const portrait=id==='jupiter'?jovianPortrait(this.hud.f):undefined
  const color=portrait?.glow??b.color
  const glow=c.createRadialGradient(0,0,r*.78,0,0,r*1.55)
  glow.addColorStop(0,color+'45');glow.addColorStop(1,color+'00')
  c.fillStyle=glow;c.fillRect(-r*1.55,-r*1.55,r*3.1,r*3.1)
  c.beginPath();c.arc(0,0,r,0,TAU);c.fillStyle=id==='sun'?'#ffebcc':'#03060a';c.fill()
  if(minor){
   c.fillStyle=b.color+'ac';c.fill()
  }else if(id!=='sun'&&(!portrait||portrait.phase==='swarm')){
   if(!this.images.has(id)){
    const img=new Image()
    img.src=thumb(id)
    this.images.set(id,img)
   }
   let image=this.images.get(id)!
   if((r>57||center&&id==='saturn')&&id!=='cygnus'&&id!=='lich'){
    if(!this.globes.has(id)){
     const globe=new Image()
     globe.src=isGalaxyBody(id)?galaxyThumbnail(id,280):import.meta.env.BASE_URL+'globes/'+imperialPortrait(id)+'.webp'
     this.globes.set(id,globe)
    }
    const large=this.globes.get(id)!
    if(large.naturalWidth)image=large
   }
   if(image.naturalWidth){
    // Match the projected limb to the orbital scale. The Imperial atlas
    // camera sits 3.8 radii out with a ray slope of .29 at the image edge.
    const size=isImperial(id)?r*Math.sqrt(3.8**2-1)*.29:r
    c.save();c.clip();c.drawImage(image,-size,-size,size*2,size*2);c.restore()
   }
  }
  if(portrait)c.drawImage(jovianDisc(portrait.frame).canvas,-r,-r,2*r,2*r)
  c.strokeStyle=color+'65';c.lineWidth=1;c.stroke()
  if(t){
   c.beginPath();c.arc(0,0,r+6,0,TAU);c.strokeStyle='#ffcb85';c.setLineDash([3,5]);c.stroke()
  }
  this.hit.push(marker(id,x,y,r,minor?'':b.name,active?100:Math.log(b.r),t?'#ffd18e':this.hover===id?'#87eafa':'#e3eff8'))
  c.restore()
  return r
 }
 private names(pin?:{x:number,y:number},reserved=chartControls.map(controlBox)){
  reserved.push(controlBox('#map-liner-find'))
  if(pin)reserved.push({left:pin.x-20,top:pin.y+10,width:42,height:44})
  if(this.spot&&!this.named){
   const {x,y}=this.point(this.arrivalPosition(this.spot))
   reserved.push({left:x-13,top:y,width:26,height:26})
  }
  drawNames(this.ctx,this.hit,reserved,this.phone,this.focus==='stars')
 }
 private fitLiner(){
  const {origin,hud}=this
  if(this.focus!=='local'||this.choosing||!isPort(origin))return
  const frame=linerFrame(origin,hud.f.time)
  this.normal.copy(frame.w).normalize()
  this.axis.copy(tangent(frame.p,this.normal))
  this.max=frame.p.length()*1.34
  this.scale=1;this.yaw=.24;this.tilt=.34
  this.panX=this.panY=0
  this.draw(true)
  this.canvas.focus({preventScroll:true})
 }
 private drawLiner(pin:{x:number,y:number},disc:number,reserved:ReturnType<typeof controlBox>[]){
  const find=$<HTMLButtonElement>('#map-liner-find'),{origin,hud}=this
  if(this.focus!=='local'||this.choosing||!isPort(origin)){find.hidden=true;return}
  const frame=linerFrame(origin,hud.f.time)
  const point=this.point(frame.p)
  const clear=(x:number,y:number)=>x>=14&&x<innerWidth-14&&y>=14&&y<innerHeight-14&&
   reserved.every(b=>!b.width||x<b.left-13||x>b.left+b.width+13||Math.abs(y-b.top)>b.height/2+13)
  find.hidden=clear(point.x,point.y)
  if(!find.hidden)return

  const onTop=(x:number,y:number)=>Math.hypot(pin.x-x,pin.y-y)<26||
   this.hit.some(marker=>Math.hypot(marker.x-x,marker.y-y)<marker.rad+15)
  let {x,y}=point
  if(onTop(x,y)){
   for(let i=0;i<16;i++){
    const angle=i*TAU/16,nx=point.x+Math.cos(angle)*31,ny=point.y+Math.sin(angle)*31
    if(clear(nx,ny)&&!onTop(nx,ny)){x=nx;y=ny;break}
   }
  }
  const {links,pilot,beacon}=hud.f.liners
  const active=(pilot?.here??beacon)===origin
  const color=this.linerHover?'#fff5cd':active?'#ffe0a3':'#efc485'
  this.path(orbitLine(B[origin],frame.p,frame.u,96),active?'#efba677b':'#dfaa5a49',1.15,true,disc)
  const c=this.ctx
  c.save()
  c.strokeStyle=color;c.fillStyle=color;c.lineWidth=1.35
  if(x!==point.x||y!==point.y){
   c.beginPath();c.moveTo(point.x,point.y);c.lineTo(x,y);c.stroke()
   c.beginPath();c.arc(point.x,point.y,1.8,0,TAU);c.fill()
  }
  c.translate(x,y)
  if(active){
   c.beginPath();c.arc(0,0,16,0,TAU)
   c.setLineDash([2,4]);c.stroke();c.setLineDash([])
  }
  c.rotate(-.27)
  c.shadowColor='#080a10';c.shadowBlur=6
  c.beginPath();c.moveTo(-7,-6.8);c.lineTo(7,-6.8);c.ellipse(7,0,3.8,6.8,0,-TAU/4,TAU/4)
  c.lineTo(-7,6.8);c.ellipse(-7,0,3.8,6.8,0,TAU/4,3*TAU/4);c.closePath()
  c.fillStyle='#211c24';c.fill();c.stroke()
  c.beginPath();c.ellipse(-7,0,3.8,6.8,0,0,TAU);c.fillStyle='#080d17';c.fill();c.stroke()
  c.beginPath();c.moveTo(-2,3.5);c.lineTo(6,3.5);c.setLineDash([1,2.4]);c.stroke()
  c.restore()
  this.linerMarker=marker(origin,x,y,12,'Heighliner',active?115:95,color,'To '+B[links[origin]].name)
  this.hit.push(this.linerMarker)
 }
 private arrivalPosition(j:MapJump){
  const {f}=this.hud,t=f.time+JUNCTION
  const body=j.frame??j.target
  if(this.focus==='stars'&&this.named)return systems[regionOf(this.named)].offset
  if(this.stellarPoint)return this.stellarPoint
  if(!this.barycentric&&body===this.origin)return j.p
  const p=this.barycentric?f.e.predict(body,t).p:f.e.relative(body,this.origin,t).p
  return p.add(j.p).add(farVector(body,this.origin))
 }
 private drawSaturnBands(){
  const c=this.ctx,pole=B.saturn.pole
  const a=tangent(this.xx,pole),b=cross(pole,a)
  const scale=1000*this.factor
  if(saturnExtent*this.factor<17)return
  const hazard=this.spot?.target==='saturn'?saturnRingRisk(this.spot.p,this.spot.u):undefined
  for(const band of saturnBands){
   c.save();c.translate(this.cx,this.cy)
   c.transform(this.xx.dot(a),-this.yy.dot(a),this.xx.dot(b),-this.yy.dot(b),0,0)
   c.beginPath();c.arc(0,0,band.outer*scale,0,TAU)
   c.moveTo(band.inner*scale,0);c.arc(0,0,band.inner*scale,0,TAU)
   c.fillStyle=hazard?.band===band.name?'#ffb45158':band.name==='B'?'#f8dfaf34':band.name==='A'?'#f8dfaf21':'#f8dfaf10'
   c.fill('evenodd');c.strokeStyle='#efd4a466';c.stroke();c.restore()
  }
 }
 private drawSelection(){
  const c=this.ctx,id=this.destination
  const reason=this.blocked(),stars=this.focus==='stars',named=stars&&!!this.named
  const explore=stars&&!!id&&id!=='sun'
  $('#map-panel').classList.toggle('choosing',!!id)
  $('#map-plan').hidden=$('#map-go').hidden=$('#map-cancel').hidden=!id
  $('#map-legend').hidden=$('#map-pick').hidden=$('#map-course').hidden=!!id
  $('#map-explore').hidden=!explore
  $('#map-random').hidden=explore
  $('#map-primary').hidden=id==='sun'||!!this.stellarPoint
  $('#map-edit').hidden=!stars||!!this.named
  $<HTMLButtonElement>('#map-random').disabled=$<HTMLButtonElement>('#map-pick').disabled=!!reason
  $('#map-random').title=reason||'Preview a random jump point'
  $('#map-pick').title=reason||'Pick any point on the map'
  if(!id)return
  const b=B[id],j=this.spot,valid=this.valid()
  const hazard=!reason&&valid&&j&&id==='saturn'?saturnRingRisk(j.p,j.u):undefined
  $<HTMLButtonElement>('#map-go').disabled=!!reason||!valid||this.editor.active
  $('#map-detail').classList.toggle('warn',!!reason||!!j&&!valid)
  let title='Pick a point on the map',hint=this.phone?'Tap to set a destination':'Click or use arrow keys to place a point'
  if(j){
   const r=j.p.length(),n=j.p.clone().normalize(),inc=Math.acos(clamp(cross(j.p,j.u).normalize().dot(b.pole),-1,1))/RAD
   if(!valid){
    const floor=id!=='sun'?vehicleClearance(id,this.hud.f.s.vehicle):0
    title=r<Math.max(minimumRadius(id),b.r+floor)+(j.uncertainty??0)?'Too close to '+b.name:'Unsafe arrival point'
    hint=floor>0&&r<b.r+floor+(j.uncertainty??0)?shortVehicle[this.hud.f.s.vehicle]+' needs '+dist(floor)+' of clearance':
     explore&&!named?'Choose Explore for precise placement':'Move the point away from nearby bodies'
   }else if(named){
    const reg=regionOf(id),sys=systems[reg]
    const count=imperialBody(id)?sys.members.filter(isImperial).length:sys.members.length
    title=sys.name
    hint=tidalParking(id,r-b.r)?b.name+' · Retrograde arrival':(reg==='sol'?'Sol':systemRange(reg))+' · '+count+(count===1?' world':' worlds')
   }else if(this.stellarPoint&&id!=='sun'){
    const height=isMassiveHole(id)?fmt(r/b.r,2)+' Rₛ':dist(r-radius(b,n))
    title=b.name+' · '+(j.frame?chartDistance(r):height)
    hint=chartDistance(this.stellarPoint.length())+' from Sol · '+(j.frame?'Open space':'Orbit')
   }else if(j===this.earthSpot?.point){
    const pass=this.earthSpot.pass
    title=passNames[pass]+' · '+dist(r-radius(b,n))
    const pole=magneticLatitude(this.hud.f.e,n)>0?'North':'South'
    hint=pass==='sunrise'?'Earth · Dawn in seconds':pole+' polar pass · '+fmt(inc,1)+'°'
   }else if(this.isBeltPass(j)){
    title='Main belt · 2.67 AU'
    hint='Flyby · Visual model, no impacts'
   }else if(j.frame){
    const pos=this.arrivalPosition(j)
    const {ra,dec}=coordinates(pos)
    title='Open space · '+chartDistance(r)
    hint=stars?'From Sol · RA '+fmt(ra,1)+'° · Dec '+fmt(Math.abs(dec)<.05?0:dec,1)+'°':'From '+b.name+' · '+fmt(inc,1)+'° incl.'
   }else{
    const height=isMassiveHole(id)?fmt(r/b.r,2)+' Rₛ':dist(r-radius(b,n))
    title=innerWidth>820?(isMassiveHole(id)?'Radius ':'Altitude ')+height+' · Inclination '+fmt(inc,1)+'°':
     height+' · '+fmt(inc,1)+'°'+(innerWidth>650?' incl.':'')
    hint=innerWidth>650?'Select another point to move it':'Tap to move point'
   }
   if(!named){
    const {x,y}=this.point(this.arrivalPosition(j))
    const color=valid?'#94edc1':'#ff967c'
    const orbit=!j.frame&&!this.barycentric&&!stars&&id===this.origin
    if(valid&&orbit)this.path(orbitLine(b,j.p,j.u,360),color,1.8,true,b.r*this.factor)
    if(hazard){
     const band=hazard.band+' ring'
     hint=hazard.node?'Hazard · Crosses the '+band:'Hazard · Inside the '+band
     if(hazard.node&&orbit)for(const sign of [-1,1]){
      const q=this.point(hazard.node.clone().multiplyScalar(sign))
      if(Math.hypot(q.x-x,q.y-y)<17)continue
      c.save();c.translate(q.x,q.y);c.rotate(Math.PI/4)
      c.fillStyle='#ffcb85';c.fillRect(-4,-4,8,8)
      c.strokeStyle='#090e17';c.lineWidth=1.5;c.strokeRect(-4,-4,8,8)
      c.restore()
     }
    }
    c.save();c.translate(x,y)
    c.shadowColor='#020815';c.shadowBlur=6
    c.lineWidth=2;c.strokeStyle=color
    c.beginPath();c.arc(0,0,9,0,TAU);c.fillStyle='#061320';c.fill();c.stroke()
    c.beginPath();c.arc(0,0,3.8,0,TAU);c.fillStyle=color;c.fill()
    if(valid&&orbit){
     c.rotate(Math.atan2(-this.yy.dot(j.u),this.xx.dot(j.u)))
     c.beginPath();c.moveTo(14,-5);c.lineTo(24,0);c.lineTo(14,5);c.closePath();c.fill()
    }else{
     c.lineWidth=1.5
     for(let i=0;i<4;i++){c.beginPath();c.moveTo(12,0);c.lineTo(17,0);c.stroke();c.rotate(TAU/4)}
    }
    c.restore()
   }
  }
  if(reason){title='Jump unavailable';hint=reason}
  const status=$('#map-detail b'),guide=$('#map-detail span')
  guide.classList.toggle('ring-risk',!!hazard)
  guide.title=hazard?'This circular orbit intersects Saturn’s '+hazard.band+' ring. Particle impacts are not simulated.':''
  if(status.textContent!==title)status.textContent=title
  if(guide.textContent!==hint)guide.textContent=hint
 }
 // Equatorial polar chart. Catalog systems retain their actual 3D offsets
 // in flight. Empty selections use the RA and radius shown on the disk.
 private rangeLabels(){
  const c=this.ctx
  c.save()
  c.font='500 '+(this.phone?10:11)+'px "IBM Plex Mono"'
  c.textAlign='center'
  for(const [d,label] of [[1,'1 ly'],[1e3,'1 kly'],[1e6,'1 Mly'],[1e9,'1 Gly']] as const){
   const r=this.log!.project(d*LIGHT_YEAR)*this.factor
   if(r<38)continue
   const w=c.measureText(label).width+14
   for(const a of [1.57,2.42,3.83,.70,4.71,5.55]){
    const x=this.cx+r*this.stretchX*Math.cos(a),y=this.cy+r*this.stretchY*Math.sin(a)
    if(x<w||x>innerWidth-w||y<(this.phone?166:144)||y>innerHeight-115)continue
    if(this.hit.some(p=>Math.hypot(x-p.x,y-p.y)<w*.6+10||
     p.width&&Math.abs(y-p.top)<p.height/2+12&&p.left<x+w/2&&p.left+p.width>x-w/2))continue
    c.fillStyle='#081523';c.fillRect(x-w/2,y-7,w,14)
    c.fillStyle='#8ca9be';c.fillText(label,x,y+3.5)
    break
   }
  }
  c.restore()
 }
 private drawStars(){
  const {f}=this.hud,{s,e}=f,c=this.ctx
  const {cx:x,cy:y}=this,span=Math.max(innerWidth,innerHeight)*2
  c.save()
  c.translate(x,y)
  c.lineWidth=1
  for(let i=0;i<24;i++){
   const a=TAU*i/24
   c.beginPath();c.moveTo(0,0);c.lineTo(span*Math.cos(a)*this.stretchX,span*Math.sin(a)*this.stretchY)
   c.strokeStyle=i%6===0?'#91b7d341':'#91b7d319';c.stroke()
  }
  let last=0
  for(let n=-2;n<=10;n++){
   const r=this.log!.project(10**n*LIGHT_YEAR)*this.factor
   if(r<27||r-last<8)continue
   last=r
   const major=n%3===0
   c.beginPath();c.ellipse(0,0,r*this.stretchX,r*this.stretchY,0,0,TAU)
   c.strokeStyle=major?'#92c4de4f':'#9dd2df1b';c.stroke()
  }
  c.restore()
  const current=regionOf(s.primary),home=systems[current]
  const atSystem=s.p.length()<Math.max(home.span*1.35,AU*140)
  const here=atSystem?home.offset:home.offset.clone().add(s.absolute(e))
  if(this.spot)this.path([here,this.arrivalPosition(this.spot)],'#92eabbca',1.45,true)
  const ship=this.point(here)
  const chart=chartRegions(current,this.destination&&regionOf(this.destination))
  $('#map-system').textContent=chart.length+' systems · Log scale'
  for(const reg of chart){
   const sys=systems[reg],p=this.point(sys.offset)
   const {x,y}=separate(this.hit,p.x,p.y,this.phone?26:31)
   if(x<-15||y<-15||x>innerWidth+15||y>innerHeight+15)continue
   const selected=this.named&&regionOf(this.named)===reg
   const local=reg===current&&atSystem
   const hover=this.hover===sys.main
   const color=selected?'#94edc1':local?'#87eafa':B[sys.focus].color
   const size=local||selected?7:hover?6:4.7
   c.save()
   if(x!==p.x||y!==p.y){
    c.strokeStyle='#98c3da9c'
    c.beginPath();c.moveTo(p.x,p.y);c.lineTo(x,y);c.stroke()
    c.fillStyle='#bce6f9';c.beginPath();c.arc(p.x,p.y,1.5,0,TAU);c.fill()
   }
   c.translate(x,y)
   const halo=c.createRadialGradient(0,0,0,0,0,size*6)
   halo.addColorStop(0,color+'ad');halo.addColorStop(.24,color+'41');halo.addColorStop(1,color+'00')
   c.fillStyle=halo;c.fillRect(-size*6,-size*6,size*12,size*12)
   c.fillStyle=color;c.beginPath();c.arc(0,0,size,0,TAU);c.fill()
   c.fillStyle='#fff';c.beginPath();c.arc(0,0,size*.68,0,TAU);c.fill()
   if(selected||local||hover){
    c.lineWidth=1.5
    c.strokeStyle=color
    if(selected)c.setLineDash([6,3])
    c.beginPath();c.arc(0,0,size+6,0,TAU);c.stroke()
   }
   c.restore()
   const note=local?isImperialRegion(reg)?'You are here · Fictional':'You are here':this.phone&&!selected?undefined:systemRange(reg)
   this.hit.push(marker(sys.main,x,y,size+5,isImperialRegion(reg)?B[sys.main].name:sys.name,selected?5:local?4:2,local||selected||hover?color:'#e4eff8',note))
  }
  if(!atSystem){
   c.fillStyle='#87eafa';c.strokeStyle='#87eafa'
   c.beginPath();c.arc(ship.x,ship.y,4,0,TAU);c.fill()
   c.beginPath();c.arc(ship.x,ship.y,8,0,TAU);c.stroke()
   c.font='600 11px Inter';c.fillText(shortVehicle[s.vehicle],ship.x-c.measureText(shortVehicle[s.vehicle]).width/2,ship.y+23)
  }
  this.names(atSystem?undefined:ship)
  this.rangeLabels()
  $('#map-state').textContent='Right ascension · Distance from Sol'
  $('#map-watch').hidden=true
  $('#map-legend').innerHTML=atSystem?'<span>Location <b>'+home.short+'</b></span><span>Systems <b>'+chart.length+'</b></span>':locationLegend(here)
  $('#map-scale').textContent=this.choosing?'Drag to pan · Scroll to zoom':'Choose a system or click in open space'
 }
 private coastPath(arc:CoastArc,disc:number){
  const c=this.ctx
  const selected=this.point(arc.cursor),end=this.point(arc.points.at(-1)!)
  const warning=!!arc.event
  const color=warning?'#ffb666':'#75eafe'
  this.path(arc.points,color,1.8,false,disc)
  // The prediction and the current craft remain separate. Hollow marks
  // denote the cursor behind the planet and the end of the computed arc.
  c.save()
  c.lineWidth=1.6;c.strokeStyle=color
  c.setLineDash(warning?[]:[3,3])
  c.beginPath();c.arc(end.x,end.y,warning?8:5.5,0,TAU);c.stroke()
  c.setLineDash([])
  if(warning){
   c.beginPath();c.moveTo(end.x-2.8,end.y-2.8);c.lineTo(end.x+2.8,end.y+2.8)
   c.moveTo(end.x+2.8,end.y-2.8);c.lineTo(end.x-2.8,end.y+2.8);c.stroke()
  }
  const {x,y,depth}=selected
  const behind=depth<0&&Math.hypot(x-this.cx,y-this.cy)<disc
  const overlap=Math.hypot(this.point(arc.points[0]).x-x,this.point(arc.points[0]).y-y)<20
  c.strokeStyle='#ffedb9';c.fillStyle='#ffedb9'
  c.beginPath();c.arc(x,y,overlap?15:8,0,TAU);c.stroke()
  if(!behind&&!overlap){
   c.beginPath();c.arc(x,y,3.8,0,TAU);c.fill()
  }
  c.restore()
 }
 draw(force=false){
  if(!this.hud.map||(!force&&performance.now()-this.last<45))return
  this.last=performance.now()
  const {f}=this.hud,{s,e,d}=f
  if(this.lastChoice!==s.primary+'_'+f.startCount)this.open()
  this.refreshPoint()
  const arc=this.coast.update(f,this.focus==='local'&&this.origin===s.primary&&!this.choosing)
  const el=elements(d.b,s.p,s.u)
  const w=innerWidth,h=innerHeight,ratio=Math.min(2,window.devicePixelRatio),canvas=this.canvas,c=this.ctx
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
   canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
  }
  const center=this.origin
  const compact=this.phone=w<760||h<515
  const x=this.cx=w*.5+this.panX,y=this.cy=h*(h<=520?.55:compact?.53:.525)+this.panY
  const radius=Math.min(w*.418,h*(compact?.335:.378),Math.max(56,y-this.panY-(h<=520?86:w<760?100:121)))
  this.factor=radius*this.scale/(this.log?.project(this.max)??this.max)
  this.stretchX=this.focus==='stars'?clamp(.405*w/radius,1,3.8):1
  this.stretchY=this.focus==='stars'?clamp(.312*h/radius,1,1.64):1
  const normal=this.normal
  this.xx=this.axis.clone().applyAxisAngle(normal,this.yaw)
  this.yy=cross(normal,this.xx).normalize().applyAxisAngle(this.xx,this.tilt)
  this.zz=cross(this.xx,this.yy)
  c.setTransform(ratio,0,0,ratio,0,0)
  const bg=c.createRadialGradient(w/2,h/2,0,w/2,h/2,Math.max(w,h)*.60)
  bg.addColorStop(0,'#0d1d2c');bg.addColorStop(1,'#02060c')
  c.fillStyle=bg;c.fillRect(0,0,w,h)
  for(const [a,b,o] of this.stars){c.fillStyle='rgba(195,215,255,'+o+')';c.fillRect(a*w,b*h,1,1)}
  this.hit=[]
  this.linerMarker=undefined
  if(this.focus==='stars'){
   $('#map-liner-find').hidden=true
   this.drawStars();this.drawSelection();return
  }
  const span=this.max*2/this.scale
  const unit=Math.pow(10,Math.floor(Math.log10(span/12)))
  const gap=unit*(span/unit>70?5:span/unit>34?2:1)
  const b1=this.axis,b2=cross(normal,b1)
  if(!this.log)for(let k=-22;k<=22;k++){
   const a=b1.clone().multiplyScalar(gap*k),b=b2.clone().multiplyScalar(gap*k)
   this.path([a.clone().addScaledVector(b2,-span),a.clone().addScaledVector(b2,span)],k===0?'#99c9e22a':'#739cbe12')
   this.path([b.clone().addScaledVector(b1,-span),b.clone().addScaledVector(b1,span)],k===0?'#99c9e22a':'#739cbe12')
  }
  if(center==='saturn'&&this.focus==='local')this.drawSaturnBands()
  if(this.choosing&&this.focus==='local'){
   const clearance=center!=='sun'?B[center].r+vehicleClearance(center,s.vehicle):0
   const r=Math.max(clearance,minimumRadius(center))*this.factor
   c.save();c.beginPath()
   c.ellipse(x,y,r,r*Math.cos(this.tilt),0,0,TAU)
   c.strokeStyle='#ffae885e';c.setLineDash([2,4]);c.stroke()
   c.restore()
  }
  const outer=exotic(center),system=this.barycentric
  const distant=s.primary==='sun'&&s.p.length()>140*AU
  const remote=regionOf(center)!==regionOf(s.primary)||distant&&(center!=='sun'||this.focus!=='local')
  // On the local chart the entire Solar System can project to one pixel.
  // Keep the Sun visible when its satellites lie inside its symbol.
  const satelliteIds=isImperial(center)?systems[regionOf(center)].members:outer?[]:ids
  const satellites=satelliteIds.filter(id=>parentOf(id)===center&&
   (this.log||e.get(id).p.distanceTo(e.get(center).p)*this.factor>Math.max(10,B[center].r*this.factor)))
  if(system){
   const sys=systems[regionOf(center)]
   for(const id of sys.members)if(exotic(id)){
    const parent=isImperial(id)?imperialOrbits[id].center:undefined
    const color=id===f.target?'#e7b670aa':'#a5c4db71'
    if(isImperial(parent)){
     // Freeze the planet's position to draw a closed satellite orbit
     // rather than the moon's drift along the planet's stellar orbit.
     const m=e.relative(id,parent,e.time)
     if(m.p.length()*this.factor>3){
      const origin=e.get(parent).p
      this.path(orbitLine(B[parent],m.p,m.v).map(p=>p.add(origin)),color,1.25)
     }
    }else this.path(traceSystem(id,f.time),color,1.25)
   }
   for(const id of sys.members)this.world(id,e.get(id).p)
  }
  for(const id of satellites){
   const m=e.relative(id,center,e.time)
   if(!this.log&&m.p.length()*this.factor>Math.max(w,h)*1.9)continue
   const active=id===f.target||id===s.primary||id===this.hover
   if(center==='sun'&&B[id].r<1.6e6&&!active)continue
   this.path(orbitLine(B[center],m.p,m.v),active?'#e7b670aa':center==='sun'?'#95bbd354':'#a5c4db71',1.2)
  }
  const prediction=this.hud.planning.active
  const trail=!system&&!remote&&prediction?.origin===center?prediction.path:undefined
  const originRadius=system?0:this.world(center,v())
  if(!remote&&(!system||isMassiveHole(d.id))&&center===s.primary&&!s.onGround&&!f.jump&&!f.falling){
   const track=arc?arc.points:orbitLine(d.b,s.p,s.u,480)
   if(arc)this.coastPath(arc,originRadius)
   else this.path(track,'#66e9f8',1.9,false,originRadius)
   if(f.lap&&track.length){
    const progress=clamp((f.time-f.lap.start)/(f.lap.end-f.lap.start))
    const traversed=track.slice(-1-Math.floor(progress*(track.length-1)))
    traversed.unshift(s.p.clone().applyAxisAngle(el.normal,-TAU*progress))
    this.path(traversed,'#adffda',3.3,false,originRadius)
    const start=this.point(traversed[0])
    c.beginPath();c.arc(start.x,start.y,3.8,0,TAU);c.fillStyle='#adffda';c.fill()
   }
   if(!arc)for(const [label,r] of [['Pe',el.pe],['Ap',el.ap]] as [string,number][]){
    if(el.e<.0005||!Number.isFinite(r)||r<=0||(this.log?.project(d.b.r+r)??(d.b.r+r))*this.factor<Math.max(42,originRadius+10))continue
    const here=this.point(el.periDir.clone().multiplyScalar((d.b.r+r)*(label==='Pe'?1:-1)))
    c.fillStyle='#cafaff';c.beginPath();c.arc(here.x,here.y,3.8,0,TAU);c.fill()
    c.font='500 11px "IBM Plex Mono"';c.fillText(label,here.x+8,here.y-7)
   }
  }
  if(trail?.length){
   const path=[delta(s.absolute(e),e.get(center).p)]
   for(const [t,x,y,z] of trail)if(t>f.time)path.push(v(x,y,z))
   this.path(path,'#ffc079',2,true,originRadius)
   const {x:tx,y:ty}=this.point(path.at(-1)!)
   if(path.length>1){
    c.save();c.translate(tx,ty)
    c.strokeStyle='#ffc079';c.lineWidth=1.6
    c.beginPath();c.arc(0,0,6,0,TAU);c.stroke()
    c.beginPath();c.arc(0,0,2.4,0,TAU);c.fillStyle='#ffdeab';c.fill()
    c.restore()
   }
  }
  for(const id of satellites)this.world(id,delta(e.get(id).p,e.get(center).p))
  // Positions in two separate star systems do not share an origin.
  const ship=remote?v():system?s.absolute(e):delta(s.absolute(e),e.get(center).p)
  const velocity=system?s.u.clone().add(e.get(s.primary).v):s.u.clone().add(delta(e.get(s.primary).v,e.get(center).v))
  const here=this.point(ship),dir=this.log?this.point(ship.clone().add(velocity)):undefined
  if(!remote&&system&&regionOf(f.target)===regionOf(d.id)&&f.target!==d.id)this.path([ship,e.get(f.target).p],'#e5b3837d',1,true)
  if(!remote&&!outer&&!trail?.length&&f.target!==s.primary&&parentOf(f.target)===center&&this.focus!=='local')this.path([ship,delta(e.get(f.target).p,e.get(center).p)],'#e5b3837d',1,true)
  const pin=remote?{x:-1e4,y:-1e4}:{...here}
  // At system scale the orbit may be smaller than the planet's symbol.
  // Keep the true position at the end of a leader and annotate beside it.
  const owner=remote?undefined:this.hit.find(p=>p.id===s.primary)??(center==='sun'?this.hit.find(p=>p.id===parentOf(s.primary)):undefined)
  if(owner&&(Math.hypot(owner.x-here.x,owner.y-here.y)<owner.rad+8||system&&(center==='gargantua'&&owner.id==='miller'||imperialBody(center)))&&owner.rad<24){
   if(system&&(center==='gargantua'||imperialBody(center))||this.log){
    // Keep the vehicle and its label clear of the tightly spaced inner
    // pair while retaining a line back to the craft's actual position.
    let best=-Infinity
    for(let i=0;i<16;i++){
     const a=TAU*i/16,px=here.x+Math.cos(a)*39,py=here.y+Math.sin(a)*39
     const gap=Math.min(...this.hit.map(h=>Math.min(Math.hypot(px-h.x,py-h.y)-h.rad,
      Math.hypot(Math.max(0,Math.abs(px-h.x)-19),py+21-h.y)-h.rad)))
     const score=gap-(px<29||px>innerWidth-29||py<104||py>innerHeight-115?100:0)
     if(score>best){pin.x=px;pin.y=py;best=score}
    }
   }else{
    pin.x+=here.x>innerWidth*.69?-22:18
    pin.y+=here.y>innerHeight*.72?-32:31
   }
   c.beginPath();c.moveTo(here.x,here.y);c.lineTo(pin.x,pin.y)
   c.strokeStyle='#87efffc9';c.lineWidth=1;c.stroke()
   c.fillStyle='#8cffff';c.beginPath();c.arc(here.x,here.y,2.1,0,TAU);c.fill()
  }
  const reserved=chartControls.map(controlBox)
  this.drawLiner(pin,originRadius,reserved)
  this.names(pin,reserved)
  c.save();c.translate(pin.x,pin.y)
  c.rotate(dir?Math.atan2(dir.y-here.y,dir.x-here.x):Math.atan2(-this.yy.dot(velocity),this.xx.dot(velocity)))
  c.beginPath();c.moveTo(12,0);c.lineTo(-8,-7);c.lineTo(-5,0);c.lineTo(-8,7);c.closePath()
  c.shadowColor='#020a19';c.shadowBlur=6;c.lineWidth=2;c.strokeStyle='#102e3e';c.stroke();c.fillStyle='#8cffff';c.fill();c.restore()
  c.fillStyle='#8ceeff';c.font='600 11px Inter';const label=f.falling?.hullLost?'Observer':shortVehicle[s.vehicle]
  c.fillText(label,pin.x-c.measureText(label).width/2,pin.y+25)
  if(f.carrier&&regionOf(f.carrier.primary)===regionOf(center)){
   const point=f.carrier.absolute(e)
   if(!system)point.sub(e.get(center).p)
   const {x,y}=this.point(point)
   if(x>0&&x<innerWidth&&y>0&&y<innerHeight){
    const same=Math.hypot(pin.x-x,pin.y-y)<65
    c.save()
    c.fillStyle='#ffcb87';c.font='600 11px Inter'
    c.shadowBlur=6;c.shadowColor='#07101a'
    if(!same){c.fillRect(x-3,y-3,6,6);c.fillText('Galactica',x+8,y+4)}
    else c.fillText('Galactica',pin.x-25,pin.y-21)
    c.restore()
   }
  }
  const q=!remote&&isMassiveHole(d.id)&&!f.jump&&!f.falling
  const watch=$('#map-watch')
  watch.hidden=!q||this.choosing||f.ap||!!s.destroyed
  if(!watch.hidden&&watch.getAttribute('aria-pressed')!==String(!!f.lap)){
   watch.setAttribute('aria-pressed',String(!!f.lap))
   watch.innerHTML=f.lap?icon('X',16)+' Stop time-lapse':icon('Play',15)+' Watch orbit'
  }
  if(arc){
   const span=travelTime(arc.end-f.time)
   $('#map-state').textContent=arc.event?arc.event+' in '+span:'Unpowered path · Next '+span
   $('#map-legend').innerHTML='<span>Low <b>'+chartDistance(arc.low)+'</b></span><span>High <b>'+chartDistance(arc.high)+'</b></span><span>'+(arc.event?'Event':'Span')+' <b>'+span+'</b></span>'
  }else if(distant){
   $('#map-state').textContent=remote?'Remote chart · Open space':'Interstellar space'
   $('#map-legend').innerHTML=locationLegend(s.p)
  }else{
   $('#map-state').textContent=remote?systems[regionOf(center)].name+' · Remote chart':this.log?'Log distance · Drag to pan':this.choosing?'Jump preview':f.falling?f.phase:prediction&&f.time<prediction.end?(trail?.length?'Planned path · ':'ETA · ')+travelTime(prediction.end-f.time)+' remaining':s.onGround?'Landed':f.jump?'Opening passage':Number.isFinite(el.ap)?'Period '+elapsed(el.period)+'  ·  e '+el.e.toFixed(4):'Escape trajectory'
   $('#map-legend').innerHTML=remote?'<span>Location <b>'+systems[regionOf(s.primary)].short+'</b></span><span>Chart <b>'+systems[regionOf(center)].short+'</b></span>':f.falling?'<span>Radius <b>'+radiusLabel(f.falling)+'</b></span><span>Observer <b>'+elapsed(f.falling.properTime)+'</b></span>':
   q?'<span>Radius <b>'+fmt(d.r/d.b.r,2)+' Rₛ</b></span><span>Phase <b>'+azimuth(f)+'</b></span><span>Period <b>'+periodLabel(f.orbitPeriod)+'</b></span>':
   (!system&&!s.onGround&&s.primary===center?'<span>Pe <b>'+chartDistance(el.pe)+'</b></span><span>Ap <b>'+(Number.isFinite(el.ap)?chartDistance(el.ap):'Escape')+'</b></span>':'<span>Target <b>'+B[f.target].name+'</b></span>')+'<span>Δv <b>'+fmt(s.deltaV/1e3,2)+' km/s</b></span>'
  }
  this.drawSelection()
  const size=gap*this.factor
  $('#map-scale').innerHTML=this.log?'Log scale · Drag to pan':'<span style="width:'+size*2+'px"></span>'+chartDistance(gap*2)
 }
}
