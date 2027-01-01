// Production or staging interactive film checks. --proof serves development
// media only to this browser while the final WebGL takes are still recording.
// Select Coming home with LESSON=1, Liftoff with LESSON=launch, Passage
// with LESSON=webgpu, Beyond with LESSON=beyond, Spacetime with
// LESSON=spacetime, Heighliners with LESSON=heighliners or Worlds of Dune
// with LESSON=imperium. --photos-only
// skips MP4s. Run with node --import tsx.
import {chromium,webkit} from 'playwright'
import {existsSync,mkdirSync,readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {shots as spacetimeShots} from './spacetime-edits.mjs'

const apple=process.env.TEST_ENGINE==='webkit',proof=process.argv.includes('--proof')
const photosOnly=process.argv.includes('--photos-only')
const films={
 expedition:{title:'Expedition',film:'expedition',timeline:'program',route:'./?expedition=home',captions:19},
 return:{title:'Coming home',film:'lesson',timeline:'lesson',route:'./?burn=entry',captions:12,subject:'Return to Earth from 420 km up'},
 launch:{title:'Liftoff',film:'liftoff',timeline:'liftoff',route:'./?launch=day',captions:12,subject:'Starship from Texas to Earth orbit'},
 webgpu:{title:'Passage',film:'webgpu',timeline:'passage',route:'./?practice=plasma',captions:5,subject:'Native WebGPU flight preview'},
 beyond:{title:'Beyond',film:'beyond',timeline:'beyond',route:'./?vehicle=aurora&deep=andromeda',subject:'Aurora and Lyra between galaxies'},
 spacetime:{title:'Spacetime',film:'spacetime',timeline:'spacetime',captions:7,subject:'Seven interactive journeys'},
 heighliners:{title:'Heighliners',film:'heighliners',timeline:'heighliners',captions:4,subject:'Earth to Saturn aboard Asterion'},
 imperium:{title:'Worlds of Dune',film:'imperium',timeline:'imperium',route:'./?imperium=all',subject:'Five worlds · Three ships',captions:7}
}
const request=process.env.LESSON==='1'?'return':process.env.LESSON
const selected=Object.hasOwn(films,request)?request:'expedition'
const featured=selected!=='expedition',lesson=selected==='return'||selected==='launch',rough=proof&&!featured
const {title,film,timeline,route:simulatorRoute,captions,subject}=films[selected]
const {chapters,total,fps,stamp}=await import('../src/tour/'+timeline+'.ts')
const dune=selected==='imperium'
const base=(process.env.TEST_BASE||(proof?'http://127.0.0.1:5178/space':'https://arizzi74.github.io/perilune/play/')).replace(/\/?$/,'/')
if(selected==='spacetime'){
 assert.equal(fps,24)
 assert.equal(total/fps,20)
 assert.equal(chapters.length,7)
 assert.equal(chapters.length,spacetimeShots.length)
 const vehicles=['lyra','lyra','lyra','lyra','asterion','asterion','asterion']
 for(const [i,{id,begin,end,phaseIn,phaseOut}] of spacetimeShots.entries()){
  const c=chapters[i]
  assert.deepEqual([c.clip,c.frame,c.next],[id,begin*fps,end*fps])
  const route=new URL(c.route,base)
  assert.equal(route.origin+route.pathname,base)
  assert.equal(route.searchParams.get('spacetime'),id)
  assert.equal(route.searchParams.get('pilot'),'1')
  assert.equal(route.searchParams.get('vehicle'),vehicles[i])
  const at=route.searchParams.get('at')
  const phase=Number(at)
  assert.ok(at&&Number.isFinite(phase)&&phase>=phaseIn-.00005&&phase<=phaseOut+.00005,
   id+' opens outside the filmed crossing')
 }
}
if(selected==='heighliners'){
 assert.equal(fps,24)
 assert.equal(total/fps,20)
 assert.equal(chapters.length,6)
 const {takeControls}=await import('../src/tour/heighliners.ts')
 for(const chapter of chapters){
  const route=new URL(chapter.route,base)
  assert.equal(chapter.route,takeControls(chapter.at),chapter.clip+' pilot route')
  assert.equal(route.searchParams.get('renderer'),'webgpu')
  assert.equal(route.searchParams.get('vehicle'),'asterion')
  assert.equal(route.searchParams.get('start'),'earth')
  assert.equal(route.searchParams.get('heighliner'),'saturn')
  const fraction=Number(route.searchParams.get('linerAt'))
  assert.ok(Number.isFinite(fraction)&&fraction>=0&&fraction<=1,chapter.clip+' passage position')
 }
}
const filmURL=(id,quality)=>{
 const params=new URLSearchParams()
 if(id!=='expedition')params.set('lesson',id)
 if(quality)params.set('quality',quality)
 const search=params.toString()
 return base+'tour.html'+(search?'?'+search:'')
}
const url=filmURL(selected),editionURL=quality=>filmURL(selected,quality)
const captionsURL=base+film+'.en.vtt'
const otherFilms=Object.keys(films).filter(id=>id!==selected)
const filmLinks=p=>p.locator('[data-film-link]')
const checkFilmLinks=async(p,id,quality)=>{
 const others=Object.keys(films).filter(other=>other!==id)
 const links=await filmLinks(p).evaluateAll(anchors=>anchors.map(a=>[a.textContent,a.href]))
 assert.deepEqual(links,others.map(other=>[films[other].title,filmURL(other,quality)]))
}
const sprite=id=>id==='expedition'?'scenes.webp':films[id].film+'.webp'
const posters=id=>id==='expedition'?'posters/':films[id].film+'-posters/'
const poster=(id,c)=>posters(id)+(id==='beyond'?c.clip:c.i+1)+'.webp'
const candidates=apple?[process.env.WEBKIT,webkit.executablePath(),process.env.HOME+'/.cache/ms-playwright/webkit-2359/pw_run.sh']:[process.env.CHROMIUM,chromium.executablePath(),process.env.HOME+'/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome']
const env={...process.env}
delete env.API_KEY
delete env.OPENAI_API_KEY
if(apple&&process.platform==='linux'&&!env.PULSE_SERVER)env.GST_PLUGIN_FEATURE_RANK='pulsesink:0,osssink:0,oss4sink:0,jackaudiosink:0,pipewiresink:0,openalsink:0'
const browser=await (apple?webkit:chromium).launch({headless:true,env,executablePath:candidates.find(x=>x&&existsSync(x)),...(apple?{}:{args:['--disable-gpu','--no-sandbox']})})
const out='checks/tour/'+(featured?film+'-':'')+(apple?'webkit':'chrome')+(photosOnly?'-photos':proof?'-proof':'-final')
mkdirSync(out,{recursive:true})
const time=Date.now(),log=(...a)=>console.log(Math.round((Date.now()-time)/1000)+'s',...a)
const movie=base+film+'.mp4',smaller=base+film+'-480.mp4'
const errors=[],requests=[]
try{
 const ctx=await browser.newContext({deviceScaleFactor:1,hasTouch:true,viewport:{width:1440,height:940}})
 if(rough){
  const film=readFileSync('checks/reel/rough.mp4')
  for(const name of [movie,smaller])await ctx.route(name,r=>{
   const range=r.request().headers().range?.match(/^bytes=(\d+)-(\d*)$/)
   const start=range?+range[1]:0,end=Math.min(range?.[2]?+range[2]:film.length-1,film.length-1)
   return r.fulfill({status:range?206:200,headers:{'accept-ranges':'bytes','content-length':String(end-start+1),...(range?{'content-range':'bytes '+start+'-'+end+'/'+film.length}:{})},contentType:'video/mp4',body:film.subarray(start,end+1)})
  })
  for(const [rel,path,mime] of [['scenes.webp','stills.webp','image/webp'],['expedition.en.vtt','expedition.en.vtt','text/vtt']])await ctx.route(base+rel,r=>r.fulfill({path:'checks/reel/'+path,contentType:mime}))
  await ctx.route(base+'posters/*.webp',r=>r.fulfill({path:'checks/reel/posters/'+new URL(r.request().url()).pathname.split('/').pop(),contentType:'image/webp'}))
 }
 const p=await ctx.newPage()
 const shot=name=>p.screenshot({path:out+'/'+name+'.png'})
 p.on('pageerror',err=>errors.push(err.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-270))})
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
 p.on('request',r=>requests.push(r.url()))
 p.setDefaultTimeout(75000)
 await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}}))
 const route=await p.goto(editionURL('hd'),{waitUntil:'domcontentloaded'})
 assert.equal(route.status(),200)
 await p.locator('[aria-current=true]').waitFor()
 await p.evaluate(async()=>{
  await document.fonts.ready
  const files=[...document.querySelectorAll('.still,.fallback-image')].map(e=>e.style.backgroundImage.slice(5,-2))
  await Promise.all([...new Set(files)].map(src=>{const im=new Image();im.src=src;return im.decode()}))
 })
 assert.equal(await p.locator('#chapters li').count(),chapters.length)
 assert.equal(await p.locator('h1').textContent(),title)
 assert.equal(await p.title(),title+' · Perilune')
 assert.equal(await p.locator('.play span').textContent(),stamp(total/fps))
 assert.equal(await p.locator('.launch').getAttribute('href'),simulatorRoute??chapters[0].route)
 assert.equal(await p.locator('a[download]').evaluate(a=>a.href),movie)
 await checkFilmLinks(p,selected,'hd')
 assert.equal(await p.locator('#flash-note').isHidden(),featured&&!dune)
 if(dune){
  assert.equal(await p.locator('#flash-note').textContent(),'Lightning at 0:21')
  assert.equal(await p.locator('[data-scene][aria-describedby="flash-note"]').count(),5)
  assert.match(await p.locator('[data-scene="4"]').textContent(),/Lightning at 0:21/)
 }
 assert.equal(await p.locator('#lesson-caption').isVisible(),featured)
 if(featured){
  assert.match(await p.locator('#intro').innerText(),lesson?/flight school/i:/gameplay film/i)
  assert.equal(await p.locator('#lesson-caption').textContent(),subject)
 }
 if(selected==='webgpu'){
  assert.equal(await p.locator('.list-top h2').textContent(),'Flight scenes')
  assert.match(await p.locator('footer p').textContent(),/24 fps.*frame by frame.*43,200×.*original Passage cue/)
 }
 if(selected==='beyond'){
  assert.equal(await p.locator('.list-top h2').textContent(),'Flight scenes')
  assert.match(await p.locator('footer p').textContent(),/24 fps.*native WebGPU.*Original score/)
 }
 if(selected==='spacetime'){
  assert.equal(await p.locator('.list-top h2').textContent(),'Flight scenes')
  assert.match(await p.locator('footer p').textContent(),/24 fps.*WebGPU.*cockpit sound.*English captions/)
  assert.equal(await p.locator('footer a[href$="#spacetime"]').getAttribute('href'),'./sources.html#spacetime')
 }
 if(selected==='heighliners'){
  assert.equal(await p.locator('.list-top h2').textContent(),'Chapters')
  assert.match(await p.locator('footer p').textContent(),/24 fps.*WebGPU.*24-second transit.*2×/)
  assert.equal(await p.locator('footer a[href$="#heighliners"]').getAttribute('href'),'./sources.html#heighliners')
 }
 if(dune){
  assert.equal(await p.locator('.list-top h2').textContent(),'Chapters')
  assert.equal(await p.locator('track').evaluate(t=>t.default),true)
  assert.equal(await p.locator('#watch-imperium').isVisible(),false)
  assert.equal(await p.locator('.dune-guides').isVisible(),true)
  assert.deepEqual(await p.locator('.dune-guides a').evaluateAll(as=>as.map(a=>a.getAttribute('href'))),
   ['./imperium-guide.pdf','./imperium-guide.pdf#page=9','./pilot-guide.pdf#page=30'])
  assert.equal(await p.locator('footer a[href$="#imperium"]').getAttribute('href'),'./sources.html#imperium')
 }else assert.equal(await p.locator('#watch-imperium').evaluate(a=>a.href),filmURL('imperium','hd'))
 assert.equal(await p.locator('.action').getAttribute('href'),chapters[0].route)
 assert.equal(await p.locator('video').evaluate(v=>v.poster),base+(dune?'imperium-poster.webp':poster(selected,chapters[0])))
 assert.ok(requests.includes(base+sprite(selected)))
 assert.equal(await p.locator('.fallback').isVisible(),false)
 assert.equal(await p.locator('video').evaluate(v=>v.paused),true)
 assert.ok(!requests.some(r=>r.includes('/api/')||r.includes('/maps/')||r.endsWith('.mp4')))
 await shot('desktop')
 log(film,'poster and',chapters.length,'scenes')
 const dims=[[320,568],[362,740],[390,844],[430,923],[667,375],[701,400],[844,390],[920,768],[1024,768],[1160,810],[1420,930],[1980,1080]]
 for(const [width,height] of dims){
  await p.setViewportSize({width,height})
  const overflow=await p.evaluate(async()=>{
   await new Promise(r=>requestAnimationFrame(r))
   const root=document.documentElement
   const err=[]
   if(root.scrollWidth>root.clientWidth+1)err.push('page '+root.scrollWidth+'px')
   for(const e of document.querySelectorAll('header,.brand,.launch,.now h2,.play,h1,.context,.warning,#lesson-caption,li button,.labels b,.labels span,.action,footer nav,footer nav a')){
    if(e.clientWidth>0&&e.scrollWidth-e.clientWidth>2)err.push((e.className||e.tagName)+' text overflow '+(e.scrollWidth-e.clientWidth)+'px')
   }
   const [play,warning,screen]=['.play','.warning','#screen'].map(s=>document.querySelector(s).getBoundingClientRect())
   const overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top
   if(warning.width&&overlaps(play,warning))err.push('Play and flash warning intersect')
   if(warning.width&&document.body.classList.contains('imperium')){
    for(const text of document.querySelectorAll('#intro,h1,#lesson-caption')){
     const r=document.createRange()
     r.selectNodeContents(text)
     if([...r.getClientRects()].some(box=>overlaps(box,warning)||overlaps(box,play)))err.push((text.id||text.tagName)+' and film controls intersect')
    }
   }
   const intro=document.querySelector('#intro').getBoundingClientRect()
   if(intro.height&&intro.top<screen.top+3)err.push('Title cut off')
   if(innerWidth>=920&&document.querySelector('aside').getBoundingClientRect().height>screen.height+310)err.push('Scene list fails to scroll')
   return err
  })
  if(width===390||width===920||width===320)await shot('size-'+width)
  assert.deepEqual(overflow,[],width+'px '+overflow.join(' '))
 }
 log('Responsive checks at',dims.length,'sizes')
 const quality=p.locator('#edition')
 await quality.selectOption('photo')
 await checkFilmLinks(p,selected,'photo')
 if(selected==='spacetime')assert.equal(await p.locator('a[download]').evaluate(a=>a.href),movie)
 if(photosOnly){
  await p.goto(editionURL('photo'),{waitUntil:'domcontentloaded'})
  await p.locator('[aria-current=true]').waitFor()
  assert.equal(await quality.inputValue(),'photo')
  assert.equal(await p.locator('video').isHidden(),true)
  assert.equal(await p.locator('.premiere').isHidden(),true)
  await checkFilmLinks(p,selected,'photo')
 }
 if(dune)await p.setViewportSize({width:390,height:844})
 for(const c of chapters){
  await p.locator('[data-scene="'+c.i+'"]').click()
  assert.equal(await p.locator('.action').getAttribute('href'),c.route)
  if(dune)assert.equal(await p.locator('.action').evaluate(el=>el===document.activeElement),true)
  assert.equal(await p.locator('video').isHidden(),true)
  const picture=await p.locator('.fallback-image').evaluate(async e=>{
   const img=new Image()
   img.src=e.style.backgroundImage.slice(5,-2)
   await img.decode()
   return {src:img.src,width:img.naturalWidth}
  })
  assert.equal(picture.src,base+poster(selected,c))
  assert.ok(picture.width>=(proof&&selected==='webgpu'?640:880))
 }
 if(dune)await p.setViewportSize({width:1280,height:840})
 assert.ok(!requests.some(r=>r.endsWith('.mp4')))
 log('All',chapters.length,'photos opened without requesting a movie')
 if(photosOnly){
  if(['webgpu','beyond','spacetime','heighliners','imperium'].includes(selected)){
   await p.setViewportSize({width:390,height:844})
   const last=chapters.at(-1)
   await p.goto(editionURL('photo')+'#'+(last.i+1),{waitUntil:'domcontentloaded'})
   await p.locator('[aria-current=true]').waitFor()
   assert.equal(await p.locator('.action').getAttribute('href'),last.route)
   await shot('photo-'+last.clip+'-mobile')
  }
  assert.equal(await p.locator('track').evaluate(t=>t.src),captionsURL)
  assert.ok(!requests.some(r=>r.endsWith('.mp4')))
  assert.deepEqual(errors,[])
  log('PASS',browser.browserType().name(),browser.version(),'photos, quality links and interactive flights')
 }else{
 await p.locator('[data-scene="0"]').click()
 await quality.selectOption('hd')
 await p.setViewportSize({width:1240,height:820})
 const v=p.locator('video')
 await p.locator('.play').click()
 await p.waitForFunction(()=>document.querySelector('video').currentTime>.08)
 if(dune)assert.equal(await v.evaluate(v=>v.textTracks[0].mode),'showing')
 const state=await v.evaluate(v=>{v.pause();v.textTracks[0].mode='showing';return {duration:v.duration,w:v.videoWidth,h:v.videoHeight}})
 if(selected==='spacetime')assert.deepEqual([state.w,state.h],[1600,900])
 else assert.equal(state.h,rough||proof&&selected==='return'?360:720)
 if(selected==='heighliners')assert.match(await p.locator('a[download]').getAttribute('title'),/720p/)
 assert.ok(Math.abs(state.duration-total/fps)<.015)
 if(selected==='beyond'||selected==='spacetime'||dune){
  await p.waitForFunction(({windows,count})=>{
   const cues=Array.from(document.querySelector('video').textTracks[0].cues??[])
   return (!count||cues.length===count)&&windows.every(([start,end])=>cues.some(cue=>cue.startTime<end&&cue.endTime>start))
  },{windows:chapters.map(c=>[c.at,c.next/fps]),count:captions??0})
 }else await p.waitForFunction(n=>document.querySelector('video').textTracks[0].cues?.length===n,captions)
 assert.equal(await p.locator('track').evaluate(t=>t.src),captionsURL)
 log('Video plays and captions loaded',state)
 const scene=i=>p.locator('[data-scene="'+i+'"]')
 const select=async(c,touch=false)=>{
  await scene(c.i)[touch?'tap':'click']()
  await p.waitForFunction(t=>{const v=document.querySelector('video');return Math.abs(v.currentTime-t)<2.5&&!v.seeking&&v.readyState>=2},c.at)
  await v.evaluate(v=>v.pause())
  if(dune&&touch)assert.equal(await v.evaluate(el=>el===document.activeElement),true)
  assert.equal(await p.locator('[aria-current]').count(),1)
  assert.equal(await p.locator('#title').innerText(),c.title)
  if(selected==='heighliners'){
   const {takeControls}=await import('../src/tour/heighliners.ts')
   const time=await v.evaluate(v=>v.currentTime)
   assert.equal(await p.locator('.action').getAttribute('href'),takeControls(time))
  }else assert.equal(await p.locator('.action').getAttribute('href'),c.route)
  assert.equal(await p.locator('.permalink').getAttribute('href'),'#'+(c.i+1))
  assert.equal(await p.locator('.action span').textContent(),c.action)
  if(selected==='spacetime'||selected==='heighliners'){
   const {takeControls}=await import('../src/tour/'+timeline+'.ts')
   const [time,href]=await p.locator('.action').evaluate(a=>{
    // Let the real click handler calculate the link for this frame,
    // while keeping the tour page available for the remaining checks.
    const time=document.querySelector('video').currentTime
    a.addEventListener('click',e=>e.preventDefault(),{once:true})
    a.click()
    return [time,a.getAttribute('href')]
   })
   assert.equal(href,takeControls(time))
  }
  const w=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)
  assert.ok(w<=1,c.i+' text overflows '+w+'px')
 }
 for(const i of selected==='webgpu'?[1,0]:featured?[1,5,2,0]:[1,11,6,9,16,2,4,0,8]){
  await select(chapters[i])
  if(i===11)await shot('volcano')
  if(lesson&&i===1)await shot(selected==='launch'?'ignition':'planner')
 }
 await p.setViewportSize({width:390,height:844})
 for(const i of selected==='webgpu'?[2,3]:selected==='spacetime'||dune?[3,4,6]:selected==='heighliners'?[3,4]:featured?[3,7,4,6]:[3,5,7,10,12,13,14,15,17]){
  await select(chapters[i],true)
  if(i===12)await shot('comet-mobile')
  if(lesson&&i===6)await shot(selected==='launch'?'upper-mobile':'chutes-mobile')
 }
 log('All scene links, captions, seek, touch')
 await v.evaluate(v=>{v.currentTime=v.duration-.4;return v.play()})
 await p.locator('.play').filter({hasText:'Replay'}).waitFor()
 await p.locator('.play').tap()
 await p.waitForFunction(()=>{const v=document.querySelector('video');return v.currentTime>0&&v.currentTime<5})
 await v.evaluate(v=>v.pause())
 const resume=chapters.at(-2)
 await p.evaluate(i=>location.hash=String(i+1),resume.i)
 await p.locator('#title').filter({hasText:resume.title}).waitFor()
 if(dune){
  assert.equal(await p.locator('#flash-note').isHidden(),true)
  assert.equal(await p.locator('.play').getAttribute('aria-describedby'),'lesson-caption')
 }
 assert.equal(await v.evaluate(v=>v.paused),true)
 await p.locator('.permalink').tap()
 assert.equal(await p.evaluate(()=>window.copied),editionURL('hd')+'#'+(resume.i+1))
 await p.locator('.play').tap()
 await p.waitForFunction(t=>document.querySelector('video').currentTime>=t,resume.at)
 await v.evaluate(v=>v.pause())
 const beforeArrow=Math.min(3,chapters.length-2)
 await scene(beforeArrow).focus()
 await p.keyboard.press('ArrowDown')
 assert.equal(await p.evaluate(()=>document.activeElement?.dataset.scene),String(beforeArrow+1))
 await p.keyboard.press('End')
 assert.equal(await p.evaluate(()=>document.activeElement?.dataset.scene),String(chapters.length-1))
 await quality.selectOption('lite')
 await p.locator('.play').tap()
 const playing=src=>p.waitForFunction(([s,t])=>{const v=document.querySelector('video');return v.currentSrc===s&&v.currentTime>=t&&v.readyState>=2},[src,resume.at])
 await playing(smaller)
 assert.equal(await v.evaluate(v=>v.videoHeight),rough?360:proof&&selected==='return'?270:480)
 if(selected==='spacetime'||selected==='heighliners'||dune)assert.equal(await p.locator('a[download]').evaluate(a=>a.href),smaller)
 if(selected==='heighliners')assert.match(await p.locator('a[download]').getAttribute('title'),/480p/)
 await quality.selectOption('hd')
 await playing(movie)
 if(selected==='spacetime'||selected==='heighliners'||dune)assert.equal(await p.locator('a[download]').evaluate(a=>a.href),movie)
 if(selected==='beyond'){
  await quality.selectOption('full')
  const full=base+'beyond-1080.mp4'
  await playing(full)
  assert.equal(await v.evaluate(v=>v.videoHeight),1080)
  assert.equal(await p.locator('a[download]').evaluate(a=>a.href),full)
  await checkFilmLinks(p,selected,'hd')
  assert.equal(new URL(p.url()).searchParams.get('quality'),'full')
 }
 await v.evaluate(v=>v.pause())
 assert.ok(requests.includes(smaller))
 for(const id of otherFilms){
  const other=films[id].film
  assert.ok(!requests.some(r=>r===base+sprite(id)||r.startsWith(base+other+'.')||r.startsWith(base+other+'-')||r.startsWith(base+posters(id))))
 }
 log('All editions keep the scene when switched during playback')
 assert.deepEqual(errors,[])
 const alt=await ctx.newPage()
 alt.on('pageerror',err=>errors.push(err.message))
 await alt.route(movie,r=>r.fulfill({contentType:'video/mp4',body:'Unsupported media'}))
 const fallbackScene=Math.min(5,chapters.length-1)
 await alt.goto(editionURL('hd')+'#'+(fallbackScene+1),{waitUntil:'domcontentloaded'})
 await alt.locator('.play').click()
 await alt.locator('.fallback').waitFor()
 assert.equal(await alt.locator('.action').getAttribute('href'),chapters[fallbackScene].route)
 await alt.locator('[data-scene="2"]').click()
 assert.equal(await alt.locator('.action').getAttribute('href'),chapters[2].route)
 await alt.screenshot({path:out+'/fallback.png'})
 await alt.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{saveData:true}}))
 await alt.goto(url,{waitUntil:'domcontentloaded'})
 await alt.locator('[aria-current=true]').waitFor()
 assert.equal(await alt.locator('#edition').inputValue(),'lite')
 await checkFilmLinks(alt,selected)
 for(const id of otherFilms){
  await alt.locator('#edition').selectOption('photo')
  await filmLinks(alt).filter({hasText:films[id].title}).click()
  await alt.locator('[aria-current=true]').waitFor()
  assert.equal(await alt.locator('#edition').inputValue(),'photo')
  assert.equal(await alt.locator('video').isHidden(),true)
  assert.equal(await alt.locator('h1').textContent(),films[id].title)
  await checkFilmLinks(alt,id,'photo')
  await filmLinks(alt).filter({hasText:title}).click()
  await alt.locator('[aria-current=true]').waitFor()
  assert.equal(alt.url(),editionURL('photo'))
 }
 assert.deepEqual(errors,[])
 log('PASS',browser.browserType().name(),browser.version(),'replay, link, keyboard and unsupported-codec fallback')
 }
}finally{
 if(errors.length)console.error(errors)
 await browser.close()
}
