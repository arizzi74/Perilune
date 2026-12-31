import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'

// Exercise launch choices and flight-pod operations using the public controls.
// LOCAL=1 additionally asserts physical state inside the development build.
const local=!!process.env.LOCAL,touch=!!process.env.MOBILE,fast=local&&!!process.env.STEP
const width=+(process.env.W||(touch?390:1240)),height=+(process.env.H||(touch?844:760))
const {browser,p,base,errors,shot}=await pilot({width,height,local,touch,quality:process.env.Q||'low'})
const prefix=(process.env.TAG||'fleet')+'-'+(process.env.TEST_ENGINE||'chrome')+'-'+width
const url=new URL(base)
url.searchParams.set('vehicle','starship')
url.searchParams.set('start','moon')
const field=s=>p.locator(s).filter({visible:true}).first()
const trace=(...info)=>{if(process.env.TRACE)console.log(new Date().toISOString().slice(11,19),...info)}
const hit=async selector=>{
 trace(touch?'tap':'click',selector)
 const el=field(selector)
 if(touch)await el.tap()
 else await el.click()
}
const act=name=>hit('[data-action="'+name+'"]')
const inPanel=name=>hit('#panel [data-action="'+name+'"]')
const test=(word,info)=>assert.ok(word,info)
const debug=async expected=>{
 if(!local)return
 const state=await p.evaluate(()=>({vehicle:flight.s.vehicle,carrier:!!flight.carrier,primary:flight.s.primary,
  mode:view.rig.mode,paused:flight.paused,gear:flight.s.gearDown,shield:flight.s.shieldOpen,hangar:view.hangar.open,
  active:flight.ap,elapsed:flight.elapsed,burn:flight.s.burn,prop:flight.s.prop,canRecover:flight.canRecoverLander,canJump:flight.canRendezvous}))
 for(const [key,value] of Object.entries(expected))assert.equal(state[key],value,key+' in '+JSON.stringify(state))
 return state
}
const visual=async name=>{
 trace('draw',name)
 if(fast)await p.evaluate(()=>{
  if(view.hangar.open)view.inspect(performance.now()+120)
  else if(hud.map)controls.map.draw(true)
  else{view.draw(flight,.15);hud.update(true)}
 })
 await p.waitForTimeout(125)
 const result=await p.evaluate(()=>{
  const selector=['#panel','.bay-manifest','.fleet-options','#hangar-stage','.pod-controls','.bay-tools']
  return selector.flatMap(s=>Array.from(document.querySelectorAll(s)).filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+2).map(el=>[s,el.scrollWidth-el.clientWidth]))
 })
 assert.deepEqual(result,[],name+' overflow')
 trace('capture',name)
 if(!process.env.NO_SHOTS)await shot(prefix+'-'+name)
 console.log('Passed',name)
}
const choose=id=>inPanel('pick-vehicle/'+id)
const selected=async(id)=>{
 assert.equal(await field('.fleet-options [aria-pressed=true]').getAttribute('data-action'),'pick-vehicle/'+id)
 assert.equal(await p.locator('.fleet-options img').evaluateAll(imgs=>imgs.filter(img=>img.complete&&img.naturalWidth>0).length),3)
}
const engine=async()=>{
 await act('test-engine')
 assert.equal(await field('[data-action="test-engine"]').getAttribute('aria-pressed'),'true')
 if(fast)await p.evaluate(()=>{
  let now=performance.now()+250
  for(let i=0;i<4;i++)view.inspect(now+=96)
 })
 else await p.waitForTimeout(800)
}
const inspect=async()=>{
 const stage=p.locator('#hangar-stage')
 await stage.waitFor()
 await p.evaluate(async()=>Promise.all([...document.querySelectorAll('.fleet-options img')].map(img=>img.decode())))
 const box=await stage.boundingBox()
 test(box&&box.width>200&&box.height>110,'No room for 3D view')
 if(touch)await stage.tap({position:{x:140,y:68}})
 else{
  const x=box.x+box.width*.5,y=box.y+box.height*.4
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x-65,y+21,{steps:2});await p.mouse.up()
  assert.equal(await field('[data-action="turntable"]').getAttribute('aria-pressed'),'false')
  await p.mouse.wheel(0,-95)
  await act('inspect-reset')
  await stage.focus()
  await p.keyboard.press('ArrowDown');await p.keyboard.press('+')
 }
}
const read=async s=>field(s).innerText()
const typeOrder=async order=>{
 await hit('#type')
 await p.locator('#chat-input').fill(order)
 await p.locator('#chat-input').press('Enter')
}
try{
 p.setDefaultTimeout(+(process.env.FLEET_TIMEOUT||155000))
 await p.emulateMedia({reducedMotion:'reduce'})
 if(fast)await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=cb=>cb.name==='animate'?0:raf(cb)
 })
 await p.goto(url.href,{waitUntil:'domcontentloaded'})
 await p.waitForSelector('#boot',{state:'detached'})
 await p.waitForSelector('#location')
 await debug({vehicle:'starship',primary:'moon'})
 await hit('#home')
 await p.evaluate(async()=>Promise.all([...document.querySelectorAll('.fleet-options img')].map(img=>img.decode())))
 await selected('starship')
 await visual('selector')
 await inPanel('hangar')
 await inspect()
 await selected('starship')
 const before=await debug({vehicle:'starship',hangar:true})
 await visual('starship')
 await act('inspect-belly')
 await act('inspect-gear')
 if(!process.env.MUTED)await act('hangar-audio')
 await engine()
 await visual('engines')
 assert.equal(await field('[data-action="inspect-gear"]').getAttribute('aria-pressed'),'true')
 if(!process.env.MUTED)await act('hangar-audio')
 await choose('galactica')
 await selected('galactica')
 assert.equal(await p.locator('[data-action="inspect-gear"]').count(),0)
 assert.equal(await field('[data-action="test-engine"]').getAttribute('aria-pressed'),'false')
 await visual('galactica')
 await engine()
 await visual('carrier-engines')
 await choose('pl01');await selected('pl01')
 if(local)await debug({vehicle:'starship',hangar:true,elapsed:before.elapsed,prop:before.prop})
 await act('close')
 await debug({vehicle:'starship',hangar:false,primary:'moon'})
 await typeOrder('Show me Battlestar Galactica')
 await p.waitForSelector('#hangar-stage')
 await selected('galactica')
 await inPanel('scenario')
 await p.locator('#probe-picker').selectOption('neptune')
 await choose('starship');await choose('galactica')
 assert.equal(await p.locator('#probe-picker').inputValue(),'neptune')
 const search=p.locator('#catalog-search')
 await search.fill('Dimorphos')
 test((await read('#start-results')).includes('Uses PL-01'),'Missing fallback notice')
 await choose('starship')
 assert.equal(await search.inputValue(),'Dimorphos')
 assert.ok(!(await read('#start-results')).includes('Uses PL-01'))
 await choose('galactica')
 await search.fill('Moon')
 await hit('#start-results [data-action="start/moon"]')
 await debug({vehicle:'galactica',primary:'moon'})
 await p.waitForSelector('#carrier-tools')
 await p.waitForFunction(()=>document.querySelector('#toast').hidden)
 assert.equal(await p.evaluate(()=>localStorage.getItem('perilune.vehicle')),'galactica')
 await visual('lunar-orbit')
 await hit('#carrier-tools')
 await visual('carrier-menu')
 await inPanel('deploy-lander')
 await debug({vehicle:'pl01',carrier:true,primary:'moon',canRecover:true})
 await visual('deployment')
 await p.waitForFunction(()=>document.querySelector('#toast').hidden)
 await hit('#carrier-tools')
 await visual('recovery-menu')
 await inPanel('recover-lander')
 await debug({vehicle:'galactica',carrier:false,primary:'moon'})
 if(local){
  await p.evaluate(()=>{
   controls.action('deploy-lander')
   const f=flight
   f.navigate('land','moon')
   for(let i=0;i<2200&&f.ap;i++)f.advance(.143)
   if(!f.s.onGround)throw Error('Moon landing failed '+f.s.destroyed)
   f.navigate('launch','moon')
   for(let i=0;i<2200&&f.ap;i++)f.advance(.143)
   hud.update(true)
  })
  await debug({vehicle:'pl01',canJump:true,canRecover:false})
  await p.waitForFunction(()=>document.querySelector('#toast').hidden)
  await hit('#carrier-tools')
  await visual('rendezvous')
  await inPanel('rendezvous')
  await p.evaluate(()=>{
   for(let i=0;i<65&&flight.jump;i++)flight.advance(.1)
   hud.update(true)
  })
  await debug({vehicle:'pl01',canRecover:true})
  await typeOrder('Board Galactica')
  await debug({vehicle:'galactica',carrier:false})
 }
 await hit('#home')
 await choose('starship')
 await hit('.vehicle-picker .bay-launch')
 await debug({vehicle:'starship',primary:'moon',gear:false,shield:false})
 await hit('[data-action=settings]')
 await inPanel('craft')
 test((await read('#panel')).includes('Fixed ceramic tiles'),'Missing Starship thermal systems')
 await inPanel('gear')
 await debug({gear:true})
 await act('close')
 await p.keyboard.press('b')
 await p.keyboard.press('y')
 await debug({vehicle:'starship',shield:false})
 assert.equal(await p.evaluate(()=>localStorage.getItem('perilune.vehicle')),'starship')
 await hit('#home')
 await p.locator('#probe-picker').selectOption('neptune')
 await inPanel('probe')
 await debug({vehicle:'pl01',primary:'neptune'})
 assert.equal(await p.evaluate(()=>localStorage.getItem('perilune.vehicle')),'starship','Storm start replaced flight preference')
 if(local)await p.evaluate(()=>{flight.paused=true;hud.update(true)})
 await hit('#home')
 await selected('pl01')
 await inPanel('hangar');await choose('galactica')
 await act('close')
 if(local)await debug({vehicle:'pl01',primary:'neptune',paused:true})
 for(const [vehicle,preset,body,place] of [
  ['starship','earth-entry','earth','Earth'],
  ['galactica','moon','moon','Moon'],
  ['galactica','io','io','Io'],
  ['pl01','jupiter-storm','jupiter','Jupiter']
 ]){
  await hit('#home')
  await inPanel('hangar')
  await choose(vehicle)
  await selected(vehicle)
  assert.equal(await field('.example-flight').getAttribute('data-action'),'start/'+preset)
  await hit('.example-flight')
  await debug({vehicle,primary:body,hangar:false})
  assert.ok((await read('#location-name')).includes(place),'Quick start at '+place)
  if(local&&vehicle==='starship'){
   await p.evaluate(()=>{
    const f=flight
    for(let i=0;i<18000&&f.ap;i++)f.advance(.075)
    if(!f.s.onGround||f.s.destroyed||f.s.chute)throw Error('Starship powered landing failed '+f.s.destroyed)
    hud.update(true)
   })
  }
 }
 assert.deepEqual(errors,[])
 console.log('Verified bookmarks, hangar, vehicle selection, quick starts, flight pod, landing controls and guest flight access')
}catch(err){
 console.error('Failure before screenshot',err.message)
 try{await p.screenshot({path:'checks/'+prefix+'-failed.png',timeout:8500})}catch{}
 throw err
}finally{await browser.close()}
