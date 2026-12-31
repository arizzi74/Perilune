import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {pilot} from './browser.mjs'
import {testPeer} from './test-live-peer.mjs'
import {imperialNames} from '../src/shared/imperial-names.mjs'

// Run against Vite, or set TEST_BASE to a release URL. Built releases are
// tested through the same public UI, with normal elapsed time. Only Vite
// exposes the flight state for extra physics, gamepad and microphone tests.
const modes=process.argv.includes('--touch')?[true]:process.argv.includes('--desktop')?[false]:[false,true]
const gatesOnly=process.argv.includes('--gate')
const arrivalsOnly=process.argv.includes('--arrivals')
process.env.SILENT='1'

for(const touch of modes){
 const sizes=touch?[[390,844],[320,568],[360,740],[412,856],[480,320],[568,320],[667,375],[844,390],[810,1080]]:[[800,570],[1152,720],[1440,900]]
 const [[width,height]]=sizes
 const {browser,context,p,errors,base}=await pilot({width,height,quality:'low',touch,local:!process.env.TEST_BASE})
 const kind=touch?'Touch':'Desktop'
 const folder=process.env.IMPERIUM_QA_DIR||'checks/dune/controls'
 const failures=[]
 const press=async selector=>{
  const button=p.locator(selector)
  if(touch)await button.tap()
  else await button.click()
 }
 const check=async(stage,buttons,containers='',dimensions=sizes)=>{
  for(const [w,h] of dimensions){
   await p.setViewportSize({width:w,height:h})
   const issues=await p.evaluate(async ({buttons,containers})=>{
    await new Promise(resolve=>requestAnimationFrame(resolve))
    const issues=[]
    const name=el=>el?.id||el?.dataset?.imperial||el?.dataset?.action||el?.className||el?.nodeName
    for(const button of document.querySelectorAll(buttons)){
     const rect=button.getBoundingClientRect()
     if(!rect.width||!rect.height)continue
     if(rect.x<-.5||rect.right>innerWidth+.5||rect.y<-.5||rect.bottom>innerHeight+.5)issues.push(name(button)+' clipped')
     for(const a of [.2,.5,.8]){
      const hit=document.elementFromPoint(rect.x+a*rect.width,rect.y+rect.height*.5)
      if(!button.contains(hit)){issues.push(name(button)+' obstructed by '+name(hit));break}
     }
    }
    if(containers)for(const el of document.querySelectorAll(containers)){
     if(el.scrollWidth>el.clientWidth+1)issues.push(name(el)+' overflows')
    }
    return issues
   },{buttons,containers})
   const key=kind+'-'+stage+'-'+w+'x'+h
   if(issues.length){failures.push([key,issues]);console.error(key,issues)}
   const shots=process.env.IMPERIUM_QA_SHOTS
   if(issues.length||shots&&(!shots.includes('-')||shots.split(',').includes(key))){
    await mkdir(folder,{recursive:true})
    await p.screenshot({path:folder+'/'+key+'.png',animations:'disabled'})
   }
  }
  await p.setViewportSize({width,height})
 }
 const helm=stage=>check(stage,'#imperium-port button,#imp-hop select,#touch-thrust button,#stick','.imp-instruments,.imp-keys')
 const state=()=>p.evaluate(()=>{
  const {s,d,port}=flight
  return {ship:s.vehicle,id:d.id,local:port?.id,auto:port?.auto,range:port?.range,
   steer:port?.yaw,light:port?.lighting,speed:port?.speed,ground:s.onGround,height:d.height,
   power:s.throttle,propellant:s.prop,failed:s.destroyed,paused:flight.paused}
 })
 const step=seconds=>p.evaluate(seconds=>{
  for(let n=0;n<Math.round(seconds*10);n++){
   controls.exp.tick(.1)
   controls.frame(.1)
  }
  view.rig.update(flight,.1)
  controls.imperium.update(true)
  controls.heighliner.update(true)
  hud.update(true)
 },seconds)
 // --gate runs just this scenario on Vite. Advance only the controls and
 // physics between clicks, so the 24-second transit needs no movie frames.
 const openWorld=async()=>{
  if(await p.locator('#imp-local').isVisible())return press('#imp-local')
  await press('[data-action="atlas"]')
  await p.locator('#catalog-search').fill('Arrakis')
  await press('#panel [data-action="browse/arrakis"]')
  await press('#course-info > summary')
  await press('#panel [data-action="imperium/arrakis"]')
 }
 const atlasRoutes=async()=>{
  const snapshot=()=>p.evaluate(()=>{
   const {s,port,liners,paused,startCount,clock,arrakisSite}=flight
   return {paused,startCount,clock,arrakisSite,ship:s.vehicle,id:s.primary,prop:s.prop,gear:s.gear,
    p:s.p.toArray(),u:s.u.toArray(),q:s.q.toArray(),throttle:s.throttle,ground:s.onGround,
    site:port&&[port.id,port.district.id,port.lighting,port.auto,port.yaw,port.p.toArray(),port.u.toArray()],
    auto:liners.pilot?.auto,links:liners.links}
  })
  const plan=async(craft='lighter',district='palace')=>{
   await openWorld()
   if(await p.locator('.imp-directory').isVisible())await press('.imp-directory')
   await p.locator('#imp-query').fill('Arrakis')
   await press('[data-imperial="pick/arrakis"]')
   await press('[data-imperial="district/'+district+'"]')
   await press('[data-imperial="ship/'+craft+'"]')
   await press('#imp-route')
   assert.equal(await p.locator('[data-hx-end="to"] strong').innerText(),'Arrakis')
  }
  const link='[data-hx-action="link"]',auto='[data-hx-action="auto"]',approach='[data-hx-action="approach"]'
  await p.evaluate(()=>{controls.action('imperium-descent/ix/ixian');controls.action('port/land')})
  await step(68)
  assert.ok((await snapshot()).ground)
  for(const paused of [true,false]){
   await p.evaluate(paused=>{flight.paused=paused;hud.update(true)},paused)
   const landed=await snapshot()
   await plan()
   assert.match(await p.locator('#hx-notice').innerText(),/new flight.*Spice lighter/)
   assert.ok(await p.locator(link).isHidden()&&await p.locator('.hx-land').isHidden())
   assert.ok(await p.locator(auto).isEnabled()&&await p.locator(approach).isEnabled())
   assert.deepEqual(await snapshot(),{...landed,paused:true})
   if(paused)await press('[data-hx-close]')
   else await p.keyboard.press('Escape')
   assert.deepEqual(await snapshot(),landed)
  }
  // Ordinary gate access must still reject a grounded ship.
  await p.evaluate(()=>controls.heighliner.open())
  assert.ok(await p.locator(auto).isDisabled())
  await press('[data-hx-close]')
  await plan()
  await press(auto)
  const transfer=await snapshot()
  assert.equal(transfer.ship,'lighter')
  assert.ok(transfer.auto&&!transfer.site&&!transfer.paused)
  assert.ok(await p.locator('#imperium-port').isHidden())
  await step(25)
  const orbit=await snapshot()
  await press('#hx-land')
  assert.equal(await p.evaluate(()=>flight.guidance?.mode),'land')
  assert.ok(await finishGuidance())
  const approachState=await snapshot()
  assert.equal(approachState.ship,'lighter')
  assert.equal(approachState.startCount,orbit.startCount)
  assert.ok(approachState.prop<orbit.prop&&approachState.ground)
  assert.deepEqual(approachState.site.slice(0,2),['arrakis','palace'])
  console.log(kind,'pad route cancellation, staging and arrival at New Arrakeen passed')

  await p.evaluate(()=>{
   controls.action('imperium-orbit/ix/ixian')
   flight.s.prop*=.8
   flight.liners.connect('earth','mars')
   flight.liners.connect('ix','caladan')
  })
  const {links,...before}=await snapshot()
  await plan('ornithopter','ruins')
  assert.match(await p.locator('#hx-notice').innerText(),/new flight.*Kite ornithopter/)
  await press(link)
  const {links:paired,...after}=await snapshot()
  assert.deepEqual(after,before)
  assert.equal(paired.ix,'arrakis')
  assert.equal(paired[links.ix],links.arrakis)
  assert.equal(paired.earth,'mars')
  await plan('ornithopter','ruins')
  await press(approach)
  const manual=await snapshot()
  assert.equal(manual.ship,'ornithopter')
  assert.equal(manual.auto,false)
  assert.equal(manual.arrakisSite,'ruins')
  assert.deepEqual(manual.links,paired)
  console.log(kind,'local link preserved flight, manual gate approach used the selected craft')
  if(!touch){
   // The modal pauses the journey even when the external controller
   // sends a Start key or a throttle command over the focused dialog.
   await p.evaluate(()=>{
    testPad.connected=true;testPad.axes.fill(0)
    testPad.buttons[7].value=0
    controls.exp.equipment.enabled=true
    controls.heighliner.open()
   })
   await step(.2)
   await p.evaluate(()=>{testPad.buttons[9].pressed=true;testPad.buttons[7].value=1})
   await step(.3)
   assert.deepEqual(await snapshot(),{...manual,paused:true})
   await p.evaluate(()=>{testPad.buttons[9].pressed=false;testPad.buttons[7].value=0})
   await press('[data-hx-close]')
   await step(.2)
   await p.evaluate(()=>{flight.setThrottle(.44);testPad.buttons[7].value=1})
   await step(1)
   assert.equal((await snapshot()).throttle,1)
   await step(25)
   assert.equal((await snapshot()).id,'arrakis')
   assert.equal((await snapshot()).throttle,0)
   await p.evaluate(()=>{testPad.buttons[7].value=0})
   await step(.2)
   assert.equal((await snapshot()).throttle,0)
   console.log('Gamepad modal pause and throttle cutoff at gate exit passed')
  }
 }
 const finishGuidance=()=>p.evaluate(()=>{
  for(let n=0;n<2000&&flight.ap;n++)controls.frame(.2)
  view.rig.update(flight,.1)
  controls.imperium.update(true)
  hud.update(true)
  return !flight.s.destroyed&&!flight.ap
 })
 // The release test is local-only. On Chromium also exchange a real
 // WebRTC stream with a second browser peer, using synthetic speech.
 const live=!process.env.TEST_BASE&&process.env.TEST_ENGINE!=='webkit'&&!gatesOnly&&!arrivalsOnly
 const api=live?await testPeer(p):undefined
 if(!api)await context.route('https://api.openai.com/**',r=>{errors.push('Unexpected request');return r.abort()})
 try{
  await p.addInitScript(()=>{
   const real=window.requestAnimationFrame
   window.requestAnimationFrame=fn=>window.flight&&fn.name==='animate'?0:real(fn)
   const pad=window.testPad={id:'Test gamepad',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({pressed:false,value:0})),vibrationActuator:{playEffect:async(type,params)=>{pad.pulse={type,...params}}}}
   Object.defineProperty(navigator,'getGamepads',{value:()=>pad.connected?[pad]:[]})
  })
  const launch=gatesOnly||arrivalsOnly?'?renderer=webgl&start=earth':'?renderer=webgl&imperium=arrakis&descent=1&vehicle=ornithopter'
  await p.goto(new URL(launch,base).href,{waitUntil:'domcontentloaded'})
  await p.locator('#boot').waitFor({state:'detached'})
  await p.evaluate(()=>document.fonts.ready)
  const dev=await p.evaluate(()=>!!window.controls&&!!window.flight)
  if(arrivalsOnly){
   assert.ok(dev,'--arrivals requires a Vite server')
   const {arrivals}=await import('./imperium-arrivals.mjs')
   await arrivals({p,press,step,finishGuidance,check,kind,sizes,touch})
   assert.deepEqual(errors,[])
   assert.deepEqual(failures,[])
   continue
  }
  if(gatesOnly){
   assert.ok(dev,'--gate requires a Vite server')
   await atlasRoutes()
   assert.deepEqual(errors,[])
   continue
  }
  await p.locator('#imperium-port').waitFor()
  console.log(kind,dev?'Vite':'release','direct approach opened')
  assert.equal(await p.locator('#imp-local strong').innerText(),'Arrakis')
  assert.equal(await p.locator('#imp-site').innerText(),'Shield Wall')
  assert.equal(await p.locator('#imp-hold').getAttribute('aria-label'),'Hover')
  for(const on of [true,false]){
   await press('#imp-track')
   await p.locator('#imp-track[aria-pressed="'+on+'"]').waitFor()
   if(dev)assert.deepEqual(await p.evaluate(()=>[view.rig.trackingApproach,flight.port.auto]),[on,false])
  }
  if(dev){
   const start=await state()
   assert.equal(start.ship,'ornithopter')
   assert.equal(start.auto,false)
   assert.ok(start.range>4600)
   await helm('approach')
   if(touch){
    const session=process.env.TEST_ENGINE==='webkit'?null:await context.newCDPSession(p)
    const hold=async(selector,dx,dy)=>{
     const r=await p.locator(selector).boundingBox()
     const x=r.x+r.width*.5,y=r.y+r.height*.5
     if(session){
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
      if(dx||dy)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx,y:y+dy}]})
     }else{
      await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+dx,y+dy)
     }
     await step(1.2)
     if(session)await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
     else await p.mouse.up()
    }
    await hold('#touch-thrust button',0,0)
    await hold('#stick',21,9)
    await session?.detach()
   }else{
    await p.keyboard.down('Space');await step(1.2);await p.keyboard.up('Space')
    await p.keyboard.down('KeyD');await step(1.2);await p.keyboard.up('KeyD')
   }
   const flown=await state()
   assert.ok(flown.range<start.range-8&&Math.abs(flown.steer)>.08,JSON.stringify(flown))
   assert.equal(flown.speed,0)
   await press('#imp-hold')
   await press('#imp-view')
   assert.equal(await p.evaluate(()=>view.rig.first),true)
   for(let i=0;i<3;i++)await press('#imp-view')
   assert.equal(await p.evaluate(()=>view.rig.mode),'chase')
   console.log(kind,'manual steering, throttle release, hover and camera cycle passed')
  }
  // Search by the world's alternate name, then choose a different craft.
  await press('#imp-local')
  const atlas=p.getByRole('dialog',{name:'Worlds of Dune'})
  await atlas.waitFor()
  assert.equal(await p.locator('#imp-count').textContent(),imperialNames.length+' / '+imperialNames.length)
  if(dev){
   assert.equal((await state()).paused,true)
   await check('atlas','.imp-head button,.imp-select button,.imp-select select','.imp-dossier,.imp-head,.imp-select,.imp-actions,.imp-ships,.imp-launch,.imp-district')
  }
  for(const id of ['ruins','palace','shield']){
   const selector='[data-imperial="district/'+id+'"]'
   await press(selector)
   assert.equal(await p.locator(selector).getAttribute('aria-pressed'),'true')
   assert.equal(await p.locator('.imp-district [aria-pressed=true]').count(),1)
  }
  if(await p.locator('.imp-directory').isVisible())await press('.imp-directory')
  const search=p.locator('#imp-query')
  const index=p.locator('.imp-index')
  await index.waitFor()
  assert.match(await index.locator('a').first().getAttribute('href'),/tour\.html\?lesson=imperium$/)
  assert.match(await index.locator('a').last().getAttribute('href'),/imperium-guide\.pdf$/)
  await p.selectOption('#imp-scope','landmarks')
  assert.equal(await p.locator('.imp-item').count(),24)
  await p.selectOption('#imp-scope','filmed')
  assert.equal(await p.locator('.imp-item').count(),8)
  await p.selectOption('#imp-scope','all')
  await search.fill('Xuttuh')
  assert.equal(await p.locator('[data-imperial="pick/ix"] strong').textContent(),'Ix')
  if(touch)await press('[data-imperial="pick/ix"]')
  else await search.press('Enter')
  assert.equal(await p.locator('.imp-story h2').textContent(),'Ix')
  await p.locator('.imp-hero .imp-plate[src$="/ix.webp"]').waitFor()
  await press('[data-imperial="level/city"]')
  await p.locator('.imp-hero .imp-plate[src$="/vernii.webp"]').waitFor()
  assert.equal(await p.locator('#imp-descent span').textContent(),'Ride lift')
  await press('[data-imperial="level/pad"]')
  await p.locator('.imp-hero .imp-plate[src$="/ix.webp"]').waitFor()
  assert.equal(await p.locator('#imp-descent span').textContent(),'Fly approach')
  await p.locator('#imp-light').selectOption('sunset')
  for(const ship of ['lighter','ornithopter','ixian']){
   const selector='[data-imperial="ship/'+ship+'"]'
   await press(selector)
   assert.equal(await p.locator(selector).getAttribute('aria-pressed'),'true')
   assert.equal(await p.locator('.imp-ships [aria-pressed=true]').count(),1)
  }
  await press('#imp-descent')
  await atlas.waitFor({state:'hidden'})
  assert.equal(await p.evaluate(()=>!!document.activeElement?.closest('dialog:not([open])')),false)
  assert.equal(await p.locator('#imp-local strong').innerText(),'Ix')
  if(dev){
   const staged=await state()
   assert.equal(staged.ship,'ixian')
   assert.equal(staged.light,'sunset')
   assert.equal(staged.auto,false)
   assert.equal(staged.paused,false)
  }else{
   await press('#imp-local')
   assert.equal(await p.locator('.imp-ships [aria-pressed=true]').getAttribute('data-imperial'),'ship/ixian')
   assert.equal(await p.locator('#imp-light').inputValue(),'sunset')
   await press('.imp-x')
  }
  console.log(kind,'direct approach, atlas search, lighting and selected craft passed')

  const guide=()=>touch?press('#imp-land'):p.keyboard.press('.')
  await guide()
  assert.equal(await p.locator('#imp-land').getAttribute('data-action'),'port/brake')
  if(dev){
   await step(2)
   await guide()
   assert.equal((await state()).auto,false)
   await guide()
   await helm('descent')
   const fuel=(await state()).propellant
   await step(68)
   const landed=await state()
   assert.ok(landed.ground&&!landed.failed&&landed.range<2&&landed.propellant<fuel,JSON.stringify(landed))
   await helm('touchdown')
   await press('#imp-vernii')
   await step(18)
   assert.ok(await p.locator('#imp-orbit').isHidden())
   assert.ok(await p.locator('#imp-walk').isHidden())
   assert.ok(await p.locator('#imp-hold').isHidden())
   assert.equal(await p.locator('#imp-phase').innerText(),'Descending')
   await helm('lift')
   await step(25)
   assert.equal(await p.locator('#imp-phase').innerText(),'Vernii')
   assert.equal(parseFloat(await p.locator('#imp-height').textContent()),960)
   assert.ok(await p.locator('#imp-walk').isVisible())
   await helm('machine-works')
   await press('#imp-vernii')
   await step(43)
   assert.equal((await state()).propellant,landed.propellant)
  }
  await p.locator('#imp-land[data-action="port/artifact"]').waitFor({timeout:240000})
  assert.equal(await p.locator('#imp-hold').getAttribute('aria-label'),'Lift off')
  assert.equal(await p.locator('#imp-phase').innerText(),'Touchdown')
  await press('#imp-land')
  await p.locator('.ia-case[open]').waitFor()
  assert.equal(await p.locator('.ia-progress progress').getAttribute('value'),'1')
  await press('[data-ia="close"]')
  if(touch)await press('#imp-hold')
  else await p.keyboard.press('.')
  if(dev)await step(7)
  await p.locator('#imp-hold[data-action="port/brake"]').waitFor()
  await p.waitForFunction(()=>parseFloat(document.querySelector('#imp-height').textContent)>25,null,{polling:100})
  await press('#imp-orbit')
  if(dev)assert.ok(await finishGuidance())
  await p.locator('#imperium-here').waitFor({timeout:240000})
  if(dev){
   const orbit=await state()
   assert.ok(!orbit.local&&!orbit.ground&&orbit.id==='ix'&&orbit.ship==='ixian'&&orbit.height>100000,JSON.stringify(orbit))
   await check('orbit','#imperium-here,#target,.flight-shortcuts button','.flight-shortcuts')
   await press('#imperium-here')
   assert.equal(await p.evaluate(()=>flight.guidance?.mode),'land')
   assert.ok(await finishGuidance())
   const back=await state()
   assert.ok(back.local==='ix'&&back.ground&&back.propellant<orbit.propellant,JSON.stringify(back))
   await press('#imp-local')
   await press('#imp-start')
  }
  console.log(kind,'guidance, touchdown, artefact collection, liftoff and return to orbit passed')
  await openWorld()
  await atlas.waitFor()
  await press('.imp-x')
  if(!touch){
   await p.keyboard.press('/')
   assert.match(await p.locator('#panel').innerText(),/Auto land/)
   await press('#panel [data-action="expedition/journeys"]')
   await p.locator('#ex-find-trip').waitFor()
   await p.locator('#ex-find-trip input').fill('wormsign')
   await p.locator('[data-ex="go/journey/wormsign"]').waitFor()
   await p.keyboard.press('Enter')
   assert.equal(await p.evaluate(()=>document.activeElement?.dataset.ex),'go/journey/wormsign')
   await p.keyboard.press('Escape')
   await p.locator('#expedition').waitFor({state:'hidden'})
  }

  // A remote landing order preserves the active flight. Check the
  // requested destination and let the pilot choose the method separately.
  const confirmLanding=async target=>{
   await p.locator('#panel[data-kind=route]').waitFor({timeout:18000})
   if(dev)assert.deepEqual(await p.evaluate(()=>[controls.panels.destination,controls.panels.maneuver]),[target,'land'])
   await press('#panel [data-action="propulsion/jump"]')
   await p.locator('#forecast b,#forecast .alert').first().waitFor()
   const engage=p.locator('#panel [data-action=engage]')
   if(!await engage.isEnabled())console.log('Route forecast',await p.locator('#forecast').innerText())
   await engage.click({timeout:18000})
   if(dev){
    await step(5)
    assert.ok(await finishGuidance(),JSON.stringify(await state()))
   }
   await p.locator('#imperium-port').waitFor({timeout:240000})
   const name=target==='caladan'?'Caladan':'Ix'
   assert.equal(await p.locator('#imp-local strong').innerText(),name)
   if(dev)assert.equal((await state()).ground,true)
   console.log(kind,'confirmed a jump and a powered landing on',name)
  }
  await press('#type')
  await p.locator('#chat-input').fill('Land at Castle Caladan')
  await press('#chat-send')
  await confirmLanding('caladan')

  if(dev&&api){
   await press('.imp-voice')
   await api.entry()
   api.model=()=>({action:'land',target:'moon',message:'Untrusted mismatched order'})
   assert.match(await api.turn('How would I land on Ix?','query'),/No flight changes/)
   assert.equal((await state()).local,'caladan')
   assert.match(await api.turn('Land on Ix','order'),/Choose propulsion/)
   assert.equal((await state()).local,'caladan')
   await press('#panel-stop')
   assert.ok(await p.evaluate(()=>fixture.streams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))))
   await api.checked()
   assert.deepEqual(api.requests.map(m=>m.type),['audio','text'])
   await confirmLanding('ix')
   console.log(kind,'typed orders, two speech turns and mismatched navigation protection passed')
  }else if(dev){
   await press('#type')
   await p.locator('#chat-input').fill('Land on Ix')
   await press('#chat-send')
   await confirmLanding('ix')
  }

  if(!touch){
   await p.keyboard.press('Digit0')
   for(const [ship,id] of [['ixian','ix'],['lighter','caladan'],['ornithopter','arrakis']]){
    await p.locator('#fleet-select').selectOption(ship)
    assert.equal(await p.locator('.example-flight').getAttribute('data-action'),'imperium-descent/'+id+'/'+ship)
    if(dev)assert.equal(await p.evaluate(()=>view.hangar.vehicle),ship)
   }
   await press('[data-action="test-fold"]')
   assert.equal(await p.locator('[data-action="test-fold"]').getAttribute('aria-pressed'),'true')
   await press('.example-flight')
   await p.locator('#imperium-port').waitFor()
   assert.equal(await p.locator('#imp-local strong').innerText(),'Arrakis')
   if(dev){
    assert.equal((await state()).ship,'ornithopter')
    const gamepad=await p.evaluate(()=>{
     controls.exp.choose('gamepad')
     const run=()=>{
      controls.exp.tick(.1);controls.frame(.1)
      return [flight.port.speed,flight.axes.x,controls.exp.equipment.pad.armed]
     }
     testPad.buttons[7].value=.95
     const locked=run()
     testPad.buttons[7].value=0
     const neutral=run()
     testPad.axes[1]=.9
     testPad.buttons[7].value=.95
     const active=run()
     // Haptics sample the acceleration produced by the previous step.
     run()
     testPad.connected=false
     const idle=run()
     return {locked,neutral,active,idle,pulse:testPad.pulse}
    })
    assert.deepEqual(gamepad.locked,[0,0,false])
    assert.deepEqual(gamepad.neutral,[0,0,true])
    assert.ok(gamepad.active[0]>.8&&gamepad.active[1]>.6)
    assert.deepEqual(gamepad.idle,[0,0,false])
    assert.equal(gamepad.pulse?.type,'dual-rumble')
    assert.ok(gamepad.pulse.strongMagnitude>0&&gamepad.pulse.weakMagnitude<=1)
    console.log('Gamepad interlock, analogue control, haptic feedback and disconnect passed')
   }
   console.log('Desktop hangar choices, folding wings and example approach passed')
  }
  if(dev)await atlasRoutes()
  assert.deepEqual(errors,[])
  assert.deepEqual(failures,[])
 }finally{await browser.close()}
}
