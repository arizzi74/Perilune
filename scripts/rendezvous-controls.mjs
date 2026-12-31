import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

// Real controls and forecast worker. Only Vite exposes deterministic
// stepping, used here to cover an entire 10-hour rendezvous and crossing.
process.env.SILENT='1'
const output='checks/regatta/controls'
await mkdir(output,{recursive:true})
const touch=process.argv.includes('--touch'),engine=process.env.TEST_ENGINE||'chromium'
const sizes=touch?[[390,844],[320,568],[480,320],[568,320],[844,390],[810,1080]]:[[1328,804],[854,590]]
const [[width,height]]=sizes
const {browser,p,base,errors}=await pilot({width,height,quality:'low',local:true,touch})
const qa=async(label,check='#panel .panel-body,.gate-plot,.maneuvers,.destination,.catalog-top,.catalog-tabs,.catalog-body,.journey-match')=>{
 for(const [w,h] of sizes){
  await p.setViewportSize({width:w,height:h})
  const trouble=await p.evaluate(async selector=>{
   await document.fonts.ready
   const cards=[...document.querySelectorAll('.flight-pick img')].filter(el=>el.offsetWidth&&el.getBoundingClientRect().left<innerWidth)
   await Promise.race([new Promise(res=>setTimeout(res,800)),Promise.all(cards.map(el=>el.decode().catch(()=>{})))])
   await new Promise(resolve=>requestAnimationFrame(resolve))
   return [...document.querySelectorAll(selector)].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(el=>[el.id||el.className,el.scrollWidth-el.clientWidth])
  },check)
  if(trouble.length)console.log(label,w,h,trouble.slice(0,5))
  if(trouble.length||w===width||h===320||w===320)await p.screenshot({path:output+'/'+engine+'-'+label+'-'+w+'.png',animations:'disabled'})
  assert.equal(trouble.length,0,label+' overflow at '+w+'×'+h)
 }
 await p.setViewportSize({width,height})
 console.log(label,'passed')
}
const select=async selector=>{
 const el=p.locator(selector).filter({visible:true}).first()
 if(touch)await el.tap()
 else await el.click()
}
const act=name=>select('[data-action="'+name+'"]')
const forecast=async()=>{await p.waitForFunction(()=>document.querySelector('#forecast b,#forecast .alert'))
 console.log('plan',await p.locator('#forecast').innerText())}
const step=async(seconds=0)=>p.evaluate(seconds=>{
 for(let i=0;i<seconds/.125;i++)flight.advance(.125)
 view.rig.update(flight,0)
 hud.update(true)
 controls.heighliner.update(true)
 controls.imperium.update(true)
},seconds)
const goto=async()=>{
 await p.addInitScript(()=>{const raf=requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await p.goto(base+'?renderer=webgl',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.controls&&!document.querySelector('#boot'))
 p.setDefaultTimeout(25000)
 await step()
}
try{
 await goto()
 assert.equal(await p.locator('#imperium-entry').count(),0)
 await act('atlas')
 await qa('atlas')
 await act('show-picks/next')
 await p.waitForFunction(()=>document.querySelector('.journey-scroll').scrollLeft>5)
 await act('filter/fiction')
 assert.ok(await p.locator('.catalog-list .catalog-body').count()>240)
 await act('filter/all')
 await p.locator('#catalog-search').fill('Ix')
 await qa('ix')
 await act('browse/ix')
 await qa('ix-route')
 await p.locator('#solar-choice').selectOption('caladan')
 await act('gate-target/caladan')
 assert.equal(await p.locator('#gate-host').inputValue(),'caladan')
 await act('close')
 await act('scenario')
 await qa('flights')
 await p.locator('#catalog-search').fill('Arrakis')
 await qa('arrakis')
 await act('journey/sandstorm')
 await step()
 assert.deepEqual(await p.evaluate(()=>[flight.d.id,flight.s.vehicle,flight.port?.lighting]),['arrakis','ornithopter','storm'])
 await p.evaluate(()=>{flight.reset('earth','pl01');controls.imperium.update(true);hud.update(true)})
 await select('#course-buttons [data-action="route"]')
 await qa('nav')
 await act('gate-target/earth')
 await forecast()
 await qa('gate')
 await act('select')
 await step()
 assert.equal(await p.evaluate(()=>flight.gateTarget),'earth')
 assert.equal(await p.locator('#target-name').innerText(),'Heighliner')
 await select('#course-buttons [data-action="route"]')
 await p.locator('#gate-exit').selectOption('arrakis')
 await forecast()
 await act('engage')
 assert.deepEqual(await p.evaluate(()=>[flight.guidance?.mode,flight.liners.links.earth,!!flight.jump]),['heighliner','arrakis',false])
 await p.evaluate(()=>{for(let i=0;i<2000&&flight.ap;i++)flight.advance(.151)})
 await step()
 assert.deepEqual(await p.evaluate(()=>[!!flight.liners.pilot,flight.s.primary,flight.ap,flight.liners.pilot?.to]),[true,'earth',false,'arrakis'])
 await qa('hold','#hx-flight,.hx-helm,.hx-readings')
 await select('#hx-guide')
 await step(25)
 assert.equal(await p.evaluate(()=>flight.s.primary),'arrakis')
 await select('.hx-path')
 await qa('routes','.hx-frame,.hx-footer,.hx-actions,.hx-info,.hx-action')
 await select('[data-hx-action="plot"]')
 assert.equal(await p.locator('#gate-host').inputValue(),'arrakis')
 await act('maneuver/gate-jump')
 await forecast()
 await act('engage')
 await step(1)
 assert.equal(await p.evaluate(()=>!!flight.jump),true)
 await p.evaluate(()=>flight.cancel())
 await step()
 await act('atlas')
 await p.locator('#catalog-search').fill('Ix gate')
 await act('gate-target/ix')
 await p.locator('#gate-exit').selectOption('giedi')
 await forecast()
 await qa('remote')
 await act('engage')
 await step(60)
 assert.deepEqual(await p.evaluate(()=>[flight.liners.pilot?.to,flight.s.primary,flight.ap]),['giedi','ix',false])
 await act('liner/leave')
 await p.evaluate(()=>controls.action('map-stars'))
 await p.locator('#map-search').fill('Arrakis heighliner')
 await p.locator('#map-search').press('Enter')
 assert.equal(await p.locator('#gate-host').inputValue(),'arrakis')
 console.log('Map, targeting, powered approach, transit and jump passed')
 assert.deepEqual(errors.filter(e=>!(engine==='webkit'&&e.endsWith(' Load request cancelled')&&e.includes('/space/src/'))),[])
} catch(e) {
 console.error('visible',await p.locator('body').innerText().then(s=>s.slice(-660)))
 await p.screenshot({path:output+'/'+engine+'-failed-'+width+'.png'})
 throw e
} finally {await browser.close()}
