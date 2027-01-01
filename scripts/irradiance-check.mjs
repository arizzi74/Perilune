// Look up measured and modeled values without moving the ship or calling
// voice. LOCAL=1 for development, TEST_ENGINE=webkit for the second runtime.
import {strict as assert} from 'node:assert'
import {mkdirSync} from 'node:fs'
import {pilot} from './browser.mjs'
const phone=process.env.MOBILE!=='0',local=process.env.LOCAL==='1'
const label=process.env.TEST_ENGINE||'chromium'
const {p,errors,browser,base,shot}=await pilot({width:phone?390:1190,height:phone?844:807,quality:'low',touch:phone,local})
const start=Date.now(),log=(...s)=>console.log((Date.now()-start)/1000,...s)
const prefix='survey-profile/'+(local?'dev':process.env.TEST_BASE?'stage':'public')+'-'+label+(phone?'-touch':'-desk')
const calls=[]
mkdirSync('checks/survey-profile',{recursive:true})
const pick=s=>p.locator(s).filter({visible:true}).first()[phone?'tap':'click']()
try{
 p.setDefaultTimeout(155000)
 p.on('request',r=>{if(/\/api\//.test(new URL(r.url()).pathname))calls.push(r.url())})
 await p.goto(base+'?plan=betapicc',{waitUntil:'domcontentloaded'})
 await p.locator('#boot').waitFor({state:'detached'})
 await p.locator('#survey-profile summary').waitFor()
 const heading=()=>p.locator('#location-name').textContent()
 assert.match(await heading(),/Earth/)
 await pick('#survey-profile summary')
 const table=p.locator('#survey-profile table')
 const slider=p.locator('#sp-phase'),reading=p.locator('#sp-reading')
 const report=async key=>{
  await p.locator('#sp-reading').scrollIntoViewIfNeeded()
  const metrics=await p.evaluate(()=>{
   const el=s=>document.querySelector(s),delta=s=>el(s).scrollWidth-el(s).clientWidth
   return {id:el('#survey-profile').dataset.planet,overflow:Math.max(...['#survey-profile','.sp-content','.panel-body','#survey-profile table'].map(delta)),
    host:el('.destination h3').innerText,now:el('#sp-reading').innerText,aria:el('#sp-phase').getAttribute('aria-valuetext'),
    link:el('#survey-profile a').getAttribute('href'),dot:el('#sp-dot').getAttribute('cx')}
  })
  log(metrics.host,metrics.now,metrics.overflow+' px overflow')
  assert.equal(metrics.id,key)
  assert.ok(metrics.overflow<2)
  assert.ok(!/undefined|NaN|Infinity/.test(metrics.now))
  assert.ok(metrics.aria.includes('astronomical units'))
  assert.match(metrics.link,/sources.html#survey$/)
  return metrics
 }
 const min=await reading.innerText(),y=()=>p.locator('#sp-dot').getAttribute('cy')
 await report('betapicc')
 assert.match(await table.innerText(),/0.307/)
 assert.match(await table.innerText(),/0.240/)
 const top=+(await y())
 await slider.focus()
 if(phone){
  const b=await slider.boundingBox()
  await p.touchscreen.tap(b.x+b.width*.5,b.y+b.height/2)
 }else{
  await p.keyboard.press('End')
  assert.equal(await slider.inputValue(),'1000')
  await p.keyboard.press('ArrowLeft')
  assert.equal(await slider.inputValue(),'999')
  await slider.fill('500')
 }
 const middle=await report('betapicc')
 assert.notEqual(middle.now,min)
 assert.ok(Math.abs(+middle.dot-144)<2&&+await y()>top+20)
 await shot(prefix+'-apastron')
 await slider.press('Home')
 assert.equal(await reading.innerText(),min)
 // Try an extremely faint system, a very hot planet, a temperate
 // candidate and a circular orbit where illumination must stay steady.
 for(const id of ['hr8799b','cancrie','teegardenb','kepler186c']){
  await pick('#panel .system-picker')
  await p.locator('#catalog-search').fill(({hr8799b:'HR 8799 b',cancrie:'55 Cancri e',teegardenb:'Teegarden',kepler186c:'Kepler-186 c'})[id])
  await pick('[data-action="browse/'+id+'"]')
  await pick('#survey-profile summary')
  await slider.fill('500')
  await report(id)
  if(id==='kepler186c'){
   assert.match(await table.innerText(),/0.04510/)
   assert.match(await table.innerText(),/0.05994/)
   assert.ok(Math.abs(+await y()-12)<1e-5)
  }
  if(id==='hr8799b')assert.doesNotMatch(await reading.innerText(),/0\.00×/)
  if(id==='teegardenb')assert.match(await table.innerText(),/1.08×/)
  if(id==='betapicc'||id==='teegardenb'||id==='kepler186c')await shot(prefix+'-'+id)
 }
 for(const [w,h] of [[320,568],[568,320],[412,887],[920,720]]){
  await p.setViewportSize({width:w,height:h})
  await report('kepler186c')
 }
 assert.match(await heading(),/Earth/)
 assert.deepEqual(errors,[])
 assert.deepEqual(calls,[])
 log('PASS archive and flight values, flux cursor, atmosphere, keyboard, touch and compact layouts')
}catch(e){
 await shot(prefix+'-issue').catch(()=>{})
 throw e
}finally{await browser.close()}
