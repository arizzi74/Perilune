import './tour.css'
import * as expedition from './program'
import * as tutorial from './lesson'
import * as liftoff from './liftoff'
import * as passage from './passage'
import * as beyond from './beyond'
import * as spacetime from './spacetime'
import * as heighliners from './heighliners'
import * as imperium from './imperium'
import {ArrowUpRight,Download,Play,AudioLines,Link,Check,BookOpen} from 'lucide'
const glyphs={out:ArrowUpRight,play:Play,download:Download,wave:AudioLines,link:Link,check:Check,book:BookOpen}
function icon(key:keyof typeof glyphs){
 const paths=glyphs[key].map(([tag,props])=>'<'+tag+' '+Object.entries(props).map(([k,v])=>k+'="'+v+'"').join(' ')+' />')
 return '<svg viewBox="0 0 24 24" fill="'+(key==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="20" height="20" aria-hidden="true">'+paths.join('')+'</svg>'
}
const el=<E extends HTMLElement=HTMLElement>(s:string)=>document.querySelector<E>(s)!
const video=el<HTMLVideoElement>('video'),premiere=el('.premiere'),action=el<HTMLAnchorElement>('.action')
const launch=el<HTMLAnchorElement>('.launch')
const list=el('#chapters'),fallback=el('.fallback'),photo=el('.fallback-image')
const permalink=el<HTMLAnchorElement>('.permalink')
const edition=el<HTMLSelectElement>('#edition')
const films={
 return:{
  timeline:tutorial,film:'lesson',title:'Coming home',subject:'Return to Earth from 420 km up',
  description:'Return to Earth from 420 km up in Perilune. Practice each stage from the burn to splashdown.',
  videoLabel:'Coming home, a return flight to Earth',route:'./?burn=entry',action:'Prepare entry',
  note:'Parts of the return flight are sped up.',download:'Perilune-Coming-home.mp4'
 },
 launch:{
  timeline:liftoff,film:'liftoff',title:'Liftoff',subject:'Starship from Texas to Earth orbit',
  description:'Follow Starship from Texas to Earth orbit in Perilune. Practice each stage from countdown to orbital insertion.',
  videoLabel:'Liftoff, a Starship launch from Texas to Earth orbit',route:'./?launch=day',action:'Open launch pad',
  note:'Parts of the ascent are sped up.',download:'Perilune-Liftoff.mp4'
 },
 webgpu:{
  timeline:passage,film:'webgpu',title:'Passage',subject:'Native WebGPU flight preview',
  description:'Four scenes from Perilune’s native WebGPU flight preview. Watch an Earth entry, Jupiter’s Great Red Spot, Saturn’s A ring, and a dimensional jump to Cygnus X-1.',
  videoLabel:'Passage, four scenes from Perilune’s native WebGPU flight preview',
  route:passage.chapters[0].route,action:passage.chapters[0].action,
  note:'Recorded frame by frame in WebGPU. Jupiter’s weather is shown at 43,200×. Music is Perilune’s original Passage cue.',
  download:'Perilune-Passage.mp4'
 },
 beyond:{
  timeline:beyond,film:'beyond',title:'Beyond',subject:'Aurora and Lyra between galaxies',
  description:'Travel through Andromeda and the Choir Gate with Aurora, then fly Lyra past Sombrero and over Pelagos. Eight playable scenes captured in Perilune’s native WebGPU renderer.',
  videoLabel:'Beyond, an intergalactic flight aboard Aurora and Lyra',
  route:beyond.chapters[0].route,action:beyond.chapters[0].action,
  note:'Eight flights in the native WebGPU renderer. Original score and English captions.',
  download:'Perilune-Beyond.mp4'
 },
 spacetime:{
  timeline:spacetime,film:'spacetime',title:'Spacetime',subject:'Seven interactive journeys',
  description:'Pilot Lyra through a wormhole and a projection of a fourth dimension, then fly Asterion through a repeating universe. All seven scenes are playable in Perilune.',
  videoLabel:'Spacetime, seven playable journeys through space and time',
  route:spacetime.chapters[0].route,action:spacetime.chapters[0].action,
  note:'Recorded in WebGPU with cockpit sound and English captions. Pause anywhere and choose Pilot to take the controls.',
  download:'Perilune-Spacetime.mp4'
 },
 heighliners:{
  timeline:heighliners,film:'heighliners',title:'Heighliners',subject:'Earth to Saturn aboard Asterion',
  description:'Fly Asterion through a Heighliner from Earth orbit to Saturn. Watch six playable chapters, then take the controls at any point in the transit.',
  videoLabel:'Heighliners, Asterion in transit from Earth to Saturn',
  route:heighliners.chapters[0].route,action:heighliners.chapters[0].action,
  note:'Recorded in WebGPU with original onboard sound effects. The 24-second transit plays at 2× speed. Pause to take the controls.',
  download:'Perilune-Heighliners.mp4'
 },
 imperium:{
  timeline:imperium,film:'imperium',title:'Worlds of Dune',subject:'Five worlds · Three ships',
  description:'Travel through a Heighliner from Caladan to Arrakis. Fly over five fictional worlds, from the Shield Wall to the workshops of Ix, in seven playable chapters.',
  videoLabel:'Worlds of Dune, seven flight chapters in the fictional Imperium',
  route:'./?imperium=all',action:'Explore Dune',
  note:'WebGPU footage with stereo flight sounds and English captions. Choose a chapter to fly its route or explore all 240 worlds.',
  download:'Perilune-Worlds-of-Dune.mp4'
 }
}
const query=new URLSearchParams(location.search),requestedFilm=query.get('lesson')
const active=requestedFilm&&Object.hasOwn(films,requestedFilm)?requestedFilm as keyof typeof films:'expedition'
const details=active==='expedition'?null:films[active]
const lesson=active==='return'||active==='launch'
const {chapters,atTime,stamp,endCard,total,fps}=details?.timeline??expedition
type Chapter=typeof chapters[number]
const film=details?.film??'expedition'
const files={hd:film+'.mp4',lite:film+'-480.mp4',full:film+'-1080.mp4'}
const full=active==='beyond'
const spacetimeFilm=active==='spacetime'
const heighlinerFilm=active==='heighliners'
const duneFilm=active==='imperium'
const pilotAt=spacetimeFilm?spacetime.takeControls:heighlinerFilm?heighliners.takeControls:undefined
const qualityLink=full||spacetimeFilm||heighlinerFilm||duneFilm
if(full)edition.add(new Option('Full HD · 1080p','full'),0)
if(spacetimeFilm)el<HTMLOptionElement>('#edition option[value="hd"]').textContent='HD · 900p'
const request=query.get('quality')
const connection=(navigator as Navigator&{connection?:{saveData?:boolean,effectiveType?:string}}).connection
const save=connection?.saveData||['slow-2g','2g','3g'].includes(connection?.effectiveType||'')
// A large high-density screen can resolve the native flight frames.
// Respect Save Data, and attach no video until the first playback gesture.
const large=matchMedia('(pointer: fine)').matches&&innerWidth*devicePixelRatio>=1600
edition.value=request&&Array.from(edition.options).some(o=>o.value===request)?request:save?'lite':full&&large?'full':'hd'
function movie(quality=edition.value){return quality==='full'?files.full:quality==='lite'?files.lite:files.hd}
function updateDownload(){
 if(!qualityLink)return
 const link=el<HTMLAnchorElement>('a[download]')
 const quality=edition.value==='photo'?(full?'full':'hd'):edition.value
 const resolution=quality==='full'?1080:quality==='lite'?480:spacetimeFilm?900:720
 link.href='./'+movie(quality)
 link.title='Download '+details?.title+' · '+resolution+'p'
 link.setAttribute('aria-label',link.title)
}
const otherFilms=(['expedition',...Object.keys(films)] as ('expedition'|keyof typeof films)[]).filter(id=>id!==active)
const filmLinks=Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-film-link]'))
while(filmLinks.length<otherFilms.length){
 const link=document.createElement('a')
 link.dataset.filmLink=''
 filmLinks.at(-1)!.after(link)
 filmLinks.push(link)
}
for(const [i,target] of otherFilms.entries())filmLinks[i].textContent=target==='expedition'?'Expedition':films[target].title
function linkFilms(quality:string|null){
 for(const [i,target] of otherFilms.entries()){
  const params=new URLSearchParams()
  if(target!=='expedition')params.set('lesson',target)
  if(quality)params.set('quality',quality==='full'?'hd':quality)
  const search=params.toString()
  filmLinks[i].href='./tour.html'+(search?'?'+search:'')
  if(target==='imperium')el<HTMLAnchorElement>('#watch-imperium').href=filmLinks[i].href
 }
}
linkFilms(request===edition.value?request:null)
if(details){
 document.body.classList.add(lesson?'lesson':'passage')
 document.title=details.title+' · Perilune'
 el<HTMLMetaElement>('meta[name=description]').content=details.description
 el('.brand span').textContent=el('h1').textContent=details.title
 launch.href=details.route
 el('.launch span').textContent=details.action
 if(lesson)el('#screen').setAttribute('aria-label','Flight school')
 video.setAttribute('aria-label',details.videoLabel)
 el('#flash-note').hidden=true
 const caption=el('#lesson-caption')
 caption.textContent=details.subject
 caption.hidden=false
 el('.play').setAttribute('aria-describedby','lesson-caption')
 if(lesson)el('.list-top h2').textContent='Flight steps'
 if(heighlinerFilm){
  document.body.classList.add('heighliners')
  el('.list-top h2').textContent='Chapters'
  el('aside').setAttribute('aria-label','Heighliner chapters')
 }
 if(duneFilm){
  document.body.classList.add('imperium')
  el('#watch-imperium').hidden=true
  el('.dune-guides').hidden=false
  el<HTMLAnchorElement>('header .guide').href='./pilot-guide.pdf#page=30'
  el('.list-top h2').textContent='Chapters'
  el('aside').setAttribute('aria-label','Worlds of Dune chapters')
  el('#screen').setAttribute('aria-label','Worlds of Dune gameplay film')
  el('#title').setAttribute('aria-live','polite')
  el('#flash-note').textContent='Lightning at 0:21'
  el('#flash-note').hidden=false
  el('.play').setAttribute('aria-describedby','lesson-caption flash-note')
  const sources=el<HTMLAnchorElement>('footer a[href$="#director"]')
  sources.href='./sources.html#imperium'
  sources.textContent='Atlas sources'
 }
 el('footer p').textContent=(active==='webgpu'?'Playback at ':'Captured in Perilune at ')+fps+' fps. '+details.note
 if(heighlinerFilm)el<HTMLAnchorElement>('footer a[href$="#director"]').href='./sources.html#heighliners'
 if(active==='webgpu'||active==='beyond')el<HTMLAnchorElement>('footer a[href$="#director"]').href='./sources.html#rendering'
 if(spacetimeFilm){
  const sources=el<HTMLAnchorElement>('footer a[href$="#director"]')
  sources.href='./sources.html#spacetime'
  sources.textContent='Science & sources'
 }
 const download=el<HTMLAnchorElement>('a[download]')
 download.href='./'+files.hd;download.download=details.download
 updateDownload()
}
for(const a of document.querySelectorAll<HTMLElement>('[data-icon]'))a.innerHTML=icon(a.dataset.icon as keyof typeof glyphs)
const number=(n:number)=>String(n).padStart(2,'0')
const frames=import.meta.env.BASE_URL+(details?film:'scenes')+'.webp'
const poster=(c:Chapter)=>import.meta.env.BASE_URL+(details?film+'-':'')+'posters/'+(active==='beyond'?c.clip:c.i+1)+'.webp'
video.poster=duneFilm?import.meta.env.BASE_URL+'imperium-poster.webp':poster(chapters[0])
const track=el<HTMLTrackElement>('track')
track.src=import.meta.env.BASE_URL+film+'.en.vtt'
if(duneFilm){
 // The browser may have selected tracks before this lesson supplied its
 // source. Start with captions visible, then leave the choice to the viewer.
 track.default=true
 track.track.mode='showing'
}
const buttons=chapters.map(c=>{
 const item=document.createElement('li'),b=document.createElement('button')
 b.type='button';b.dataset.scene=String(c.i)
 if(duneFilm){
  b.setAttribute('aria-label',c.title+' · '+c.where+' · '+stamp(c.at))
  if(c.at<=21)b.setAttribute('aria-describedby','flash-note')
 }
 const warning=duneFilm&&c.at<=21&&c.next/fps>21?'<span>Lightning at 0:21</span>':''
 b.innerHTML='<span class="still" aria-hidden="true"><i>'+icon('wave')+'</i></span>'+
  '<span class="labels"><b>'+c.title+'</b><span>'+c.where+'</span>'+warning+'</span><time>'+stamp(c.at)+'</time>'
 const still=b.querySelector('span')!
 still.style.backgroundImage='url("'+frames+'")'
 still.style.backgroundSize='100% '+chapters.length*100+'%'
 still.style.backgroundPosition='center '+(100*c.i/(chapters.length-1))+'%'
 b.addEventListener('click',()=>void go(c))
 b.addEventListener('keydown',e=>{
  const i=e.key==='Home'?0:e.key==='End'?chapters.length-1:e.key==='ArrowDown'?c.i+1:e.key==='ArrowUp'?c.i-1:NaN
  if(Number.isFinite(i)){
   e.preventDefault()
   buttons[Math.max(0,Math.min(i,chapters.length-1))].focus()
  }
 })
 item.appendChild(b);list.appendChild(item)
 return b
})
let selected=-1,follow=true
let followAt=0,startScene=0,waiting:number|undefined
function updatePilotLinks(){
 if(!pilotAt||selected<0)return
 const showingVideo=!video.hidden&&premiere.hidden&&waiting===undefined&&video.readyState>=1
 const route=showingVideo?pilotAt(video.currentTime):chapters[selected].route
 if(action.getAttribute('href')!==route)action.href=route
 if(launch.getAttribute('href')!==route)launch.href=route
}
if(pilotAt){
 for(const link of [launch,action]){
  for(const event of ['click','auxclick','contextmenu'])link.addEventListener(event,updatePilotLinks)
 }
}
if(heighlinerFilm){
 video.addEventListener('pause',updatePilotLinks)
 video.addEventListener('seeked',()=>{if(video.paused)updatePilotLinks()})
}
function posterOnly(c:Chapter){
 photo.classList.toggle('dawn',c.i===0&&(active==='expedition'||active==='return'&&!video.hidden))
 const opening=duneFilm&&c.i===0&&!video.hidden&&location.hash!=='#1'
 photo.style.backgroundImage='url("'+(opening?video.poster:poster(c))+'")'
 photo.hidden=false
}
function show(c:Chapter){
 if(selected===c.i)return
 if(selected>=0)buttons[selected].removeAttribute('aria-current')
 selected=c.i
 const b=buttons[c.i];b.setAttribute('aria-current','true')
 el('#counter').textContent=number(c.i+1)+' / '+number(chapters.length)
 el('#title').textContent=c.title
 el('#where').textContent=c.where
 el('#description').textContent=c.description
 action.href=c.route;el('.action span').textContent=c.action
 if(pilotAt){
  launch.href=c.route
  el('.launch span').textContent=c.action
 }
 permalink.href='#'+(c.i+1)
 permalink.setAttribute('aria-label','Copy link to '+c.title)
 if(video.hidden)posterOnly(c)
 if(follow&&performance.now()>=followAt&&list.scrollHeight>list.clientHeight){
  const pos=b.offsetTop-list.scrollTop
  if(pos<0||pos+b.offsetHeight>list.clientHeight)list.scrollTop=b.offsetTop-list.clientHeight*.42
 }
}
function unavailable(){
 if(!video.error||!video.hasAttribute('src'))return
 const moveFocus=duneFilm&&document.activeElement===video
 video.hidden=true;premiere.hidden=true;fallback.hidden=false
 posterOnly(chapters[Math.max(0,selected)])
 if(moveFocus)action.focus()
}
// Attach the movie only after a playback gesture. Scene links and photos
// work even when the network is too slow for video.
async function go(c:Chapter,at=c.at,scroll=true){
 show(c)
 const stacked=scroll&&innerWidth<920
 // In the stacked layout the chapter buttons scroll out of view. Leave
 // focus on the active player or the flight link in photos-only mode.
 const moveFocus=duneFilm&&scroll&&(stacked||premiere.contains(document.activeElement))
 if(stacked)el('main').scrollIntoView({block:'start'})
 if(video.hidden){if(moveFocus)action.focus();return}
 premiere.hidden=true;photo.hidden=true;video.controls=true
 if(moveFocus)video.focus({preventScroll:true})
 if(!video.hasAttribute('src'))video.src=import.meta.env.BASE_URL+movie()
 waiting=video.readyState>0?undefined:at
 if(waiting===undefined)video.currentTime=at
 try{await video.play()}catch{if(video.error)unavailable()}
}
video.addEventListener('loadedmetadata',()=>{
 if(waiting!==undefined){video.currentTime=waiting;waiting=undefined}
})
function preview(c:Chapter){
 video.pause()
 startScene=c.i;waiting=undefined
 premiere.classList.toggle('beyond-opening',active==='beyond'&&c.i===0)
 show(c)
 posterOnly(c)
 if(video.hidden){updatePilotLinks();return}
 if(duneFilm){
  el('#flash-note').hidden=c.at>21
  el('.play').setAttribute('aria-describedby',c.at>21?'lesson-caption':'lesson-caption flash-note')
 }
 const intro=lesson?'Flight school   /   '+chapters.length+' steps':'Gameplay film   /   '+chapters.length+(duneFilm?' chapters':' scenes')
 el('#intro').textContent=startScene?(lesson?'From step ':duneFilm?'From chapter ':'From scene ')+number(startScene+1)+'   /   '+stamp(c.at):intro
 el('.play').innerHTML=icon('play')+(startScene?'Play from here':'Play film <span>'+stamp(total/fps)+'</span>')
 video.controls=false;premiere.hidden=false
 updatePilotLinks()
}
function openLink(){preview(chapters[Number(location.hash.slice(1))-1]||chapters[0])}
edition.addEventListener('change',()=>{
 linkFilms(edition.value)
 updateDownload()
 if(qualityLink){
  const href=new URL(location.href)
  href.searchParams.set('quality',edition.value)
  history.replaceState(null,'',href)
 }
 const c=chapters[Math.max(0,selected)]
 const keepPlaying=!video.paused&&!video.hidden
 const at=waiting??video.currentTime
 video.pause()
 video.controls=false
 video.removeAttribute('src')
 video.load()
 waiting=undefined
 video.hidden=edition.value==='photo'
 premiere.hidden=video.hidden
 fallback.hidden=true
 if(keepPlaying&&!video.hidden)void go(c,at,false)
 else preview(c)
})
let feedback=0
permalink.addEventListener('click',async e=>{
 if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||!navigator.clipboard)return
 e.preventDefault()
 const link=permalink.href
 try{
  await navigator.clipboard.writeText(link)
  permalink.innerHTML=icon('check')+'<span role="status">Link copied</span>'
  clearTimeout(feedback)
  feedback=window.setTimeout(()=>permalink.innerHTML=icon('link'),1800)
 }catch{history.replaceState(null,'',link)}
})
for(const t of ['wheel','touchstart','pointerdown'])list.addEventListener(t,()=>{followAt=performance.now()+8000},{passive:true})
list.addEventListener('focusin',()=>follow=false)
list.addEventListener('focusout',()=>follow=true)
el('.play').addEventListener('click',()=>void go(chapters[startScene]))
video.addEventListener('timeupdate',()=>{
 if(waiting!==undefined||video.hidden||!premiere.hidden||video.currentTime>=endCard/fps)return
 show(atTime(video.currentTime))
 if(heighlinerFilm&&video.paused)updatePilotLinks()
})
video.addEventListener('play',()=>{premiere.hidden=true;video.controls=true})
video.addEventListener('ended',()=>{
 const moveFocus=duneFilm&&document.activeElement===video
 preview(chapters[0])
 el('.play').innerHTML=icon('play')+'Replay film'
 if(moveFocus)el('.play').focus({preventScroll:true})
})
video.addEventListener('error',unavailable)
window.addEventListener('hashchange',openLink)
video.hidden=premiere.hidden=edition.value==='photo'
openLink()
