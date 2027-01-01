// This checkout uses the published client and ordinary controls. No flight
// globals, time injection, model calls or direct manipulation of the renderer.
import {strict as assert} from 'node:assert'
import {mkdirSync} from 'node:fs'
import {pilot} from './browser.mjs'
const local=process.env.LOCAL==='1',name=local?'dev':process.env.TEST_BASE?'stage':'public'
const aboard=process.argv.includes('--entry'),mobile=process.env.MOBILE!=='0'
const {p,errors,browser,base,shot}=await pilot({width:mobile?390:1376,height:mobile?844:840,local,touch:mobile,quality:'low'})
const path='burn/'+name+'-'+(process.env.TEST_ENGINE||'chromium')+(aboard?'-entry':'-computer')
mkdirSync('checks/burn',{recursive:true})
const tap=s=>p.locator(s).filter({visible:true}).first()[mobile?'tap':'click']()
const pick=k=>tap('[data-burn="'+k+'"]')
const value=key=>p.locator('[data-value="'+key+'"]').textContent()
const api=[],stages=[]
const now=Date.now(),log=(...s)=>console.log(Math.round((Date.now()-now)/100)/10+' s',...s)
try{
 p.setDefaultTimeout(155000)
 p.on('request',r=>{if(/\/api\//.test(new URL(r.url()).pathname))api.push(r.url())})
 await p.goto(base+(aboard?'?burn=entry':'?burn=raise'),{waitUntil:'domcontentloaded'})
 await p.locator('#boot').waitFor({state:'detached'})
 if(!local)assert.equal(await p.evaluate(()=>Object.hasOwn(window,'flight')||Object.hasOwn(window,'controls')),false)
 await p.locator('#burn-planner[open] [data-burn=execute]:enabled').waitFor()
 await p.evaluate(()=>document.fonts.ready)
 await p.exposeFunction('stage',msg=>{
  stages.push(msg)
  log(msg)
 })
 await p.evaluate(()=>{
  const stage=document.querySelector('#program-stage')
  let label=''
  const watch=new MutationObserver(()=>{
   const next=stage.innerText.replace(/[-+\d.,]+/g,'').trim()
   if(next&&next!==label){
    label=next
    window.stage(document.querySelector('#elapsed').innerText+' · '+stage.innerText)
   }
  })
  watch.observe(stage,{subtree:true,characterData:true,childList:true})
 })
 if(aboard){
  await p.evaluate(()=>{
   const steps=[125000,65000,35000,27500,18000,13000,10000,8700,8200,6900,5600,4700,4300,3400,2950,2500,1680,1530,940,870,560,280,115,78,43,23,10,5,0]
   const altitude=document.getElementById('alt'),units=document.getElementById('alt-unit')
   const watch=new MutationObserver(()=>{
    const height=Number(altitude.textContent.replaceAll(',',''))*(units.textContent==='km'?1000:1)
    if(!Number.isFinite(height)||!steps.length||height>steps[0])return
    while(steps.length&&height<=steps[0])steps.shift()
    window.stage(document.querySelector('#elapsed').innerText+' · '+height.toFixed(1)+' m · '+document.querySelector('#program-stage').innerText)
   })
   watch.observe(altitude,{childList:true,subtree:true,characterData:true})
  })
  assert.equal(await value('total'),'135.0 m/s')
  assert.equal(await p.locator('#bn-delay').inputValue(),'60')
  assert.equal(await p.locator('#bn-along').inputValue(),'-135')
  assert.equal(await p.locator('#bn-entry input').isChecked(),false)
  log('Fresh Earth flight',await value('mass'),await value('duration'),await p.locator('#bn-status').innerText())
  await tap('#bn-entry input')
  await pick('execute')
  assert.equal(await p.locator('[data-burn=execute] span').innerText(),'Confirm burn')
  await shot(path+'-armed')
  await pick('execute')
  await p.locator('#burn-planner').waitFor({state:'hidden'})
  await p.locator('#stop-ap').waitFor({state:'visible'})
  await p.locator('#program-stage').filter({hasText:/splashdown/i}).waitFor({timeout:2700000})
  assert.equal(await p.locator('#stop-ap').isVisible(),false)
  assert.match(await p.locator('#location-name').innerText(),/Earth surface/i)
  await shot(path+'-splash')
 }else{
  await pick('close')
  await tap('#type')
  await p.locator('#chat-input').fill('Plan a 40 m/s normal burn in 25 seconds')
  await tap('#chat-send')
  await p.locator('#burn-planner[data-state=ready]').waitFor()
  assert.equal(await p.locator('#bn-normal').inputValue(),'40')
  assert.equal(await p.locator('#bn-delay').inputValue(),'25')
  assert.equal(await p.locator('#bn-along').inputValue(),'0')
  log('Normal burn prepared',await value('pre-inc'),await value('post-inc'),await value('mass'))
  await shot(path+'-preview')
  await pick('execute')
  await p.locator('#stop-ap').waitFor()
  await p.locator('#stop-ap').waitFor({state:'hidden',timeout:330000})
 }
 await tap('[data-action=expedition]')
 await tap('[data-ex="tab/journal"]')
 const receipt=p.locator('#ex-content').getByText(/^Burn complete ·/).first()
 await receipt.waitFor()
 const record=await receipt.innerText()
 log(record)
 assert.match(record,aboard?/135\.0 m\/s/:/40\.00 m\/s/)
 await shot(path+'-journal')
 assert.deepEqual(errors,[])
 assert.deepEqual(api,[])
 log('PASS',aboard?'guided Earth return':'local computer and finite burn')
}catch(error){
 await shot(path+'-issue').catch(()=>{})
 throw error
}finally{await browser.close()}
