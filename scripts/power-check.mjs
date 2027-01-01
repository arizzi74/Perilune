// Confirm a real eclipse prediction by advancing a fresh crewed flight.
// All inputs use public controls. No model connection or window.flight.
import {pilot} from './browser.mjs'
import {mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'

const local=process.env.LOCAL==='1',name=local?'dev':process.env.TEST_BASE?'stage':'public'
const {p,errors,browser,base,shot}=await pilot({width:390,height:844,local,touch:true,quality:'low'})
const path='power/'+name+'-'+(process.env.TEST_ENGINE||'chromium')
mkdirSync('checks/power',{recursive:true})
const now=Date.now(),log=(...a)=>console.log(Math.round((Date.now()-now)/100)/10+' s',...a)
const tap=s=>p.locator(s).filter({visible:true}).first().tap()
const pick=k=>tap('[data-ex="'+k+'"]')
const ev=k=>tap('[data-ev="'+k+'"]')
const reports=async q=>{
 await p.locator('#chat-input').fill(q)
 await tap('#chat-send')
}
const api=[]
try{
 p.setDefaultTimeout(115000)
 p.on('request',r=>{if(/\/api\//.test(new URL(r.url()).pathname))api.push(r.url())})
 const open=async query=>{
  await p.goto(base+'?expedition=crew&survival=1'+query,{waitUntil:'domcontentloaded'})
  await p.locator('#boot').waitFor({state:'detached'})
  await p.locator('.ex-energy').waitFor()
  await p.evaluate(()=>document.fonts.ready)
 }
 const card=async title=>{
  await p.locator('.ex-energy').evaluate(el=>el.previousElementSibling.scrollIntoView({block:'start'}))
  await shot(path+'-'+title)
  return (await p.locator('.ex-energy').innerText()).replace(/\s+/g,' ')
 }
 await open('')
 const first=await card('sunlit')
 log(first)
 assert.match(first,/100\.0% visible/)
 assert.match(first,/\+\d+\.\d+ kW/)
 for(const [width,height] of [[320,568],[360,800],[390,844],[430,926],[568,320],[844,390],[810,1024],[1300,810]]){
  await p.setViewportSize({width,height})
  const problem=await p.evaluate(()=>{
   const errors=[]
   for(const e of document.querySelectorAll('#expedition main,.ex-energy,.ex-energy *')){
    if(e.clientWidth>2&&e.scrollWidth-e.clientWidth>1)errors.push([e.className,e.scrollWidth,e.clientWidth])
   }
   return errors
  })
  assert.deepEqual(problem,[],width+'px '+JSON.stringify(problem))
 }
 await p.setViewportSize({width:390,height:844})
 await pick('go/events/here')
 await p.locator('.ev-title').filter({hasText:'Sun behind Earth'}).waitFor()
 log('Contact found')
 await shot(path+'-forecast')
 await ev('coast')
 await ev('start-coast')
 await p.waitForFunction(()=>!document.querySelector('.ev-coasting'))
 await ev('close')
 await tap('#habitat')
 const shade=await card('umbra')
 log('At predicted maximum',shade)
 assert.match(shade,/Sun 0\.0% visible/)
 assert.match(shade,/-[0-9.]+ kW/)
 assert.match(shade,/Empty in about/)
 await pick('service/power')
 const shed=await card('shed')
 assert.match(shed,/\+\d+\.\d+ kW/)
 assert.match(shed,/Sun 0\.0% visible/)
 await pick('close')
 await tap('#type')
 await reports('Give me a power report')
 await p.locator('#chat-log').filter({hasText:'100 percent blocked'}).waitFor()
 await reports('When is my next eclipse?')
 await p.locator('#chat-log').filter({hasText:'From your orbit'}).waitFor()
 log((await p.locator('#chat-log').innerText()).slice(-400))
 await shot(path+'-computer')
 await open('&site=finisio')
 const pair=await card('binary')
 assert.equal(await p.locator('.ex-energy section:last-child .ex-bus').count(),2)
 log('Two suns',pair)
 assert.deepEqual(api,[])
 assert.deepEqual(errors,[])
 log('PASS Coast, shadow, power conservation, next eclipse, two suns and eight layouts')
}finally{await browser.close()}
