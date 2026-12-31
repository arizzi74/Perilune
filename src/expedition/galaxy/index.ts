import {isCloud} from '../environment/routes'
import type {Flight} from '../../sim/flight'
import {Id,systems,regionOf,canLand,B,destinations} from '../../sim/world'
import {icon,fmt,esc,dist} from '../../ui/icons'
import {imperialMatches} from '../../ui/map-imperium'
import {galaxyAddress,isGalaxyBody} from './ids'
import {ensureGalaxyBody} from './install'
import {galaxyFilters,GalaxyFilter,bodyAt,bodyKind,systemAt,isStar,EARTH_R,SOLAR_R} from './model'
import {fromInertial,addressLabel,coordinates} from './spatial'
import {candidates,connect,destinationLabel,fromId,locationSyntax,normalize,selectionIndex} from './lookup'
import {Chart,Selection} from './chart'
import {portrait} from './portrait'
import {DiscoveryLog} from './log'
import {template,about,tool} from './template'
import {survey,firstSurvey} from './surveyor'
import {checkSortie,landingRestriction,type Advice} from './advisory'
import './galaxy.css'
export {ensureGalaxyBody} from './install'
export {galaxyFilters,type GalaxyFilter} from './model'

export type GalaxyVisit={address:number,body:Id,name:string,system:string,landed:boolean,time:number}
export type GalaxyOptions={
 onPath?(id:string):void
 onAtlas?(query:string):void
 onClose?():void
 onJump?(target:Id):void
 onDiscovery?(visit:GalaxyVisit):void
 toast?(message:string):void
}

const isFilter=(value:string):value is GalaxyFilter=>(galaxyFilters as readonly string[]).includes(value)
const luminosity=(n:number)=>n<.0001?n.toExponential(2):fmt(n,n<.1?4:2)
const distance=(ly:number)=>fmt(ly,ly<10?2:ly<100?1:0)+' ly'
const period=(days:number)=>days>1000?fmt(days/365.25,1)+' yr':days<1?fmt(days*24,1)+' h':fmt(days,days<100?1:0)+' d'
const stat=(key:string,value:string)=>'<div><dt>'+key+'</dt><dd>'+value+'</dd></div>'
const aliases:Record<string,GalaxyFilter>={temperate:'habitable',water:'ocean',volcano:'volcanic','gas-giant':'giant','ice-giant':'giant',dwarf:'white-dwarf',bookmarks:'saved',discoveries:'visited'}

export class GalaxyExplorer{
 private root?:HTMLDialogElement
 private chart?:Chart
 private log=new DiscoveryLog()
 private paused=false
 private filter:GalaxyFilter='all'
 private deck:Selection[]=[]
 private choice!:Selection
 private known=new Map<string,Selection>()
 private current=''
 private counter=0
 private warning=0
 private cancelEstimate?:()=>void
 private mode:'saved'|'visited'='visited'
 private alertText=''
 private list:Selection[]=[]
 private cursor=-1
 private atlasQuery=''
 constructor(private f:Flight,private options:GalaxyOptions={}){}
 get shown(){return !!this.root?.open}
 addressOf(id:Id){return galaxyAddress(id)}
 private find<T extends HTMLElement=HTMLElement>(selector:string){return this.root!.querySelector<T>(selector)!}
 private get search(){return this.find<HTMLInputElement>('.gx-search input')}
 private get drawer(){return this.find('.gx-drawer')}
 private get filterInput(){return this.find<HTMLSelectElement>('.gx-filter select')}
 private get place(){
  const code=regionOf(this.f.s.primary)
  const p=fromInertial(this.f.s.absolute(this.f.e).add(systems[code].offset))
  return p.length()>80000?undefined:p
 }
 private notice(message:string){
  if(!this.shown){this.options.toast?.(message);return}
  clearTimeout(this.warning)
  const el=this.find('.gx-alert')
  el.textContent=message;el.hidden=false
  this.warning=window.setTimeout(()=>el.hidden=true,4400)
 }
 private setView(system:boolean){
  for(const key of ['orbits','disk'])this.find('[data-gx="'+key+'"]').setAttribute('aria-pressed',String((key==='orbits')===system))
  this.root!.classList.toggle('gx-system',system)
 }
 private build(){
  const d=this.root=document.createElement('dialog')
  d.id='galaxy'
  d.setAttribute('aria-labelledby','gx-title')
  d.innerHTML=template()
  document.body.append(d)
  d.addEventListener('cancel',e=>{
   e.preventDefault()
   if(!this.drawer.hidden)this.drawer.hidden=true
   else if(this.root?.classList.contains('gx-cloud-mode'))this.cloudMode(false)
   else if(!this.find('.gx-results').hidden)this.closeSearch()
   else this.close()
  })
  d.addEventListener('click',e=>{
   const target=e.target as Element
   if(!target.closest('.gx-search'))this.closeSearch()
   const key=target.closest<HTMLElement>('[data-gx]')?.dataset.gx
   if(key)this.action(key)
  })
  d.querySelector('form')!.addEventListener('submit',e=>{
   e.preventDefault()
   const active=this.cursor>=0?this.find('.gx-results').querySelectorAll('button')[this.cursor]:undefined
   if(active)active.click()
   else this.resolve(this.search.value)
  })
  this.search.addEventListener('input',()=>this.suggestions())
  this.search.addEventListener('focus',()=>{if(this.choice)this.suggestions()})
  this.search.addEventListener('keydown',e=>{
   if(e.key==='Escape'){
    e.preventDefault()
    this.closeSearch();this.search.blur()
    return
   }
   if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return
   e.preventDefault()
   if(this.find('.gx-results').hidden)this.suggestions()
   const rows=this.find('.gx-results').querySelectorAll('button')
   if(!rows.length)return
   const direction=e.key==='ArrowDown'?1:-1
   this.cursor=this.cursor<0?(direction>0?0:rows.length-1):(this.cursor+direction+rows.length)%rows.length
   rows.forEach((row,i)=>row.setAttribute('aria-selected',String(i===this.cursor)))
   const chosen=rows[this.cursor]
   this.search.setAttribute('aria-activedescendant',chosen.id)
   chosen.scrollIntoView({block:'nearest'})
  })
  this.filterInput.addEventListener('change',()=>{
   const value=this.filterInput.value
   if(isFilter(value))this.populate(value)
  })
 }
 open(address?:number|string){
  if(this.f.jump||this.f.falling||this.f.plunge){this.notice('Wait for the current flight sequence to finish.');return}
  if(!this.root)this.build()
  if(!this.shown){
   this.paused=this.f.paused
   this.f.paused=true
   this.root!.showModal()
   this.root!.focus({preventScroll:true})
   this.closeSearch()
   try{
    this.chart??=new Chart(this.find('.gx-stage'),{
     select:p=>this.select(p),view:s=>this.setView(s),now:()=>this.f.time,
     pickCloud:id=>this.enterPath(id),
     pickHome:()=>this.notice('Sol · Use Return to Earth to jump home.'),
     alert:message=>this.notice(message)
    })
   }catch{
    this.notice('The 3D display could not start. Search and flight controls are available.')
   }
  }
  this.drawer.hidden=true
  this.closeSearch()
  this.cloudMode(false)
  const filter=typeof address==='string'?isFilter(address)?address:Object.hasOwn(aliases,address)?aliases[address]:undefined:undefined
  const local=fromId(this.f.s.primary)
  if(address==='nebulae'||address==='paths'){
   this.populate('all')
   this.cloudMode(true)
  }else if(filter)this.populate(filter)
  else if(address!==undefined){
   this.populate('all')
   const direct=connect(address)
   if(direct)this.select(direct)
   else this.resolve(String(address))
  }else if(local){
   this.populate('all');this.select(local)
  }else if(this.choice)this.select(this.choice)
  else this.populate('all')
 }
 interrupt(){if(this.shown)this.paused=true}
 close(){
  if(!this.shown)return
  this.cancelEstimate?.()
  this.chart?.hide()
  clearTimeout(this.warning)
  this.find('.gx-alert').hidden=true
  this.root!.close()
  this.f.paused=this.paused
  this.options.onClose?.()
 }
 dispose(){
  this.close();this.chart?.dispose();this.root?.remove()
  this.chart=undefined;this.root=undefined
 }
 tick(){
  const {s,jump}=this.f,id=s.primary
  if(jump||s.destroyed||!isGalaxyBody(id)){this.current='';return}
  const key=id+Number(s.onGround)
  if(key===this.current)return
  this.current=key
  if(!this.log.visit(id,s.onGround))return
  const address=galaxyAddress(id)!,system=systemAt(address)
  this.options.onDiscovery?.({address,body:id,name:B[id].name,system:system.name,landed:s.onGround,time:this.f.time})
 }
 jump(address:number,body:Id){
  if(this.addressOf(body)!==address||!ensureGalaxyBody(body)){
   this.notice('That address does not contain this world.');return false
  }
  return this.navigate(body,'warp')
 }
 private navigate(body:Id,mode:'warp'|'land'|'launch'){
  const prev=this.f.guidance,reason=this.f.navigate(mode,body)
  if(!this.f.ap||prev===this.f.guidance){this.notice(reason);return false}
  this.paused=false
  this.close()
  this.options.onJump?.(body)
  return true
 }
 private populate(filter:GalaxyFilter,page=0){
  this.filterInput.value=this.filter=filter
  this.deck=survey(filter,this.log,page)
  if(!this.deck.length){
   this.filterInput.value=this.filter='all'
   this.deck=survey('all',this.log)
   this.notice(filter==='visited'?'Visit a system to add it to your log.':'Save a destination to add it to bookmarks.')
  }
  this.chart?.view(false)
  this.chart?.reset()
  const first=this.deck[0]??connect(firstSurvey)!
  this.select(first)
 }
 private cloudMode(on:boolean){
  if(this.root!.classList.contains('gx-cloud-mode')===on)return
  this.root!.classList.toggle('gx-cloud-mode',on)
  this.find('[data-gx=clouds]').setAttribute('aria-pressed',String(on))
  this.drawer.hidden=true
  this.chart?.highlightClouds(on)
 }
 private enterPath(id:string){
  if(!this.options.onPath||(!isCloud(id)&&id!=='paths'))return
  this.close()
  this.options.onPath(id)
 }
 private select(p:Selection){
  this.cloudMode(false)
  this.choice=p
  this.known.set(p.body.id,p)
  if(this.known.size>160)this.known.delete(this.known.keys().next().value!)
  this.chart?.refresh(p,this.deck,this.filter,this.place)
  this.detail()
 }
 private detail(){
  this.cancelEstimate?.()
  this.cancelEstimate=undefined
  const {system:s,body:b}=this.choice
  const primary=s.stars[0],star=isStar(b),seen=this.log.seen(b.id)
  const marked=this.log.has(b.id),local=this.f.s.primary===b.id
  const panel=this.find('.gx-readout')
  const km=b.radius/1000,gravity=b.mu/b.radius**2
  const air=star?'':b.giant?'Hydrogen & helium':b.air?(b.pressure/100000).toFixed(2)+' bar':'Airless'
  const metrics=
   (star?stat('Temperature',fmt(b.temperature)+' K')+stat('Luminosity',luminosity(b.luminosity)+' L☉')+
    stat('Mass',fmt(b.mass,2)+' M☉')+stat('Radius',fmt(b.radius/SOLAR_R,b.radius/SOLAR_R<.1?3:2)+' R☉'):
    stat('Model temp.',fmt(b.temperature)+' K')+stat('Gravity',fmt(gravity,2)+' m/s²')+
    stat('Atmosphere',air)+stat('Orbital period',period(b.days)))
  const orbit=star?fmt(km)+' km radius':fmt(b.radius/EARTH_R,2)+' R⊕ · '+fmt(b.au,b.au<.1?3:2)+' AU'
  const stars=s.stars.length===1?bodyKind(primary):'Binary stars'
  const where=this.place
  const travel=local?'Here':regionOf(this.f.s.primary)===s.region?
   dist(this.f.s.relative(this.f.e,b.id).length()):where?distance(s.pos.distanceTo(where)):'Distant'
  const prior=selectionIndex(this.deck,this.choice)
  const siblings=[...s.stars,...s.planets].map(p=>{
   const tag=p.name===s.name?'A':p.name.slice(-1)
   return '<button data-gx="body/'+p.id+'" title="'+p.name+' · '+bodyKind(p)+'" aria-label="'+p.name+'" aria-pressed="'+(p.id===b.id)+'"><img alt="" src="'+portrait(p)+'"><span>'+tag+'</span></button>'
  }).join('')
  this.find('.gx-log em').textContent=String(this.log.visitedCount)
  panel.innerHTML=`
   <div class="gx-row gx-browse">
    <small>System ${prior>=0?' · '+String(prior+1).padStart(2,'0')+' / '+String(this.deck.length).padStart(2,'0'):''}</small>
    <div>${tool('prev','ArrowLeft','Previous system')}${tool('next','ArrowRight','Next system')}${tool('shuffle','RotateCw','Find another system')}</div>
   </div>
   <div class="gx-row gx-name"><h2>${s.name}</h2><strong title="Distance from your position">${travel}</strong></div>
   <div class="gx-description">${stars} · ${s.planets.length} planets <span>Simulated</span></div>
   <div class="gx-key">
    <button data-gx="copy" title="Copy destination address">${icon('Crosshair',15)}${destinationLabel(this.choice)}</button>
    <button data-gx="coords" title="Copy galactic coordinates">${coordinates(s.pos)} ly</button>
   </div>
   <div class="gx-members" role="group" aria-label="Choose a body in this system">${siblings}</div>
   <div class="gx-world">
    <button class="gx-portrait" data-gx="orbits" aria-label="See ${b.name} in system view"><img style="--gx-tint:${b.color}" src="${portrait(b,204)}" alt=""></button>
    <div><small>${seen?.landed?'Landed':seen?.visited?'Visited':!star&&b.habitable?'Temperate prospect':star?'Star':'Planet'}</small><h3>${b.name}</h3>
    <p>${bodyKind(b)}</p><p>${orbit}</p></div>
    <div class="gx-pins"><button class="gx-save" data-gx="save" aria-label="${marked?'Remove bookmark':'Save destination'}" aria-pressed="${marked}" title="${marked?'Remove bookmark':'Save destination'}">
     <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="${marked?'currentColor':'none'}" stroke-linejoin="round"><path d="M6 3H18V21L12 16L6 21Z"/></svg>
    </button>
    <button class="gx-link" data-gx="link" aria-label="Copy destination link" title="Copy destination link">
     <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M10 6l2-2a5.65 5.65 0 1 1 8 8l-3 3a5.65 5.65 0 0 1-8 0M14 18l-2 2a5.65 5.65 0 0 1-8-8l3-3a5.65 5.65 0 0 1 8 0"/></svg>
    </button></div>
   </div>
   <dl class="gx-stats">${metrics}</dl>
   ${!star&&b.habitable?'<p class="gx-prospect">'+fmt(b.flux,2)+'× Earth’s starlight · Life isn’t modeled.</p>':''}
   <div class="gx-safety" role="status"></div>
  `
  const grounded=this.f.s.onGround
  const action=!local?grounded?'Launch and jump':'Jump to orbit':grounded?'Launch to orbit':'Land on '+b.name
  this.find('.gx-confirm').innerHTML=`
   <button class="gx-jump" data-gx="jump">${icon(local?'Rocket':'ChevronsRight',20)}${action}</button>
   <button class="gx-home" data-gx="${this.f.s.primary==='earth'?'close':'earth'}">${icon(this.f.s.primary==='earth'?'ArrowLeft':'Earth',16)}${this.f.s.primary==='earth'?'Back to flight':grounded?'Launch and return to Earth':'Return to Earth'}</button>
  `
  const safety=this.find('.gx-safety')
  const go=this.find<HTMLButtonElement>('.gx-jump')
  const back=()=>{
   go.dataset.gx='close'
   go.innerHTML=icon('ArrowLeft',20)+'Return to flight'
  }
  const explain=(t:string,status:Advice='blocked')=>{
   if(!safety.isConnected)return
   const warn=status==='blocked'||status==='caution'
   safety.classList.toggle('gx-caution',warn)
   safety.innerHTML=icon(warn?'Info':status==='checking'?'Activity':'Check',16)+'<span>'+esc(t)+'</span>'
   this.alertText=status==='caution'?t:''
   if(local&&!grounded){
    go.disabled=status==='checking'
    if(status==='blocked')back()
   }
  }
  const ended=this.f.s.destroyed?'Start a new flight before setting a course.':
   grounded&&this.f.s.primary==='earth'?'Earth recovery complete. Start a new flight to travel.':
   grounded&&!this.f.s.prop?'No propellant remaining for launch.':''
  if(ended){
   explain(ended)
   back()
   this.find('.gx-home').hidden=true
   return
  }
  const restricted=landingRestriction(this.f,!star&&b.air)
  if(star)explain('Stellar orbit · No surface operations.')
  else if(b.giant)explain('Giant atmosphere · Entry is one-way.')
  else if(!b.landable)explain('Orbital survey only. Guided landing unavailable.')
  else if(grounded&&local)explain('Landed · Launch before interstellar flight.','ready')
  else if(restricted)explain(restricted)
  else{
   explain('Checking landing and return fuel…','checking')
   this.cancelEstimate=checkSortie(this.f,b.id,explain)
  }
 }
 private closeSearch(){
  this.find('.gx-results').hidden=true
  this.search.value=''
  this.cursor=-1
  this.search.setAttribute('aria-expanded','false')
  this.search.removeAttribute('aria-activedescendant')
 }
 private nameMatches(text:string){
  const pool=[this.choice,...[...this.known.values()].reverse(),...this.deck,...this.log.list('saved'),...this.log.list('visited')]
  return candidates(text,pool)
 }
 private atlasMatch(text:string){
  if(!this.options.onAtlas||!text)return ''
  const q=normalize(text)
  if(q==='sol'||q==='solarsystem')return 'Earth'
  const exact=destinations.find(id=>normalize(B[id].name)===q||normalize(id)===q)
  if(exact)return B[exact].name
  if(locationSyntax(text)||!q)return ''
  if(q.length>=3&&destinations.some(id=>normalize(B[id].name).startsWith(q)))return text
  // Forward fictional names and aliases to the same chart search as
  // nearby real stars. They do not have generated Milky Way addresses.
  const match=imperialMatches(text)[0]
  return match&&(match.rank===0||q.length>=3&&match.rank===1)?text:''
 }
 private atlas(text:string){
  if(!text||!this.options.onAtlas)return
  this.closeSearch()
  this.close()
  this.options.onAtlas(text)
 }
 private suggestions(){
  const text=this.search.value.trim(),direct=connect(text),location=locationSyntax(text)
  const rows=this.find('.gx-results')
  this.list=direct?[direct]:location?[]:this.nameMatches(text)
  this.atlasQuery=this.atlasMatch(text)
  this.cursor=-1
  this.search.removeAttribute('aria-activedescendant')
  this.search.setAttribute('aria-expanded','true')
  rows.hidden=false
  const hint=location&&!direct?'Check the address (MW 1–100,000,000,000), planet letter or X, Y, Z in ly.':
   text&&!this.list.length&&!this.atlasQuery?'No match in this chart or your discoveries. Try MW 1 or 26500, 0, 57.':
   direct?'Select to review before jumping. A and B are stars. Lowercase letters mark planets.':
   'Find charted or saved names, an MW address or X, Y, Z in ly. Try MW 1 b.'
  rows.innerHTML=this.list.map((p,i)=>
   '<button type="button" data-gx="result/'+i+'"><img alt="" src="'+portrait(p.body,48)+'"><b>'+p.body.name+'<em>'+bodyKind(p.body)+'</em></b><span>'+destinationLabel(p)+'</span></button>').join('')+
   (this.atlasQuery?'<button type="button" data-gx="atlas">'+icon('Telescope',16)+'<b>'+esc(this.atlasQuery)+'</b><span>Open Star atlas</span></button>':'')+
   '<p>'+hint+'</p>'
  rows.querySelectorAll('button').forEach((row,i)=>{
   row.id='gx-option-'+i
   row.setAttribute('role','option');row.setAttribute('aria-selected','false')
  })
 }
 private resolve(value:string){
  const text=value.trim(),direct=connect(text)
  const atlas=this.atlasMatch(text)
  const found=direct??(normalize(text)&&!locationSyntax(text)?this.nameMatches(text)[0]:undefined)
  if(!direct&&atlas&&(!found||normalize(found.body.name)!==normalize(text))){this.atlas(atlas);return}
  if(!found){this.notice('No match. Enter an MW address or X, Y, Z in light-years.');return}
  this.search.blur()
  this.closeSearch()
  this.drawer.hidden=true
  this.filter=this.filterInput.value='all'
  this.deck=survey('all',this.log)
  this.chart?.view(false);this.chart?.reset()
  this.select(found)
 }
 private displayLog(mode:'visited'|'saved'){
  this.mode=mode
  const entries=this.log.list(mode)
  this.drawer.hidden=false
  this.drawer.innerHTML=`
   <div class="gx-drawer-head"><h2>Discoveries</h2>${tool('dismiss','X','Close discoveries')}</div>
   <div class="gx-logtabs"><button data-gx="visited" aria-pressed="${mode==='visited'}">Visited</button><button data-gx="saved" aria-pressed="${mode==='saved'}">Bookmarks</button></div>
   <div class="gx-loglist">${entries.map(({system:s,body:b})=>
    '<button data-gx="recall/'+b.id+'"><img alt="" loading="lazy" src="'+portrait(b,54)+'"><span><strong>'+b.name+'</strong><em>'+bodyKind(b)+' · '+addressLabel(s.address)+'</em></span>'+
    (this.log.seen(b.id)?.landed?icon('ArrowDownToLine',15):'')+icon('ChevronRight',16)+'</button>').join('')||
    '<p>'+(mode==='saved'?'Bookmark a world to revisit it here.':'Jump to a system to record your first discovery.')+'</p>'}</div>
   <p class="gx-location">${this.log.stored?'Saved in this browser.':'Browser storage unavailable. Changes last for this session.'}</p>
  `
 }
 private async copy(text:string){
  try{await navigator.clipboard.writeText(text);this.notice('Copied '+text)}
  catch{this.notice(text)}
 }
 private action(key:string){
  const [cmd,arg]=key.split('/'),{system:s,body:b}=this.choice
  switch(cmd){
   case 'close':this.close();break
   case 'dismiss':
    if(!this.drawer.hidden)this.drawer.hidden=true
    else this.cloudMode(false)
    break
   case 'clouds':this.cloudMode(!this.root!.classList.contains('gx-cloud-mode'));break
   case 'cloud':this.enterPath(arg);break
   case 'info':this.drawer.innerHTML=about;this.drawer.hidden=false;break
   case 'log':this.displayLog(this.mode);break
   case 'saved':case 'visited':this.displayLog(cmd);break
   case 'save':{
    const added=this.log.toggle(b.id)
    if(this.filter==='saved'){
     this.deck=this.log.list('saved')
     if(!this.deck.length){
      this.filterInput.value=this.filter='all'
      this.deck=survey('all',this.log)
     }
     this.chart?.refresh(this.choice,this.deck,this.filter,this.place)
    }
    this.detail()
    this.notice(this.log.stored?(added?'Saved ': 'Removed ')+b.name+(added?' to bookmarks.':' from bookmarks.'):'Changes last for this session.')
    break
   }
   case 'jump':
    if(this.f.s.primary!==b.id)this.jump(s.address,b.id)
    else if(this.f.s.onGround)this.navigate(b.id,'launch')
    else if(!canLand(b.id)||landingRestriction(this.f,!isStar(b)&&b.air))this.close()
    else if(this.alertText){
     const safety=this.find('.gx-safety')
     safety.innerHTML=esc(this.alertText)+'<button data-gx="confirm-land">Land anyway</button>'
     safety.scrollIntoView({block:'nearest'})
    }else this.navigate(b.id,'land')
    break
   case 'confirm-land':this.navigate(b.id,'land');break
   case 'earth':this.navigate('earth','warp');break
   case 'disk':case 'orbits':this.cloudMode(false);this.chart?.view(cmd==='orbits');break
   case 'focus':this.chart?.focus();break
   case 'fit':this.chart?.reset();break
   case 'in':case 'out':this.chart?.magnify(cmd==='in'?1.72:1/1.72);break
   case 'prev':case 'next':{
    const n=this.deck.length,i=selectionIndex(this.deck,this.choice)
    if(!n){this.populate('all');break}
    this.select(this.deck[i<0?(cmd==='prev'?n-1:0):(i+(cmd==='prev'?-1:1)+n)%n])
    break
   }
   case 'shuffle':this.populate(this.filter,++this.counter);break
   case 'body':{
    const body=bodyAt(s,arg)
    if(body)this.select({system:s,body})
    break
   }
   case 'result':if(this.list[+arg])this.resolve(this.list[+arg].body.id);break
   case 'recall':this.drawer.hidden=true;this.resolve(arg);break
   case 'copy':void this.copy(destinationLabel(this.choice));break
   case 'atlas':this.atlas(this.atlasQuery);break
   case 'link':{
    const url=new URL(location.pathname,location.origin)
    url.searchParams.set('galaxy',b.id)
    void this.copy(url.href)
    break
   }
   case 'coords':void this.copy(coordinates(s.pos));break
  }
 }
}
