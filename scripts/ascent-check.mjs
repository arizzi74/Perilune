import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {studio} from './studio.mjs'

// Deterministic DOM and simulation test. Use ascent-live.mjs to exercise
// the full GPU renderer and the real animation clock in a packaged build.
process.env.STUDIO_URL='http://127.0.0.1:5178/space/?launch=starship'
process.env.SILENT='1'
const touch=process.env.MOBILE!=='0'
const {browser,p,errors}=await studio({width:touch?390:1236,height:touch?844:730,touch,quality:'low'})
const events=[]
p.on('request',r=>{if(r.url().includes('/api/'))events.push(r.url())})
const panel=p.locator('#ascent')
const button=(name,where=panel)=>where.locator('[data-pad="'+name+'"]:visible').first()
const hit=async loc=>touch?loc.tap():loc.click()
const tap=name=>hit(button(name))
const press=key=>p.keyboard.press(key)
const get=()=>p.evaluate(()=>{
 const b=controls.exp.launch.bridge,s=b?.run.state
 return b&&{t:s.time,auto:s.auto,source:b.run.window,started:b.run.started,rate:b.run.rate,
   paused:b.run.paused,stage:s.stage,speed:s.u.length(),alt:s.alt,pitch:s.requestedPitch,throttle:s.requestedThrottle,
   lens:b.scene.rig.mode,sound:controls.sound.enabled,active:controls.exp.launch.active}
})
const opened=async()=>{
 await panel.locator('[data-pad=launch]').waitFor()
 await p.evaluate(()=>{
  if(hud.clean)hud.toggle()
  const b=controls.exp.launch.bridge
  b.scene.draw=s=>b.scene.rig.update(s,innerWidth/innerHeight,true)
  b.frame(.05)
 })
}
const frames=async(count,dt=.22)=>p.evaluate(([n,dt])=>{
 for(let i=0;i<n;i++)controls.exp.tick(dt)
},[count,dt])
const choose=(part,key)=>panel.locator('#as-'+part+' select').selectOption(key)
const ready=()=>p.waitForFunction(()=>window.controls?.exp?.launch?.bridge)
const sizes=[[320,568],[360,640],[390,844],[428,926],[568,320],[667,375],[844,390],[932,430],[768,1024],[1024,768],[1180,554],[1366,800],[1920,1080],[390,844]]
const layout=async name=>{
 const problems=[]
 for(const [width,height] of sizes){
  await p.setViewportSize({width,height})
  const clipped=await panel.evaluate(async root=>{
   await new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f)))
   const loss=[]
   const boxes=[]
   const sheet=root.querySelector('dialog[open]')
   for(const el of (sheet||root).querySelectorAll('button,select,input')){
    if(!el.getClientRects().length||el.disabled||getComputedStyle(el).visibility!=='visible'||el.closest('[inert]'))continue
    const box=el.getBoundingClientRect()
    const mid=document.elementFromPoint(box.x+box.width*.5,box.y+box.height*.5)
    const label=el.id||el.dataset.pad||el.parentElement.id
    if(box.x<-.5||box.y<-.5||box.right>innerWidth+.5||box.bottom>innerHeight+.5)loss.push(label+' outside')
    if(!el.contains(mid)&&!el.parentElement.contains(mid))loss.push(label+' covered by '+(mid?.id||mid?.className||mid?.tagName))
    for(const [l,b] of boxes){
     if(Math.min(box.right,b.right)-Math.max(box.x,b.x)>2&&Math.min(box.bottom,b.bottom)-Math.max(box.y,b.y)>2)loss.push(l+' overlaps '+label)
    }
    boxes.push([label,box])
   }
   const parts=['.as-clock','.as-brand','.as-tools','#as-title','#as-readings','.as-control','.as-report','.as-detail','.as-log','.ar-review']
   const visible=parts.map(s=>root.querySelector(s)).filter(e=>e?.getClientRects().length&&getComputedStyle(e).visibility==='visible')
   for(const [k,el] of visible.entries()){
    const r=el.getBoundingClientRect()
    for(const other of visible.slice(k+1)){
     const b=other.getBoundingClientRect()
     if(Math.min(r.right,b.right)-Math.max(r.x,b.x)>4&&Math.min(r.bottom,b.bottom)-Math.max(r.y,b.y)>4)
       loss.push((el.id||el.className)+' overlays '+(other.id||other.className))
    }
   }
   return loss
  })
  if(clipped.length)problems.push([width,height,...clipped])
 }
 console.log(name,problems.length?JSON.stringify(problems):sizes.length+' layouts passed')
 return problems
}
try{
 await ready();await opened()
 const original=await p.evaluate(()=>{window.oldFlight=flight.s;return [flight.time,flight.s.vehicle,flight.d.alt,flight.startCount]})
 assert.equal((await get()).t,-10)
 const issues=[...await layout('pad')]
 for(const light of ['dawn','day','sunset','night']){
  await choose('light',light)
  await frames(4)
  const {t,source,started}=await get()
  assert.deepEqual([t,source,started],[-10,light,false])
 }
 await tap('help')
 await panel.locator('.as-sheet[open]').waitFor()
 await press('Escape')
 assert.equal(await panel.locator('.as-sheet').count(),0)
 await tap('sound');assert((await get()).sound)
 await tap('manual');assert(!(await get()).auto)
 issues.push(...await layout('manual setup'))
 await p.locator('#as-power').focus()
 await press('Home')
 const before=await get()
 assert.equal(before.throttle,0)
 await tap('launch');await frames(52)
 assert.equal((await get()).stage,'failed')
 issues.push(...await layout('failed'))
 await tap('review')
 const graph=panel.locator('.ar-graph')
 await graph.focus()
 await press('End');await frames(1)
 assert(await panel.locator('#ar-fly').isDisabled())
 await press('Home');await frames(1)
 assert.equal(+await graph.getAttribute('aria-valuenow'),-10)
 await press('Escape');assert.equal((await get()).stage,'failed')
 await tap('retry')
 assert.equal((await get()).source,'night')
 await choose('light','dawn')
 await tap('help')
 await panel.locator('#as-practice').selectOption('separation')
 await tap('practice')
 await frames(2)
 const practice=await get()
 assert(practice.paused&&practice.started)
 assert.ok(Math.abs(practice.t-144.65)<.001)
 assert.equal(practice.source,'dawn')
 issues.push(...await layout('practice hold'))
 await tap('review')
 // Stop 90 ms into a 100 ms sample interval. The in-between rendered
 // pose must settle on the same recorded instant used for a restart.
 await panel.locator('#ar-rate select').selectOption('1')
 const held=await p.evaluate(()=>{
  const b=controls.exp.launch.bridge,r=b.review
  r.toggle();r.tick(.09);r.pause();b.frame(.01)
  return [r.flight.state.time,b.recording.sample(r.index).time]
 })
 assert.equal(held[0],held[1])
 assert.equal(held[1],+await graph.getAttribute('aria-valuenow'))
 assert.ok(Math.abs(held[0]+9.9)<1e-8)
 await panel.locator('#ar-rate select').selectOption('5')
 await p.evaluate(()=>{
  // Keyboard activation inside the modal cannot rely on a global
  // pointerdown or keydown listener to unlock the audio context.
  const s=controls.sound,unlock=s.unlock.bind(s)
  window.replayStarts=0
  s.unlock=()=>{window.replayStarts++;return unlock()}
 })
 await panel.locator('#ar-play').focus()
 await press('Enter')
 assert.ok(await p.evaluate(()=>window.replayStarts>0))
 await press('p')
 assert.ok(await p.evaluate(()=>controls.exp.launch.bridge.review.flight.paused))
 await hit(panel.locator('#ar-play'))
 await frames(3)
 assert.ok(+await graph.getAttribute('aria-valuenow')>-10)
 await p.evaluate(()=>controls.exp.launch.interrupt())
 const still=await graph.getAttribute('aria-valuenow')
 await frames(12);assert.equal(await graph.getAttribute('aria-valuenow'),still)
 await tap('back')
 assert.equal((await get()).t,practice.t)
 await press('p');assert(!(await get()).paused)
 await tap('again');await tap('confirm-again')
 assert.equal((await get()).t,-10)
 await tap('launch')
 await frames(82)
 assert.equal((await get()).stage,'booster')
 await tap('manual')
 await p.keyboard.down('s');await frames(6);await p.keyboard.up('s')
 const hand=await get()
 assert(hand.pitch<1.53)
 await p.keyboard.down('s');await press('p');await p.keyboard.down('s');await frames(4)
 assert.equal((await get()).pitch,hand.pitch)
 await p.keyboard.up('s');await press('p')
 await press('m');assert((await get()).auto)
 await press('p');assert((await get()).paused)
 await frames(6);assert.equal((await get()).t,hand.t)
 await press('h');assert(await panel.locator('#as-restore').isVisible())
 await tap('restore')
 await tap('help');await tap('cancel')
 assert((await get()).paused)
 await tap('pause')
 await tap('again')
 await tap('cancel')
 assert(!(await get()).paused)
 await tap('details')
 assert(await panel.locator('.as-more').isVisible())
 await hit(panel.locator('.as-more [data-pad=details]'))
 await tap('manual');issues.push(...await layout('manual flight'));await tap('manual')
 await choose('lens','booster');await frames(1)
 assert.equal((await get()).lens,'booster')
 await choose('lens','director')
 await choose('pace','60')
 await frames(7,.25)
 await p.evaluate(()=>controls.exp.launch.interrupt())
 assert((await get()).paused)
 await tap('pause')
 await frames(2,.25)
 await tap('exit')
 await panel.locator('.as-sheet').waitFor()
 await tap('confirm-exit')
 await panel.waitFor({state:'hidden'})
 assert.deepEqual(await p.evaluate(()=>[flight.time,flight.s.vehicle,flight.d.alt,flight.startCount]),original)
 assert(await p.evaluate(()=>oldFlight===flight.s))
 console.log('Manual flight, losing focus, exit, original state preserved')
 await p.evaluate(()=>controls.computer.type('Open Starbase at sunset'))
 await opened()
 assert.equal((await get()).source,'sunset')
 await tap('launch');await frames(2)
 assert((await get()).started)
 await tap('again');await tap('confirm-again')
 assert(!(await get()).started)
 await tap('exit')
 await p.evaluate(()=>controls.action('scenario'))
 await hit(p.locator('#panel [data-action=ascent]'))
 await opened();await tap('exit')
 await p.evaluate(()=>{controls.action('hangar');controls.panels.pickVehicle('starship')})
 await hit(p.locator('#panel [data-action=ascent]'))
 await opened();await tap('exit')
 await p.evaluate(()=>controls.action('expedition/home'))
 await hit(p.locator('#expedition [data-ex="go/ascent"]'))
 await opened()
 assert((await get()).auto)
 await tap('launch')
 await frames(270)
 issues.push(...await layout('guided ascent'))
 await frames(310)
 assert.equal((await get()).stage,'orbit')
 let orbit=await get()
 issues.push(...await layout('orbit achieved'))
 await tap('review')
 await frames(2)
 const marks=panel.locator('#ar-mark select')
 const seek=async name=>{
  const opt=marks.locator('option').filter({hasText:name})
  const index=await opt.getAttribute('value')
  await marks.selectOption(index)
  await frames(1)
  return +await graph.getAttribute('aria-valuenow')
 }
 assert.ok(Math.abs((await seek('Max Q'))-57.5)<2)
 for(const signal of ['alt','speed','load','prop','dynamicPressure']){
  await panel.locator('#ar-signal select').selectOption(signal)
  assert.ok((await panel.locator('#ar-readout').textContent()).length>2)
 }
 issues.push(...await layout('replay'))
 await hit(graph)
 assert.ok(+await graph.getAttribute('aria-valuenow')>100)
 const cursor=await seek('Separation')
 assert.ok(cursor>141&&cursor<143)
 const request=p.waitForEvent('download')
 await hit(panel.locator('#ar-csv'))
 const file=await request
 assert.match(file.suggestedFilename(),/Starship-.*\.csv/)
 const csv=await readFile(await file.path(),'utf8')
 assert.match(csv,/^mission_time_s,stage,mode,altitude_m_asl/)
 assert.match(csv,/\r\n\d+\.\d+,orbit,AUTO,/)
 assert.ok(csv.split('\r\n').length>5800)
 await file.delete()
 await choose('lens','interstage')
 await hit(panel.locator('#ar-fly'))
 await tap('cancel')
 assert.equal((await get()).t,orbit.t)
 await hit(panel.locator('#ar-fly'))
 await tap('confirm-branch')
 const restored=await get()
 assert.equal(restored.t,cursor)
 assert.ok(restored.paused&&restored.stage==='upper')
 assert.ok(await p.evaluate(()=>oldFlight===flight.s))
 await tap('pause')
 await choose('pace','60')
 await frames(50)
 const afterRetry=await get()
 assert.equal(afterRetry.stage,'orbit')
 assert.ok(Math.abs(afterRetry.alt-orbit.alt)<200&&Math.abs(afterRetry.speed-orbit.speed)<1)
 orbit=afterRetry
 console.log('Replay, seek, CSV, branch and completed orbit',cursor,orbit.alt)
 await tap('orbit')
 assert.equal(await panel.isVisible(),false)
 assert.deepEqual(await p.evaluate(()=>[flight.s.vehicle,flight.d.alt,flight.d.speed,flight.paused]),['starship',orbit.alt,orbit.speed,false])
 console.log('All three launch buttons, typed request, guided ascent and orbit transfer',orbit.alt,orbit.speed)
 await p.evaluate(()=>controls.action('ascent/night'))
 await opened();await choose('pace','60');await tap('launch');await frames(60)
 assert.equal((await get()).stage,'orbit')
 await tap('entry')
 const after=await p.evaluate(()=>[flight.ap,flight.s.vehicle,flight.d.id])
 assert.deepEqual(after,[true,'starship','earth'])
 await p.evaluate(()=>controls.action('ascent/day'))
 await opened()
 await p.evaluate(()=>{
  const b=controls.exp.launch.bridge,s=b.run.state
  b.run.practice('upper')
  b.run.setManual(true);b.run.steer(90,100);s.advance(110)
  b.run.setManual(false);s.advance(900)
  window.heldFlight=flight.s
  b.frame(.25)
 })
 assert.equal((await get()).stage,'orbit')
 await tap('entry')
 assert.match(await panel.locator('#as-commit').textContent(),/propellant/i)
 assert(await p.evaluate(()=>flight.s===heldFlight&&flight.ap))
 await tap('retry')
 const recovery=await p.evaluate(()=>{
  const b=controls.exp.launch.bridge,r=view.renderer,alpha=r.getClearAlpha(),target=r.getRenderTarget()
  const original=view.drawSky
  let invoked=false
  view.drawSky=()=>{invoked=true;r.setClearAlpha(1-alpha);throw Error('test launch render interruption')}
  view.optics.mode='cinema'
  delete b.scene.draw
  try{controls.exp.launch.frame(.3)}
  finally{view.drawSky=original}
  return invoked&&!controls.exp.launch.active&&flight.s===heldFlight&&flight.ap&&
   r.getRenderTarget()===target&&r.getClearAlpha()===alpha&&
   view.sky.planets.get('earth').material.uniforms.launchWeather.value===0
 })
 assert.ok(recovery,'Render interruption must restore the shared canvas and flight')
 assert.deepEqual(events,[])
 assert.deepEqual(errors,[])
 assert.deepEqual(issues,[])
 console.log('PASS',browser.browserType().name(),touch?'touch':'mouse','guided return, no API requests')
}finally{await browser.close()}
