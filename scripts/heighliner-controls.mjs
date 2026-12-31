import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {pilot} from './browser.mjs'

// Run against the local Vite server. --touch runs only the phone cases.
// The renderer initializes normally. Flight time advances in fixed steps.
const modes=process.argv.includes('--touch')?[true]:process.argv.includes('--desktop')?[false]:[false,true]
process.env.SILENT='1'

for(const touch of modes){
 const sizes=touch?[[320,568],[360,740],[390,844],[412,856],[480,320],[568,320],[844,390],[810,1080]]:[[800,570],[1280,720],[1440,900]]
 const [[width,height]]=sizes
 const localTest=/^http:\/\/(?:127\.0\.0\.1|localhost):\d+\/space\/$/.test(process.env.TEST_BASE||'')
 const {p,browser,base,errors}=await pilot({width,height,local:!localTest,quality:'low',touch})
 const routes=p.getByRole('dialog',{name:'Heighliner routes'})
 const hud=p.locator('#hx-flight')
 const layoutFailures=[]
 const press=async selector=>{
  const button=p.locator(selector)
  if(touch)await button.tap()
  else await button.click()
 }
 const state=()=>p.evaluate(async ()=>{
  const {circular}=await import('/space/src/sim/world.ts')
  const {s,liners,d}=flight,{pilot}=liners
  return {
   primary:s.primary,pose:[...s.p,...s.u,...s.q],propellant:s.prop,time:flight.time,
   paused:flight.paused,throttle:s.throttle,map:window.hud.map,destroyed:s.destroyed,
   circularError:Math.abs(s.u.length()/circular(d.b,s.p.length())-1),
   beacon:liners.beacon,arrived:liners.arrived,links:{...liners.links},
   pilot:pilot&&{auto:pilot.auto,z:pilot.p.z,speed:pilot.speed,turn:2*Math.acos(Math.min(1,Math.abs(pilot.attitude.w)))},
  }
 })
 const frame=(seconds,arrival=false)=>p.evaluate(({seconds,arrival})=>{
  for(let i=0;i<Math.ceil(seconds/.1)&&(!arrival||flight.liners.pilot);i++)controls.frame(.1)
  view.rig.update(flight,.1)
  window.hud.update(true)
  controls.heighliner.update(true)
 },{seconds,arrival})
 const finish=async destination=>{
  await frame(80,true)
  const result=await state()
  assert.equal(result.pilot,undefined)
  assert.equal(result.primary,destination)
  assert.equal(result.arrived,destination)
  assert.ok(!result.destroyed&&result.circularError<1e-6,JSON.stringify(result))
 }
 const checkLayout=async stage=>{
  for(const [w,h] of sizes){
   await p.setViewportSize({width:w,height:h})
   const issues=await p.evaluate(()=>{
    const failures=[]
    const buttons=document.querySelectorAll('#hx-flight button,#touch-thrust button,#rolls button,#stick')
    for(const button of buttons){
     const box=button.getBoundingClientRect()
     if(!box.width||!box.height)continue
     const label=button.id||button.dataset.hold||button.className
     if(box.left<-.01||box.right>innerWidth+.01||box.top<-.01||box.bottom>innerHeight+.01)failures.push(label+' outside viewport')
     for(const x of [.2,.5,.8]){
      const hit=document.elementFromPoint(box.x+x*box.width,box.y+box.height/2)
      if(!button.contains(hit)){failures.push(label+' obstructed by '+(hit?.id||hit?.className||hit?.nodeName));break}
     }
    }
    for(const selector of ['.hx-helm','.hx-readouts','.hx-readings']){
     const element=document.querySelector(selector)
     if(element.scrollWidth>element.clientWidth+1)failures.push(selector+' overflows')
    }
    return failures
   })
   if(issues.length){
    const failure=stage+' '+w+'×'+h+' '+issues.join(', ')
    console.error(failure)
    layoutFailures.push(failure)
   }
   if(issues.length||process.env.HEIGHLINER_QA_SHOTS){
    const folder='checks/hx/ctrl'
    await mkdir(folder,{recursive:true})
    await p.screenshot({path:folder+'/'+stage+'-'+w+'x'+h+'.png',animations:'disabled'})
   }
  }
  await p.setViewportSize({width,height})
 }

 try{
  await p.addInitScript(()=>{
   const actual=requestAnimationFrame
   window.requestAnimationFrame=callback=>callback.name==='animate'?0:actual(callback)
  })
  await p.goto(new URL('?renderer=webgl&start=earth',base).href,{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'))
  await p.evaluate(()=>document.fonts.ready)

  const before=await state()
  await press('#hxRoutes')
  await routes.waitFor()
  assert.equal((await state()).paused,true)
  await press('[data-hx-close]')
  await routes.waitFor({state:'hidden'})
  assert.deepEqual(await state(),before)

  await press('#view-switch [data-action="map"]')
  await press('#map-heighliner')
  await routes.waitFor()
  await press('[data-hx-close]')
  assert.equal((await state()).map,true)
  assert.equal((await state()).paused,before.paused)
  await press('#view-switch [data-action="flight"]')

  await p.keyboard.press(',')
  await routes.waitFor()
  assert.equal(await p.locator('.hx-schematic figcaption').textContent(),'Connected · 24 km')
  await press('.hx-choice:has(input[value="mars"])')
  assert.match(await p.locator('#hx-notice').innerText(),/also connects Saturn and Jupiter/)
  await press('[data-hx-action="link"]')
  const linked=await state()
  assert.deepEqual(linked.pose,before.pose)
  assert.equal(linked.time,before.time)
  assert.equal(linked.propellant,before.propellant)
  assert.equal(linked.pilot,undefined)
  assert.equal(linked.links.earth,'mars')
  assert.equal(linked.links.mars,'earth')
  assert.equal(linked.links.saturn,'jupiter')
  assert.equal(linked.beacon,'earth')
  await p.locator('#hx-beacon').waitFor()
  assert.match(await p.locator('#hx-range').innerText(),/Mars/)
  await press('#hx-beacon [data-action="liner/untrack"]')
  assert.equal((await state()).beacon,undefined)
  assert.equal((await state()).links.mars,'earth')
  console.log(touch?'Touch routes and local linking passed':'Desktop routes and local linking passed')

  await press('#hxRoutes')
  await press('[data-hx-action="approach"]')
  await hud.waitFor()
  assert.equal(await p.locator('#hxRoutes').isVisible(),false)
  const staged=await state()
  assert.equal(staged.primary,'earth')
  assert.equal(staged.pilot.auto,false)
  assert.ok(staged.pilot.speed===0)
  assert.equal(staged.propellant,before.propellant)
  assert.ok(staged.pilot.z>12000)
  await checkLayout('staged')

  if(touch){
   const session=process.env.TEST_ENGINE==='webkit'?null:await p.context().newCDPSession(p)
   const start=async (x,y)=>session?session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
    :(await p.mouse.move(x,y),await p.mouse.down())
   const move=async (x,y)=>session?session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]}):p.mouse.move(x,y)
   const end=async()=>session?session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}):p.mouse.up()
   const thrust=await p.locator('#touch-thrust button').boundingBox()
   await start(thrust.x+thrust.width/2,thrust.y+thrust.height/2)
   await frame(.9)
   await end()
   const stick=await p.locator('#stick').boundingBox(),x=stick.x+stick.width/2,y=stick.y+stick.height/2
   await start(x,y)
   await move(x+24,y+12)
   await frame(.75)
   await end()
   await session?.detach()
  }else{
   await p.keyboard.down('Space')
   await frame(.9)
   await p.keyboard.up('Space')
   await p.keyboard.down('KeyD')
   await frame(.75)
   await p.keyboard.up('KeyD')
  }
  const manual=await state()
  assert.ok(manual.pilot.z<staged.pilot.z-100,JSON.stringify(manual.pilot))
  assert.ok(manual.pilot.turn>.05,JSON.stringify(manual.pilot))
  assert.equal(manual.throttle,0)
  assert.equal(manual.pilot.auto,false)
  await checkLayout('underway')

  await press('#hx-aft')
  assert.equal(await p.locator('#hx-aft').getAttribute('aria-pressed'),'true')
  await press('#hx-cockpit')
  assert.equal(await p.locator('#hx-cockpit').getAttribute('aria-pressed'),'true')
  assert.equal(await p.evaluate(()=>view.rig.first),true)
  await checkLayout('cockpit')
  await press('#hx-outside')
  assert.equal(await p.locator('#hx-outside').getAttribute('aria-pressed'),'true')
  assert.equal(await p.locator('#hx-aft').getAttribute('aria-label'),'Other end')
  await press('#hx-aft')
  assert.equal(await p.evaluate(()=>view.rig.linerExterior),'mars')
  await press('#hx-aft')
  assert.equal(await p.evaluate(()=>view.rig.linerExterior),'earth')
  await checkLayout('outside')
  await press('#hx-guide')
  assert.equal((await state()).pilot.auto,true)
  await frame(4)
  await press('#hx-guide')
  assert.equal((await state()).pilot.auto,false)
  await p.keyboard.press('x')
  assert.ok((await state()).pilot.speed===0)
  await press('#hx-guide')
  await finish('mars')
  assert.equal(await p.evaluate(()=>view.rig.linerExterior),'earth')
  await press('#hx-aft')
  assert.equal(await p.evaluate(()=>view.rig.linerExterior),'mars')
  assert.equal(await p.locator('#hx-helm-text').innerText(),'Fly back')
  await press('#hx-guide')
  await finish('earth')
  await press('#hx-leave')
  await hud.waitFor({state:'hidden'})
  assert.equal((await state()).beacon,undefined)
  assert.equal(await p.locator('#hxRoutes').isVisible(),true)

  await press('#hxRoutes')
  await press('.hx-choice:has(input[value="neptune"])')
  await press('[data-hx-action="auto"]')
  assert.equal((await state()).pilot.auto,true)
  await finish('neptune')
  await press('#hx-leave')
  assert.equal((await state()).pilot,undefined)
  assert.equal((await state()).arrived,undefined)
  await hud.waitFor({state:'hidden'})
  console.log((touch?'Touch':'Desktop')+' manual flight, guided transits, fly back and free flight passed')
  // The text console selects the destination without committing to a
  // link or starting a flight. Search aliases on a second pass.
  await p.evaluate(()=>controls.computer.type('Heighliner to Arrakis'))
  await routes.waitFor()
  assert.equal(await p.locator('[data-hx-end="to"] strong').innerText(),'Arrakis')
  const search=p.locator('.hx-lookup input')
  await search.fill('Xuttuh')
  await search.press('Enter')
  assert.equal(await p.locator('[data-hx-end="to"] strong').innerText(),'Ix')
  assert.equal((await state()).pilot,undefined)
  await press('[data-hx-action="auto"]')
  await finish('ix')
  assert.equal(await p.locator('#hx-land').getAttribute('data-action'),'imperium-descent/ix')
  await checkLayout('ix-arrival')
  await press('#hx-land')
  assert.equal(await p.evaluate(()=>flight.port?.id),'ix')
  console.log((touch?'Touch':'Desktop')+' Imperial route search, gate arrival and local landing access passed')
  assert.deepEqual(errors,[])
  assert.deepEqual(layoutFailures,[])
 }finally{
  await browser.close()
 }
}
