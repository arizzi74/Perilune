import assert from 'node:assert/strict'
import {pilot} from './browser.mjs'

const mobile=process.env.MOBILE!=='0',local=process.env.LOCAL==='1'
const width=mobile?390:1310,height=mobile?844:810
const {p,errors,browser,base,shot}=await pilot({width,height,local,touch:mobile,quality:'low'})
const mode=process.env.TEST_ENGINE==='webkit'?'webkit':'chrome',size=mobile?'phone':'desktop'
const title='coast-'+mode+'-'+size+'-'
const press=async a=>{
 const b=p.locator('[data-action="'+a+'"]').filter({visible:true}).first()
 if(mobile)await b.tap()
 else await b.click()
}
const graph=p.locator('#coast-time')
const ready=()=>p.waitForFunction(()=>document.querySelector('#coast-time')?.getAttribute('aria-valuetext')&&
 !document.querySelector('#coast-time').disabled&&document.querySelector('#map-legend').textContent.includes('Low'))
try{
 if(local)await p.addInitScript(()=>{
  const actual=requestAnimationFrame
  window.requestAnimationFrame=callback=>callback.name==='animate'?0:actual(callback)
 })
 await p.goto(base+'?start=wasp12b&trace=1',{waitUntil:'domcontentloaded'})
 await p.locator('#boot').waitFor({state:'detached'})
 await ready()
 await p.evaluate(()=>document.fonts.ready)
 await shot(title+'wasp')
 console.log(title,await p.locator('#map-legend').textContent(),await p.locator('#coast-hint').textContent())
 const before=local?await p.evaluate(()=>flight.snapshot()):null
 const point=await graph.boundingBox()
 const first=await graph.inputValue()
 const x=point.x+.79*point.width,y=point.y+.5*point.height
 if(mobile)await p.touchscreen.tap(x,y)
 else await p.mouse.click(x,y)
 assert.notEqual(await graph.inputValue(),first)
 assert.ok(Number(await graph.inputValue())>690)
 await graph.focus()
 await p.keyboard.press('End')
 assert.equal(await graph.inputValue(),'1000')
 console.log(await graph.getAttribute('aria-valuetext'))
 if(local)assert.deepEqual(await p.evaluate(()=>flight.snapshot()),before)
 await press('map-coast')
 assert.ok(!await graph.isVisible())
 await press('map-coast')
 await ready()
 await press('map-pick')
 assert.ok(!await p.locator('#coast-toggle').isVisible())
 await press('map-cancel')
 await ready()
 await press('map-system')
 assert.ok(!await p.locator('#coast-toggle').isVisible())
 await press('map-local')
 await ready()
 if(local){
  const cases=[[320,568],[360,740],[390,844],[430,882],[520,730],[660,821],[700,843],[736,900],[768,1024],[800,570],[896,414],[667,375],[568,320],[1188,720]]
  for(const [w,h] of cases){
   await p.setViewportSize({width:w,height:h})
   const issues=await p.evaluate(()=>{
    controls.map.draw(true)
    const box=document.querySelector('#coast-scope').getBoundingClientRect()
    const bad=box.left<-.1||box.right>innerWidth+.1||box.bottom>innerHeight+.1||box.top<0?['outside']:[]
    for(const id of ['map-legend','map-tools','map-actions','map-scale','map-deep']){
     const b=document.getElementById(id).getBoundingClientRect()
     if(b.width>0&&Math.min(box.bottom,b.bottom)-Math.max(box.top,b.top)>.5&&Math.min(box.right,b.right)-Math.max(box.left,b.left)>.5)bad.push(id)
    }
    const hint=document.querySelector('#coast-hint')
    if(hint.scrollWidth>hint.clientWidth+1)bad.push('content width')
    return bad
   })
   if([320,568,736].includes(w))await shot(title+w)
   assert.deepEqual(issues,[],w+'×'+h+' '+issues.join())
  }
  await p.setViewportSize({width,height})
  await p.evaluate(async()=>{
   const {slot}=await import('/space/src/sim/warp.ts')
   const {instruments}=await import('/space/src/sim/telemetry.ts')
   flight.reset('wasp12b')
   const state=slot('wasp12b',flight.d.b.orbit,flight.e,flight.time,90)
   flight.s.place('wasp12b',state.p,state.u,state.q)
   flight.d=instruments(flight.s,flight.e)
   controls.map.draw(true)
  })
  await ready()
  await p.locator('#coast-scope.hazard').waitFor()
  console.log('inclined',await p.locator('#coast-hint b').textContent(),await p.locator('#map-state').textContent())
  await shot(title+'warning')
  assert.match(await p.locator('#coast-hint b').textContent(),/entry/i)
  for(const id of ['phobos','dimorphos','hde','mimas','earth']){
   await p.evaluate(id=>{flight.reset(id);controls.map.draw(true)},id)
   if(id==='earth')await press('map-coast')
   await ready()
   console.log(id,await p.locator('#map-legend').textContent())
   assert.equal(await p.locator('#coast-scope.hazard').count(),0)
   await shot(title+id)
  }
 }
 await press('flight')
 await p.locator('#map-panel').waitFor({state:'hidden'})
 assert.deepEqual(errors,[])
 console.log('PASS',title)
}finally{await browser.close()}
