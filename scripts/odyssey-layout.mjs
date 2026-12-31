// Exercise the real CSS, HUD and encounter actions without starting a GPU context.
// Requires the Vite test server on 5178. TEST_ENGINE=webkit selects WebKit.
import assert from 'node:assert/strict'
import {pilot} from './browser.mjs'

const {browser,p,base,errors}=await pilot({width:320,height:568,touch:true,local:!process.env.TEST_BASE})
try{
 await p.goto(base+'sources.html')
 await p.setContent('<!doctype html><link rel="icon" href="data:,"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><body style="color:white;background:#ada18c"><canvas id="space" tabindex="-1"></canvas><div id="app"></div>')
 await p.evaluate(async()=>{
  for(const name of ['ui/style','ui/panels','ui/map','ui/horizon','ui/frontier','ui/fleet','expedition/expedition'])await import('./src/'+name+'.css')
  const {layout}=await import('./src/ui/layout.ts')
  document.querySelector('#app').innerHTML=layout()
  const {OdysseyPanel}=await import('./src/odyssey/panel.ts')
  const {stageMoon,stageSwarm}=await import('./src/odyssey/stage.ts')
  const {stageEuropa}=await import('./src/odyssey/europa.ts')
  const {LUNAR_SITE}=await import('./src/odyssey/lunar-site.ts')
  const {placeSurface}=await import('./src/expedition/sites.ts')
  const {Flight}=await import('./src/sim/flight.ts')
  const {flightPicks}=await import('./src/ui/flight-picks.ts')
  const {roam}=await import('./src/ui/roam.ts')
  const {RoamBook}=await import('./src/expedition/roam.ts')
  const {home}=await import('./src/expedition/cards.ts')
  const {journeyList,filterJourneys}=await import('./src/expedition/journey-list.ts')
  const moon=new Flight('moon'),f=new Flight('jupiter'),ice=new Flight('jupiter')
  const reply=new Flight('moon')
  placeSurface(reply,'moon',LUNAR_SITE.lat+.015,LUNAR_SITE.lon,'pl01',LUNAR_SITE.epoch)
  reply.odyssey={chapter:'moon',since:reply.time-6,guided:true}
  stageMoon(moon)
  stageSwarm(f)
  stageEuropa(ice)
  const menus={picks:flightPicks(),roam:roam(f,new RoamBook(),'nearby',false)}
  const rig={mode:'chase',change(mode){this.mode=mode;this.odysseyDetail=false}}
  const score={enabled:true,toggle(){this.enabled=!this.enabled},select(){}}
  const controls={f,hud:{view:{rig},toast(){},update(){}},panels:{},computer:{access:{}},eva:{},exp:{score}}
  const panel=new OdysseyPanel(controls)
  // Mirror the flight input dispatcher's pointer-only blur. All keyboard
  // activation below uses the browser's own Space and Enter behavior.
  document.addEventListener('click',event=>{
   const button=event.target.closest('#odyssey button[data-action^="odyssey/"]')
   if(!button)return
   if(event.detail)button.blur()
   panel.action(button.dataset.action.split('/')[1])
  })
  const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
  const ex=document.createElement('dialog')
  ex.id='expedition'
  ex.innerHTML='<header>Expedition</header><nav>Explore</nav><main><div id="ex-content"></div></main>'
  document.body.append(ex)
  window.showScene=(scene,detail)=>{
   controls.hud.view.rig.odysseyDetail=detail
   ex.close()
   const quick=q('#panel'),content=q('#ex-content')
   quick.hidden=true
   q('#toast').hidden=scene!=='beacon'&&scene!=='receive'
   q('#toast').textContent='Original score on · Follow flight'
   if(scene==='home'||scene==='journeys'){
    content.innerHTML=scene==='home'?home(f):journeyList()
    if(scene==='journeys')filterJourneys(content,'odyssey')
    ex.showModal()
   }else if(scene in menus){
    quick.dataset.kind=scene==='roam'?'roam':'scenario'
    quick.innerHTML='<div class="panel-top"><h2>Flight</h2></div><div class="panel-body">'+menus[scene]+'</div>'
    quick.hidden=false
   }else if(scene==='ice')controls.f=ice
   else if(scene==='reply')controls.f=reply
   else if(scene==='receive'){
    controls.f=f
    f.odyssey={chapter:'moon',since:f.time-7,guided:true}
   }else if(typeof scene==='number'){
    controls.f=f
    f.odyssey={chapter:'jupiter',since:f.time-scene,guided:true}
   }else{
    controls.f=moon
    moon.odyssey=scene==='beacon'?undefined:{chapter:scene==='landing'?'landing':'moon',since:moon.time-(scene==='listening'?1:6),guided:true}
   }
   panel.update(ex.open||!quick.hidden)
  }
  window.inspectScene=scene=>{
   const fail=[],menu=['home','journeys','picks','roam'].includes(scene)
   const area=e=>e.getBoundingClientRect()
   const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top
   const fits=(b,r)=>b.left>=r.left-1&&b.right<=r.right+1&&b.top>=r.top-1&&b.bottom<=r.bottom+1
   const chapter=q('#odyssey')
   const buttons=scene==='roam'?all('#panel [data-action^="odyssey/"]'):
    menu?all((scene==='picks'?'#panel':'#ex-content')+' button').filter(b=>/journey\/(odyssey|swarm|nova)$/.test(b.dataset.ex||b.dataset.action)):
    all('#odyssey button')
   if(menu?buttons.length!==(scene==='roam'?2:3):chapter.hidden||!buttons.length)fail.push('missing actions '+buttons.length)
   if(scene==='reply'&&(chapter.dataset.chapter!=='reply'||!q('#odyssey [data-action="odyssey/follow"]')||q('#odyssey [data-action="odyssey/lens"]')))fail.push('returned EVA signal')
   if(scene==='listening'||scene==='signal'||typeof scene==='number'&&scene<96){
    const lens=q('#odyssey [data-action="odyssey/lens"]'),detail=controls.hud.view.rig.odysseyDetail
    if(lens?.getAttribute('aria-pressed')!==String(detail)||lens.textContent!==(detail?'Wide view':'Close-up'))fail.push('camera toggle')
   }
   const frame=area(chapter)
   for(const b of buttons){
    const text=b.dataset.ex||b.dataset.action
    if(menu)b.scrollIntoView({block:'center',inline:'center',behavior:'instant'})
    const r=area(b),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
    if(hit?.closest('button')!==b)fail.push('blocked '+text+' by '+(hit?.id||hit?.className))
    if(!menu&&!fits(r,frame))fail.push('off '+text)
    if(!menu&&(r.height<44||r.width<44))fail.push('small '+text)
    if(b.scrollWidth>b.clientWidth+1)fail.push('overflow '+text)
    const labels=menu?[...b.querySelectorAll('small,strong,span')]:all('#odyssey :is(small,strong)')
    for(const l of labels){
     const range=new Range()
     range.selectNodeContents(l)
     const box=range.getBoundingClientRect()
     if(!fits(box,menu?r:frame))fail.push('clip '+l.textContent)
     if(!menu&&intersects(r,box))fail.push('overlap '+l.textContent+' '+text)
     if(!menu&&box.height>parseFloat(getComputedStyle(l).lineHeight)*1.5)fail.push('wrapped '+l.textContent)
    }
    if(scene==='beacon'||scene==='receive')for(const el of all('#metrics,#command,#instrument,#met,#top,#toast,#stick,#rolls')){
     if(intersects(r,area(el)))fail.push('beacon obscures '+el.id)
    }
   }
   if(!menu&&new Set(buttons.filter(b=>!b.matches('.dawn-eye,.dawn-music')).map(b=>area(b).top)).size>1)fail.push('actions wrap')
   return [...new Set(fail)]
  }
  window.showScene('landing')
  q('#odyssey').offsetHeight
  await document.fonts.ready
 })
 await p.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'})
 const action=id=>p.locator('#odyssey [data-action="odyssey/'+id+'"]')
 const focused=()=>p.evaluate(()=>document.activeElement.dataset.action||document.activeElement.id)
 await action('pulse').focus()
 await p.keyboard.press('Enter')
 assert.equal(await focused(),'odyssey/lens')
 await p.keyboard.press('Space')
 assert.equal(await action('lens').getAttribute('aria-pressed'),'true')
 assert.equal(await focused(),'odyssey/lens')
 await p.evaluate(()=>window.showScene('signal',true))
 assert.equal(await focused(),'odyssey/lens')
 await p.evaluate(()=>window.showScene(55))
 await action('music').focus()
 await p.keyboard.press('Enter')
 assert.equal(await action('music').getAttribute('aria-pressed'),'false')
 await p.evaluate(()=>window.showScene(56))
 assert.equal(await focused(),'odyssey/music')
 await action('lens').focus()
 await p.evaluate(()=>window.showScene(96))
 assert.equal(await focused(),'odyssey/free')
 await p.keyboard.press('Space')
 assert.equal(await focused(),'space')
 await p.evaluate(()=>window.showScene(55))
 await action('lens').tap()
 assert.equal(await focused(),'space')
 await p.evaluate(()=>window.showScene(56))
 assert.equal(await focused(),'space')
 const views=[[320,568],[375,812],[568,320],[812,375,44],[360,640],[390,844],[400,850],[480,320],
  [667,375],[741,1024],[768,1024],[896,414,44],[1366,768],[320,260],[400,300],[560,320],[667,375,44],
  [390,288],[760,519,44],[568,320,44],[420,312],[431,301],[546,308],[741,522],[447,315],[320,480]]
 const scenes=['beacon','receive','landing','listening','signal','reply',0,4,11,22,34,45,54,56,61,72,84,96,'ice','picks','home','journeys','roam']
 const failures=[]
 let checked=0
 for(const [width,height,inset=0] of views){
  await p.setViewportSize({width,height})
  const result=await p.evaluate(({inset,scenes})=>{
   document.documentElement.style.cssText=inset?'--left:'+inset+'px;--right:'+inset+'px;--foot:21px':''
   return scenes.map(scene=>{
    const problems=[]
    window.showScene(scene,false)
    problems.push(...window.inspectScene(scene).map(str=>scene+' '+str))
    const camera=!!document.querySelector('#odyssey [data-action="odyssey/lens"]')
    if(camera){
     window.showScene(scene,true)
     problems.push(...window.inspectScene(scene).map(str=>scene+' detail '+str))
    }
    return {problems,camera}
   })
  },{inset,scenes})
  checked+=result.length+result.filter(r=>r.camera).length
  const problems=result.flatMap(r=>r.problems)
  if(problems.length)failures.push([width,height,inset,problems])
 }
 for(const [w,h,inset,list] of failures)console.log(w,h,inset,list.slice(0,6).join(' / '))
 assert.equal(failures.length,0,'Encounter panel layout')
 assert.deepEqual(errors,[])
 console.log(checked+' encounter and menu layouts')
}finally{await browser.close()}
