import assert from 'node:assert/strict'
import {pilot} from './browser.mjs'

// Local development server only. Freeze the wall clock while interacting
// with controls, then advance the normal flight and render the actual jumps.
const touch=process.argv.includes('--touch')
const width=touch?390:1200,height=touch?844:760
const engine=process.env.TEST_ENGINE==='webkit'?'webkit':'chromium'
const {p,browser,base,shot,errors}=await pilot({width,height,local:true,quality:'low',touch})
try{
 await p.addInitScript(()=>{
  const actual=requestAnimationFrame
  window.requestAnimationFrame=callback=>callback.name==='animate'?0:actual(callback)
 })
 const press=async selector=>{
  const button=p.locator(selector).filter({visible:true}).first()
  if(touch)await button.tap()
  else await button.click()
 }
 const action=a=>press('[data-action="'+a+'"]')
 const tab=a=>press('#map-tabs [data-action="map-'+a+'"]')
 const plot=(x,y)=>touch?p.touchscreen.tap(x,y):p.mouse.click(x,y)
 const capture=async name=>{
  await p.evaluate(()=>{if(hud.map)controls.map.draw(true)})
  await shot('chart-'+(touch?'phone':'desktop')+'-'+(engine==='webkit'?'webkit-':'')+name)
 }
 const burnRoute=async()=>{
  const state=()=>p.evaluate(()=>({
   ship:flight.snapshot(),paused:flight.paused,tab:controls.map.focus,
   map:hud.map,ap:flight.ap,keys:controls.keys.size
  }))
  const before=await state()
  await press('#map-deep [data-action=burn]')
  const modal=p.locator('#burn-planner[open]')
  await modal.waitFor()
  const ready=async()=>{
   await p.waitForFunction(()=>document.querySelector('#burn-planner')?.dataset.state!=='busy')
   assert.equal(await modal.getAttribute('data-state'),'ready',await modal.locator('#bn-status').innerText())
   assert.ok(await modal.locator('[data-burn=execute]').isEnabled())
  }
  await ready()
  const total=modal.locator('[data-value=total]'),initial=await total.innerText()
  const change=async(id,value)=>{
   const field=modal.locator('#bn-'+id)
   await field.fill(value)
   await ready()
   assert.equal(await field.inputValue(),value)
  }
  await change('delay','87.5')
  await change('along','31.25')
  await change('normal','12')
  await press('[data-burn="reverse/normal"]')
  await ready()
  assert.equal(await modal.locator('#bn-normal').inputValue(),'-12')
  assert.notEqual(await total.innerText(),initial)
  await capture('burn')
  if(touch)await press('[data-burn=close]')
  else await p.keyboard.press('Escape')
  await modal.waitFor({state:'hidden'})
  await p.locator('#map-panel').waitFor({state:'visible'})
  assert.deepEqual(await state(),before)
  await capture('burn-cancel')
  console.log('Burn edited and dismissed without altering flight or chart tab')
 }
 const layouts=async()=>{
  const sizes=touch?[[320,480],[320,568],[360,640],[390,844],[430,932],[480,320],[521,365],[540,720],[568,320],[667,375],[768,1024],[844,390],[915,412]]:
   [[768,620],[900,768],[901,768],[1024,768],[1200,760],[1280,720],[1440,900]]
  for(const [w,h] of sizes){
   await p.setViewportSize({width:w,height:h})
   const failures=await p.evaluate(()=>{
    const issues=[]
    for(const tab of ['local','system','solar','stars']){
     controls.map.action('map-'+tab)
     const deep=document.querySelector('#map-deep').getBoundingClientRect()
     const buttons=document.querySelectorAll('#map-panel button,#map-find label')
     for(const el of buttons){
      const b=el.getBoundingClientRect()
      if(!b.width||!b.height)continue
      if(b.left<0||b.right>innerWidth+.01||b.top<0||b.bottom>innerHeight+.01||
       [.15,.5,.85].some(x=>!el.contains(document.elementFromPoint(b.x+x*b.width,b.y+b.height/2))))
       issues.push([tab,'button',el.dataset.action||el.id||el.tagName])
     }
     for(const item of controls.map.hit){
      const {x,y,left,top,width,height,name}=item
      if(tab==='stars'&&document.elementFromPoint(x,y)?.id!=='chart'||
       x>=deep.x&&x<=deep.right&&y>=deep.y&&y<=deep.bottom||
       width&&left<deep.right&&left+width>deep.x&&top-height/2<deep.bottom&&top+height/2>deep.y)
       issues.push([tab,'obstructed',name])
     }
    }
    return issues
   })
   assert.deepEqual(failures,[],w+'×'+h+' '+JSON.stringify(failures))
   if(w===320&&h===568||w===568||w===1440){
    await capture('burn-layout-'+w)
    // Betelgeuse was behind the action row on narrow devices.
    const star=await p.evaluate(()=>controls.map.hit.find(item=>item.name==='Betelgeuse'))
    assert.ok(star)
    await plot(star.x,star.y)
    assert.equal(await p.evaluate(()=>controls.map.named),star.id)
    await action('map-cancel')
    assert.ok(await p.evaluate(()=>hud.map&&!controls.map.choosing&&!flight.jump))
   }
  }
  await p.setViewportSize({width,height})
  await tab('stars')
  console.log(engine,'chart controls and markers clear',sizes.length,'viewports × 4 charts')
 }
 const search=async term=>{
  await press('#map-find label')
  await p.locator('#map-search').fill(term)
  if(touch)await press('#map-results button[aria-selected=true]')
  else await p.keyboard.press('Enter')
 }
 const frame=async (seconds,name)=>{
  const report=await p.evaluate(dt=>{
   for(let left=dt;left>1e-10;left-=.25)controls.frame(Math.min(.25,left))
   view.draw(flight,.15)
   hud.update(true)
   const {s,d,jump}=flight,camera=view.rig.camera
   const values=[...s.p,...s.u,...s.q,...camera.position,...camera.quaternion,...camera.projectionMatrix.elements,d.r,d.speed]
   return {id:s.primary,r:d.r,speed:d.speed,stage:jump?.stage,valid:!s.destroyed&&values.every(Number.isFinite)}
  },seconds)
  console.log(name,report)
  assert.ok(report.valid)
  await capture(name)
  return report
 }
 await p.goto(base,{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&document.querySelector('#boot')===null)
 await action('map')
 await tab('stars')
 await p.evaluate(async()=>{await document.fonts.ready})
 await burnRoute()
 await layouts()
 const counts=await p.evaluate(async()=>{
  const {regions,destinations:ids}=await import('/space/src/sim/world.ts')
  const options=[...document.querySelectorAll('#map-primary option')].map(o=>o.value)
  const {hit}=controls.map
  return {systems:regions.length,worlds:ids.length,labels:hit.filter(h=>h.width).length,
    blocked:hit.filter(h=>document.elementFromPoint(h.x,h.y)?.id!=='chart').map(h=>h.name),
    missing:ids.filter(id=>!options.includes(id)),listed:new Set(options).size}
 })
 console.log('Interstellar',counts)
 assert.equal(counts.worlds,counts.listed)
 assert.deepEqual(counts.missing,[])
 assert.deepEqual(counts.blocked,[])
 assert.equal(counts.labels,counts.systems)
 await capture('stars')
 if(touch&&process.env.TEST_ENGINE!=='webkit'){
  const cdp=await p.context().newCDPSession(p)
  const gesture=(type,d)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:d?[
   {id:1,x:width/2-d,y:height/2},{id:2,x:width/2+d,y:height/2}
  ]:[]})
  await gesture('touchStart',40)
  await gesture('touchMove',65)
  await gesture('touchEnd',0)
  await cdp.detach()
  await p.waitForFunction(()=>controls.map.scale>1)
  assert.equal(await p.evaluate(()=>controls.map.choosing),false)
  await action('map-fit')
 }
 if(!touch){
  await p.mouse.move(370,304)
  await p.mouse.wheel(0,-400)
  await p.waitForFunction(()=>controls.map.scale>1)
  await p.mouse.down()
  await p.mouse.move(425,353,{steps:4})
  await p.mouse.up()
  assert.equal(await p.evaluate(()=>controls.map.choosing),false)
  await p.keyboard.press('Home')
  assert.equal(await p.evaluate(()=>controls.map.scale),1)
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('Shift+ArrowUp')
  assert.ok(await p.evaluate(()=>controls.map.choosing&&!controls.keys.size))
  await p.keyboard.press('Escape')
  assert.equal(await p.evaluate(()=>controls.map.choosing),false)
 }
 await action('map-pick')
 const x=Math.round(width*.24),y=Math.round(height*.62)
 await plot(x,y)
 const point=await p.evaluate(()=>{
  const {map:m}=controls
  return m.point(m.arrivalPosition(m.spot))
 })
 assert.ok(Math.hypot(point.x-x,point.y-y)<1)
 await capture('open')
 await press('#map-edit')
 assert.ok(await p.locator('#map-go').isDisabled())
 // The nominal 3C 273 coordinates lie inside a black hole. Even though
 // the star chart begins in Sol's frame it must reject the arrival.
 await p.locator('#map-ly').fill('2500000000')
 await p.locator('#map-ra').fill('187.278')
 await p.locator('#map-dec').fill('2.052')
 await press('#map-editor button')
 assert.ok(await p.locator('#map-go').isDisabled())
 assert.ok(await p.locator('#map-explore').isVisible())
 assert.ok(await p.evaluate(()=>!flight.jump&&controls.map.spot.target==='quasar'))
 await capture('clearance')
 await press('#map-edit')
 await p.locator('#map-ly').fill('173080000')
 await p.locator('#map-ra').fill('123.1')
 await p.locator('#map-dec').fill('-37.2')
 await press('#map-editor button')
 const ly=await p.evaluate(async()=>{
  const {pole}=await import('/space/src/sim/math.ts')
  const {LIGHT_YEAR}=await import('/space/src/sim/world.ts')
  const expected=pole(123.1,-37.2).multiplyScalar(173080000*LIGHT_YEAR)
  if(controls.map.spot.p.distanceTo(expected)>expected.length()*1e-12)throw Error('Incorrect celestial coordinates')
  return LIGHT_YEAR
 })
 await capture('precise')
 await action('map-go')
 assert.ok(await p.evaluate(()=>!hud.map&&!!flight.jump))
 await frame(.25,'opening')
 await frame(1.3,'passage')
 await frame(1,'emerging')
 const arrived=await frame(1.2,'arrival')
 assert.equal(arrived.id,'sun')
 assert.ok(Math.abs(arrived.r/ly-173080000)<1e-5)
 await frame(10,'distant')
 await action('map')
 await capture('here')
 for(const mode of ['local','system','solar']){await tab(mode);await capture('distant-'+mode)}
 await tab('stars')
 await search('Solar System')
 await action('map-explore')
 assert.equal(await p.evaluate(()=>controls.map.focus),'solar')
 await search('Saturn')
 assert.equal(await p.locator('#map-primary').inputValue(),'saturn')
 await capture('destination')
 await action('map-go')
 await frame(1.65,'return')
 const returned=await frame(2.2,'saturn')
 assert.equal(returned.id,'saturn')
 await frame(1,'rings')
 await action('map')
 await tab('local')
 await action('map-pick')
 const ring=await p.evaluate(()=>controls.map.point(controls.map.axis.clone().multiplyScalar(105000000)))
 await plot(ring.x,ring.y)
 assert.match(await p.locator('#map-detail .ring-risk').innerText(),/B ring/)
 assert.ok(await p.locator('#map-go').isEnabled())
 await capture('warning')
 await action('map-cancel')
 await tab('system')
 await capture('moons')
 await tab('stars')
 await search('Kepler-16')
 await action('map-explore')
 await capture('binary')
 assert.equal(await p.evaluate(()=>controls.map.origin),'k16a')
 await plot(width*.25,height*.63)
 assert.ok(await p.locator('#map-go').isEnabled())
 assert.deepEqual(errors,[])
}finally{await browser.close()}
