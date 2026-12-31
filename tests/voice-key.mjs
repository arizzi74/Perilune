// Local Vite only. Exercise the real key dialog in isolation, using
// fictitious keys. Do not initialize the game, OpenAI or the microphone.
import assert from 'node:assert/strict'
import {pilot} from '../scripts/browser.mjs'

const {browser,p,base,context,errors}=await pilot({width:390,height:844,touch:true,local:true})
const key='sk-example-only-no-api',phrase='long local example phrase'
const sample=[320,390,568,844]
let unexpected=0
async function fixture(page){
 page.setDefaultTimeout(18000)
 await page.goto(base+'licenses.txt')
 await page.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,"><title>Local key test</title>')
 await page.evaluate(async()=>{
  await import('/space/src/ui/style.css')
  const {VoiceAccess}=await import('/space/src/ui/voice-access.ts')
  const a=window.dialogTest=new VoiceAccess(()=>{})
  window.ends=0
  a.onSessionEnd=()=>window.ends++
  window.addEventListener('error',()=>window.fault=true)
 })
}
const tap=id=>p.locator('#voice-'+id).click()
const fill=(id,v)=>p.locator('#voice-'+id).fill(v)
const ask=()=>p.evaluate(()=>{window.answer=window.dialogTest.requireKey()})
const answer=()=>p.evaluate(()=>window.answer)
const manage=page=>page.evaluate(()=>window.dialogTest.manage())
const status=page=>page.evaluate(()=>[window.dialogTest.configured,window.dialogTest.valid,window.dialogTest.shown])
async function boxes(variant){
 for(const [width,height] of [[320,568],[568,320],[844,390],[390,844]]){
  await p.setViewportSize({width,height})
  const fit=await p.locator('#voice-access').evaluate(async el=>{
   await document.fonts.ready
   return el.scrollWidth===el.clientWidth&&el.offsetWidth<=innerWidth&&el.offsetHeight<=innerHeight&&
    [...el.querySelectorAll('button:not([hidden])')].every(b=>b.scrollWidth<=b.clientWidth+1&&b.scrollHeight<=b.clientHeight+1)
  })
  assert.ok(fit,variant+' at '+width)
  if(process.env.CHECK_KEY_LAYOUT&&sample.includes(width))await p.screenshot({path:'checks/voice-key-'+variant+'-'+width+'.png'})
 }
}
try{
 await context.route('**/*',route=>{
  const url=new URL(route.request().url())
  if(url.origin!==new URL(base).origin||url.pathname.includes('/api/')){
   unexpected++
   return route.abort()
  }
  if(url.pathname.endsWith('favicon.ico'))return route.fulfill({status:204})
  return route.continue()
 })
 await fixture(p)
 await ask()
 assert.deepEqual(await status(p),[false,false,true])
 assert.ok(await p.locator('#voice-remember').isChecked())
 assert.equal(await p.evaluate(()=>document.activeElement?.id),'voice-close')
 await boxes('new')
 await tap('protect')
 await boxes('protect')
 await fill('key',key)
 await fill('password',phrase)
 await fill('confirm','different phrase')
 await tap('submit')
 assert.ok(await p.locator('#voice-error').isVisible())
 await fill('confirm',phrase)
 await tap('submit')
 assert.ok(await answer())
 assert.deepEqual(await status(p),[true,true,false])
 assert.equal(await p.evaluate(()=>document.querySelectorAll('#voice-access input').length),0)
 assert.ok(await p.evaluate(([secret,phrase])=>{
  const raw=JSON.stringify(localStorage)
  return !raw.includes(secret)&&!raw.includes(phrase)&&!document.cookie
 },[key,phrase]))
 await manage(p)
 await boxes('stored')
 await tap('lock')
 assert.deepEqual(await status(p),[true,false,false])
 await ask()
 await boxes('unlock')
 await fill('password','another wrong phrase')
 await tap('submit')
 await p.locator('#voice-error').waitFor()
 assert.equal(await p.locator('#voice-password').inputValue(),'')
 assert.deepEqual(await status(p),[true,false,true])
 await fill('password',phrase)
 await tap('submit')
 assert.ok(await answer())
 assert.ok(await p.evaluate(key=>window.dialogTest.key()===key,key))
 const b=await context.newPage()
 await fixture(b)
 assert.deepEqual(await status(b),[true,false,false])
 await manage(b)
 await b.locator('#voice-remove').click()
 await b.locator('#voice-delete').click()
 await p.waitForFunction(()=>!window.dialogTest.configured)
 assert.deepEqual(await status(p),[false,false,false])
 assert.equal(await p.evaluate(()=>window.ends),2)
 await p.evaluate(()=>{window.answer=window.dialogTest.requireKey('luna')})
 assert.match(await p.locator('#voice-submit').textContent(),/use Luna/)
 await tap('remember')
 assert.equal(await p.locator('#voice-submit').textContent(),'Use Luna')
 assert.ok(await p.locator('#voice-protect-row').isHidden())
 await fill('key',key)
 await tap('submit')
 assert.ok(await answer())
 assert.deepEqual(await status(b),[false,false,false])
 assert.equal(await p.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('perilune:openai:'))),false)
 await manage(p)
 await tap('change')
 await tap('remember')
 await tap('submit')
 await p.locator('#voice-access').waitFor({state:'hidden'})
 await b.waitForFunction(()=>window.dialogTest.valid)
 assert.deepEqual(await status(b),[true,true,false])
 await manage(p)
 await tap('change')
 await fill('key','sk-local-second-sample')
 await tap('submit')
 await p.locator('#voice-access').waitFor({state:'hidden'})
 await b.waitForFunction(()=>window.ends===1)
 await manage(p)
 await tap('remove')
 await tap('cancel')
 assert.deepEqual(await status(p),[true,true,true])
 await tap('remove')
 await tap('delete')
 await b.waitForFunction(()=>!window.dialogTest.valid)
 await ask()
 await fill('key',key)
 await tap('key-reveal')
 assert.equal(await p.locator('#voice-key').getAttribute('type'),'text')
 await p.keyboard.press('Escape')
 assert.equal(await answer(),false)
 await manage(p)
 assert.equal(await p.locator('#voice-key').getAttribute('type'),'password')
 assert.equal(await p.locator('#voice-key').inputValue(),'')
 await tap('close')
 assert.deepEqual(await status(p),[false,false,false])
 assert.ok(!(await p.evaluate(()=>window.fault)))
 assert.equal(unexpected,0)
 assert.deepEqual(errors,[])
 console.log('PASS · key dialog, encryption, tabs, storage options, removal and cancellation · zero API requests')
}finally{await browser.close()}
