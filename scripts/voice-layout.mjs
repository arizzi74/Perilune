// Exercise small-screen key entry, cancellation and a full typed flight without an API key.
import assert from 'node:assert/strict'
import {pilot} from './browser.mjs'
const local=!process.env.TEST_BASE
const {browser,p,open,errors,shot}=await pilot({touch:true,width:320,height:568,quality:'low',local})
const paid=[]
await p.route(/api\.openai\.com|\/api\//,r=>{paid.push(r.request().method());return r.abort()})
p.on('websocket',ws=>{if(!ws.url().includes('127.0.0.1:5178'))paid.push('socket')})
p.on('request',req=>{if(/\/api\//.test(new URL(req.url()).pathname))paid.push(req.method())})
try{
 if(local)await p.addInitScript(()=>{
  // Keep the live cockpit controls and clock. Skip the scene render.
  const frame=requestAnimationFrame.bind(window)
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
 await open()
 await p.locator('#talk').tap()
 const form=p.locator('#voice-key-form')
 await form.waitFor()
 const el=p.locator('#voice-access')
 const seconds=await p.locator('#elapsed').innerText()
 const sizes=[[320,568],[568,320],[844,390],[390,844]]
 for(const [width,height] of sizes){
  await p.setViewportSize({width,height})
  await p.waitForTimeout(220)
  const layout=await el.evaluate(d=>({
   box:Math.round(d.getBoundingClientRect().width),
   height:d.clientHeight,
   overflow:d.scrollWidth-d.clientWidth,
   viewport:innerWidth,extra:d.scrollHeight-d.clientHeight
  }))
  console.log(width,height,layout)
  assert.ok(layout.box<=width&&layout.overflow===0)
  assert.equal(await p.locator('#elapsed').innerText(),seconds)
  await shot('voice-form-'+width)
 }
 await p.locator('#voice-key').fill('sk-local-preflight-fixture')
 await p.locator('#voice-protect').check()
 await p.locator('#voice-password').fill('text-only-check')
 await p.locator('#voice-password-reveal').tap()
 assert.equal(await p.locator('#voice-password').getAttribute('type'),'text')
 await p.keyboard.press('Escape')
 await el.waitFor({state:'hidden'})
 await p.locator('#talk').tap()
 await form.waitFor()
 assert.equal(await p.locator('#voice-key').inputValue(),'')
 assert.equal(await p.locator('#voice-password').inputValue(),'')
 assert.equal(await p.locator('#voice-password').getAttribute('type'),'password')
 await p.locator('#voice-cancel').tap()
 await el.waitFor({state:'hidden'})
 await p.locator('#type').tap()
 const localButton=p.locator('#chat-local'),luna=p.locator('#chat-luna'),account=p.locator('#chat-key')
 for(const [width,height] of sizes){
  await p.setViewportSize({width,height})
  await p.waitForTimeout(140)
  assert.equal(await localButton.getAttribute('aria-pressed'),'true')
  assert.equal(await luna.getAttribute('aria-pressed'),'false')
  for(const button of [localButton,luna,account]){
   assert.ok(await button.evaluate(b=>{
    const r=b.getBoundingClientRect()
    return r.left>=0&&r.right<=innerWidth+1&&b.scrollWidth<=b.clientWidth+1
   }),'Check computer buttons at '+width)
  }
  await shot('voice-choices-'+width)
  await luna.tap()
  await form.waitFor()
  assert.match(await p.locator('#voice-submit').textContent(),/use Luna/)
  await p.locator('#voice-cancel').tap()
  await el.waitFor({state:'hidden'})
  await account.tap()
  assert.equal(await p.locator('#voice-submit').textContent(),'Save key')
  await p.locator('#voice-close').tap()
  await el.waitFor({state:'hidden'})
 }
 // Use only the local state change. Never send a message in Luna mode.
 await luna.tap()
 await p.locator('#voice-key').fill('sk-local-preflight-fixture')
 await p.locator('#voice-remember').uncheck()
 await p.locator('#voice-submit').tap()
 await p.locator('#chat-luna[aria-pressed=true]').waitFor()
 await localButton.tap()
 await p.locator('#chat-local[aria-pressed=true]').waitFor()
 await account.tap()
 await p.locator('#voice-remove').tap()
 await p.locator('#voice-delete').tap()
 await el.waitFor({state:'hidden'})
 assert.equal(await p.locator('#chat-key-state').textContent(),'Add key')
 const input=p.locator('#chat-input')
 await input.fill('Jump to Europa')
 await input.press('Enter')
 await p.waitForFunction(()=>document.querySelector('#location-name')?.textContent?.includes('Europa orbit'),undefined,{timeout:100000})
 console.log('Local typed flight reached',await p.locator('#location-name').innerText())
 assert.deepEqual(paid,[])
 assert.deepEqual(errors,[])
 console.log('PASS key dialog, Local and Luna on mobile, paused scenario and local typed flight with zero model requests')
}finally{await browser.close()}
