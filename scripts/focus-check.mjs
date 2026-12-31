// Use TEST_ENGINE=webkit for the second engine, or TEST_BASE for staging.
// Confirm that prompting for a personal key makes no API requests.
import {strict as assert} from 'node:assert'
import {pilot} from './browser.mjs'

const local=!process.env.TEST_BASE
const {browser,p,base,context,errors}=await pilot({width:1280,height:740,local,quality:'low'})
const api=[]
async function prepare(page){
 page.setDefaultTimeout(local?45000:90000)
 if(local)await page.addInitScript(()=>{
  // Keep the actual input, flight, animation loop and panel code. No
  // WebGL draws are needed for testing focus in the development build.
  const frame=window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame=cb=>cb.name==='animate'?frame(t=>{
   const v=window.view
   if(v&&!window.noDraw){
    window.noDraw=true
    v.draw=(flight,dt)=>v.rig.update(flight,dt)
    v.inspect=()=>{}
   }
   cb(t)
  }):frame(cb)
 })
 await page.goto(base,{waitUntil:'domcontentloaded',timeout:60000})
 await page.locator('#boot').waitFor({state:'detached',timeout:60000})
 await page.locator('#talk').waitFor()
 await page.route(/api\.openai\.com|\/api\//,r=>{api.push(r.request().method());return r.abort()})
}
const press=key=>p.keyboard.press(key)
const focus=()=>p.evaluate(()=>{
 const e=document.activeElement,box=e.getBoundingClientRect()
 const top=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)
 return {name:e.id||e.dataset.action||e.dataset.ex||e.tagName,visible:!!(top&&e.contains(top)),inside:!!e.closest('#panel'),
  y:Math.round(box.y),coveredBy:top?.id||top?.className||top?.tagName}
})
async function at(selector){
 const result=await focus()
 assert.ok(await p.evaluate(s=>document.activeElement?.matches(s),selector),selector+' expected, got '+result.name)
 assert.ok(result.visible,selector+' is covered or outside the screen')
}
async function to(selector,back=false){
 const trapped=await p.locator('#panel').isVisible()
 for(let i=0;i<48;i++){
  const status=await p.evaluate(s=>[document.activeElement?.matches(s),!!document.activeElement?.closest('#panel')],selector)
  if(trapped)assert.ok(status[1],'Focus escaped the panel before '+selector)
  if(status[0])return at(selector)
  await press(back?'Shift+Tab':'Tab')
 }
 throw Error('Could not tab to '+selector+' from '+(await focus()).name)
}
const first='#panel .panel-top [data-action=close]'
async function quietFlight(){
 if(!local)return
 await p.waitForTimeout(80)
 assert.deepEqual(await p.evaluate(()=>[flight.s.throttle,flight.axes.length(),flight.translation.length(),controls.keys.size,view.rig.mode]),[0,0,0,0,'chase'])
}
try{
 await prepare(p)
 await press('0')
 await at(first)
 await press('Tab')
 await at('#hangar-stage')
 await press('ArrowRight')
 await press('ArrowUp')
 await to('[data-action=test-engine]')
 await press('Space')
 await at('[data-action=test-engine]')
 assert.equal(await p.locator('[data-action=test-engine]').getAttribute('aria-pressed'),'true')
 await press('Enter')
 await to('#fleet-select')
 await p.selectOption('#fleet-select','starship')
 await at('#fleet-select')
 await press('Tab')
 await at('[aria-label="Next vehicle"]')
 await press('Enter')
 await at('[aria-label="Next vehicle"]')
 assert.equal(await p.locator('#fleet-select').inputValue(),'galactica')
 await press('Escape')
 await quietFlight()
 console.log('Hangar, keyboard preview, selection, cancel')

 await to('#top [data-action=settings]')
 await press('Space')
 await at(first)
 await press('Shift+Tab')
 const last=await focus()
 assert.ok(last.inside&&last.visible&&last.name!=='close',JSON.stringify(last))
 await press('Tab')
 await at(first)
 await press('Tab')
 await at('#app-install summary')
 await to('[data-action=voice-account]')
 await press('Enter')
 await p.locator('#voice-access[open]').waitFor()
 await at('#voice-key')
 await press('Escape')
 await p.locator('#voice-access').waitFor({state:'hidden'})
 await at('[data-action=voice-account]')
 await to('#panel [data-action=expedition]')
 if(await p.locator('#optical-meter summary').isVisible()){
  await to('#optical-meter summary')
  await press('Enter')
  await press('Tab')
  await at('[data-action=metering]')
  await press('Shift+Tab')
  await press('Space')
  assert.equal(await p.locator('#optical-meter').evaluate(el=>el.open),false)
 }
 const replies='[data-action=voice]'
 await to(replies)
 const original=await p.locator(replies).getAttribute('aria-checked')
 for(const key of ['Space','Enter']){
  await press(key)
  await at(replies)
  assert.equal(await p.locator(replies).getAttribute('aria-checked'),key==='Enter'?original:String(original==='false'))
 }
 await to('#panel a[href*="lesson=return"]')
 await press('Escape')
 await at('#top [data-action=settings]')
 await p.keyboard.down('Shift')
 await p.waitForTimeout(120)
 await press('Tab')
 await p.keyboard.up('Shift')
 await quietFlight()
 console.log('Forward and reverse tab order, summary, settings, lesson, return focus')

 await press('0')
 await to('#fleet-select')
 await p.selectOption('#fleet-select','starship')
 await to('#panel .bay-launch')
 await press('Enter')
 await p.locator('#vehicle-key').waitFor()
 await quietFlight()
 await press('p')
 await p.locator('body.paused').waitFor()
 await press('1')
 await press('Tab')
 await at('.ms-sign')
 await press('Enter')
 await p.locator('.ms-catalog').waitFor()
 await press('Escape')
 await p.locator('#expedition').waitFor({state:'hidden'})
 assert.ok(await p.locator('body.paused').count())
 await press('p')
 await p.locator('body.paused').waitFor({state:'detached'})
 await press('v')
 await p.locator('#voice-access[open]').waitFor()
 await at('#voice-key')
 await press('Escape')
 await p.locator('#voice-access').waitFor({state:'hidden'})
 assert.deepEqual(api,[])
 await p.locator('#type').focus()
 await press('Enter')
 await p.locator('#chat-input').waitFor()
 await to('#chat-luna',true)
 await press('Enter')
 await at('#voice-key')
 assert.match(await p.locator('#voice-submit').textContent(),/use Luna/)
 await press('Escape')
 await p.locator('#voice-access').waitFor({state:'hidden'})
 await at('#chat-luna')
 await press('Shift+Tab')
 await at('#chat-local')
 assert.equal(await p.locator('#chat-local').getAttribute('aria-pressed'),'true')
 assert.deepEqual(api,[])
 console.log('Vehicle start, pause and return from missions, key cancellation and Local / Luna focus')
 assert.deepEqual(errors,[])
 await context.close()

 const phone=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:320,height:568}})
 const touch=await phone.newPage()
 touch.on('pageerror',err=>errors.push(err.message))
 await prepare(touch)
 await touch.locator('#talk').tap()
 await touch.locator('#voice-access[open]').waitFor()
 assert.equal(await touch.evaluate(()=>document.activeElement?.id),'voice-close')
 await touch.locator('#voice-close').tap()
 for(const [width,height] of [[320,568],[568,320]]){
  await touch.setViewportSize({width,height})
  for(const name of ['settings','scenario','atlas']){
   await touch.locator('#top [data-action='+name+']').first().tap()
   assert.equal(await touch.evaluate(()=>document.activeElement?.dataset.action),'close')
   await touch.locator(first).tap()
  }
  await touch.locator('#view-switch [data-action=map]').tap()
  await touch.locator('#map-panel [data-action=burn]').tap()
  await touch.locator('[data-burn=explain]').tap()
  const link=touch.locator('#bn-help a')
  assert.ok((await link.getAttribute('href')).endsWith('tour.html?lesson=return'))
  await link.scrollIntoViewIfNeeded()
  await link.tap({trial:true})
  await touch.locator('[data-burn=close]').tap()
  await touch.locator('#view-switch [data-action=flight]').tap()
 }
 assert.deepEqual(errors,[])
 console.log('PASS',browser.browserType().name(),browser.version(),'touch panels and burn lesson at 320×568 and 568×320')
}finally{await browser.close()}
